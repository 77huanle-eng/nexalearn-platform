"""
HUTECH AI Agent Platform - FastAPI Main Application
Entry point: uvicorn app.main:app --host 127.0.0.1 --port 8000
"""
import asyncio
from datetime import datetime, timezone
import json
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, ORJSONResponse
from fastapi.staticfiles import StaticFiles

import app.models  # noqa: F401 - đảm bảo nạp đủ ORM models
from app.core import realtime
from app.core.config import settings
from app.core.realtime import event_hub
from app.core.security import _decode_access_user
from app.db.session import SessionLocal, engine
from app.models import ensure_sync_schema
from app.models.platform_sync import StudyRoom, StudyRoomMessage, StudyRoomParticipant
from app.models.user import User
from app.routers.admin import router as admin_router
from app.routers.agents_stream import router as agents_stream_router
from app.routers.artifacts import router as artifacts_router
from app.routers.auth import router as auth_router
from app.routers.courses import router as courses_router
from app.routers.crawler import router as crawler_router
from app.routers.curriculum import router as curriculum_router
from app.routers.degrees import router as degrees_router
from app.routers.events import router as events_router
from app.routers.forums import router as forums_router
from app.routers.health import router as health_router
from app.routers.learning_tools import router as learning_tools_router
from app.routers.notifications import router as notifications_router
from app.routers.partners import router as partners_router
from app.routers.payment import router as payment_router
from app.routers.quantum_rooms import router as quantum_rooms_router
from app.routers.quizzes import router as quizzes_router
from app.routers.sandbox import router as sandbox_router
from app.routers.tasks import router as tasks_router
from app.routers.thesis import router as thesis_router
from app.routers.videos import router as videos_router


@asynccontextmanager
async def lifespan(application: FastAPI):
    """
    Startup: Đồng bộ bảng & cột MySQL an toàn, gắn event loop cho RealtimeEventHub, chuẩn bị thư mục lưu trữ.
    Shutdown: Gỡ event loop và đóng connection pool.
    """
    print(f"[*] Starting {settings.PROJECT_NAME}...")
    print(f"[*] Environment: {settings.ENVIRONMENT}")
    print(f"[*] Connecting to MySQL at {settings.DB_HOST}:{settings.DB_PORT}/{settings.DB_NAME}")

    base_storage = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "storage")
    for sub in ["artifacts", "audios", "videos", "certificates", "subtitles", "avatars"]:
        os.makedirs(os.path.join(base_storage, sub), exist_ok=True)

    realtime.set_event_loop(asyncio.get_running_loop())
    sync_result = ensure_sync_schema(engine)
    print(f"[+] Database tables synced successfully: {sync_result}")
    print("[+] API docs available at: http://127.0.0.1:8000/docs")

    yield

    realtime.set_event_loop(None)
    engine.dispose()
    print("[*] Application shutdown complete")


app = FastAPI(
    title=settings.PROJECT_NAME,
    description=(
        "Hệ thống AI Agent tự động lập kế hoạch và thực thi nhiệm vụ đa bước kết hợp nền tảng Coursera Coach AI (HUTECH).\n\n"
        "**Tính năng chuẩn hóa theo tài liệu kiến trúc:**\n"
        "- **Identity & Access**: Xác thực JWT, phân quyền RBAC (STUDENT, INSTRUCTOR, ADMIN), kiểm soát Quota\n"
        "- **Task Management & Planning**: Lập kế hoạch AI với Anthropic Claude\n"
        "- **Agent Execution Engine**: Điều phối LangGraph StateGraph đa bước có Checkpointing\n"
        "- **Web Research & Grounding**: Thu thập và kiểm tra trùng lặp nguồn URL\n"
        "- **Artifacts Deliverables**: Tạo Word, Excel, PDF và tải file an toàn có kiểm tra SHA-256 Checksum\n"
        "- **Human-in-the-Loop & Delivery**: Cổng phê duyệt và kích hoạt Webhook n8n gửi Email\n"
        "- **Online Courseware & Streaming**: Quản lý khóa học, bài học, Streaming video HTTP 206, phụ đề VTT\n"
        "- **Smart Learning Tools**: Tóm tắt bài học, Podcast TTS, Flashcards/Mindmap, Trợ lý Coursera Coach AI\n"
        "- **Assessment & Certifications**: Trắc nghiệm tính điểm, tự động cấp Chứng chỉ hoàn thành PDF\n"
        "- **Q&A Discussion Forums**: Diễn đàn trao đổi lưu trữ MySQL có AI Coach hỗ trợ giải đáp\n"
        "- **Quantum WebXR Rooms**: Phòng học không gian 3D và mô phỏng QKD BB84\n"
    ),
    version="2.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    default_response_class=ORJSONResponse,
)

