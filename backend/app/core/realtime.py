"""
Unified Realtime Event Hub (WebSocket + SSE) & Notification Helper.

Supports both async callers (WebSockets / SSE / async routes) and
thread-safe synchronous callers (`def` FastAPI routes running in anyio threads).
"""
import asyncio
from datetime import datetime, timezone
import logging
import threading
from typing import Any, Dict, Iterable, List, Optional, Set

from fastapi import WebSocket
from sqlalchemy.orm import Session

from app.models.platform_sync import Notification

logger = logging.getLogger(__name__)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_role(role: Optional[str]) -> str:
    if role is None:
        return "STUDENT"
    if hasattr(role, "value"):
        role = role.value
    return str(role).strip().upper() or "STUDENT"


def serialize_notification(notif: Notification) -> Dict[str, Any]:
    created_at = notif.created_at
    if created_at is not None and created_at.tzinfo is None:
        created_iso = created_at.replace(tzinfo=timezone.utc).isoformat()
    elif created_at is not None:
        created_iso = created_at.isoformat()
    else:
        created_iso = _utc_now_iso()

    return {
        "id": notif.id,
        "user_id": notif.user_id,
        "title": notif.title,
        "message": notif.message,
        "type": notif.type,
        "link": notif.link,
        "is_read": bool(notif.is_read),
        "meta_json": notif.meta_json,
        "created_at": created_iso,
    }


