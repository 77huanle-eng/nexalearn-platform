"""
n8n AI Bridge Service: Cầu nối bảo mật (HMAC-SHA256) giữa FastAPI Backend và n8n Claude Master Hub.
Hỗ trợ cả đồng bộ (sync) và bất đồng bộ (async), ghi nhận FinOps telemetry vào bảng `llm_request_logs`,
và tự động báo hiệu fallback khi n8n offline hoặc gặp sự cố để hệ thống không bao giờ bị gián đoạn.
"""
import asyncio
import hashlib
import hmac
import json
import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.tool import LLMRequestLog

logger = logging.getLogger(__name__)

DEFAULT_N8N_AI_HUB_URL = "http://localhost:5888/webhook/claude-ai-hub"
DEFAULT_N8N_WEBHOOK_SECRET = ""
N8N_CONNECT_TIMEOUT_SECONDS = 0.5
N8N_READ_TIMEOUT_SECONDS = float(os.environ.get("N8N_READ_TIMEOUT_SECONDS", "30.0"))


def _get_webhook_url() -> str:
    """Lấy URL webhook của n8n Claude Master Hub từ cấu hình hoặc mặc định."""
    url = getattr(settings, "N8N_AI_HUB_WEBHOOK_URL", None)
    if isinstance(url, str) and url.strip():
        return url.strip()
    return DEFAULT_N8N_AI_HUB_URL


def _get_webhook_secret() -> str:
    """Lấy secret HMAC-SHA256 từ cấu hình hoặc giá trị dự phòng chuẩn."""
    secret = getattr(settings, "N8N_WEBHOOK_SECRET", None)
    if isinstance(secret, str) and secret.strip():
        return secret.strip()
    return DEFAULT_N8N_WEBHOOK_SECRET


def sign_n8n_payload(body_bytes: bytes, secret: Optional[str] = None) -> str:
    """
    Ký HMAC-SHA256 trên đúng chuỗi byte JSON gửi đi.
    Trả về định dạng header chuẩn: `sha256=<hexdigest>`.
    """
    signing_secret = (secret if secret is not None else _get_webhook_secret()).encode("utf-8")
    digest = hmac.new(signing_secret, body_bytes, hashlib.sha256).hexdigest()
    return f"sha256={digest}"


