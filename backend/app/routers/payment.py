r"""
NexaLearn AI Platform - SePay VietQR Automatic Payment Router
Handles:
1. Authenticated order creation (NXLxxxxxx / NAPxxxxxx) bound to current_user.id.
2. VietQR dynamic URL generation.
3. SePay webhook callback with Apikey verification, row locking, idempotency, exact order_code & amount checks.
4. Real-time status polling with full order_code matching & automatic wallet credit / course enrollment.
5. Authenticated order history.
"""
import hmac
import json
import logging
import re
import secrets
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple, Union

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.plans import (
    MEMBERSHIP_PLANS,
    PLAN_ID_PREFIX,
    is_user_vip_active,
    parse_plan_token,
    resolve_combo_courses,
    serialize_plan_for_client,
)
from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import get_current_user, require_admin
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.course import Course, Enrollment
from app.models.payment import Order, OrderStatus
from app.models.platform_sync import LearningActivityEvent, WalletTransaction
from app.models.user import User, UserRole
from app.services.course_service import CourseService

logger = logging.getLogger("payment")

router = APIRouter(prefix="/api/v1/payment", tags=["Payment & SePay VietQR"])

BANK_CODE_MAP = {
    "SHINHAN": "ShinhanBank",
    "SHINHANBANK": "ShinhanBank",
    "SHBVN": "ShinhanBank",
    "VCB": "VCB",
    "VIETCOMBANK": "VCB",
    "MB": "MB",
    "MBBANK": "MB",
    "TCB": "TCB",
    "TECHCOMBANK": "TCB",
    "ACB": "ACB",
    "BIDV": "BIDV",
    "VPB": "VPB",
    "VPBANK": "VPB",
    "TPB": "TPB",
    "TPBANK": "TPB",
    "ICB": "ICB",
    "VIETINBANK": "ICB",
}

ORDER_CODE_PATTERN = re.compile(r"((?:NXL|NAP)\d{6})", re.IGNORECASE)
SEPAY_QR_BASE_URL = "https://vietqr.app/img"


def generate_unique_order_code(prefix: str = "NXL") -> str:
    """Generate unique order code in format prefix + 6 digits."""
    return f"{prefix}{100000 + secrets.randbelow(900000)}"


def build_vietqr_url(bank: str, account_number: str, amount: int, order_code: str) -> str:
    """Construct dynamic VietQR image URL following SePay standard."""
    bank_code = BANK_CODE_MAP.get(str(bank).upper(), bank)
    return (
        f"{SEPAY_QR_BASE_URL}"
        f"?acc={account_number}"
        f"&bank={bank_code}"
        f"&amount={amount}"
        f"&des={order_code}"
        f"&template=qronly"
    )


def _extract_tx_amount(tx: Dict[str, Any]) -> int:
    for key in ("amount_in", "transferAmount", "amountIn", "amount"):
        raw = tx.get(key)
        if raw is not None:
            try:
                val = int(float(raw))
                if val > 0:
                    return val
            except (TypeError, ValueError):
                continue
    return 0


def check_sepay_api_for_transaction(order_code: str, expected_amount: int) -> Optional[Dict[str, Any]]:
    """
    Query SePay API to verify an incoming bank transfer matching the FULL order_code
    with transfer_type == 'in' and amount_in >= expected_amount.
    """
    api_key = (settings.SEPAY_API_KEY or "").strip()
    if not api_key:
        return None

    clean_code = re.sub(r"\s+", "", order_code.strip().upper())
    if not clean_code:
        return None

    base_api = (settings.SEPAY_SANDBOX_API_URL or "https://userapi-sandbox.sepay.vn/v2").rstrip("/")
    endpoints = [
        f"{base_api}/transactions?limit=25",
        "https://userapi-sandbox.sepay.vn/v2/transactions?limit=25",
        "https://userapi.sepay.vn/v2/transactions?limit=25",
    ]
    seen = set()
    for url in endpoints:
        if url in seen:
            continue
        seen.add(url)
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                    "User-Agent": "Mozilla/5.0 NexaLearn/9.0",
                },
            )
            with urllib.request.urlopen(req, timeout=3) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                transactions = data.get("data", []) or data.get("transactions", [])
                for t in transactions:
                    t_code = (t.get("code") or "").strip().upper()
                    t_content = (t.get("transaction_content") or t.get("content") or "").strip().upper()
                    clean_content = re.sub(r"\s+", "", t_content)
                    clean_tcode = re.sub(r"\s+", "", t_code)

                    if clean_code not in clean_content and clean_code not in clean_tcode:
                        continue

                    transfer_type = str(t.get("transfer_type") or t.get("transferType") or "").strip().lower()
                    amount_in = _extract_tx_amount(t)
                    if transfer_type == "in" and amount_in >= int(expected_amount):
                        logger.info(f"[SePay Check] Matched full order code {clean_code} (amount: {amount_in})")
                        return t
            break
        except Exception as e:
            logger.debug(f"[SePay Check] Error querying {url}: {e}")
            continue
    return None


def _is_wallet_topup(order: Order) -> bool:
    return bool(
        (order.course_id and "WALLET" in order.course_id.upper())
        or (order.course_title and "VÍ" in order.course_title.upper())
        or (order.order_code and order.order_code.upper().startswith("NAP"))
    )


def _split_item_tokens(raw_ids: Union[str, List[Union[int, str]], None]) -> Tuple[List[str], List[int]]:
    """Tách danh sách item thanh toán thành `(plan_ids, course_ids)` hợp lệ."""
    if raw_ids is None:
        return [], []
    tokens: List[str] = []
    if isinstance(raw_ids, list):
        for item in raw_ids:
            tokens.extend(p.strip() for p in str(item).split(",") if p.strip())
    else:
        tokens = [p.strip() for p in str(raw_ids).split(",") if p.strip()]

    plan_ids: List[str] = []
    seen_plans = set()
    course_ids: List[int] = []
    seen_courses = set()

    for tok in tokens:
        plan_id = parse_plan_token(tok)
        if plan_id:
            if plan_id not in seen_plans:
                seen_plans.add(plan_id)
                plan_ids.append(plan_id)
            continue
        if not tok.isdigit() or int(tok) <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Mã khóa học hoặc gói hội viên '{tok}' không hợp lệ.",
            )
        cid = int(tok)
        if cid not in seen_courses:
            seen_courses.add(cid)
            course_ids.append(cid)
    return plan_ids, course_ids


