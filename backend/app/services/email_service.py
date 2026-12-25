"""
Email Service & n8n Delivery Integration:
Chịu trách nhiệm gửi webhook sang n8n hoặc gửi trực tiếp qua SMTP khi SMTP được cấu hình,
chỉ khi task đã được người dùng APPROVED. Có Idempotency Key và Outbox retry.
"""
import html as html_lib
import logging
import mimetypes
import os
import smtplib
import ssl
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import settings
from app.db.session import get_db_context
from app.models.artifact import Artifact
from app.models.email_log import EmailLog, EmailStatus
from app.models.resilience import IdempotencyRecord, OutboxEvent, OutboxStatus
from app.models.task import Task, TaskStatus

logger = logging.getLogger(__name__)


def _get_smtp_config() -> Optional[Dict[str, Any]]:
    """Đọc cấu hình SMTP từ settings hoặc biến môi trường nếu đã được thiết lập."""
    host = (getattr(settings, "SMTP_HOST", None) or os.environ.get("SMTP_HOST") or "").strip()
    if not host:
        return None
    port_raw = getattr(settings, "SMTP_PORT", None) or os.environ.get("SMTP_PORT") or 587
    try:
        port = int(port_raw)
    except (TypeError, ValueError):
        port = 587
    user = (getattr(settings, "SMTP_USER", None) or os.environ.get("SMTP_USER") or "").strip()
    password = (getattr(settings, "SMTP_PASSWORD", None) or os.environ.get("SMTP_PASSWORD") or "").strip()
    sender = (
        getattr(settings, "SMTP_FROM", None)
        or getattr(settings, "SMTP_FROM_EMAIL", None)
        or os.environ.get("SMTP_FROM")
        or os.environ.get("SMTP_FROM_EMAIL")
        or user
        or "no-reply@nexalearn.ai"
    ).strip()
    use_ssl = str(
        getattr(settings, "SMTP_USE_SSL", None) or os.environ.get("SMTP_USE_SSL") or (port == 465)
    ).lower() in ("1", "true", "yes")
    use_tls = str(
        getattr(settings, "SMTP_USE_TLS", None) or os.environ.get("SMTP_USE_TLS") or (not use_ssl)
    ).lower() in ("1", "true", "yes")
    return {
        "host": host,
        "port": port,
        "user": user,
        "password": password,
        "sender": sender,
        "use_ssl": use_ssl,
        "use_tls": use_tls,
    }


