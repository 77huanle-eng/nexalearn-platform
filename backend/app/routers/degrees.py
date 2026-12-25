"""
Degrees & Webinars Router:
Persists degree program admissions inquiries and live webinar registrations,
creates user notifications, and broadcasts live admin events.
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.platform_sync import DegreeInquiry, WebinarRegistration
from app.models.user import User, UserRole
from app.services.email_service import EmailService

router = APIRouter(prefix="/api/v1/degrees", tags=["Degrees & Webinars"])


DEFAULT_WEBINARS: List[Dict[str, Any]] = [
    {
        "id": "webinar-1",
        "type": "live",
        "scheduled_at": "2026-11-12T12:30:00Z",
        "tag": "TRỰC TIẾP (LIVE WEBINAR)",
        "date": "19:30 - Thứ Tư, 12 Tháng 11, 2026",
        "title": "Quy trình Tuyển sinh & Cơ hội Học bổng iMBA University of Illinois",
        "speaker": "Prof. Gary Hecht & Ban Tuyển sinh Illinois Gies",
        "university": "University of Illinois Urbana-Champaign",
        "capacity": 100,
    },
    {
        "id": "webinar-2",
        "type": "live",
        "scheduled_at": "2026-11-15T13:00:00Z",
        "tag": "TRỰC TIẾP (LIVE WEBINAR)",
        "date": "20:00 - Thứ Bảy, 15 Tháng 11, 2026",
        "title": "Nhận học theo năng lực: Học Thạc sĩ Khoa học Dữ liệu không cần GRE/GMAT",
        "speaker": "Dr. Jane Thorne, Trưởng khoa Trực tuyến CU Boulder",
        "university": "University of Colorado Boulder",
        "capacity": 80,
    },
    {
        "id": "webinar-3",
        "type": "recorded",
        "scheduled_at": None,
        "tag": "VIDEO THÔNG TIN ĐÃ GHI HÌNH",
        "date": "Thời lượng: 45 Phút • Xem theo nhu cầu",
        "title": "Trải nghiệm học Cử nhân Khoa học Máy tính University of London",
        "speaker": "Alumni Panel & Giảng viên Goldsmiths",
        "university": "University of London",
        "capacity": 500,
    },
]

_WEBINAR_BY_ID = {w["id"]: w for w in DEFAULT_WEBINARS}


class DegreeInquiryCreate(BaseModel):
    program_id: str = Field(..., min_length=1, max_length=100)
    program_title: Optional[str] = Field(default=None, max_length=255)
    university: Optional[str] = Field(default=None, max_length=255)
    full_name: Optional[str] = Field(default=None, max_length=150)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=50)
    education_level: Optional[str] = Field(default=None, max_length=100)
    notes: Optional[str] = None


class WebinarRegisterRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=150)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=50)
    webinar_title: Optional[str] = Field(default=None, max_length=255)


def _iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat()
    return dt.isoformat()


def _serialize_inquiry(row: DegreeInquiry) -> Dict[str, Any]:
    return {
        "id": row.id,
        "user_id": row.user_id,
        "program_id": row.program_id,
        "program_title": row.program_title,
        "university": row.university,
        "full_name": row.full_name,
        "email": row.email,
        "phone": row.phone,
        "education_level": row.education_level,
        "notes": row.notes,
        "status": row.status,
        "created_at": _iso(row.created_at),
    }


def _serialize_registration(row: WebinarRegistration) -> Dict[str, Any]:
    return {
        "id": row.id,
        "user_id": row.user_id,
        "webinar_id": row.webinar_id,
        "webinar_title": row.webinar_title,
        "full_name": row.full_name,
        "email": row.email,
        "phone": row.phone,
        "status": row.status,
        "created_at": _iso(row.created_at),
    }


@router.get("/inquiries")
def list_degree_inquiries(
    mine_only: bool = Query(default=False),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Danh sách hồ sơ tư vấn bằng cấp (Admin xem toàn bộ; học viên xem của chính mình)."""
    query = db.query(DegreeInquiry)
    role_val = getattr(current_user, "role", None)
    is_admin = role_val == UserRole.ADMIN or str(role_val).upper() == "ADMIN"
    if not is_admin or mine_only:
        query = query.filter(
            or_(
                DegreeInquiry.user_id == current_user.id,
                func.lower(DegreeInquiry.email) == current_user.email.lower(),
            )
        )
    if status_filter:
        query = query.filter(DegreeInquiry.status == status_filter.strip().upper())

    rows = query.order_by(DegreeInquiry.created_at.desc(), DegreeInquiry.id.desc()).limit(limit).all()
    items = [_serialize_inquiry(r) for r in rows]
    return {"items": items, "total": len(items)}