# CORS Middleware (Không dùng wildcard '*' chung với allow_credentials=True)
allowed_origins = [origin for origin in (settings.CORS_ORIGINS or []) if origin and origin != "*"]
for local_origin in [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]:
    if local_origin not in allowed_origins:
        allowed_origins.append(local_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Range", "Accept-Ranges", "Content-Disposition", "Content-Length", "Authorization"],
)


# Swarm WebSocket Manager
class SwarmConnectionManager:
    def __init__(self):
        self.active_connections = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception:
                pass


swarm_manager = SwarmConnectionManager()


@app.websocket("/ws/v1/swarms")
async def swarm_ws_endpoint(
    websocket: WebSocket,
    token: str = Query(default=""),
):
    raw_token = token.strip()
    if not raw_token:
        auth_header = websocket.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            raw_token = auth_header[7:].strip()

    db = SessionLocal()
    try:
        user = _decode_access_user(raw_token, db) if raw_token else None
    finally:
        db.close()

    if user is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await swarm_manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
                continue
            try:
                parsed = json.loads(data)
                if isinstance(parsed, dict) and parsed.get("type") == "ping":
                    await websocket.send_json({"type": "pong"})
                    continue
            except Exception:
                pass
            await swarm_manager.broadcast({
                "type": "SWARM_UPDATE",
                "user_id": user.id,
                "data": data,
            })
    except WebSocketDisconnect:
        swarm_manager.disconnect(websocket)


def _extract_ws_token(websocket: WebSocket, query_token: str) -> str:
    raw = (query_token or "").strip()
    if raw:
        return raw
    auth_header = websocket.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return ""


def _authenticate_ws_user(websocket: WebSocket, query_token: str):
    raw_token = _extract_ws_token(websocket, query_token)
    if not raw_token:
        return None
    db = SessionLocal()
    try:
        user = _decode_access_user(raw_token, db)
        if user is None:
            return None
        role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
        return {
            "id": int(user.id),
            "role": role_str,
            "full_name": user.full_name or user.email,
            "email": user.email,
        }
    finally:
        db.close()


