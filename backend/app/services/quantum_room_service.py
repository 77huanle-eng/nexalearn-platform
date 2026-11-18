"""
Spatial Learning Rooms Service:
Quản lý phòng học không gian 3D & Watch Party lưu trữ bền vững trên MySQL
(`study_rooms`, `study_room_participants`, `study_room_messages`) và đồng bộ Realtime Event Hub.
"""
from datetime import datetime, timezone
import logging
from typing import Any, Dict, List, Optional
import uuid

from sqlalchemy.orm import Session

from app.core.realtime import event_hub
from app.models.platform_sync import StudyRoom, StudyRoomMessage, StudyRoomParticipant
from app.models.user import User
from app.services.llm_service import LLMService

logger = logging.getLogger(__name__)


def _to_iso_utc(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat()
    return dt.isoformat()


class QuantumRoomService:
    @staticmethod
    def resolve_room(db: Session, room_identifier: str) -> Optional[StudyRoom]:
        clean = (room_identifier or "").strip()
        if not clean:
            return None
        room = db.query(StudyRoom).filter(StudyRoom.room_code == clean).first()
        if room is None and clean.isdigit():
            room = db.query(StudyRoom).filter(StudyRoom.id == int(clean)).first()
        return room

    @staticmethod
    def list_online_participants(db: Session, room_db_id: int) -> List[Dict[str, Any]]:
        rows = (
            db.query(StudyRoomParticipant, User.full_name, User.email)
            .join(User, User.id == StudyRoomParticipant.user_id)
            .filter(
                StudyRoomParticipant.room_id == room_db_id,
                StudyRoomParticipant.is_online == True,  # noqa: E712
            )
            .order_by(StudyRoomParticipant.joined_at.asc())
            .all()
        )
        return [
            {
                "user_id": int(part.user_id),
                "full_name": full_name or email,
                "role": part.role,
                "is_online": bool(part.is_online),
                "joined_at": _to_iso_utc(part.joined_at),
            }
            for part, full_name, email in rows
        ]

    @staticmethod
    def serialize_message(msg: StudyRoomMessage, room_code: str) -> Dict[str, Any]:
        return {
            "id": msg.id,
            "room_id": room_code,
            "user_id": msg.user_id,
            "sender_name": msg.sender_name,
            "sender_type": msg.sender_type,
            "is_ai": msg.sender_type == "AI",
            "message": msg.message,
            "user": msg.sender_name,
            "text": msg.message,
            "time": msg.created_at.strftime("%H:%M") if msg.created_at else datetime.now().strftime("%H:%M"),
            "created_at": _to_iso_utc(msg.created_at),
        }

    @classmethod
    def serialize_room(cls, db: Session, room: StudyRoom) -> Dict[str, Any]:
        db_participants = cls.list_online_participants(db, room.id)
        ws_members = event_hub.get_topic_members(f"room:{room.room_code}")
        online_user_ids = {p["user_id"] for p in db_participants} | {
            int(m["user_id"]) for m in ws_members if m.get("user_id") is not None
        }
        live_count = len(online_user_ids)
        return {
            "id": room.id,
            "room_id": room.room_code,
            "room_code": room.room_code,
            "title": room.title,
            "host": room.host_name,
            "host_user_id": room.host_user_id,
            "host_name": room.host_name,
            "xr_scene_type": room.xr_scene_type,
            "course_id": room.course_id,
            "current_lesson_id": room.current_lesson_id,
            "playback_state": room.playback_state,
            "playback_time": float(room.playback_time or 0.0),
            "playback_updated_at": _to_iso_utc(room.playback_updated_at),
            "active_students": live_count,
            "online_count": live_count,
            "participants": db_participants,
            "ws_url": f"/ws/v1/rooms/{room.room_code}",
            "is_active": bool(room.is_active),
            "created_at": _to_iso_utc(room.created_at),
        }

    @classmethod
    def list_rooms(cls, db: Session) -> List[Dict[str, Any]]:
        rooms = (
            db.query(StudyRoom)
            .filter(StudyRoom.is_active == True)  # noqa: E712
            .order_by(StudyRoom.created_at.desc(), StudyRoom.id.desc())
            .all()
        )
        return [cls.serialize_room(db, room) for room in rooms]

    @classmethod
    def create_quantum_room(
        cls,
        db: Session,
        title: str,
        host_user: User,
        xr_scene: str = "NEURAL_LAB_3D",
        course_id: Optional[int] = None,
        current_lesson_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        room_code = f"ROOM-{uuid.uuid4().hex[:6].upper()}"
        host_name = host_user.full_name or host_user.email or "Học viên"
        now_utc = datetime.utcnow()

        room = StudyRoom(
            room_code=room_code,
            title=(title or "").strip() or f"Phòng học {room_code}",
            host_user_id=host_user.id,
            host_name=host_name,
            xr_scene_type=(xr_scene or "NEURAL_LAB_3D").strip(),
            course_id=course_id,
            current_lesson_id=current_lesson_id,
            playback_state="paused",
            playback_time=0.0,
            playback_updated_at=now_utc,
            is_active=True,
        )
        db.add(room)
        db.flush()

        host_participant = StudyRoomParticipant(
            room_id=room.id,
            user_id=host_user.id,
            role="HOST",
            is_online=True,
            joined_at=now_utc,
            last_seen_at=now_utc,
        )
        db.add(host_participant)
        db.commit()
        db.refresh(room)

        room_data = cls.serialize_room(db, room)
        event_hub.publish_topic_sync("global", "ROOM_CREATED", {"room": room_data})
        return room_data

    @classmethod
    def join_quantum_room(
        cls,
        db: Session,
        room_identifier: str,
        user: User,
    ) -> Dict[str, Any]:
        room = cls.resolve_room(db, room_identifier)
        if room is None:
            raise LookupError(f"Không tìm thấy phòng học '{room_identifier}'.")

        now_utc = datetime.utcnow()
        participant = (
            db.query(StudyRoomParticipant)
            .filter(
                StudyRoomParticipant.room_id == room.id,
                StudyRoomParticipant.user_id == user.id,
            )
            .first()
        )
        if participant is None:
            participant = StudyRoomParticipant(
                room_id=room.id,
                user_id=user.id,
                role="HOST" if room.host_user_id == user.id else "PARTICIPANT",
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
            .filter(StudyRoomMessage.room_id == room.id)
            .order_by(StudyRoomMessage.created_at.desc(), StudyRoomMessage.id.desc())
            .limit(50)
            .all()
        )
        recent_msgs.reverse()

        room_data = cls.serialize_room(db, room)
        participants = room_data["participants"]
        messages = [cls.serialize_message(m, room.room_code) for m in recent_msgs]
        full_name = user.full_name or user.email or "Học viên"

        event_hub.publish_topic_sync(
            f"room:{room.room_code}",
            "ROOM_PRESENCE",
            {
                "room_id": room.room_code,
                "action": "join",
                "user_id": user.id,
                "full_name": full_name,
                "participants": participants,
            },
        )

        return {
            "room": room_data,
            "room_id": room.room_code,
            "room_code": room.room_code,
            "ws_url": f"/ws/v1/rooms/{room.room_code}",
            "participants": participants,
            "messages": messages,
        }

    @classmethod
    def leave_quantum_room(
        cls,
        db: Session,
        room_identifier: str,
        user: User,
    ) -> Dict[str, Any]:
        room = cls.resolve_room(db, room_identifier)
        if room is None:
            raise LookupError(f"Không tìm thấy phòng học '{room_identifier}'.")

        participant = (
            db.query(StudyRoomParticipant)
            .filter(
                StudyRoomParticipant.room_id == room.id,
                StudyRoomParticipant.user_id == user.id,
            )
            .first()
        )
        if participant is not None:
            participant.is_online = False
            participant.last_seen_at = datetime.utcnow()
            db.commit()

        participants = cls.list_online_participants(db, room.id)
        full_name = user.full_name or user.email or "Học viên"

        event_hub.publish_topic_sync(
            f"room:{room.room_code}",
            "ROOM_PRESENCE",
            {
                "room_id": room.room_code,
                "action": "leave",
                "user_id": user.id,
                "full_name": full_name,
                "participants": participants,
            },
        )

        return {
            "success": True,
            "room_id": room.room_code,
            "room_code": room.room_code,
            "participants": participants,
        }

    @classmethod
    def post_room_chat(
        cls,
        db: Session,
        room_identifier: str,
        user: User,
        message_text: str,
        ask_ai: Optional[bool] = None,
    ) -> Dict[str, Any]:
        room = cls.resolve_room(db, room_identifier)
        if room is None:
            raise LookupError(f"Không tìm thấy phòng học '{room_identifier}'.")

        clean_msg = (message_text or "").strip()
        if not clean_msg:
            raise ValueError("Nội dung tin nhắn không được để trống.")

        user_name = user.full_name or user.email or "Học viên"
        user_row = StudyRoomMessage(
            room_id=room.id,
            user_id=user.id,
            sender_name=user_name,
            sender_type="USER",
            message=clean_msg[:4000],
        )
        db.add(user_row)
        db.commit()
        db.refresh(user_row)

        user_msg_payload = cls.serialize_message(user_row, room.room_code)
        room_topic = f"room:{room.room_code}"
        event_hub.publish_topic_sync(room_topic, "ROOM_CHAT", user_msg_payload)

        should_invoke_ai = bool(ask_ai) or ("@ai" in clean_msg.lower()) or ("@mentor" in clean_msg.lower())
        ai_msg_payload = None
        if should_invoke_ai:
            try:
                llm = LLMService(tier="fast")
                reply_text = llm.generate_content(
                    prompt=(
                        f"Phòng học '{room.title}' (scene: {room.xr_scene_type}). "
                        f"Học viên {user_name} nhắn: '{clean_msg}'. "
                        "Hãy phản hồi ngắn gọn 1-3 câu với vai trò AI Mentor của phòng học."
                    ),
                    system_instruction="Bạn là NexaLearn Spatial AI Mentor. Thân thiện, chính xác, súc tích.",
                    tier="fast",
                    db=db,
                    user_id=user.id,
                    feature="study_room_ai_mentor",
                )
                ai_row = StudyRoomMessage(
                    room_id=room.id,
                    user_id=None,
                    sender_name="NexaLearn Spatial AI Mentor",
                    sender_type="AI",
                    message=reply_text[:4000],
                )
                db.add(ai_row)
                db.commit()
                db.refresh(ai_row)
                ai_msg_payload = cls.serialize_message(ai_row, room.room_code)
                event_hub.publish_topic_sync(room_topic, "ROOM_CHAT", ai_msg_payload)
            except Exception as exc:
                logger.warning(f"[QuantumRoomService] AI Mentor reply skipped: {exc}")

        return {
            "user_message": user_msg_payload,
            "ai_reply": ai_msg_payload,
        }