def build_event_envelope(event_type: str, payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    return {
        "type": event_type,
        "event": event_type,
        "data": payload if payload is not None else {},
        "ts": _utc_now_iso(),
    }


class RealtimeEventHub:
    """
    Central in-process pub/sub hub for WebSocket connections and SSE subscriber queues,
    indexed by `user_id`, `role`, and `topics`.
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._loop: Optional[asyncio.AbstractEventLoop] = None

        self._ws_meta: Dict[WebSocket, Dict[str, Any]] = {}
        self._user_ws: Dict[int, Set[WebSocket]] = {}
        self._role_ws: Dict[str, Set[WebSocket]] = {}
        self._topic_ws: Dict[str, Set[WebSocket]] = {}

        self._sse_meta: Dict[asyncio.Queue, Dict[str, Any]] = {}
        self._user_sse: Dict[int, Set[asyncio.Queue]] = {}
        self._role_sse: Dict[str, Set[asyncio.Queue]] = {}
        self._topic_sse: Dict[str, Set[asyncio.Queue]] = {}

    def set_event_loop(self, loop: Optional[asyncio.AbstractEventLoop]) -> None:
        with self._lock:
            self._loop = loop

    def get_event_loop(self) -> Optional[asyncio.AbstractEventLoop]:
        with self._lock:
            return self._loop

    def _default_topics(self, role: str, topics: Optional[Iterable[str]]) -> Set[str]:
        result: Set[str] = {"global", "catalog"}
        if role == "ADMIN":
            result.add("admin:telemetry")
        if topics:
            for raw in topics:
                topic = str(raw).strip()
                if not topic:
                    continue
                if topic.startswith("admin:") and role != "ADMIN":
                    continue
                result.add(topic)
        return result

    # ------------------------------------------------------------------
    # WebSocket lifecycle
    # ------------------------------------------------------------------
    async def connect_ws(
        self,
        websocket: WebSocket,
        user_id: int,
        role: str = "STUDENT",
        topics: Optional[Iterable[str]] = None,
        meta: Optional[Dict[str, Any]] = None,
    ) -> Set[str]:
        await websocket.accept()
        return self.register_ws(websocket, user_id=user_id, role=role, topics=topics, meta=meta)

    def register_ws(
        self,
        websocket: WebSocket,
        user_id: int,
        role: str = "STUDENT",
        topics: Optional[Iterable[str]] = None,
        meta: Optional[Dict[str, Any]] = None,
    ) -> Set[str]:
        norm_role = _normalize_role(role)
        topic_set = self._default_topics(norm_role, topics)
        with self._lock:
            self._ws_meta[websocket] = {
                "user_id": int(user_id),
                "role": norm_role,
                "topics": topic_set,
                "meta": dict(meta or {}),
            }
            self._user_ws.setdefault(int(user_id), set()).add(websocket)
            self._role_ws.setdefault(norm_role, set()).add(websocket)
            for topic in topic_set:
                self._topic_ws.setdefault(topic, set()).add(websocket)
        return set(topic_set)

    def disconnect_ws(self, websocket: WebSocket) -> Optional[Dict[str, Any]]:
        with self._lock:
            info = self._ws_meta.pop(websocket, None)
            if not info:
                return None
            uid = info["user_id"]
            role = info["role"]
            if uid in self._user_ws:
                self._user_ws[uid].discard(websocket)
                if not self._user_ws[uid]:
                    self._user_ws.pop(uid, None)
            if role in self._role_ws:
                self._role_ws[role].discard(websocket)
                if not self._role_ws[role]:
                    self._role_ws.pop(role, None)
            for topic in list(info["topics"]):
                if topic in self._topic_ws:
                    self._topic_ws[topic].discard(websocket)
                    if not self._topic_ws[topic]:
                        self._topic_ws.pop(topic, None)
            return info

    def subscribe_ws(self, websocket: WebSocket, topic: str) -> bool:
        clean = str(topic or "").strip()
        if not clean:
            return False
        with self._lock:
            info = self._ws_meta.get(websocket)
            if not info:
                return False
            if clean.startswith("admin:") and info["role"] != "ADMIN":
                return False
            info["topics"].add(clean)
            self._topic_ws.setdefault(clean, set()).add(websocket)
            return True

    def unsubscribe_ws(self, websocket: WebSocket, topic: str) -> bool:
        clean = str(topic or "").strip()
        if not clean:
            return False
        with self._lock:
            info = self._ws_meta.get(websocket)
            if not info:
                return False
            info["topics"].discard(clean)
            if clean in self._topic_ws:
                self._topic_ws[clean].discard(websocket)
                if not self._topic_ws[clean]:
                    self._topic_ws.pop(clean, None)
            return True

    def get_topic_members(self, topic: str) -> List[Dict[str, Any]]:
        clean = str(topic or "").strip()
        if not clean:
            return []
        seen_users: Dict[int, Dict[str, Any]] = {}
        with self._lock:
            for ws in self._topic_ws.get(clean, set()):
                info = self._ws_meta.get(ws)
                if info:
                    uid = info["user_id"]
                    seen_users[uid] = {
                        "user_id": uid,
                        "role": info["role"],
                        **(info.get("meta") or {}),
                    }
        return list(seen_users.values())

    # ------------------------------------------------------------------
    # SSE lifecycle
    # ------------------------------------------------------------------
    def register_sse(
        self,
        user_id: int,
        role: str = "STUDENT",
        topics: Optional[Iterable[str]] = None,
        maxsize: int = 200,
    ) -> asyncio.Queue:
        norm_role = _normalize_role(role)
        topic_set = self._default_topics(norm_role, topics)
        queue: asyncio.Queue = asyncio.Queue(maxsize=maxsize)
        with self._lock:
            self._sse_meta[queue] = {
                "user_id": int(user_id),
                "role": norm_role,
                "topics": topic_set,
            }
            self._user_sse.setdefault(int(user_id), set()).add(queue)
            self._role_sse.setdefault(norm_role, set()).add(queue)
            for topic in topic_set:
                self._topic_sse.setdefault(topic, set()).add(queue)
        return queue

    def unregister_sse(self, queue: asyncio.Queue) -> None:
        with self._lock:
            info = self._sse_meta.pop(queue, None)
            if not info:
                return
            uid = info["user_id"]
            role = info["role"]
            if uid in self._user_sse:
                self._user_sse[uid].discard(queue)
                if not self._user_sse[uid]:
                    self._user_sse.pop(uid, None)
            if role in self._role_sse:
                self._role_sse[role].discard(queue)
                if not self._role_sse[role]:
                    self._role_sse.pop(role, None)
            for topic in list(info["topics"]):
                if topic in self._topic_sse:
                    self._topic_sse[topic].discard(queue)
                    if not self._topic_sse[topic]:
                        self._topic_sse.pop(topic, None)

    def subscribe_sse(self, queue: asyncio.Queue, topic: str) -> bool:
        clean = str(topic or "").strip()
        if not clean:
            return False
        with self._lock:
            info = self._sse_meta.get(queue)
            if not info:
                return False
            if clean.startswith("admin:") and info["role"] != "ADMIN":
                return False
            info["topics"].add(clean)
            self._topic_sse.setdefault(clean, set()).add(queue)
            return True

    def unsubscribe_sse(self, queue: asyncio.Queue, topic: str) -> bool:
        clean = str(topic or "").strip()
        if not clean:
            return False
        with self._lock:
            info = self._sse_meta.get(queue)
            if not info:
                return False
            info["topics"].discard(clean)
            if clean in self._topic_sse:
                self._topic_sse[clean].discard(queue)
                if not self._topic_sse[clean]:
                    self._topic_sse.pop(clean, None)
            return True

    # ------------------------------------------------------------------
    # Internal delivery helpers
    # ------------------------------------------------------------------
    def _push_sse_queue(self, queue: asyncio.Queue, envelope: Dict[str, Any]) -> bool:
        try:
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            queue.put_nowait(envelope)
            return True
        except Exception:
            return False

    async def _deliver_to_targets(
        self,
        ws_targets: Set[WebSocket],
        sse_targets: Set[asyncio.Queue],
        envelope: Dict[str, Any],
    ) -> int:
        delivered = 0
        dead_ws: List[WebSocket] = []

        for ws in list(ws_targets):
            try:
                await ws.send_json(envelope)
                delivered += 1
            except Exception:
                dead_ws.append(ws)

        for ws in dead_ws:
            self.disconnect_ws(ws)

        for queue in list(sse_targets):
            if self._push_sse_queue(queue, envelope):
                delivered += 1

        return delivered

    # ------------------------------------------------------------------
    # Async emitters
    # ------------------------------------------------------------------
    async def emit_to_user(
        self,
        user_id: int,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
    ) -> int:
        uid = int(user_id)
        envelope = build_event_envelope(event_type, payload)
        with self._lock:
            ws_targets = set(self._user_ws.get(uid, set()))
            sse_targets = set(self._user_sse.get(uid, set()))
        return await self._deliver_to_targets(ws_targets, sse_targets, envelope)

    async def emit_to_role(
        self,
        role: str,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
    ) -> int:
        norm_role = _normalize_role(role)
        envelope = build_event_envelope(event_type, payload)
        with self._lock:
            ws_targets = set(self._role_ws.get(norm_role, set()))
            sse_targets = set(self._role_sse.get(norm_role, set()))
        return await self._deliver_to_targets(ws_targets, sse_targets, envelope)

    async def emit_to_admins(
        self,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
    ) -> int:
        envelope = build_event_envelope(event_type, payload)
        with self._lock:
            ws_targets = set(self._role_ws.get("ADMIN", set())) | set(
                self._topic_ws.get("admin:telemetry", set())
            )
            sse_targets = set(self._role_sse.get("ADMIN", set())) | set(
                self._topic_sse.get("admin:telemetry", set())
            )
        return await self._deliver_to_targets(ws_targets, sse_targets, envelope)

    async def emit_to_topic(
        self,
        topic: str,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
        exclude_user_id: Optional[int] = None,
    ) -> int:
        clean = str(topic or "").strip()
        if not clean:
            return 0
        envelope = build_event_envelope(event_type, payload)
        with self._lock:
            ws_targets = set()
            for ws in self._topic_ws.get(clean, set()):
                info = self._ws_meta.get(ws)
                if exclude_user_id is not None and info and info["user_id"] == int(exclude_user_id):
                    continue
                ws_targets.add(ws)

            sse_targets = set()
            for q in self._topic_sse.get(clean, set()):
                info = self._sse_meta.get(q)
                if exclude_user_id is not None and info and info["user_id"] == int(exclude_user_id):
                    continue
                sse_targets.add(q)

        return await self._deliver_to_targets(ws_targets, sse_targets, envelope)

    async def emit_all(
        self,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
    ) -> int:
        envelope = build_event_envelope(event_type, payload)
        with self._lock:
            ws_targets = set(self._ws_meta.keys())
            sse_targets = set(self._sse_meta.keys())
        return await self._deliver_to_targets(ws_targets, sse_targets, envelope)

    # ------------------------------------------------------------------
    # Thread-safe synchronous publishers (for sync `def` routers)
    # ------------------------------------------------------------------
    def _schedule_coro(self, coro) -> bool:
        try:
            running_loop = asyncio.get_running_loop()
            if running_loop.is_running():
                running_loop.create_task(coro)
                return True
        except (RuntimeError, Exception):
            pass

        with self._lock:
            loop = self._loop

        if loop is None or loop.is_closed():
            try:
                coro.close()
            except Exception:
                pass
            return False

        try:
            loop.call_soon_threadsafe(asyncio.ensure_future, coro)
            return True
        except Exception as exc:
            logger.debug(f"[RealtimeEventHub] Failed to schedule sync publish: {exc}")
            try:
                coro.close()
            except Exception:
                pass
            return False

    def publish_user_sync(
        self,
        user_id: int,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
    ) -> bool:
        return self._schedule_coro(self.emit_to_user(user_id, event_type, payload))

    def publish_role_sync(
        self,
        role: str,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
    ) -> bool:
        return self._schedule_coro(self.emit_to_role(role, event_type, payload))

    def publish_admins_sync(
        self,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
    ) -> bool:
        return self._schedule_coro(self.emit_to_admins(event_type, payload))

    def publish_topic_sync(
        self,
        topic: str,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
        exclude_user_id: Optional[int] = None,
    ) -> bool:
        return self._schedule_coro(
            self.emit_to_topic(topic, event_type, payload, exclude_user_id=exclude_user_id)
        )

    def publish_all_sync(
        self,
        event_type: str,
        payload: Optional[Dict[str, Any]] = None,
    ) -> bool:
        return self._schedule_coro(self.emit_all(event_type, payload))

    def stats(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "ws_connections": len(self._ws_meta),
                "sse_subscribers": len(self._sse_meta),
                "active_users": len(set(self._user_ws.keys()) | set(self._user_sse.keys())),
                "topics": sorted(set(self._topic_ws.keys()) | set(self._topic_sse.keys())),
            }


event_hub = RealtimeEventHub()


def set_event_loop(loop: Optional[asyncio.AbstractEventLoop]) -> None:
    """Register the main asyncio event loop for thread-safe sync event publishing."""
    event_hub.set_event_loop(loop)


def record_and_push_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notif_type: str = "SYSTEM",
    link: Optional[str] = None,
    event_type: Optional[str] = None,
    payload: Optional[Dict[str, Any]] = None,
    meta_json: Optional[Dict[str, Any]] = None,
    commit: Optional[bool] = None,
) -> Optional[Notification]:
    """
    Persist a Notification row to DB without disrupting an in-progress caller transaction,
    then immediately push `NOTIFICATION` (and optional `event_type`) to `user_id`.
    """
    notif: Optional[Notification] = None
    serialized: Optional[Dict[str, Any]] = None
    was_in_tx = db.in_transaction()
    should_commit = (not was_in_tx) if commit is None else bool(commit)

    try:
        from app.models.user import User

        # Check if user exists before attempting insert to prevent foreign key constraint violations
        user_exists = db.query(User.id).filter(User.id == int(user_id)).first()
        if not user_exists:
            logger.warning(f"[Realtime] User {user_id} does not exist in DB, skipping notification persistence.")
            if should_commit and db.in_transaction():
                db.rollback()
            serialized = {
                "id": None,
                "user_id": int(user_id),
                "title": title,
                "message": message,
                "type": notif_type or "SYSTEM",
                "link": link,
                "is_read": False,
                "meta_json": meta_json if meta_json is not None else payload,
                "created_at": _utc_now_iso(),
            }
        else:
            with db.begin_nested():
                notif = Notification(
                    user_id=int(user_id),
                    title=title[:255],
                    message=message,
                    type=(notif_type or "SYSTEM")[:50],
                    link=link[:500] if link else None,
                    is_read=False,
                    meta_json=meta_json if meta_json is not None else payload,
                )
                db.add(notif)
                db.flush()

            if should_commit:
                db.commit()

            serialized = serialize_notification(notif)
    except Exception as exc:
        logger.warning(f"[Realtime] Failed to persist notification for user {user_id}: {exc}")
        if should_commit:
            try:
                db.rollback()
            except Exception:
                pass
        serialized = {
            "id": None,
            "user_id": int(user_id),
            "title": title,
            "message": message,
            "type": notif_type or "SYSTEM",
            "link": link,
            "is_read": False,
            "meta_json": meta_json if meta_json is not None else payload,
            "created_at": _utc_now_iso(),
        }

    event_hub.publish_user_sync(int(user_id), "NOTIFICATION", serialized)
    if event_type:
        event_hub.publish_user_sync(
            int(user_id),
            event_type,
            payload if payload is not None else serialized,
        )
    return notif