@router.post("/inquiries", status_code=status.HTTP_201_CREATED)
def create_degree_inquiry(
    req: DegreeInquiryCreate,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Gửi yêu cầu tư vấn tuyển sinh chương trình cấp bằng quốc tế."""
    resolved_name = (req.full_name or (current_user.full_name if current_user else "") or "").strip()
    resolved_email = (str(req.email) if req.email else (current_user.email if current_user else "")).strip().lower()

    if not resolved_name or not resolved_email:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Họ tên và email là bắt buộc khi gửi hồ sơ tư vấn.",
        )

    program_title = (req.program_title or req.program_id).strip()
    inquiry = DegreeInquiry(
        user_id=current_user.id if current_user else None,
        program_id=req.program_id.strip(),
        program_title=program_title,
        university=req.university.strip() if req.university else None,
        full_name=resolved_name,
        email=resolved_email,
        phone=req.phone.strip() if req.phone else None,
        education_level=req.education_level.strip() if req.education_level else None,
        notes=req.notes.strip() if req.notes else None,
        status="SUBMITTED",
    )
    db.add(inquiry)
    db.commit()
    db.refresh(inquiry)

    payload = _serialize_inquiry(inquiry)

    if current_user is not None:
        record_and_push_notification(
            db=db,
            user_id=current_user.id,
            title="Đã tiếp nhận hồ sơ tư vấn bằng cấp",
            message=f"Yêu cầu tư vấn chương trình {program_title} của bạn đã được ghi nhận.",
            notif_type="DEGREE",
            link="/degrees",
            event_type="DEGREE_INQUIRY_CREATED",
            payload=payload,
        )

    event_hub.publish_admins_sync(
        "ADMIN_EVENT",
        {
            "kind": "DEGREE_INQUIRY",
            "title": f"Hồ sơ tư vấn mới: {program_title}",
            "inquiry": payload,
        },
    )

    # Gửi email xác nhận tiếp nhận hồ sơ & tài liệu giới thiệu chương trình cho học viên
    email_html = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 24px;">
            <h1 style="color: #FF6A00; margin: 0; font-size: 24px; font-weight: 800;">NexaLearn AI Platform</h1>
            <p style="color: #64748b; font-size: 13px; margin-top: 4px;">Chương Trình Đào Tạo Đại Học & Sau Đại Học Được Công Nhận Quốc Tế</p>
        </div>
        <div style="background: #f8fafc; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
            <h2 style="color: #0f172a; font-size: 16px; margin: 0 0 12px 0;">Xin chào {resolved_name},</h2>
            <p style="color: #334155; font-size: 14px; line-height: 1.6; margin: 0 0 12px 0;">
                Cảm ơn bạn đã quan tâm đến chương trình đào tạo tại <strong>NexaLearn</strong>. Hồ sơ yêu cầu tư vấn & nhận tài liệu của bạn đã được ghi nhận thành công.
            </p>
            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-top: 12px;">
                <p style="margin: 0 0 6px 0; font-size: 13px; color: #64748b;">Chương trình đăng ký nhận thông tin:</p>
                <p style="margin: 0; font-size: 15px; font-weight: 700; color: #0056D2;">{inquiry.program_title or 'Chương Trình Cử Nhân / Thạc Sĩ Quốc Tế'}</p>
                {f'<p style="margin: 4px 0 0 0; font-size: 13px; color: #475569;">Trường Đại học đối tác: <strong>{inquiry.university}</strong></p>' if inquiry.university else ''}
            </div>
        </div>
        <div style="margin-bottom: 24px;">
            <h3 style="color: #0f172a; font-size: 14px; margin: 0 0 8px 0;">Thông Tin Chương Trình (Mô phỏng đồ án):</h3>
            <ul style="color: #475569; font-size: 13px; line-height: 1.8; margin: 0; padding-left: 20px;">
                <li>Nội dung chương trình đại học quốc tế được trình bày nhằm minh họa cho hệ thống đồ án NexaLearn.</li>
                <li>Học trực tuyến linh hoạt theo lộ trình từng học phần.</li>
                <li>Chứng chỉ hoàn thành trên NexaLearn đi kèm mã tra cứu và liên kết xác thực trực tuyến.</li>
                <li>Hỗ trợ học tập cùng Trợ lý AI và các công cụ thực hành trên hệ thống.</li>
            </ul>
        </div>
        <p style="color: #475569; font-size: 13px; line-height: 1.6;">
            Cố vấn tuyển sinh của NexaLearn sẽ liên hệ trực tiếp với bạn qua email <strong>{resolved_email}</strong> {f'hoặc số điện thoại <strong>{inquiry.phone}</strong>' if inquiry.phone else ''} để hướng dẫn chi tiết quy chế nhập học và chính sách học bổng.
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="text-align: center; color: #94a3b8; font-size: 12px; margin: 0;">
            © 2026 NexaLearn AI Platform • Đào tạo trực tuyến chuẩn quốc tế
        </p>
    </div>
    """
    EmailService.send_system_email(
        recipient=resolved_email,
        subject=f"[NexaLearn] Tài Liệu & Thông Tin Chương Trình: {inquiry.program_title or 'Bằng Cấp Quốc Tế'}",
        html_content=email_html,
        text_content=f"Xin chào {resolved_name}, NexaLearn đã tiếp nhận yêu cầu nhận thông tin chương trình {inquiry.program_title}. Cố vấn tuyển sinh sẽ liên hệ bạn sớm nhất.",
    )

    return {"ok": True, "inquiry": payload}


@router.get("/webinars")
def list_webinars(
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Lấy danh sách webinar tuyển sinh kèm số lượt đăng ký thực tế từ MySQL."""
    counts_rows = (
        db.query(WebinarRegistration.webinar_id, func.count(WebinarRegistration.id))
        .group_by(WebinarRegistration.webinar_id)
        .all()
    )
    counts_map = {wid: int(cnt) for wid, cnt in counts_rows}

    user_registered_ids = set()
    if current_user is not None:
        reg_rows = (
            db.query(WebinarRegistration.webinar_id)
            .filter(
                or_(
                    WebinarRegistration.user_id == current_user.id,
                    func.lower(WebinarRegistration.email) == current_user.email.lower(),
                )
            )
            .all()
        )
        user_registered_ids = {r[0] for r in reg_rows}

    now = datetime.now(timezone.utc)
    items = []
    for w in DEFAULT_WEBINARS:
        wid = w["id"]
        reg_count = counts_map.get(wid, 0)
        cap = w.get("capacity", 100)
        seats_remaining = max(0, cap - reg_count)
        sched_raw = w.get("scheduled_at")
        is_past = False
        if sched_raw:
            try:
                sched_dt = datetime.fromisoformat(str(sched_raw).replace("Z", "+00:00"))
                if sched_dt.tzinfo is None:
                    sched_dt = sched_dt.replace(tzinfo=timezone.utc)
                is_past = sched_dt < now
            except ValueError:
                is_past = False
        event_status = "recorded" if w["type"] == "recorded" else ("past" if is_past else "upcoming")
        resolved_type = "recorded" if is_past else w["type"]
        resolved_tag = (
            "ĐÃ DIỄN RA • XEM LẠI"
            if is_past
            else w["tag"]
        )
        items.append(
            {
                **w,
                "type": resolved_type,
                "tag": resolved_tag,
                "event_status": event_status,
                "registered_count": reg_count,
                "seats_remaining": 0 if is_past else seats_remaining,
                "seatsLeft": f"Còn {seats_remaining} chỗ" if (resolved_type == "live" and not is_past) else None,
                "is_registered": wid in user_registered_ids,
            }
        )

    return {"items": items, "total": len(items)}


@router.post("/webinars/{webinar_id}/register", status_code=status.HTTP_201_CREATED)
def register_webinar(
    webinar_id: str,
    req: Optional[WebinarRegisterRequest] = Body(default=None),
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Đăng ký tham gia webinar tuyển sinh và đồng bộ thông báo + Admin realtime."""
    body = req or WebinarRegisterRequest()
    resolved_name = (body.full_name or (current_user.full_name if current_user else "") or "").strip()
    resolved_email = (str(body.email) if body.email else (current_user.email if current_user else "")).strip().lower()

    if not resolved_name or not resolved_email:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Vui lòng cung cấp họ tên và email (hoặc đăng nhập) để đăng ký webinar.",
        )

    webinar_meta = _WEBINAR_BY_ID.get(webinar_id)
    webinar_title = (
        body.webinar_title
        or (webinar_meta["title"] if webinar_meta else None)
        or f"Webinar {webinar_id}"
    )

    existing = (
        db.query(WebinarRegistration)
        .filter(
            WebinarRegistration.webinar_id == webinar_id,
            func.lower(WebinarRegistration.email) == resolved_email,
        )
        .first()
    )
    if existing is not None:
        return {
            "ok": True,
            "already_registered": True,
            "registration": _serialize_registration(existing),
        }

    reg = WebinarRegistration(
        user_id=current_user.id if current_user else None,
        webinar_id=webinar_id,
        webinar_title=webinar_title,
        full_name=resolved_name,
        email=resolved_email,
        phone=body.phone.strip() if body.phone else None,
        status="REGISTERED",
    )
    db.add(reg)
    db.commit()
    db.refresh(reg)

    payload = _serialize_registration(reg)

    if current_user is not None:
        record_and_push_notification(
            db=db,
            user_id=current_user.id,
            title="Đăng ký Webinar thành công",
            message=f"Bạn đã giữ chỗ thành công cho sự kiện: {webinar_title}.",
            notif_type="WEBINAR",
            link="/degrees",
            event_type="WEBINAR_REGISTERED",
            payload=payload,
        )

    event_hub.publish_topic_sync(
        "catalog",
        "WEBINAR_REGISTERED",
        {
            "webinar_id": webinar_id,
            "webinar_title": webinar_title,
        },
    )

    event_hub.publish_admins_sync(
        "ADMIN_EVENT",
        {
            "kind": "WEBINAR_REGISTRATION",
            "title": f"Đăng ký Webinar mới: {webinar_title}",
            "registration": payload,
        },
    )

    return {
        "ok": True,
        "already_registered": False,
        "registration": payload,
    }