@app.websocket("/ws/v1/events")
async def realtime_events_ws(
    websocket: WebSocket,
    token: str = Query(default=""),
    topics: str = Query(default=""),
):
    """
    Unified realtime WebSocket hub for per-user notifications, wallet/learning sync,
    topic subscriptions (`global`, `catalog`, `forum`, `leaderboard`, `room:<id>`, `admin:telemetry`).
    """
    auth_user = _authenticate_ws_user(websocket, token)
    if auth_user is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    requested_topics = [t.strip() for t in (topics or "").split(",") if t.strip()]
    subscribed = await event_hub.connect_ws(
        websocket,
        user_id=auth_user["id"],
        role=auth_user["role"],
        topics=requested_topics,
        meta={"full_name": auth_user["full_name"]},
    )

    try:
        await websocket.send_json({
            "type": "CONNECTED",
            "event": "CONNECTED",
            "data": {
                "user_id": auth_user["id"],
                "role": auth_user["role"],
                "topics": sorted(subscribed),
            },
            "ts": datetime.now(timezone.utc).isoformat(),
        })

        while True:
            raw = await websocket.receive_text()
            if raw.strip().lower() == "ping":
                await websocket.send_json({
                    "type": "PONG",
                    "event": "PONG",
                    "ts": datetime.now(timezone.utc).isoformat(),
                })
                continue

            try:
                msg = json.loads(raw)
            except Exception:
                continue

            if not isinstance(msg, dict):
                continue

            msg_type = str(msg.get("type") or msg.get("action") or "").strip().upper()
            if msg_type == "PING":
                await websocket.send_json({
                    "type": "PONG",
                    "event": "PONG",
                    "ts": datetime.now(timezone.utc).isoformat(),
                })
            elif msg_type == "SUBSCRIBE":
                targets = msg.get("topics") if isinstance(msg.get("topics"), list) else [msg.get("topic")]
                added = []
                for t in targets:
                    if t and event_hub.subscribe_ws(websocket, str(t)):
                        added.append(str(t).strip())
                await websocket.send_json({
                    "type": "SUBSCRIBED",
                    "event": "SUBSCRIBED",
                    "data": {"topics": added},
                    "ts": datetime.now(timezone.utc).isoformat(),
                })
            elif msg_type == "UNSUBSCRIBE":
                targets = msg.get("topics") if isinstance(msg.get("topics"), list) else [msg.get("topic")]
                removed = []
                for t in targets:
                    if t and event_hub.unsubscribe_ws(websocket, str(t)):
                        removed.append(str(t).strip())
                await websocket.send_json({
                    "type": "UNSUBSCRIBED",
                    "event": "UNSUBSCRIBED",
                    "data": {"topics": removed},
                    "ts": datetime.now(timezone.utc).isoformat(),
                })
    except WebSocketDisconnect:
        pass
    finally:
        event_hub.disconnect_ws(websocket)


def _get_or_create_study_room(db, room_identifier: str, auth_user: dict) -> StudyRoom:
    room = db.query(StudyRoom).filter(StudyRoom.room_code == room_identifier).first()
    if room is None and room_identifier.isdigit():
        room = db.query(StudyRoom).filter(StudyRoom.id == int(room_identifier)).first()
    if room is None:
        room = StudyRoom(
            room_code=room_identifier[:64],
            title=f"Study Room {room_identifier[:64]}",
            host_user_id=auth_user["id"],
            host_name=auth_user["full_name"],
            is_active=True,
        )
        db.add(room)
        db.commit()
        db.refresh(room)
    return room


def _list_room_participants(db, room_db_id: int):
    rows = (
        db.query(StudyRoomParticipant, User.full_name, User.email)
        .join(User, User.id == StudyRoomParticipant.user_id)
        .filter(StudyRoomParticipant.room_id == room_db_id, StudyRoomParticipant.is_online == True)  # noqa: E712
        .order_by(StudyRoomParticipant.joined_at.asc())
        .all()
    )
    return [
        {
            "user_id": part.user_id,
            "full_name": full_name or email,
            "role": part.role,
            "is_online": bool(part.is_online),
        }
        for part, full_name, email in rows
    ]


