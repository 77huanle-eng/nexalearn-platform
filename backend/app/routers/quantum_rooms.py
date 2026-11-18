"""
Router Quantum Spatial Rooms:
Quản lý phòng học không gian 3D & Watch Party lưu trữ MySQL và đồng bộ qua Realtime Event Hub.
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.services.quantum_room_service import QuantumRoomService

router = APIRouter(prefix="/api/v1/quantum-rooms", tags=["Quantum WebXR Rooms"])


class CreateRoomRequest(BaseModel):
    title: str = Field(..., min_length=1)
    xr_scene: Optional[str] = "NEURAL_LAB_3D"
    course_id: Optional[int] = None
    current_lesson_id: Optional[int] = None


class SpatialChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    ask_ai: bool = False


@router.get("")
@router.get("/")
def list_rooms(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy danh sách các phòng học đang hoạt động từ MySQL kèm số người online thực tế."""
    return QuantumRoomService.list_rooms(db)


@router.post("")
@router.post("/")
def create_room(
    req: CreateRoomRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tạo phòng học không gian / Watch Party mới và phát sóng ROOM_CREATED."""
    return QuantumRoomService.create_quantum_room(
        db=db,
        title=req.title,
        host_user=current_user,
        xr_scene=req.xr_scene or "NEURAL_LAB_3D",
        course_id=req.course_id,
        current_lesson_id=req.current_lesson_id,
    )


@router.post("/{room_id}/join")
def join_room(
    room_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tham gia phòng học, cập nhật presence và trả về trạng thái + 50 tin nhắn gần nhất + ws_url."""
    try:
        return QuantumRoomService.join_quantum_room(db=db, room_identifier=room_id, user=current_user)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/{room_id}/leave")
def leave_room(
    room_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Rời phòng học, đánh dấu offline và phát sóng ROOM_PRESENCE."""
    try:
        return QuantumRoomService.leave_quantum_room(db=db, room_identifier=room_id, user=current_user)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/{room_id}/chat")
def post_spatial_chat(
    room_id: str,
    req: SpatialChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lưu tin nhắn phòng học, gọi AI Mentor nếu có @ai/ask_ai và phát sóng ROOM_CHAT."""
    try:
        return QuantumRoomService.post_room_chat(
            db=db,
            room_identifier=room_id,
            user=current_user,
            message_text=req.message,
            ask_ai=req.ask_ai,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