def _parse_course_ids(raw_ids: Union[str, List[Union[int, str]], None]) -> List[int]:
    _, cids = _split_item_tokens(raw_ids)
    return cids


def _build_admin_stats_payload(db: Session) -> Dict[str, Any]:
    total_revenue_vnd = int(
        db.query(func.coalesce(func.sum(Order.amount), 0))
        .filter(Order.status == OrderStatus.PAID)
        .scalar()
        or 0
    )
    paid_orders_count = (
        db.query(func.count(Order.id))
        .filter(Order.status == OrderStatus.PAID)
        .scalar()
        or 0
    )
    total_orders = db.query(func.count(Order.id)).scalar() or 0
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_enrollments = db.query(func.count(Enrollment.id)).scalar() or 0
    return {
        "total_revenue_vnd": total_revenue_vnd,
        "paid_orders_count": paid_orders_count,
        "total_orders": total_orders,
        "total_users": total_users,
        "total_enrollments": total_enrollments,
    }


def _fulfill_paid_order(order: Order, db: Session, paid_amount: int) -> None:
    """
    Thực thi nghiệp vụ sau khi đơn hàng chuyển từ PENDING -> PAID:
    - Nạp ví: cộng tiền vào `wallet_balance`, ghi WalletTransaction (`TOPUP`), AuditLog, notification & realtime events.
    - Mua khóa học: tự động ghi danh vào bảng `enrollments`, ghi WalletTransaction (`COURSE_PURCHASE`), AuditLog, notification & realtime events.
    """
    now_dt = datetime.utcnow()
    paid_at_iso = (order.paid_at or now_dt).replace(tzinfo=timezone.utc).isoformat()

    if _is_wallet_topup(order):
        user_rec = None
        if order.user_id:
            user_rec = db.query(User).filter(User.id == order.user_id).with_for_update().first()
        elif order.user_email:
            user_rec = db.query(User).filter(User.email == order.user_email).with_for_update().first()

        credit_amount = int(paid_amount or order.amount or 0)
        if user_rec is not None and credit_amount > 0:
            current_bal = user_rec.wallet_balance if user_rec.wallet_balance is not None else 0
            new_bal = current_bal + credit_amount
            user_rec.wallet_balance = new_bal
            ai_tokens_now = user_rec.ai_tokens if user_rec.ai_tokens is not None else 0

            db.add(
                WalletTransaction(
                    user_id=user_rec.id,
                    tx_type="TOPUP",
                    amount_vnd=credit_amount,
                    tokens_delta=0,
                    balance_after=new_bal,
                    tokens_after=ai_tokens_now,
                    reference_code=order.order_code,
                    description=f"Nạp tiền vào ví qua VietQR ({order.order_code})",
                    status="COMPLETED",
                    created_at=now_dt,
                )
            )
            db.add(
                AuditLog(
                    user_id=user_rec.id,
                    action="ORDER_TOPUP_FULFILLED",
                    details={
                        "order_code": order.order_code,
                        "amount_vnd": credit_amount,
                        "balance_after": new_bal,
                    },
                )
            )
            db.commit()
            db.refresh(user_rec)

            record_and_push_notification(
                db,
                user_id=user_rec.id,
                title="Nạp tiền vào ví thành công",
                message=f"Ví học viên đã được cộng +{credit_amount:,} ₫ từ đơn hàng {order.order_code}.",
                notif_type="WALLET",
                link="/profile",
                commit=True,
            )

            event_hub.publish_user_sync(
                user_rec.id,
                "WALLET_UPDATED",
                {
                    "user_id": user_rec.id,
                    "wallet_balance": new_bal,
                    "ai_tokens": ai_tokens_now,
                    "delta_vnd": credit_amount,
                    "tx_type": "TOPUP",
                    "reference_code": order.order_code,
                },
            )
            event_hub.publish_user_sync(
                user_rec.id,
                "ORDER_PAID",
                {
                    "order_code": order.order_code,
                    "amount": order.amount,
                    "paid_amount": credit_amount,
                    "status": "PAID",
                    "course_id": order.course_id,
                    "course_title": order.course_title,
                    "is_topup": True,
                    "paid_at": paid_at_iso,
                },
            )
            event_hub.publish_admins_sync(
                "ADMIN_ORDER_UPDATE",
                {
                    "order_code": order.order_code,
                    "user_id": user_rec.id,
                    "user_email": user_rec.email,
                    "course_id": order.course_id,
                    "course_title": order.course_title,
                    "amount": credit_amount,
                    "status": "PAID",
                    "payment_method": order.payment_method,
                    "tx_type": "TOPUP",
                    "paid_at": paid_at_iso,
                },
            )
            event_hub.publish_admins_sync("ADMIN_STATS_UPDATED", _build_admin_stats_payload(db))
            logger.info(f"[Wallet Credit] Credited {credit_amount} VND to user #{user_rec.id} ({user_rec.email})")
        else:
            logger.warning(f"[Wallet Credit] No owning user found for topup order {order.order_code}; skipped credit.")
        return

    if not order.user_id or not order.course_id:
        return

    plan_ids, cids = _split_item_tokens(order.course_id)
    user_rec = db.query(User).filter(User.id == order.user_id).with_for_update().first()
    enrolled_entries = []
    activated_plans: List[str] = []
    bonus_tokens_total = 0

    for pid in plan_ids:
        plan_cfg = MEMBERSHIP_PLANS.get(pid)
        if not plan_cfg or user_rec is None:
            continue
        activated_plans.append(pid)
        bonus_tokens_total += int(plan_cfg.get("bonus_tokens") or 0)
        if plan_cfg["kind"] == "SUBSCRIPTION":
            days = int(plan_cfg.get("duration_days") or 30)
            base_dt = (
                user_rec.vip_expires_at
                if (user_rec.vip_expires_at and user_rec.vip_expires_at > now_dt)
                else now_dt
            )
            user_rec.vip_plan = pid
            user_rec.vip_expires_at = base_dt + timedelta(days=days)
        elif plan_cfg["kind"] == "COMBO":
            for combo_course in resolve_combo_courses(pid, db):
                enr = CourseService.ensure_enrollment(db, order.user_id, combo_course.id, commit=False)
                enrolled_entries.append((combo_course, enr))
                db.add(
                    LearningActivityEvent(
                        user_id=order.user_id,
                        event_type="COURSE_ENROLL",
                        course_id=combo_course.id,
                        metadata_json={
                            "order_code": order.order_code,
                            "payment_method": order.payment_method,
                            "combo_plan": pid,
                        },
                        created_at=now_dt,
                    )
                )

    for cid in cids:
        course = db.query(Course).filter(Course.id == cid).first()
        if course:
            enr = CourseService.ensure_enrollment(db, order.user_id, course.id, commit=False)
            enrolled_entries.append((course, enr))
            db.add(
                LearningActivityEvent(
                    user_id=order.user_id,
                    event_type="COURSE_ENROLL",
                    course_id=course.id,
                    metadata_json={
                        "order_code": order.order_code,
                        "payment_method": order.payment_method,
                    },
                    created_at=now_dt,
                )
            )
            logger.info(f"[Order Fulfillment] Auto-enrolled user #{order.user_id} into course #{course.id}")

    if user_rec is not None and bonus_tokens_total > 0:
        user_rec.ai_tokens = (user_rec.ai_tokens if user_rec.ai_tokens is not None else 0) + bonus_tokens_total

    actual_paid = int(paid_amount or order.amount or 0)
    bal_now = user_rec.wallet_balance if user_rec and user_rec.wallet_balance is not None else 0
    tok_now = user_rec.ai_tokens if user_rec and user_rec.ai_tokens is not None else 0
    tx_type = (
        "VIP_SUBSCRIPTION"
        if any(MEMBERSHIP_PLANS.get(p, {}).get("kind") == "SUBSCRIPTION" for p in activated_plans)
        else ("COMBO_PURCHASE" if activated_plans else "COURSE_PURCHASE")
    )

    db.add(
        WalletTransaction(
            user_id=order.user_id,
            tx_type=tx_type,
            amount_vnd=-actual_paid,
            tokens_delta=bonus_tokens_total,
            balance_after=bal_now,
            tokens_after=tok_now,
            reference_code=order.order_code,
            description=f"Thanh toán VietQR ({order.course_title or order.order_code})",
            status="COMPLETED",
            created_at=now_dt,
        )
    )
    db.add(
        AuditLog(
            user_id=order.user_id,
            action="ORDER_COURSE_FULFILLED",
            details={
                "order_code": order.order_code,
                "course_id": order.course_id,
                "activated_plans": activated_plans,
                "amount_vnd": actual_paid,
                "enrolled_course_ids": [c.id for c, _ in enrolled_entries],
            },
        )
    )
    db.commit()

    notif_title = (
        "Kích hoạt Hội viên VIP / Combo thành công"
        if activated_plans
        else "Thanh toán khóa học thành công"
    )
    record_and_push_notification(
        db,
        user_id=order.user_id,
        title=notif_title,
        message=f"Đơn hàng {order.order_code} ({actual_paid:,} ₫) đã thanh toán và kích hoạt quyền học cho bạn.",
        notif_type="PAYMENT",
        link="/profile",
        commit=True,
    )

    event_hub.publish_user_sync(
        order.user_id,
        "WALLET_UPDATED",
        {
            "user_id": order.user_id,
            "wallet_balance": bal_now,
            "ai_tokens": tok_now,
            "delta_vnd": 0,
            "tokens_delta": bonus_tokens_total,
            "tx_type": tx_type,
            "reference_code": order.order_code,
        },
    )
    if user_rec is not None and activated_plans:
        event_hub.publish_user_sync(
            order.user_id,
            "VIP_UPDATED",
            {
                "user_id": order.user_id,
                "is_vip": is_user_vip_active(user_rec),
                "vip_plan": user_rec.vip_plan,
                "vip_expires_at": user_rec.vip_expires_at.isoformat() if user_rec.vip_expires_at else None,
                "activated_plans": activated_plans,
            },
        )
    event_hub.publish_user_sync(
        order.user_id,
        "ORDER_PAID",
        {
            "order_code": order.order_code,
            "amount": order.amount,
            "paid_amount": actual_paid,
            "status": "PAID",
            "course_id": order.course_id,
            "course_title": order.course_title,
            "is_topup": False,
            "paid_at": paid_at_iso,
        },
    )
    for course, enr in enrolled_entries:
        event_hub.publish_user_sync(
            order.user_id,
            "ENROLLMENT_UPDATED",
            {
                "user_id": order.user_id,
                "course_id": course.id,
                "enrollment_id": enr.id,
                "status": enr.status,
                "progress_percent": float(enr.progress_percent),
            },
        )

    event_hub.publish_admins_sync(
        "ADMIN_ORDER_UPDATE",
        {
            "order_code": order.order_code,
            "user_id": order.user_id,
            "user_email": user_rec.email if user_rec else order.user_email,
            "course_id": order.course_id,
            "course_title": order.course_title,
            "amount": actual_paid,
            "status": "PAID",
            "payment_method": order.payment_method,
            "tx_type": "COURSE_PURCHASE",
            "paid_at": paid_at_iso,
        },
    )
    event_hub.publish_admins_sync("ADMIN_STATS_UPDATED", _build_admin_stats_payload(db))