@app.websocket("/ws/v1/rooms/{room_id}")
async def study_room_ws(
    websocket: WebSocket,
    room_id: str,
    token: str = Query(default=""),
):
    """
    Room-scoped Watch Party & Study Room WebSocket:
    - Broadcasts room presence (`ROOM_PRESENCE`)
    - Persists and broadcasts live chat (`ROOM_CHAT` -> `study_room_messages`)
    - Persists and broadcasts Watch Party playback (`ROOM_PLAYBACK` -> `study_rooms`)
    """
    auth_user = _authenticate_ws_user(websocket, token)
    if auth_user is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    clean_room_id = (room_id or "").strip()
    if not clean_room_id:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    db = SessionLocal()
    try:
        room = _get_or_create_study_room(db, clean_room_id, auth_user)
        room_db_id = int(room.id)
        room_code = room.room_code

        participant = (
            db.query(StudyRoomParticipant)
            .filter(
                StudyRoomParticipant.room_id == room_db_id,
                StudyRoomParticipant.user_id == auth_user["id"],
            )
            .first()
        )
        now_utc = datetime.utcnow()
        if participant is None:
            participant = StudyRoomParticipant(
                room_id=room_db_id,
                user_id=auth_user["id"],
                role="HOST" if room.host_user_id == auth_user["id"] else "PARTICIPANT",
                is_online=True,
                joined_at=now_utc,
                last_seen_at=now_utc,
            )
            db.add(participant)
        else:
            participant.is_online = True
            participant.last_seen_at = now_utc
        db.commit()

        recent_msgs = (
            db.query(StudyRoomMessage)
            .filter(StudyRoomMessage.room_id == room_db_id)
            .order_by(StudyRoomMessage.created_at.desc(), StudyRoomMessage.id.desc())
            .limit(50)
            .all()
        )
        recent_msgs.reverse()

        initial_state = {
            "room": {
                "id": room_db_id,
                "room_code": room_code,
                "title": room.title,
                "host_user_id": room.host_user_id,
                "host_name": room.host_name,
                "xr_scene_type": room.xr_scene_type,
                "course_id": room.course_id,
                "current_lesson_id": room.current_lesson_id,
                "playback_state": room.playback_state,
                "playback_time": float(room.playback_time or 0.0),
            },
            "participants": _list_room_participants(db, room_db_id),
            "messages": [
                {
                    "id": m.id,
                    "room_id": room_code,
                    "user_id": m.user_id,
                    "sender_name": m.sender_name,
                    "sender_type": m.sender_type,
                    "message": m.message,
                    "created_at": m.created_at.replace(tzinfo=timezone.utc).isoformat()
                    if m.created_at and m.created_at.tzinfo is None
                    else (m.created_at.isoformat() if m.created_at else None),
                }
                for m in recent_msgs
            ],
        }
    finally:
        db.close()

    room_topic = f"room:{room_code}"
    ws_topics = {room_topic}
    if clean_room_id != room_code:
        ws_topics.add(f"room:{clean_room_id}")

    await event_hub.connect_ws(
        websocket,
        user_id=auth_user["id"],
        role=auth_user["role"],
        topics=ws_topics,
        meta={"full_name": auth_user["full_name"], "room_code": room_code},
    )

    try:
        await websocket.send_json({
            "type": "ROOM_STATE",
            "event": "ROOM_STATE",
            "data": initial_state,
            "ts": datetime.now(timezone.utc).isoformat(),
        })
        await event_hub.emit_to_topic(
            room_topic,
            "ROOM_PRESENCE",
            {
                "room_id": room_code,
                "action": "join",
                "user_id": auth_user["id"],
                "full_name": auth_user["full_name"],
                "participants": initial_state["participants"],
            },
        )

        while True:
            raw = await websocket.receive_text()
            if raw.strip().lower() == "ping":
                await websocket.send_json({
                    "type": "PONG",
                    "event": "PONG",
                    "ts": datetime.now(timezone.utc).isoformat(),
                })
                continue

            try:
                msg = json.loads(raw)
            except Exception:
                continue
            if not isinstance(msg, dict):
                continue

            msg_type = str(msg.get("type") or "").strip().upper()
            action = str(msg.get("action") or "").strip().lower()

            if msg_type == "PING" or action == "ping":
                await websocket.send_json({
                    "type": "PONG",
                    "event": "PONG",
                    "ts": datetime.now(timezone.utc).isoformat(),
                })
                continue

            if msg_type in ("PLAYBACK", "SYNC_PLAYBACK", "WATCH_PARTY") or action in ("play", "pause", "seek", "lesson"):
                playback_action = action or str(msg.get("playback_action") or "").strip().lower()
                if playback_action not in ("play", "pause", "seek", "lesson"):
                    continue

                raw_time = msg.get("time")
                raw_lesson_id = msg.get("lesson_id")

                msg_db = SessionLocal()
                try:
                    room_row = msg_db.query(StudyRoom).filter(StudyRoom.id == room_db_id).first()
                    if room_row is not None:
                        if playback_action == "play":
                            room_row.playback_state = "playing"
                        elif playback_action == "pause":
                            room_row.playback_state = "paused"
                        if raw_time is not None:
                            try:
                                room_row.playback_time = max(0.0, float(raw_time))
                            except (TypeError, ValueError):
                                pass
                        if raw_lesson_id is not None:
                            try:
                                room_row.current_lesson_id = int(raw_lesson_id)
                            except (TypeError, ValueError):
                                pass
                        room_row.playback_updated_at = datetime.utcnow()
                        msg_db.commit()
                        msg_db.refresh(room_row)

                        playback_payload = {
                            "room_id": room_code,
                            "action": playback_action,
                            "time": float(room_row.playback_time or 0.0),
                            "lesson_id": room_row.current_lesson_id,
                            "playback_state": room_row.playback_state,
                            "playback_time": float(room_row.playback_time or 0.0),
                            "current_lesson_id": room_row.current_lesson_id,
                            "updated_by": {
                                "user_id": auth_user["id"],
                                "full_name": auth_user["full_name"],
                            },
                        }
                        await event_hub.emit_to_topic(
                            room_topic,
                            "ROOM_PLAYBACK",
                            playback_payload,
                        )
                finally:
                    msg_db.close()
                continue

            chat_text = str(msg.get("message") or msg.get("text") or "").strip()
            if msg_type == "CHAT" or action == "chat" or chat_text:
                if not chat_text:
                    continue
                msg_db = SessionLocal()
                try:
                    chat_row = StudyRoomMessage(
                        room_id=room_db_id,
                        user_id=auth_user["id"],
                        sender_name=auth_user["full_name"],
                        sender_type="USER",
                        message=chat_text[:4000],
                    )
                    msg_db.add(chat_row)
                    msg_db.commit()
                    msg_db.refresh(chat_row)

                    chat_payload = {
                        "id": chat_row.id,
                        "room_id": room_code,
                        "user_id": auth_user["id"],
                        "sender_name": chat_row.sender_name,
                        "sender_type": chat_row.sender_type,
                        "message": chat_row.message,
                        "created_at": chat_row.created_at.replace(tzinfo=timezone.utc).isoformat()
                        if chat_row.created_at and chat_row.created_at.tzinfo is None
                        else datetime.now(timezone.utc).isoformat(),
                    }
                finally:
                    msg_db.close()

                await event_hub.emit_to_topic(room_topic, "ROOM_CHAT", chat_payload)
    except WebSocketDisconnect:
        pass
    finally:
        event_hub.disconnect_ws(websocket)
        leave_db = SessionLocal()
        try:
            part = (
                leave_db.query(StudyRoomParticipant)
                .filter(
                    StudyRoomParticipant.room_id == room_db_id,
                    StudyRoomParticipant.user_id == auth_user["id"],
                )
                .first()
            )
            if part is not None:
                part.is_online = False
                part.last_seen_at = datetime.utcnow()
                leave_db.commit()
            remaining = _list_room_participants(leave_db, room_db_id)
        finally:
            leave_db.close()

        await event_hub.emit_to_topic(
            room_topic,
            "ROOM_PRESENCE",
            {
                "room_id": room_code,
                "action": "leave",
                "user_id": auth_user["id"],
                "full_name": auth_user["full_name"],
                "participants": remaining,
            },
        )