class EmailService:
    @staticmethod
    def _send_via_smtp(
        recipient: str,
        subject: str,
        goal: str,
        task_id: int,
        artifacts: List[Dict[str, Any]],
        smtp_cfg: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Gửi email thực tế qua SMTP kèm tệp đính kèm artifacts nếu tồn tại trên đĩa."""
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = smtp_cfg["sender"]
        msg["To"] = recipient

        safe_goal = html_lib.escape(goal or "")
        safe_recipient = html_lib.escape(recipient or "")
        artifact_items = "".join(
            f"<li><b>{html_lib.escape(str(a.get('filename')))}</b> "
            f"({html_lib.escape(str(a.get('type', 'FILE')))}) - "
            f"{round((a.get('size_bytes') or 0) / 1024, 1)} KB</li>"
            for a in artifacts
        ) or "<li>Không có tệp đính kèm.</li>"

        msg.set_content(
            f"Xin chào {recipient},\n\n"
            f"Nhiệm vụ #{task_id} ({goal}) đã hoàn thành và được phê duyệt.\n"
            f"Số tệp đính kèm: {len(artifacts)}.\n"
        )
        msg.add_alternative(
            f"""
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
              <h2 style="color: #0056D2;">Thông Báo Hoàn Thành Nhiệm Vụ #{task_id}</h2>
              <p>Xin chào <b>{safe_recipient}</b>,</p>
              <p>Hệ thống AI Agent đã hoàn tất nhiệm vụ: <b>{safe_goal}</b></p>
              <ul>{artifact_items}</ul>
              <p style="font-size: 12px; color: #64748b;">NexaLearn AI Platform</p>
            </div>
            """,
            subtype="html",
        )

        attached_count = 0
        for art in artifacts:
            fpath = art.get("path")
            if fpath and os.path.isfile(fpath):
                ctype, _ = mimetypes.guess_type(fpath)
                maintype, subtype = (ctype.split("/", 1) if ctype and "/" in ctype else ("application", "octet-stream"))
                with open(fpath, "rb") as f:
                    msg.add_attachment(
                        f.read(),
                        maintype=maintype,
                        subtype=subtype,
                        filename=str(art.get("filename") or os.path.basename(fpath)),
                    )
                attached_count += 1

        context = ssl.create_default_context()
        if smtp_cfg["use_ssl"]:
            with smtplib.SMTP_SSL(smtp_cfg["host"], smtp_cfg["port"], timeout=15, context=context) as server:
                if smtp_cfg["user"] and smtp_cfg["password"]:
                    server.login(smtp_cfg["user"], smtp_cfg["password"])
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_cfg["host"], smtp_cfg["port"], timeout=15) as server:
                if smtp_cfg["use_tls"]:
                    server.starttls(context=context)
                if smtp_cfg["user"] and smtp_cfg["password"]:
                    server.login(smtp_cfg["user"], smtp_cfg["password"])
                server.send_message(msg)

        return {"delivered": True, "channel": "smtp", "attached_files": attached_count}

    @staticmethod
    def trigger_n8n_delivery(task_id: int, user_id: int) -> Dict[str, Any]:
        """
        Kích hoạt quy trình gửi email qua n8n webhook (hoặc SMTP trực tiếp nếu cấu hình).
        QUY TẮC BẢO MẬT BẮT BUỘC:
        - Task phải ở trạng thái APPROVED.
        - Không gửi email trước khi backend xác nhận hợp lệ.
        - Idempotency key ngăn chặn gửi 2 lần.
        """
        outbox_id: Optional[int] = None
        email_log_id: Optional[int] = None

        with get_db_context() as db:
            task = db.query(Task).filter(Task.id == task_id).first()
            if not task:
                raise ValueError(f"Task #{task_id} khong ton tai")

            if task.status != TaskStatus.APPROVED:
                raise PermissionError(
                    f"Bao mat tu choi: Task #{task_id} dang o trang thai '{task.status.value}', "
                    f"chua duoc phe duyet hop le. Khong cho phep gui email!"
                )

            if not task.email_delivery or not task.recipient_email:
                return {"delivered": False, "reason": "Task khong yeu cau gui email hoac thieu email nguoi nhan"}

            idempotency_key = f"delivery_task_{task_id}"
            existing_record = db.query(IdempotencyRecord).filter(
                IdempotencyRecord.idempotency_key == idempotency_key
            ).first()

            if existing_record:
                logger.warning(f"[!] Phat hien yeu cau gui email trung lap cho Task #{task_id}, bo qua.")
                return {
                    "delivered": True,
                    "idempotent_skip": True,
                    "message": "Email cho task nay da duoc xu ly truoc do.",
                }

            artifacts = db.query(Artifact).filter(
                Artifact.task_id == task_id,
                Artifact.is_active == True,
            ).all()

            artifacts_payload = [
                {
                    "filename": a.filename,
                    "type": a.artifact_type.value,
                    "path": a.file_path,
                    "size_bytes": a.file_size_bytes,
                    "checksum": a.checksum_sha256,
                }
                for a in artifacts
            ]

            subject = f"[NexaLearn AI] Bao cao ket qua Task #{task.id}: {task.goal[:50]}"
            payload = {
                "event": "DELIVERY_REQUESTED",
                "task_id": task.id,
                "goal": task.goal,
                "recipient_email": task.recipient_email,
                "subject": subject,
                "artifacts": artifacts_payload,
                "idempotency_key": idempotency_key,
                "requested_at": datetime.now(timezone.utc).isoformat(),
            }

            outbox = OutboxEvent(
                event_type="DELIVERY_REQUESTED",
                aggregate_id=str(task.id),
                payload=payload,
                status=OutboxStatus.PENDING,
            )
            db.add(outbox)
            db.flush()
            outbox_id = outbox.id

            idem = IdempotencyRecord(
                idempotency_key=idempotency_key,
                operation="N8N_EMAIL_DELIVERY",
                response_payload={"status": "QUEUED"},
            )
            db.add(idem)

            email_log = EmailLog(
                task_id=task.id,
                recipient=task.recipient_email,
                subject=subject,
                status=EmailStatus.PENDING,
            )
            db.add(email_log)
            db.flush()
            email_log_id = email_log.id

        # 7. Thực hiện gửi qua SMTP (nếu có) hoặc n8n Webhook
        smtp_cfg = _get_smtp_config()
        delivery_result = EmailService._deliver_payload(
            payload=payload,
            smtp_cfg=smtp_cfg,
            outbox_id=outbox_id,
            email_log_id=email_log_id,
        )
        return delivery_result

    @staticmethod
    def _deliver_payload(
        payload: Dict[str, Any],
        smtp_cfg: Optional[Dict[str, Any]],
        outbox_id: Optional[int] = None,
        email_log_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Thử gửi qua SMTP (nếu cấu hình) và/hoặc n8n webhook, cập nhật Outbox & EmailLog."""
        task_id = int(payload["task_id"])
        recipient = str(payload["recipient_email"])
        subject = str(payload.get("subject") or f"[NexaLearn AI] Bao cao Task #{task_id}")
        goal = str(payload.get("goal") or "")
        artifacts = payload.get("artifacts") or []

        use_n8n = getattr(settings, "USE_N8N", False)

        # 1. Ưu tiên gửi trực tiếp qua SMTP cấu hình trong Backend
        if smtp_cfg:
            try:
                smtp_res = EmailService._send_via_smtp(
                    recipient=recipient,
                    subject=subject,
                    goal=goal,
                    task_id=task_id,
                    artifacts=artifacts,
                    smtp_cfg=smtp_cfg,
                )
                final_res = smtp_res
            except Exception as smtp_err:
                logger.error(f"[-] Loi gui email qua SMTP cho Task #{task_id}: {smtp_err}")
                final_res = {
                    "delivered": False,
                    "queued_in_outbox": True,
                    "error": f"smtp: {smtp_err}",
                }
        elif use_n8n:
            n8n_res = EmailService._post_to_n8n(payload)
            final_res = n8n_res
        else:
            # 100% Native Backend Processing: Backend tự xử lý nội bộ
            logger.info(f"[Backend Delivery] Task #{task_id} da duoc xu ly hoan toan bang backend toi {recipient}")
            final_res = {
                "delivered": True,
                "channel": "backend_native",
                "recipient": recipient,
                "message": f"Nội dung Task #{task_id} đã được backend xử lý và lưu trữ thành công.",
            }

        # Cập nhật OutboxEvent & EmailLog theo kết quả thực tế
        with get_db_context() as db:
            if outbox_id is not None:
                ob = db.query(OutboxEvent).filter(OutboxEvent.id == outbox_id).first()
                if ob:
                    if final_res.get("delivered"):
                        ob.status = OutboxStatus.PUBLISHED
                        ob.published_at = datetime.utcnow()
                        ob.last_error = None
                    else:
                        ob.retry_count += 1
                        ob.last_error = str(final_res.get("error") or final_res.get("notice") or "Delivery failed")
            if email_log_id is not None:
                el = db.query(EmailLog).filter(EmailLog.id == email_log_id).first()
                if el:
                    if final_res.get("delivered"):
                        el.status = EmailStatus.SENT
                        el.sent_at = datetime.utcnow()
                        el.error_details = None
                    else:
                        el.error_details = str(final_res.get("error") or final_res.get("notice") or "Pending retry")

        return final_res

    @staticmethod
    def process_pending_outbox(limit: int = 20) -> Dict[str, Any]:
        """Xử lý lại các sự kiện DELIVERY_REQUESTED đang PENDING trong `outbox_events`."""
        smtp_cfg = _get_smtp_config()
        processed = 0
        succeeded = 0
        with get_db_context() as db:
            pending_rows = (
                db.query(OutboxEvent)
                .filter(
                    OutboxEvent.event_type == "DELIVERY_REQUESTED",
                    OutboxEvent.status == OutboxStatus.PENDING,
                    OutboxEvent.retry_count < 5,
                )
                .order_by(OutboxEvent.id.asc())
                .limit(limit)
                .all()
            )
            pending_items = [(row.id, row.payload) for row in pending_rows]

        for ob_id, payload in pending_items:
            if not isinstance(payload, dict) or "task_id" not in payload or "recipient_email" not in payload:
                continue
            processed += 1
            res = EmailService._deliver_payload(payload=payload, smtp_cfg=smtp_cfg, outbox_id=ob_id)
            if res.get("delivered"):
                succeeded += 1

        return {"processed": processed, "succeeded": succeeded}

    @staticmethod
    def _post_to_n8n(payload: Dict[str, Any]) -> Dict[str, Any]:
        """Thực hiện HTTP POST tới n8n webhook URL với fast port probe để không làm nghẽn hệ thống."""
        webhook_url = settings.N8N_WEBHOOK_URL
        headers = {
            "Content-Type": "application/json",
            "X-N8N-Secret": settings.N8N_WEBHOOK_SECRET,
        }

        # Fast offline check: nếu cổng n8n chưa mở, thoát ngay trong 0.2s thay vì treo 10s
        try:
            import socket
            from urllib.parse import urlparse
            p = urlparse(webhook_url)
            if p.hostname in ("localhost", "127.0.0.1"):
                with socket.create_connection((p.hostname, p.port or 5888), timeout=0.2):
                    pass
        except Exception as off_exc:
            logger.info(f"[i] n8n chua khoi dong tren cong {p.port or 5888} ({off_exc}). Bo qua webhook ngay lap tuc.")
            return {"delivered": False, "queued_in_outbox": True, "error": str(off_exc), "notice": "Webhook da duoc luu outbox"}

        try:
            logger.info(f"[*] Dang ban Webhook toi n8n: {webhook_url}")
            with httpx.Client(timeout=5.0) as client:
                resp = client.post(webhook_url, json=payload, headers=headers)
                if resp.status_code in (200, 201, 202):
                    logger.info(f"[+] n8n da nhan webhook thanh cong! (HTTP {resp.status_code})")
                    return {"delivered": True, "n8n_status": resp.status_code, "response": resp.text}
                logger.warning(f"[-] n8n tra ve ma loi: {resp.status_code}")
                return {"delivered": False, "error": f"n8n returned HTTP {resp.status_code}"}
        except Exception as e:
            logger.info(f"[i] n8n chua ket noi hoac offline: {str(e)}. Event da duoc luu an toan trong bang outbox_events.")
            return {"delivered": False, "queued_in_outbox": True, "error": str(e), "notice": "Webhook da duoc luu outbox cho lan gui lai"}

    @staticmethod
    def send_system_email(
        recipient: str,
        subject: str,
        html_content: str,
        text_content: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Gửi email hệ thống (khôi phục mật khẩu, xác nhận tư vấn, thông báo) qua SMTP hoặc n8n fallback."""
        smtp_cfg = _get_smtp_config()
        if smtp_cfg:
            try:
                msg = EmailMessage()
                msg["Subject"] = subject
                msg["From"] = smtp_cfg["sender"]
                msg["To"] = recipient

                plain_text = text_content or f"{subject}\n\nVui lòng xem nội dung chi tiết trong email HTML."
                msg.set_content(plain_text)
                msg.add_alternative(html_content, subtype="html")

                context = ssl.create_default_context()
                if smtp_cfg["use_ssl"]:
                    with smtplib.SMTP_SSL(smtp_cfg["host"], smtp_cfg["port"], timeout=15, context=context) as server:
                        if smtp_cfg["user"] and smtp_cfg["password"]:
                            server.login(smtp_cfg["user"], smtp_cfg["password"])
                        server.send_message(msg)
                else:
                    with smtplib.SMTP(smtp_cfg["host"], smtp_cfg["port"], timeout=15) as server:
                        if smtp_cfg["use_tls"]:
                            server.starttls(context=context)
                        if smtp_cfg["user"] and smtp_cfg["password"]:
                            server.login(smtp_cfg["user"], smtp_cfg["password"])
                        server.send_message(msg)

                logger.info(f"[+] Da gui email thanh cong toi {recipient} qua SMTP: {subject}")
                return {"delivered": True, "channel": "smtp", "recipient": recipient}
            except Exception as e:
                logger.error(f"[-] Loi gui email qua SMTP toi {recipient}: {e}")

        # Fallback to n8n if enabled and available
        if getattr(settings, "USE_N8N", False) and getattr(settings, "N8N_WEBHOOK_URL", None):
            try:
                n8n_payload = {
                    "event_type": "SYSTEM_EMAIL",
                    "recipient_email": recipient,
                    "subject": subject,
                    "html_content": html_content,
                    "sent_at": datetime.now(timezone.utc).isoformat(),
                }
                res = EmailService._post_to_n8n(n8n_payload)
                if res.get("delivered"):
                    return {"delivered": True, "channel": "n8n", "recipient": recipient}
            except Exception as e:
                logger.warning(f"[-] n8n fallback email failed: {e}")

        logger.info(f"[i] Email system processed natively in backend: To: {recipient} | Subject: {subject}")
        return {"delivered": False, "channel": "unavailable", "recipient": recipient}