def _verify_sepay_webhook_auth(authorization: Optional[str]) -> None:
    configured_key = (settings.SEPAY_API_KEY or "").strip()
    if not configured_key:
        raise HTTPException(status_code=503, detail="Webhook thanh toán chưa được cấu hình.")
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Thiếu header Authorization xác thực SePay Webhook.",
        )
    parts = authorization.strip().split(None, 1)
    if len(parts) != 2 or parts[0].lower() not in ("apikey", "bearer"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Định dạng Authorization SePay Webhook không hợp lệ.",
        )
    if not hmac.compare_digest(parts[1].strip(), configured_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="SePay Webhook API key không chính xác.",
        )


# =========================================================================
# PYDANTIC SCHEMAS
# =========================================================================

class CreateOrderRequest(BaseModel):
    order_code: Optional[str] = None
    course_id: Optional[str] = "WALLET_TOPUP"
    course_title: Optional[str] = "Thanh toán khóa học NexaLearn"
    amount: Optional[int] = Field(default=None, ge=1000, description="Amount in VND")
    user_email: Optional[str] = None
    user_name: Optional[str] = None
    bank: Optional[str] = None
    account_number: Optional[str] = None

    @field_validator("course_id", mode="before")
    @classmethod
    def _coerce_course_id(cls, value: Any) -> Optional[str]:
        if value is None:
            return None
        return str(value)