# Chỉ mount các thư mục tĩnh công khai (/static/audios, /static/avatars), không lộ artifacts/certificates
storage_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "storage")
for public_sub in ["audios", "avatars"]:
    sub_dir = os.path.join(storage_path, public_sub)
    os.makedirs(sub_dir, exist_ok=True)
    app.mount(f"/static/{public_sub}", StaticFiles(directory=sub_dir), name=f"static-{public_sub}")

# Đăng ký toàn bộ Routers
app.include_router(health_router)
app.include_router(auth_router)
app.include_router(tasks_router)
app.include_router(artifacts_router)
app.include_router(admin_router)
app.include_router(courses_router)
app.include_router(videos_router)
app.include_router(quizzes_router)
app.include_router(learning_tools_router)
app.include_router(forums_router)
app.include_router(curriculum_router)
app.include_router(thesis_router)
app.include_router(sandbox_router)
app.include_router(agents_stream_router)
app.include_router(payment_router)
app.include_router(crawler_router)
app.include_router(quantum_rooms_router)
app.include_router(notifications_router)
app.include_router(events_router)
app.include_router(degrees_router)
app.include_router(partners_router)

# Phục vụ trực tiếp bản build Frontend React + PWA khi deploy full-stack (Docker / Railway)
_frontend_dist_dir = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend_dist"
)
_frontend_index_file = os.path.join(_frontend_dist_dir, "index.html")
_has_bundled_frontend = os.path.isfile(_frontend_index_file)