def _build_signed_request(
    action: str,
    payload: Optional[Dict[str, Any]],
    user_id: Optional[int],
    async_mode: bool,
) -> tuple[str, bytes, Dict[str, str]]:
    """Chuẩn bị URL, raw JSON bytes và headers kèm chữ ký HMAC-SHA256."""
    webhook_url = _get_webhook_url()
    body = {
        "action": action,
        "payload": payload if payload is not None else {},
        "user_id": user_id,
        "async_mode": async_mode,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    body_bytes = json.dumps(
        body,
        ensure_ascii=False,
        separators=(",", ":"),
        default=str,
    ).encode("utf-8")

    headers = {
        "Content-Type": "application/json",
        "X-N8N-Signature": sign_n8n_payload(body_bytes),
    }
    return webhook_url, body_bytes, headers


def _persist_finops_telemetry(
    finops: Dict[str, Any],
    db: Optional[Session] = None,
    task_id: Optional[int] = None,
    user_id: Optional[int] = None,
    feature: Optional[str] = None,
) -> None:
    """
    Lưu thông số FinOps telemetry (`input_tokens`, `output_tokens`, `estimated_cost_usd`, `model`)
    vào bảng `llm_request_logs`. Hỗ trợ `task_id=None` cùng `user_id` & `feature` (fallback an toàn
    nếu schema migration chưa chạy). Không bao giờ gán nhầm sang Task khác.
    """
    if not isinstance(finops, dict):
        return

    has_metrics = any(
        key in finops
        for key in (
            "input_tokens",
            "output_tokens",
            "cache_creation_input_tokens",
            "cache_read_input_tokens",
            "estimated_cost_usd",
            "model",
        )
    )
    if not has_metrics:
        return

    session = SessionLocal()
    try:
        default_model = getattr(settings, "ANTHROPIC_FAST_MODEL", "claude-3-5-haiku-latest")
        model_name = str(finops.get("model") or default_model)[:100]
        provider_name = str(finops.get("provider") or "Anthropic (n8n)")[:50]
        input_tokens = max(0, int(finops.get("input_tokens") or 0))
        output_tokens = max(0, int(finops.get("output_tokens") or 0))
        cache_create = max(0, int(finops.get("cache_creation_input_tokens") or 0))
        cache_read = max(0, int(finops.get("cache_read_input_tokens") or 0))

        if finops.get("estimated_cost_usd") is not None and cache_create == 0 and cache_read == 0:
            estimated_cost = float(finops.get("estimated_cost_usd") or 0.0)
        else:
            from app.services.llm_service import calculate_anthropic_cost
            estimated_cost = calculate_anthropic_cost(
                model_name,
                input_tokens,
                output_tokens,
                cache_creation_input_tokens=cache_create,
                cache_read_input_tokens=cache_read,
            )

        log_kwargs: Dict[str, Any] = {
            "task_id": task_id,
            "provider": provider_name,
            "model": model_name,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "estimated_cost": estimated_cost,
            "status": str(finops.get("status") or "SUCCESS")[:50],
        }
        if hasattr(LLMRequestLog, "user_id") and user_id is not None:
            log_kwargs["user_id"] = user_id
        if hasattr(LLMRequestLog, "feature") and feature is not None:
            log_kwargs["feature"] = str(feature)[:100]
        if hasattr(LLMRequestLog, "cache_creation_input_tokens"):
            log_kwargs["cache_creation_input_tokens"] = cache_create
        if hasattr(LLMRequestLog, "cache_read_input_tokens"):
            log_kwargs["cache_read_input_tokens"] = cache_read

        log_entry = LLMRequestLog(**log_kwargs)
        session.add(log_entry)
        session.commit()
    except Exception as db_err:
        logger.warning(f"[n8n_ai_bridge] Khong the luu FinOps telemetry vao MySQL: {db_err}")
        try:
            session.rollback()
        except Exception:
            pass
    finally:
        try:
            session.close()
        except Exception:
            pass


def _process_n8n_response(
    action: str,
    response: httpx.Response,
    db: Optional[Session],
    task_id: Optional[int],
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Xử lý HTTP response từ n8n, lưu FinOps telemetry và trả về schema chuẩn."""
    if response.status_code < 200 or response.status_code >= 300:
        err_msg = f"n8n returned HTTP {response.status_code}: {response.text[:300]}"
        logger.warning(f"[n8n_ai_bridge] {err_msg}")
        return {
            "success": False,
            "fallback_needed": True,
            "error": err_msg,
            "data": None,
            "action": action,
            "finops_telemetry": None,
        }

    try:
        resp_json = response.json()
    except Exception as parse_err:
        err_msg = f"Invalid JSON from n8n ({action}): {parse_err}"
        logger.warning(f"[n8n_ai_bridge] {err_msg}")
        return {
            "success": False,
            "fallback_needed": True,
            "error": err_msg,
            "data": None,
            "action": action,
            "finops_telemetry": None,
        }

    if not isinstance(resp_json, dict):
        return {
            "success": True,
            "fallback_needed": False,
            "action": action,
            "data": resp_json,
            "finops_telemetry": None,
            "error": None,
        }

    if resp_json.get("success") is False:
        err_msg = str(resp_json.get("error") or "n8n workflow reported failure")
        logger.warning(f"[n8n_ai_bridge] Workflow '{action}' bao loi: {err_msg}")
        return {
            "success": False,
            "fallback_needed": True,
            "error": err_msg,
            "data": resp_json.get("data"),
            "action": resp_json.get("action") or action,
            "finops_telemetry": resp_json.get("finops_telemetry"),
        }

    finops = resp_json.get("finops_telemetry")
    if isinstance(finops, dict):
        _persist_finops_telemetry(
            finops=finops,
            db=db,
            task_id=task_id,
            user_id=user_id,
            feature=f"n8n:{action}",
        )

    return {
        "success": True,
        "fallback_needed": False,
        "action": resp_json.get("action") or action,
        "data": resp_json.get("data", resp_json),
        "finops_telemetry": finops,
        "error": None,
    }


def _build_offline_fallback(action: str, exc: Exception) -> Dict[str, Any]:
    """Tạo kết quả fallback an toàn khi n8n offline hoặc timeout."""
    logger.info(
        f"[n8n_ai_bridge] n8n khong kha dung cho action '{action}' ({exc}). "
        "Chuyen tin hieu fallback_needed=True ve caller."
    )
    return {
        "success": False,
        "fallback_needed": True,
        "error": str(exc),
        "data": None,
        "action": action,
        "finops_telemetry": None,
    }


def trigger_n8n_claude(
    action: str,
    payload: Dict[str, Any],
    user_id: Optional[int] = None,
    async_mode: bool = False,
    db: Optional[Session] = None,
    task_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Gửi yêu cầu AI đã ký HMAC-SHA256 tới n8n Claude Master Hub (đồng bộ).

    Args:
        action: Tên hành động định tuyến trong n8n (`lesson_factory`, `smart_crawler`,
                `thesis_research`, `code_review`, `proctor_vision`).
        payload: Dữ liệu đầu vào cho action tương ứng.
        user_id: ID người dùng thực hiện (tùy chọn).
        async_mode: Cờ chế độ bất đồng bộ cho webhook n8n.
        db: SQLAlchemy Session hiện tại để ghi `LLMRequestLog` (tùy chọn).
        task_id: ID task liên kết khi ghi `LLMRequestLog` (tùy chọn).

    Returns:
        Dict có cấu trúc thống nhất:
        - Thành công: `{"success": True, "fallback_needed": False, "action": ..., "data": ..., "finops_telemetry": {...}, "error": None}`
        - Lỗi / offline: `{"success": False, "fallback_needed": True, "error": str(e), "data": None, "action": ..., "finops_telemetry": None}`
    """
    # 100% Native Backend Processing: Bỏ qua hoàn toàn n8n, gọi AI trực tiếp trong backend với độ trễ 0ms
    if not getattr(settings, "USE_N8N", False) or str(os.environ.get("PREFER_DIRECT_LLM", "1")).lower() in ("1", "true", "yes"):
        return _build_offline_fallback(action=action, exc=RuntimeError("n8n disabled; processed 100% natively via backend LLMService"))

    webhook_url, body_bytes, headers = _build_signed_request(
        action=action,
        payload=payload,
        user_id=user_id,
        async_mode=async_mode,
    )

    # Fast offline check: if local n8n port 5888 is closed, skip immediately to LLM fallback
    try:
        import socket
        from urllib.parse import urlparse
        p = urlparse(webhook_url)
        if p.hostname in ("localhost", "127.0.0.1"):
            with socket.create_connection((p.hostname, p.port or 5888), timeout=0.2):
                pass
    except Exception as off_exc:
        return _build_offline_fallback(action=action, exc=off_exc)

    timeout = httpx.Timeout(N8N_READ_TIMEOUT_SECONDS, connect=N8N_CONNECT_TIMEOUT_SECONDS)

    try:
        with httpx.Client(timeout=timeout) as client:
            response = client.post(webhook_url, content=body_bytes, headers=headers)
        return _process_n8n_response(
            action=action, response=response, db=db, task_id=task_id, user_id=user_id
        )
    except Exception as exc:
        return _build_offline_fallback(action=action, exc=exc)


async def atrigger_n8n_claude(
    action: str,
    payload: Dict[str, Any],
    user_id: Optional[int] = None,
    async_mode: bool = False,
    db: Optional[Session] = None,
    task_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Phiên bản bất đồng bộ (async) của `trigger_n8n_claude` dành cho các FastAPI async routes.
    """
    # 100% Native Backend Processing: Bỏ qua hoàn toàn n8n, gọi AI trực tiếp trong backend với độ trễ 0ms
    if not getattr(settings, "USE_N8N", False) or str(os.environ.get("PREFER_DIRECT_LLM", "1")).lower() in ("1", "true", "yes"):
        return _build_offline_fallback(action=action, exc=RuntimeError("n8n disabled; processed 100% natively via backend LLMService"))

    webhook_url, body_bytes, headers = _build_signed_request(
        action=action,
        payload=payload,
        user_id=user_id,
        async_mode=async_mode,
    )

    # Fast offline check: if local n8n port 5888 is closed, skip immediately to LLM fallback
    try:
        from urllib.parse import urlparse
        p = urlparse(webhook_url)
        if p.hostname in ("localhost", "127.0.0.1"):
            fut = asyncio.open_connection(p.hostname, p.port or 5888)
            reader, writer = await asyncio.wait_for(fut, timeout=0.2)
            writer.close()
            await writer.wait_closed()
    except Exception as off_exc:
        return _build_offline_fallback(action=action, exc=off_exc)

    timeout = httpx.Timeout(N8N_READ_TIMEOUT_SECONDS, connect=N8N_CONNECT_TIMEOUT_SECONDS)

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(webhook_url, content=body_bytes, headers=headers)
        return _process_n8n_response(
            action=action, response=response, db=db, task_id=task_id, user_id=user_id
        )
    except Exception as exc:
        return _build_offline_fallback(action=action, exc=exc)
