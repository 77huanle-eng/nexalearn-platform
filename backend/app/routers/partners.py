"""
Partner Portal Router (Cổng Đối Tác Trường Học & Liên Kết Doanh Nghiệp):
Cho phép Trường Đại học, Cao đẳng, Học viện và Đơn vị đào tạo đăng ký khóa học / chương trình
nhằm mục đích liên kết đối tác doanh nghiệp, xét duyệt và công bố lên hệ thống NexaLearn.
"""
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.platform_sync import PartnerCourseProposal
from app.models.user import User, UserRole
from app.services.email_service import EmailService

router = APIRouter(prefix="/api/v1/partners", tags=["University & Enterprise Partners"])

DEFAULT_PARTNER_BANNER = (
    "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=800&auto=format&fit=crop&q=80"
)


class PartnerProposalCreate(BaseModel):
    organization_type: str = Field(default="UNIVERSITY", max_length=32)
    institution_name: str = Field(..., min_length=2, max_length=255)
    institution_short: Optional[str] = Field(default=None, max_length=64)
    website_url: Optional[str] = Field(default=None, max_length=500)
    contact_name: str = Field(..., min_length=2, max_length=150)
    contact_role: Optional[str] = Field(default=None, max_length=150)
    contact_email: EmailStr
    contact_phone: Optional[str] = Field(default=None, max_length=50)
    partnership_goal: str = Field(..., min_length=3, max_length=255)
    course_title: str = Field(..., min_length=3, max_length=255)
    program_level: str = Field(default="CERTIFICATE", max_length=64)
    category: str = Field(..., min_length=2, max_length=120)
    duration_display: Optional[str] = Field(default="12 Tuần", max_length=100)
    tuition_display: Optional[str] = Field(default="Tài trợ / Thỏa thuận doanh nghiệp", max_length=150)
    expected_students: int = Field(default=100, ge=1, le=100000)
    enterprise_partners: Optional[str] = Field(default=None, max_length=500)
    syllabus_summary: str = Field(..., min_length=10, max_length=5000)
    banner_url: Optional[str] = Field(default=None, max_length=500)


class PartnerProposalReview(BaseModel):
    status: str = Field(..., pattern="^(APPROVED|REJECTED|PENDING)$")
    admin_note: Optional[str] = Field(default=None, max_length=2000)


def _iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat()
    return dt.isoformat()


def _serialize_proposal(row: PartnerCourseProposal) -> Dict[str, Any]:
    return {
        "id": row.id,
        "user_id": row.user_id,
        "organization_type": row.organization_type,
        "institution_name": row.institution_name,
        "institution_short": row.institution_short or row.institution_name[:12],
        "website_url": row.website_url,
        "contact_name": row.contact_name,
        "contact_role": row.contact_role,
        "contact_email": row.contact_email,
        "contact_phone": row.contact_phone,
        "partnership_goal": row.partnership_goal,
        "course_title": row.course_title,
        "program_level": row.program_level,
        "category": row.category,
        "duration_display": row.duration_display or "Linh hoạt",
        "tuition_display": row.tuition_display or "Liên hệ đối tác",
        "expected_students": int(row.expected_students or 0),
        "enterprise_partners": row.enterprise_partners,
        "syllabus_summary": row.syllabus_summary,
        "banner_url": row.banner_url or DEFAULT_PARTNER_BANNER,
        "status": row.status,
        "admin_note": row.admin_note,
        "created_at": _iso(row.created_at),
        "updated_at": _iso(row.updated_at),
    }


def _is_admin(user: Optional[User]) -> bool:
    if not user:
        return False
    role_val = getattr(user, "role", None)
    return role_val == UserRole.ADMIN or str(role_val).upper() == "ADMIN"