if _has_bundled_frontend:
    for _sub in ("assets", "icons"):
        _sub_path = os.path.join(_frontend_dist_dir, _sub)
        if os.path.isdir(_sub_path):
            app.mount(f"/{_sub}", StaticFiles(directory=_sub_path), name=f"frontend-{_sub}")


_NO_CACHE_HEADERS = {"Cache-Control": "no-cache, no-store, must-revalidate"}


@app.get("/", include_in_schema=False)
def root():
    if _has_bundled_frontend:
        return FileResponse(_frontend_index_file, headers=_NO_CACHE_HEADERS)
    return {
        "project": settings.PROJECT_NAME,
        "docs": "/docs",
        "health": "/health",
        "api": {
            "auth": f"{settings.API_V1_STR}/auth",
            "courses": f"{settings.API_V1_STR}/courses",
            "videos": f"{settings.API_V1_STR}/videos",
            "quizzes": f"{settings.API_V1_STR}/quizzes",
            "learning_tools": f"{settings.API_V1_STR}/learning-tools",
            "forums": f"{settings.API_V1_STR}/forums",
            "curriculum": f"{settings.API_V1_STR}/curriculum",
            "thesis": f"{settings.API_V1_STR}/thesis",
            "sandbox": f"{settings.API_V1_STR}/sandbox",
            "tasks": f"{settings.API_V1_STR}/tasks",
            "artifacts": f"{settings.API_V1_STR}/artifacts",
            "crawler": f"{settings.API_V1_STR}/crawler",
            "payment": f"{settings.API_V1_STR}/payment",
            "quantum_rooms": f"{settings.API_V1_STR}/quantum-rooms",
            "notifications": f"{settings.API_V1_STR}/notifications",
            "events": f"{settings.API_V1_STR}/events",
            "degrees": f"{settings.API_V1_STR}/degrees",
            "partners": f"{settings.API_V1_STR}/partners",
            "admin": f"{settings.API_V1_STR}/admin",
        },
    }


if _has_bundled_frontend:
    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        # Không chặn các tiền tố API/WS/static/docs
        if full_path.startswith(("api/", "ws/", "static/", "docs", "redoc", "openapi.json")):
            return ORJSONResponse({"detail": "Not Found"}, status_code=404)
        candidate = os.path.normpath(os.path.join(_frontend_dist_dir, full_path))
        if candidate.startswith(os.path.normpath(_frontend_dist_dir)) and os.path.isfile(candidate):
            if os.path.basename(candidate) in ("sw.js", "index.html", "manifest.webmanifest"):
                return FileResponse(candidate, headers=_NO_CACHE_HEADERS)
            return FileResponse(candidate)
        return FileResponse(_frontend_index_file, headers=_NO_CACHE_HEADERS)