class PayWithWalletRequest(BaseModel):
    course_ids: Optional[List[Union[int, str]]] = None
    course_id: Optional[Union[int, str]] = None


class BuyTokensRequest(BaseModel):
    tokens: int = Field(..., gt=0, le=1000000, description="Số lượng AI Tokens cần mua (100 VND/token)")


class WithdrawRequest(BaseModel):
    amount: float = Field(..., gt=0, description="Số tiền rút (VND)")
    bank_name: str = Field(..., min_length=2, max_length=100)
    account_number: str = Field(..., min_length=4, max_length=64)


class SepayWebhookPayload(BaseModel):
    id: Optional[int] = None
    gateway: Optional[str] = None
    transactionDate: Optional[str] = None
    accountNumber: Optional[str] = None
    code: Optional[str] = None
    content: Optional[str] = None
    transferType: Optional[str] = "in"
    transferAmount: Optional[int] = 0
    amountIn: Optional[int] = None
    amount_in: Optional[int] = None
    accumulated: Optional[int] = None
    subAccount: Optional[str] = None
    referenceCode: Optional[str] = None
    reference_number: Optional[str] = None
    description: Optional[str] = None

    class Config:
        extra = "allow"


# =========================================================================
# ROUTE HANDLERS
# =========================================================================

@router.get("/plans", summary="Danh sách gói Hội viên VIP & Combo khóa học")
def list_membership_plans(db: Session = Depends(get_db)):
    """Trả về toàn bộ các gói Hội viên VIP tháng/năm và Combo khóa học tiết kiệm."""
    plans = [
        serialized
        for pid in MEMBERSHIP_PLANS
        if (serialized := serialize_plan_for_client(pid, db)) is not None
    ]
    return {"success": True, "plans": plans}


