"""
Notifications Router:
CRUD & realtime read-state sync for user notifications.
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.realtime import event_hub, serialize_notification
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.platform_sync import Notification
from app.models.user import User

router = APIRouter(prefix="/api/v1/notifications", tags=["Notifications"])


@router.get("")
@router.get("/")
def list_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy danh sách thông báo của người dùng hiện tại kèm số lượng chưa đọc."""
    base_query = db.query(Notification).filter(Notification.user_id == current_user.id)
    unread_count = base_query.filter(Notification.is_read == False).count()  # noqa: E712
    total = base_query.count()

    filtered = base_query.filter(Notification.is_read == False) if unread_only else base_query  # noqa: E712
    rows = (
        filtered.order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    items = [serialize_notification(row) for row in rows]
    return {
        "items": items,
        "unread_count": unread_count,
        "total": total,
    }


@router.patch("/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Đánh dấu một thông báo đã đọc và đồng bộ realtime cho các tab khác."""
    notif = (
        db.query(Notification)
        .filter(Notification.id == notif_id, Notification.user_id == current_user.id)
        .first()
    )
    if notif is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy thông báo.",
        )

    if not notif.is_read:
        notif.is_read = True
        db.commit()
        db.refresh(notif)

    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read == False)  # noqa: E712
        .count()
    )
    event_hub.publish_user_sync(
        current_user.id,
        "NOTIFICATION_READ",
        {"id": notif.id, "is_read": True, "unread_count": unread_count},
    )
    return {
        "ok": True,
        "notification": serialize_notification(notif),
        "unread_count": unread_count,
    }


@router.post("/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Đánh dấu tất cả thông báo của người dùng hiện tại đã đọc."""
    updated_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read == False)  # noqa: E712
        .update({"is_read": True}, synchronize_session=False)
    )
    db.commit()

    event_hub.publish_user_sync(
        current_user.id,
        "NOTIFICATIONS_READ_ALL",
        {"updated_count": updated_count, "unread_count": 0},
    )
    return {
        "ok": True,
        "updated_count": updated_count,
        "unread_count": 0,
    }


@router.delete("")
@router.delete("/")
def delete_notifications(
    notif_id: Optional[int] = Query(default=None),
    read_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Xóa thông báo của người dùng (một thông báo, chỉ thông báo đã đọc, hoặc tất cả)."""
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if notif_id is not None:
        query = query.filter(Notification.id == notif_id)
    elif read_only:
        query = query.filter(Notification.is_read == True)  # noqa: E712

    deleted_count = query.delete(synchronize_session=False)
    db.commit()

    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read == False)  # noqa: E712
        .count()
    )
    event_hub.publish_user_sync(
        current_user.id,
        "NOTIFICATIONS_CLEARED",
        {
            "deleted_count": deleted_count,
            "notif_id": notif_id,
            "read_only": read_only,
            "unread_count": unread_count,
        },
    )
    return {
        "ok": True,
        "deleted_count": deleted_count,
        "unread_count": unread_count,
    }


@router.delete("/{notif_id}")
def delete_single_notification(
    notif_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Xóa một thông báo cụ thể theo ID."""
    deleted_count = (
        db.query(Notification)
        .filter(Notification.id == notif_id, Notification.user_id == current_user.id)
        .delete(synchronize_session=False)
    )
    if not deleted_count:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy thông báo.",
        )
    db.commit()

    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read == False)  # noqa: E712
        .count()
    )
    event_hub.publish_user_sync(
        current_user.id,
        "NOTIFICATIONS_CLEARED",
        {"deleted_count": deleted_count, "notif_id": notif_id, "unread_count": unread_count},
    )
    return {
        "ok": True,
        "deleted_count": deleted_count,
        "unread_count": unread_count,
    }
