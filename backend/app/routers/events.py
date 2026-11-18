"""
Realtime SSE Event Stream Router:
`GET /api/v1/events/stream` with JWT auth (`?token=` or `Authorization: Bearer ...`)
and 20-second heartbeat keepalives.
"""
import asyncio
from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import _decode_access_user, get_current_user
from app.db.session import SessionLocal, get_db
from app.models.user import User, UserRole

router = APIRouter(prefix="/api/v1/events", tags=["Realtime Events"])

SSE_HEARTBEAT_SECONDS = 20.0


class PublishEventRequest(BaseModel):
    user_id: Optional[int] = None
    topic: Optional[str] = None
    event_type: str = "TEST_EVENT"
    payload: Optional[Dict[str, Any]] = None


class NotificationPushRequest(BaseModel):
    user_id: int
    title: str = "Thông báo kiểm thử thời gian thực"
    message: str = "Nội dung thông báo kiểm thử live notification push"
    notif_type: str = "SYSTEM"
    link: Optional[str] = None
    event_type: Optional[str] = None
    payload: Optional[Dict[str, Any]] = None


def _extract_bearer_token(request: Request, query_token: str) -> str:
    raw = (query_token or "").strip()
    if raw:
        return raw
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return ""


def _parse_topics(topics_param: Optional[str]) -> List[str]:
    if not topics_param:
        return []
    return [part.strip() for part in topics_param.split(",") if part.strip()]


@router.get("/stream")
async def stream_events(
    request: Request,
    token: str = Query(default=""),
    topics: Optional[str] = Query(default=None),
):
    """
    Persistent Server-Sent Events (SSE) stream for live notifications,
    wallet/learning sync, catalog updates, and admin telemetry.
    """
    raw_token = _extract_bearer_token(request, token)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Yêu cầu JWT token qua query `?token=` hoặc header `Authorization: Bearer`.",
        )

    # Authenticate and release the DB session immediately so SSE doesn't pin a pool connection.
    db = SessionLocal()
    try:
        user = _decode_access_user(raw_token, db)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token không hợp lệ hoặc đã hết hạn.",
            )
        user_id = int(user.id)
        role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    finally:
        db.close()

    requested_topics = _parse_topics(topics)
    queue = event_hub.register_sse(user_id=user_id, role=role_str, topics=requested_topics)

    async def event_generator():
        try:
            connected_payload = {
                "type": "CONNECTED",
                "event": "CONNECTED",
                "data": {
                    "user_id": user_id,
                    "role": role_str,
                    "topics": sorted(
                        set(["global", "catalog"] + (["admin:telemetry"] if role_str == "ADMIN" else []) + [
                            t for t in requested_topics if not t.startswith("admin:") or role_str == "ADMIN"
                        ])
                    ),
                },
                "ts": datetime.now(timezone.utc).isoformat(),
            }
            yield f"event: CONNECTED\ndata: {json.dumps(connected_payload, ensure_ascii=False)}\n\n"

            while True:
                if await request.is_disconnected():
                    break
                try:
                    envelope = await asyncio.wait_for(queue.get(), timeout=SSE_HEARTBEAT_SECONDS)
                    evt_name = envelope.get("type") or envelope.get("event") or "MESSAGE"
                    yield f"event: {evt_name}\ndata: {json.dumps(envelope, ensure_ascii=False)}\n\n"
                except asyncio.TimeoutError:
                    heartbeat = {
                        "type": "HEARTBEAT",
                        "event": "HEARTBEAT",
                        "ts": datetime.now(timezone.utc).isoformat(),
                    }
                    yield f"event: HEARTBEAT\ndata: {json.dumps(heartbeat)}\n\n"
        except asyncio.CancelledError:
            pass
        finally:
            event_hub.unregister_sse(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/publish")
def test_publish_event(
    body: PublishEventRequest,
    current_user: User = Depends(get_current_user),
):
    """
    Test utility endpoint to trigger backend sync publishers directly:
    - `event_hub.publish_user_sync`
    - `event_hub.publish_topic_sync`
    - `event_hub.publish_all_sync`
    """
    is_admin = getattr(current_user, "role", None) == UserRole.ADMIN or str(getattr(current_user, "role", "")).upper() == "ADMIN"
    if not is_admin and body.user_id is not None and body.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Không có quyền phát sự kiện cho người dùng khác.")

    dispatched = False
    if body.user_id is not None:
        event_hub.publish_user_sync(int(body.user_id), body.event_type, body.payload or {})
        dispatched = True
    if body.topic:
        event_hub.publish_topic_sync(str(body.topic).strip(), body.event_type, body.payload or {})
        dispatched = True
    if not dispatched:
        event_hub.publish_all_sync(body.event_type, body.payload or {})

    return {
        "success": True,
        "dispatched": True,
        "event_type": body.event_type,
        "user_id": body.user_id,
        "topic": body.topic,
    }


@router.post("/notify")
def test_push_notification(
    body: NotificationPushRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Cross-module real-time notification trigger test:
    Invokes `record_and_push_notification` to verify live notification delivery.
    """
    notif = record_and_push_notification(
        db,
        user_id=body.user_id,
        title=body.title,
        message=body.message,
        notif_type=body.notif_type,
        link=body.link,
        event_type=body.event_type,
        payload=body.payload,
        commit=True,
    )
    return {
        "success": True,
        "notification_id": notif.id if notif else None,
        "user_id": body.user_id,
        "title": body.title,
        "message": body.message,
        "type": body.notif_type,
    }