@router.post("/create-order", summary="Tạo đơn hàng thanh toán VietQR")
def create_payment_order(
    payload: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Sinh mã đơn hàng NXLxxxxxx hoặc NAPxxxxxx, gắn chặt với `current_user.id` và lưu vào MySQL.
    Khi truyền `course_id` (đơn lẻ hoặc danh sách cách nhau bởi dấu phẩy), đối chiếu tổng tiền với `Course.price` trong DB.
    Không cho phép ghi đè đơn hàng đã ở trạng thái PAID.
    """
    bank = settings.SEPAY_BANK or "VPBank"
    acc_num = settings.SEPAY_ACCOUNT_NUMBER or ""
    acc_name = settings.SEPAY_ACCOUNT_NAME or "NEXALEARN AI"
    user_email = current_user.email
    user_name = current_user.full_name or current_user.email

    raw_cid = (payload.course_id or "").strip()
    is_topup = (not raw_cid) or ("WALLET" in raw_cid.upper())

    if is_topup:
        resolved_amount = int(payload.amount) if payload.amount is not None else 490000
        resolved_course_id = raw_cid or "WALLET_TOPUP"
        resolved_title = payload.course_title or "Nạp tiền Ví Học Viên VietQR Napas 24/7"
    else:
        plan_ids, cids = _split_item_tokens(raw_cid)
        if not plan_ids and not cids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Danh sách khóa học hoặc gói hội viên không hợp lệ.",
            )

        course_by_id: Dict[int, Course] = {}
        if cids:
            courses = db.query(Course).filter(Course.id.in_(cids), Course.is_published.is_(True)).all()
            course_by_id = {c.id: c for c in courses}
            missing = [cid for cid in cids if cid not in course_by_id]
            if missing:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Không tìm thấy khóa học: {missing}",
                )

        plan_total = sum(int(MEMBERSHIP_PLANS[pid]["price"]) for pid in plan_ids)
        course_total = sum(
            0 if bool(course_by_id[cid].is_free) else int(course_by_id[cid].price or 0)
            for cid in cids
        )
        db_total = plan_total + course_total
        if db_total < 1000:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Các khóa học đã chọn đều miễn phí, có thể ghi danh trực tiếp.",
            )
        if payload.amount is not None and int(payload.amount) != db_total:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Số tiền đơn hàng ({payload.amount:,} ₫) không khớp với tổng giá ({db_total:,} ₫).",
            )

        resolved_amount = db_total
        item_tokens = [f"{PLAN_ID_PREFIX}{pid}" for pid in plan_ids] + [str(cid) for cid in cids]
        resolved_course_id = ",".join(item_tokens)
        title_parts = [MEMBERSHIP_PLANS[pid]["name"] for pid in plan_ids] + [
            course_by_id[cid].title for cid in cids
        ]
        default_titles = ", ".join(title_parts)[:250]
        if payload.course_title and payload.course_title != "Thanh toán khóa học NexaLearn":
            resolved_title = payload.course_title[:250]
        else:
            resolved_title = default_titles or "Thanh toán khóa học NexaLearn"

    if payload.order_code:
        order_code = payload.order_code.strip().upper()
        existing = db.query(Order).filter(Order.order_code == order_code).with_for_update().first()
        if existing:
            if existing.user_id is not None and existing.user_id != current_user.id and current_user.role != UserRole.ADMIN:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Bạn không có quyền sửa đơn hàng của người dùng khác.",
                )
            if existing.status == OrderStatus.PAID:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Đơn hàng {order_code} đã được thanh toán, không thể ghi đè.",
                )

            existing.user_id = current_user.id
            existing.user_email = user_email
            existing.user_name = user_name
            existing.amount = resolved_amount
            existing.course_id = resolved_course_id
            existing.course_title = resolved_title
            existing.bank_gateway = bank
            existing.account_number = acc_num
            existing.updated_at = datetime.utcnow()
            db.commit()
            db.refresh(existing)

            qr_url = build_vietqr_url(bank, acc_num, existing.amount, order_code)
            return {
                "success": True,
                "data": {
                    "order_code": order_code,
                    "amount": existing.amount,
                    "currency": "VND",
                    "bank_gateway": bank,
                    "account_number": acc_num,
                    "account_name": acc_name,
                    "transfer_content": order_code,
                    "qr_url": qr_url,
                    "status": existing.status.value if hasattr(existing.status, "value") else str(existing.status),
                    "expires_in_minutes": 30,
                },
            }
    else:
        prefix = "NAP" if is_topup else "NXL"
        order_code = generate_unique_order_code(prefix=prefix)
        while db.query(Order.id).filter(Order.order_code == order_code).first() is not None:
            order_code = generate_unique_order_code(prefix=prefix)

    qr_url = build_vietqr_url(bank, acc_num, resolved_amount, order_code)
    new_order = Order(
        order_code=order_code,
        user_id=current_user.id,
        user_email=user_email,
        user_name=user_name,
        course_id=resolved_course_id,
        course_title=resolved_title,
        amount=resolved_amount,
        currency="VND",
        status=OrderStatus.PENDING,
        payment_method="SEPAY_VIETQR",
        bank_gateway=bank,
        account_number=acc_num,
        content=order_code,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.add(new_order)
    db.commit()
    db.refresh(new_order)

    return {
        "success": True,
        "data": {
            "order_code": order_code,
            "amount": resolved_amount,
            "currency": "VND",
            "bank_gateway": bank,
            "account_number": acc_num,
            "account_name": acc_name,
            "transfer_content": order_code,
            "qr_url": qr_url,
            "status": "PENDING",
            "expires_in_minutes": 30,
        },
    }


@router.post("/sepay/webhook", summary="SePay Webhook nhận biến động số dư chuyển khoản")
def handle_sepay_webhook(
    payload: SepayWebhookPayload,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    r"""
    Webhook tiếp nhận giao dịch từ SePay:
    - Xác thực `Authorization: Apikey <SEPAY_API_KEY>` nếu đã cấu hình.
    - Kiểm tra `transferType == 'in'` và `transferAmount >= order.amount`.
    - Khóa dòng `FOR UPDATE` đảm bảo idempotent khi webhook replay.
    """
    _verify_sepay_webhook_auth(authorization)

    transfer_type = (payload.transferType or "").strip().lower()
    if transfer_type != "in":
        return {
            "success": True,
            "ignored": True,
            "message": "Bỏ qua giao dịch không phải tiền vào (transferType != 'in').",
        }

    raw_content = f"{payload.code or ''} {payload.content or ''} {payload.description or ''}"
    match = ORDER_CODE_PATTERN.search(raw_content)
    if not match:
        return {
            "success": True,
            "ignored": True,
            "message": "SePay webhook nhận thành công (không kèm mã đơn hàng NXL/NAP).",
            "order_code": None,
            "status": "ACKNOWLEDGED",
        }

    order_code = match.group(1).upper()
    tx_amount = int(payload.transferAmount or payload.amountIn or payload.amount_in or 0)

    order = db.query(Order).filter(Order.order_code == order_code).with_for_update().first()
    if not order:
        return {
            "success": False,
            "order_code": order_code,
            "status": "NOT_FOUND",
            "message": f"Không tìm thấy đơn hàng {order_code} trong hệ thống.",
        }

    if order.status == OrderStatus.PAID:
        return {
            "success": True,
            "already_paid": True,
            "message": f"Đơn hàng {order_code} đã được xác thực thanh toán trước đó.",
            "order_code": order_code,
            "status": "PAID",
            "paid_at": order.paid_at.isoformat() if order.paid_at else None,
        }

    if tx_amount < int(order.amount):
        return {
            "success": False,
            "order_code": order_code,
            "status": "UNDERPAID",
            "message": f"Số tiền chuyển khoản ({tx_amount:,} ₫) nhỏ hơn số tiền đơn hàng ({order.amount:,} ₫).",
        }

    now_dt = datetime.utcnow()
    order.status = OrderStatus.PAID
    order.paid_at = now_dt
    order.transaction_id = str(payload.id) if payload.id else None
    order.reference_code = payload.referenceCode or payload.reference_number
    order.updated_at = now_dt

    _fulfill_paid_order(order, db, paid_amount=tx_amount)
    db.commit()
    db.refresh(order)

    return {
        "success": True,
        "message": f"Đơn hàng {order_code} đã được xác thực thanh toán thành công!",
        "order_code": order_code,
        "status": "PAID",
        "paid_at": now_dt.isoformat(),
    }


@router.get("/check-status", summary="Kiểm tra trạng thái đơn hàng (Polling)")
def check_order_status(
    order_code: str = Query(..., description="Mã đơn hàng NXLxxxxxx hoặc NAPxxxxxx"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Kiểm tra trạng thái đơn hàng trong MySQL (404 nếu không tồn tại), và đối soát giao dịch qua SePay API.
    """
    code_upper = order_code.strip().upper()
    order = db.query(Order).filter(Order.order_code == code_upper).first()
    if not order:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy đơn hàng {code_upper}.")

    if order.user_id is not None and order.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền kiểm tra đơn hàng này.",
        )

    if order.status == OrderStatus.PAID:
        return {
            "success": True,
            "order_code": order.order_code,
            "status": "PAID",
            "paid_at": order.paid_at.isoformat() if order.paid_at else None,
            "amount": order.amount,
            "course_title": order.course_title,
        }

    # Đối soát trực tiếp SePay API với full order_code và số tiền >= order.amount
    sepay_tx = check_sepay_api_for_transaction(code_upper, expected_amount=order.amount)
    if sepay_tx:
        locked_order = db.query(Order).filter(Order.id == order.id).with_for_update().first()
        if locked_order and locked_order.status != OrderStatus.PAID:
            tx_amount = _extract_tx_amount(sepay_tx)
            if tx_amount >= int(locked_order.amount):
                now_dt = datetime.utcnow()
                locked_order.status = OrderStatus.PAID
                locked_order.paid_at = now_dt
                locked_order.transaction_id = str(sepay_tx.get("id") or "")
                locked_order.reference_code = sepay_tx.get("reference_number") or sepay_tx.get("referenceCode")
                locked_order.updated_at = now_dt
                _fulfill_paid_order(locked_order, db, paid_amount=tx_amount)
                db.commit()
                db.refresh(locked_order)

                return {
                    "success": True,
                    "order_code": code_upper,
                    "status": "PAID",
                    "paid_at": now_dt.isoformat(),
                    "amount": locked_order.amount,
                    "course_title": locked_order.course_title,
                    "message": "Xác nhận chuyển khoản thành công từ ngân hàng qua SePay!",
                }
        elif locked_order and locked_order.status == OrderStatus.PAID:
            return {
                "success": True,
                "order_code": locked_order.order_code,
                "status": "PAID",
                "paid_at": locked_order.paid_at.isoformat() if locked_order.paid_at else None,
                "amount": locked_order.amount,
                "course_title": locked_order.course_title,
            }

    status_val = order.status.value if hasattr(order.status, "value") else str(order.status)
    return {
        "success": True,
        "order_code": order.order_code,
        "status": status_val,
        "paid_at": order.paid_at.isoformat() if order.paid_at else None,
        "amount": order.amount,
        "course_title": order.course_title,
    }