@router.get("/proposals")
def list_partner_proposals(
    scope: str = Query(default="approved", description="approved | mine | all"),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=100, ge=1, le=200),
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Danh sách hồ sơ đăng ký khóa học liên kết trường học & doanh nghiệp:
    - `approved` (công khai): các chương trình đã được duyệt & công bố.
    - `mine` (đã đăng nhập): hồ sơ của tài khoản hiện tại.
    - `all` (Admin): toàn bộ hồ sơ từ các trường & doanh nghiệp.
    """
    norm_scope = (scope or "approved").strip().lower()
    query = db.query(PartnerCourseProposal)

    if norm_scope == "all":
        if not _is_admin(current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Chỉ Quản trị viên mới có quyền xem toàn bộ hồ sơ đối tác.",
            )
    elif norm_scope == "mine":
        if current_user is None:
            return {"items": [], "total": 0}
        query = query.filter(
            or_(
                PartnerCourseProposal.user_id == current_user.id,
                func.lower(PartnerCourseProposal.contact_email) == current_user.email.lower(),
            )
        )
    else:
        query = query.filter(PartnerCourseProposal.status == "APPROVED")

    if status_filter and norm_scope != "approved":
        query = query.filter(PartnerCourseProposal.status == status_filter.strip().upper())

    rows = (
        query.order_by(PartnerCourseProposal.created_at.desc(), PartnerCourseProposal.id.desc())
        .limit(limit)
        .all()
    )
    items = [_serialize_proposal(r) for r in rows]
    return {"items": items, "total": len(items)}


@router.post("/proposals", status_code=status.HTTP_201_CREATED)
def create_partner_proposal(
    req: PartnerProposalCreate,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Trường học / Học viện / Doanh nghiệp gửi hồ sơ đăng ký khóa học liên kết đối tác doanh nghiệp.
    """
    org_type = (req.organization_type or "UNIVERSITY").strip().upper()
    if org_type not in ("UNIVERSITY", "ENTERPRISE", "TRAINING_CENTER"):
        org_type = "UNIVERSITY"

    level = (req.program_level or "CERTIFICATE").strip().upper()
    if level not in ("CERTIFICATE", "BACHELOR", "MASTER", "CORPORATE_TRAINING"):
        level = "CERTIFICATE"

    inst_name = req.institution_name.strip()
    inst_short = (req.institution_short or "").strip() or "".join(
        w[0].upper() for w in inst_name.split()[:5] if w
    )[:16]

    proposal = PartnerCourseProposal(
        user_id=current_user.id if current_user else None,
        organization_type=org_type,
        institution_name=inst_name,
        institution_short=inst_short,
        website_url=(req.website_url or "").strip() or None,
        contact_name=req.contact_name.strip(),
        contact_role=(req.contact_role or "").strip() or None,
        contact_email=str(req.contact_email).strip().lower(),
        contact_phone=(req.contact_phone or "").strip() or None,
        partnership_goal=req.partnership_goal.strip(),
        course_title=req.course_title.strip(),
        program_level=level,
        category=req.category.strip(),
        duration_display=(req.duration_display or "Linh hoạt").strip(),
        tuition_display=(req.tuition_display or "Liên hệ đối tác").strip(),
        expected_students=int(req.expected_students or 100),
        enterprise_partners=(req.enterprise_partners or "").strip() or None,
        syllabus_summary=req.syllabus_summary.strip(),
        banner_url=(req.banner_url or "").strip() or DEFAULT_PARTNER_BANNER,
        status="PENDING",
    )
    db.add(proposal)
    db.commit()
    db.refresh(proposal)

    payload = _serialize_proposal(proposal)

    if current_user is not None:
        record_and_push_notification(
            db=db,
            user_id=current_user.id,
            title="Đã tiếp nhận hồ sơ đăng ký khóa học liên kết",
            message=f"Hồ sơ '{proposal.course_title}' từ {proposal.institution_name} đang chờ Ban Quản trị NexaLearn xét duyệt.",
            notif_type="PARTNER",
            link="/partners",
            event_type="PARTNER_PROPOSAL_UPDATED",
            payload=payload,
        )

    event_hub.publish_admins_sync(
        "ADMIN_EVENT",
        {
            "kind": "PARTNER_PROPOSAL",
            "title": f"Đăng ký liên kết mới: {proposal.institution_name} - {proposal.course_title}",
            "proposal": payload,
        },
    )

    email_html = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 620px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
        <h2 style="color: #FF6A00; margin: 0 0 8px 0;">NexaLearn Partner Hub</h2>
        <p style="color: #475569; font-size: 13px; margin: 0 0 18px 0;">Cổng Liên Kết Trường Học &amp; Đối Tác Doanh Nghiệp</p>
        <p style="color: #0f172a; font-size: 14px;">Kính gửi <strong>{proposal.contact_name}</strong> ({proposal.institution_name}),</p>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            NexaLearn đã tiếp nhận hồ sơ đăng ký khóa học liên kết đối tác doanh nghiệp của Quý đơn vị:
        </p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 16px 0;">
            <p style="margin: 0 0 6px 0; font-size: 14px;"><strong>Khóa học / Chương trình:</strong> {proposal.course_title}</p>
            <p style="margin: 0 0 6px 0; font-size: 13px; color: #475569;"><strong>Chuyên ngành:</strong> {proposal.category} • <strong>Thời lượng:</strong> {proposal.duration_display}</p>
            <p style="margin: 0 0 6px 0; font-size: 13px; color: #475569;"><strong>Mục tiêu liên kết:</strong> {proposal.partnership_goal}</p>
            {f'<p style="margin: 0; font-size: 13px; color: #475569;"><strong>Doanh nghiệp đồng hành dự kiến:</strong> {proposal.enterprise_partners}</p>' if proposal.enterprise_partners else ''}
        </div>
        <p style="color: #475569; font-size: 13px; line-height: 1.6;">
            Ban Hợp tác Học thuật &amp; Doanh nghiệp NexaLearn sẽ thẩm định đề cương và phản hồi trong vòng 24–48 giờ làm việc.
        </p>
    </div>
    """
    EmailService.send_system_email(
        recipient=proposal.contact_email,
        subject=f"[NexaLearn Partner] Tiếp nhận đăng ký khóa học liên kết: {proposal.course_title}",
        html_content=email_html,
        text_content=(
            f"Kinh gui {proposal.contact_name} ({proposal.institution_name}), "
            f"NexaLearn da tiep nhan ho so dang ky khoa hoc lien ket '{proposal.course_title}'."
        ),
    )

    return {"ok": True, "proposal": payload}


@router.patch("/proposals/{proposal_id}/review")
def review_partner_proposal(
    proposal_id: int,
    req: PartnerProposalReview,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Quản trị viên phê duyệt hoặc từ chối hồ sơ đăng ký khóa học liên kết từ Nhà trường."""
    if not _is_admin(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ Quản trị viên (ADMIN) mới có quyền phê duyệt hồ sơ đối tác.",
        )

    proposal = db.query(PartnerCourseProposal).filter(PartnerCourseProposal.id == proposal_id).first()
    if not proposal:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ đăng ký liên kết.")

    proposal.status = req.status.strip().upper()
    proposal.admin_note = (req.admin_note or "").strip() or None
    proposal.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(proposal)

    payload = _serialize_proposal(proposal)

    if proposal.user_id:
        status_label = "đã được PHÊ DUYỆT & CÔNG BỐ" if proposal.status == "APPROVED" else (
            "bị từ chối" if proposal.status == "REJECTED" else "đang chờ duyệt lại"
        )
        record_and_push_notification(
            db=db,
            user_id=proposal.user_id,
            title=f"Hồ sơ liên kết {status_label}",
            message=f"Chương trình '{proposal.course_title}' ({proposal.institution_name}) {status_label}.",
            notif_type="PARTNER",
            link="/partners",
            event_type="PARTNER_PROPOSAL_UPDATED",
            payload=payload,
        )

    event_hub.publish_admins_sync("PARTNER_PROPOSAL_UPDATED", payload)
    event_hub.publish_topic_sync("catalog", "PARTNER_PROPOSAL_UPDATED", payload)

    if proposal.status in ("APPROVED", "REJECTED"):
        verb = "đã được phê duyệt và công bố trên Cổng Đối tác NexaLearn" if proposal.status == "APPROVED" else "chưa được phê duyệt ở đợt thẩm định này"
        note_html = f'<p style="margin-top: 10px; font-size: 13px; color: #334155;"><strong>Ghi chú từ Ban Quản trị:</strong> {proposal.admin_note}</p>' if proposal.admin_note else ""
        EmailService.send_system_email(
            recipient=proposal.contact_email,
            subject=f"[NexaLearn Partner] Kết quả xét duyệt: {proposal.course_title}",
            html_content=(
                f"<p>Kính gửi <strong>{proposal.contact_name}</strong> ({proposal.institution_name}),</p>"
                f"<p>Hồ sơ khóa học liên kết <strong>{proposal.course_title}</strong> {verb}.</p>"
                f"{note_html}"
            ),
            text_content=f"Ho so '{proposal.course_title}' ({proposal.institution_name}) {verb}.",
        )

    return {"ok": True, "proposal": payload}