@router.get("/orders", summary="Danh sách lịch sử đơn hàng thanh toán")
def list_payment_orders(
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Lấy danh sách đơn hàng: ADMIN xem toàn bộ, học viên chỉ xem đơn hàng của chính mình.
    """
    q = db.query(Order)
    if current_user.role != UserRole.ADMIN:
        q = q.filter(Order.user_id == current_user.id)
    orders = q.order_by(desc(Order.created_at)).limit(limit).all()
    return {
        "success": True,
        "total": len(orders),
        "data": [
            {
                "id": o.id,
                "order_code": o.order_code,
                "user_id": o.user_id,
                "user_name": o.user_name,
                "user_email": o.user_email,
                "course_id": o.course_id,
                "course_title": o.course_title,
                "amount": o.amount,
                "currency": o.currency,
                "status": o.status.value if hasattr(o.status, "value") else str(o.status),
                "bank_gateway": o.bank_gateway,
                "paid_at": o.paid_at.isoformat() if o.paid_at else None,
                "created_at": o.created_at.isoformat() if o.created_at else None,
            }
            for o in orders
        ],
    }


@router.get("/sepay/transactions", summary="Tra cứu lịch sử biến động từ SePay qua API Key (ADMIN)")
def get_sepay_transactions(
    limit: int = Query(10, ge=1, le=50),
    current_user: User = Depends(require_admin),
):
    """
    Chỉ Quản trị viên (ADMIN) mới được phép tra cứu trực tiếp danh sách giao dịch ngân hàng từ SePay API v2.
    """
    api_key = (settings.SEPAY_API_KEY or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="SEPAY_API_KEY chưa được cấu hình trong hệ thống.",
        )

    base_api = (settings.SEPAY_SANDBOX_API_URL or "https://userapi-sandbox.sepay.vn/v2").rstrip("/")
    url = f"{base_api}/transactions?limit={limit}"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) NexaLearn/9.0",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            payload = json.loads(response.read().decode("utf-8"))
            return {
                "success": True,
                "message": "Truy vấn SePay API thành công",
                "sepay_data": payload,
            }
    except Exception as exc:
        logger.error(f"[SePay API Error] Không thể kết nối SePay: {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Không thể kết nối trực tiếp đến SePay API: {exc}",
        )


@router.get("/wallet-transactions", summary="Lịch sử giao dịch ví & AI Tokens của người dùng")
def list_wallet_transactions(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy danh sách WalletTransaction của người dùng hiện tại, mới nhất lên đầu."""
    base_q = db.query(WalletTransaction).filter(WalletTransaction.user_id == current_user.id)
    total = base_q.count()
    rows = (
        base_q.order_by(desc(WalletTransaction.created_at), desc(WalletTransaction.id))
        .offset(offset)
        .limit(limit)
        .all()
    )
    items = [
        {
            "id": tx.id,
            "user_id": tx.user_id,
            "tx_type": tx.tx_type,
            "amount_vnd": tx.amount_vnd,
            "tokens_delta": tx.tokens_delta,
            "balance_after": tx.balance_after,
            "tokens_after": tx.tokens_after,
            "reference_code": tx.reference_code,
            "description": tx.description,
            "status": tx.status,
            "created_at": tx.created_at.isoformat() if tx.created_at else None,
        }
        for tx in rows
    ]
    return {
        "success": True,
        "total": total,
        "wallet_balance": current_user.wallet_balance if current_user.wallet_balance is not None else 0,
        "ai_tokens": current_user.ai_tokens if current_user.ai_tokens is not None else 0,
        "items": items,
    }


@router.post("/pay-with-wallet", summary="Thanh toán khóa học hoặc gói VIP/Combo bằng số dư ví")
def pay_with_wallet(
    payload: PayWithWalletRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Kiểm tra nguyên tử `User.wallet_balance >= total`, trừ tiền ví, tạo Order `PAID` (`NXLW-...`),
    kích hoạt gói VIP / Combo hoặc ghi danh khóa học, lưu `WalletTransaction`, `AuditLog` và phát realtime events.
    """
    raw_input = payload.course_ids if payload.course_ids is not None else payload.course_id
    plan_ids, cids = _split_item_tokens(raw_input)
    if not plan_ids and not cids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cần truyền `course_ids` hoặc `course_id` hợp lệ.",
        )

    ordered_courses: List[Course] = []
    if cids:
        courses = db.query(Course).filter(Course.id.in_(cids)).all()
        course_by_id = {c.id: c for c in courses}
        missing = [cid for cid in cids if cid not in course_by_id]
        if missing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Không tìm thấy khóa học: {missing}",
            )
        ordered_courses = [course_by_id[cid] for cid in cids]

    plan_total = sum(int(MEMBERSHIP_PLANS[pid]["price"]) for pid in plan_ids)
    course_total = sum(0 if bool(c.is_free) else int(c.price or 0) for c in ordered_courses)
    total = plan_total + course_total
    title_parts = [MEMBERSHIP_PLANS[pid]["name"] for pid in plan_ids] + [c.title for c in ordered_courses]
    item_titles = ", ".join(title_parts)[:250]
    item_tokens = [f"{PLAN_ID_PREFIX}{pid}" for pid in plan_ids] + [str(cid) for cid in cids]

    locked_user = db.query(User).filter(User.id == current_user.id).with_for_update().first()
    if not locked_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản người dùng.")

    current_bal = locked_user.wallet_balance if locked_user.wallet_balance is not None else 0
    if current_bal < total:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"Số dư ví ({current_bal:,} ₫) không đủ để thanh toán ({total:,} ₫).",
        )

    new_bal = current_bal - total
    locked_user.wallet_balance = new_bal

    order_code = f"NXLW-{secrets.token_hex(5).upper()}"
    while db.query(Order.id).filter(Order.order_code == order_code).first() is not None:
        order_code = f"NXLW-{secrets.token_hex(5).upper()}"

    now_dt = datetime.utcnow()
    paid_at_iso = now_dt.replace(tzinfo=timezone.utc).isoformat()

    new_order = Order(
        order_code=order_code,
        user_id=locked_user.id,
        user_email=locked_user.email,
        user_name=locked_user.full_name,
        course_id=",".join(item_tokens),
        course_title=item_titles,
        amount=total,
        currency="VND",
        status=OrderStatus.PAID,
        payment_method="WALLET",
        paid_at=now_dt,
        created_at=now_dt,
        updated_at=now_dt,
    )
    db.add(new_order)

    enrolled_list = []
    bonus_tokens_total = 0
    for pid in plan_ids:
        plan_cfg = MEMBERSHIP_PLANS[pid]
        bonus_tokens_total += int(plan_cfg.get("bonus_tokens") or 0)
        if plan_cfg["kind"] == "SUBSCRIPTION":
            days = int(plan_cfg.get("duration_days") or 30)
            base_dt = (
                locked_user.vip_expires_at
                if (locked_user.vip_expires_at and locked_user.vip_expires_at > now_dt)
                else now_dt
            )
            locked_user.vip_plan = pid
            locked_user.vip_expires_at = base_dt + timedelta(days=days)
        elif plan_cfg["kind"] == "COMBO":
            for combo_course in resolve_combo_courses(pid, db):
                enr = CourseService.ensure_enrollment(db, locked_user.id, combo_course.id, commit=False)
                enrolled_list.append((combo_course, enr))
                db.add(
                    LearningActivityEvent(
                        user_id=locked_user.id,
                        event_type="COURSE_ENROLL",
                        course_id=combo_course.id,
                        metadata_json={"order_code": order_code, "payment_method": "WALLET", "combo_plan": pid},
                        created_at=now_dt,
                    )
                )

    for c in ordered_courses:
        enr = CourseService.ensure_enrollment(db, locked_user.id, c.id, commit=False)
        enrolled_list.append((c, enr))
        db.add(
            LearningActivityEvent(
                user_id=locked_user.id,
                event_type="COURSE_ENROLL",
                course_id=c.id,
                metadata_json={"order_code": order_code, "payment_method": "WALLET", "amount_vnd": total},
                created_at=now_dt,
            )
        )

    tokens_now = (locked_user.ai_tokens if locked_user.ai_tokens is not None else 0) + bonus_tokens_total
    locked_user.ai_tokens = tokens_now
    tx_type = (
        "VIP_SUBSCRIPTION"
        if any(MEMBERSHIP_PLANS[p]["kind"] == "SUBSCRIPTION" for p in plan_ids)
        else ("COMBO_PURCHASE" if plan_ids else "COURSE_PURCHASE")
    )

    db.add(
        WalletTransaction(
            user_id=locked_user.id,
            tx_type=tx_type,
            amount_vnd=-total,
            tokens_delta=bonus_tokens_total,
            balance_after=new_bal,
            tokens_after=tokens_now,
            reference_code=order_code,
            description=f"Thanh toán bằng ví: {item_titles}",
            status="COMPLETED",
            created_at=now_dt,
        )
    )
    db.add(
        AuditLog(
            user_id=locked_user.id,
            action="PAY_WITH_WALLET",
            details={
                "order_code": order_code,
                "plan_ids": plan_ids,
                "course_ids": cids,
                "total_vnd": total,
                "balance_after": new_bal,
            },
        )
    )
    db.commit()
    db.refresh(locked_user)
    db.refresh(new_order)

    record_and_push_notification(
        db,
        user_id=locked_user.id,
        title="Kích hoạt Hội viên VIP / Combo thành công" if plan_ids else "Thanh toán khóa học thành công",
        message=f"Đã thanh toán {total:,} ₫ bằng ví cho: {item_titles} ({order_code}).",
        notif_type="PAYMENT",
        link="/profile",
        commit=True,
    )

    event_hub.publish_user_sync(
        locked_user.id,
        "WALLET_UPDATED",
        {
            "user_id": locked_user.id,
            "wallet_balance": new_bal,
            "ai_tokens": tokens_now,
            "delta_vnd": -total,
            "tokens_delta": bonus_tokens_total,
            "tx_type": tx_type,
            "reference_code": order_code,
        },
    )
    if plan_ids:
        event_hub.publish_user_sync(
            locked_user.id,
            "VIP_UPDATED",
            {
                "user_id": locked_user.id,
                "is_vip": is_user_vip_active(locked_user),
                "vip_plan": locked_user.vip_plan,
                "vip_expires_at": locked_user.vip_expires_at.isoformat() if locked_user.vip_expires_at else None,
                "activated_plans": plan_ids,
            },
        )
    event_hub.publish_user_sync(
        locked_user.id,
        "ORDER_PAID",
        {
            "order_code": order_code,
            "amount": total,
            "paid_amount": total,
            "status": "PAID",
            "payment_method": "WALLET",
            "course_ids": cids,
            "plan_ids": plan_ids,
            "course_id": new_order.course_id,
            "course_title": item_titles,
            "is_topup": False,
            "paid_at": paid_at_iso,
        },
    )
    for c, enr in enrolled_list:
        event_hub.publish_user_sync(
            locked_user.id,
            "ENROLLMENT_UPDATED",
            {
                "user_id": locked_user.id,
                "course_id": c.id,
                "enrollment_id": enr.id,
                "status": enr.status,
                "progress_percent": float(enr.progress_percent),
            },
        )

    event_hub.publish_admins_sync(
        "ADMIN_ORDER_UPDATE",
        {
            "order_code": order_code,
            "user_id": locked_user.id,
            "user_email": locked_user.email,
            "course_id": new_order.course_id,
            "course_title": item_titles,
            "amount": total,
            "status": "PAID",
            "payment_method": "WALLET",
            "tx_type": tx_type,
            "paid_at": paid_at_iso,
        },
    )
    event_hub.publish_admins_sync("ADMIN_STATS_UPDATED", _build_admin_stats_payload(db))

    return {
        "success": True,
        "order_code": order_code,
        "amount": total,
        "wallet_balance": new_bal,
        "ai_tokens": tokens_now,
        "is_vip": is_user_vip_active(locked_user),
        "vip_plan": locked_user.vip_plan,
        "vip_expires_at": locked_user.vip_expires_at.isoformat() if locked_user.vip_expires_at else None,
        "activated_plans": plan_ids,
        "enrolled_course_ids": [c.id for c, _ in enrolled_list],
        "status": "PAID",
        "paid_at": paid_at_iso,
        "message": f"Thanh toán thành công {total:,} ₫ bằng ví!",
    }


@router.post("/buy-tokens", summary="Mua AI Tokens bằng số dư ví (100 VND/token)")
def buy_ai_tokens(
    payload: BuyTokensRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Trừ tiền ví nguyên tử (100 VND/token), cộng `ai_tokens`, ghi `WalletTransaction` và phát realtime event."""
    tokens_to_buy = int(payload.tokens)
    cost_vnd = tokens_to_buy * 100

    locked_user = db.query(User).filter(User.id == current_user.id).with_for_update().first()
    if not locked_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản người dùng.")

    current_bal = locked_user.wallet_balance if locked_user.wallet_balance is not None else 0
    if current_bal < cost_vnd:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"Số dư ví ({current_bal:,} ₫) không đủ để mua {tokens_to_buy:,} AI Tokens ({cost_vnd:,} ₫).",
        )

    new_bal = current_bal - cost_vnd
    new_tokens = (locked_user.ai_tokens if locked_user.ai_tokens is not None else 0) + tokens_to_buy
    locked_user.wallet_balance = new_bal
    locked_user.ai_tokens = new_tokens

    ref_code = f"TOK-{secrets.token_hex(5).upper()}"
    now_dt = datetime.utcnow()
    db.add(
        WalletTransaction(
            user_id=locked_user.id,
            tx_type="TOKEN_PURCHASE",
            amount_vnd=-cost_vnd,
            tokens_delta=tokens_to_buy,
            balance_after=new_bal,
            tokens_after=new_tokens,
            reference_code=ref_code,
            description=f"Mua {tokens_to_buy:,} AI Tokens (100 ₫/token)",
            status="COMPLETED",
            created_at=now_dt,
        )
    )
    db.commit()
    db.refresh(locked_user)

    record_and_push_notification(
        db,
        user_id=locked_user.id,
        title="Mua AI Tokens thành công",
        message=f"Đã cộng +{tokens_to_buy:,} AI Tokens vào tài khoản ({cost_vnd:,} ₫).",
        notif_type="WALLET",
        link="/profile",
        commit=True,
    )
    event_hub.publish_user_sync(
        locked_user.id,
        "WALLET_UPDATED",
        {
            "user_id": locked_user.id,
            "wallet_balance": new_bal,
            "ai_tokens": new_tokens,
            "delta_vnd": -cost_vnd,
            "tokens_delta": tokens_to_buy,
            "tx_type": "TOKEN_PURCHASE",
            "reference_code": ref_code,
        },
    )

    return {
        "success": True,
        "tokens_purchased": tokens_to_buy,
        "cost_vnd": cost_vnd,
        "wallet_balance": new_bal,
        "ai_tokens": new_tokens,
        "reference_code": ref_code,
        "message": f"Đã mua thành công +{tokens_to_buy:,} AI Tokens!",
    }


@router.post("/withdraw", summary="Rút tiền từ ví học viên về tài khoản ngân hàng")
def withdraw_from_wallet(
    payload: WithdrawRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Kiểm tra số dư ví, trừ tiền, ghi `WalletTransaction` (`WITHDRAW`), `AuditLog`, thông báo user và cảnh báo Admin."""
    withdraw_amount = int(round(payload.amount))
    if withdraw_amount <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Số tiền rút phải lớn hơn 0.",
        )

    bank_name = payload.bank_name.strip()
    account_number = payload.account_number.strip()

    locked_user = db.query(User).filter(User.id == current_user.id).with_for_update().first()
    if not locked_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản người dùng.")

    current_bal = locked_user.wallet_balance if locked_user.wallet_balance is not None else 0
    if current_bal < withdraw_amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Số dư ví ({current_bal:,} ₫) không đủ để rút {withdraw_amount:,} ₫.",
        )

    new_bal = current_bal - withdraw_amount
    tokens_now = locked_user.ai_tokens if locked_user.ai_tokens is not None else 0
    locked_user.wallet_balance = new_bal

    ref_code = f"WDW-{secrets.token_hex(5).upper()}"
    now_dt = datetime.utcnow()
    db.add(
        WalletTransaction(
            user_id=locked_user.id,
            tx_type="WITHDRAW",
            amount_vnd=-withdraw_amount,
            tokens_delta=0,
            balance_after=new_bal,
            tokens_after=tokens_now,
            reference_code=ref_code,
            description=f"Rút tiền về {bank_name} ({account_number})",
            status="COMPLETED",
            created_at=now_dt,
        )
    )
    db.add(
        AuditLog(
            user_id=locked_user.id,
            action="WALLET_WITHDRAW",
            details={
                "reference_code": ref_code,
                "amount_vnd": withdraw_amount,
                "bank_name": bank_name,
                "account_number": account_number,
                "balance_after": new_bal,
            },
        )
    )
    db.commit()
    db.refresh(locked_user)

    record_and_push_notification(
        db,
        user_id=locked_user.id,
        title="Rút tiền từ ví thành công",
        message=f"Yêu cầu rút {withdraw_amount:,} ₫ về {bank_name} - {account_number} ({ref_code}) đã được xử lý.",
        notif_type="WALLET",
        link="/profile",
        commit=True,
    )

    event_hub.publish_user_sync(
        locked_user.id,
        "WALLET_UPDATED",
        {
            "user_id": locked_user.id,
            "wallet_balance": new_bal,
            "ai_tokens": tokens_now,
            "delta_vnd": -withdraw_amount,
            "tx_type": "WITHDRAW",
            "reference_code": ref_code,
        },
    )

    alert_payload = {
        "kind": "WALLET_WITHDRAW",
        "action": "WALLET_WITHDRAW",
        "reference_code": ref_code,
        "user_id": locked_user.id,
        "user_email": locked_user.email,
        "amount_vnd": withdraw_amount,
        "bank_name": bank_name,
        "account_number": account_number,
        "balance_after": new_bal,
        "created_at": now_dt.replace(tzinfo=timezone.utc).isoformat(),
    }
    event_hub.publish_admins_sync("ADMIN_AUDIT_LOG", alert_payload)
    event_hub.publish_admins_sync("ADMIN_EVENT", alert_payload)

    return {
        "success": True,
        "reference_code": ref_code,
        "amount_withdrawn": withdraw_amount,
        "bank_name": bank_name,
        "account_number": account_number,
        "wallet_balance": new_bal,
        "ai_tokens": tokens_now,
        "message": f"Đã rút {withdraw_amount:,} ₫ về {bank_name} ({account_number}) thành công!",
    }
