"""
Router Diễn đàn học tập (Forums & Q&A Discussions) lưu trữ bền vững trên MySQL.
Hỗ trợ đặt câu hỏi theo khóa học / bài giảng, bình chọn 1-vote-per-user và AI Coach giải đáp.
"""
import logging
from typing import Any, Dict, Optional, Set

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.course import Course, Lesson
from app.models.platform_sync import LearningActivityEvent
from app.models.tool import ForumReply, ForumThread, ForumUpvote
from app.models.user import User
from app.services.llm_service import LLMService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/forums", tags=["Forums"])


class CreateThreadRequest(BaseModel):
    course_id: Optional[int] = None
    lesson_id: Optional[int] = None
    title: str = Field(..., min_length=5)
    content: str = Field(..., min_length=10)
    ask_ai: bool = True


class ReplyRequest(BaseModel):
    content: str = Field(..., min_length=3)
    ask_ai: bool = False


def _serialize_reply(reply: ForumReply) -> Dict[str, Any]:
    return {
        "id": reply.id,
        "thread_id": reply.thread_id,
        "author": reply.author_name,
        "author_role": reply.author_role,
        "is_ai": bool(reply.is_ai),
        "content": reply.content,
        "created_at": reply.created_at.isoformat() if reply.created_at else None,
    }


def _serialize_thread(thread: ForumThread, upvoted_ids: Optional[Set[int]] = None) -> Dict[str, Any]:
    return {
        "id": thread.id,
        "course_id": thread.course_id,
        "lesson_id": thread.lesson_id,
        "user_id": thread.user_id,
        "author": thread.author_name,
        "author_role": thread.author_role,
        "title": thread.title,
        "content": thread.content,
        "upvotes": thread.upvotes,
        "views": thread.views,
        "has_upvoted": bool(upvoted_ids and thread.id in upvoted_ids),
        "created_at": thread.created_at.isoformat() if thread.created_at else None,
        "replies": [_serialize_reply(r) for r in (thread.replies or [])],
    }


def _get_user_upvoted_thread_ids(db: Session, current_user: Optional[User]) -> Set[int]:
    if current_user is None:
        return set()
    rows = (
        db.query(ForumUpvote.thread_id)
        .filter(ForumUpvote.user_id == current_user.id)
        .all()
    )
    return {int(r[0]) for r in rows}


def _record_forum_activity(
    db: Session,
    user_id: int,
    action: str,
    thread: ForumThread,
    extra: Optional[Dict[str, Any]] = None,
) -> None:
    db.add(
        LearningActivityEvent(
            user_id=user_id,
            event_type=f"FORUM_{action.upper()}",
            course_id=thread.course_id,
            lesson_id=thread.lesson_id,
            metadata_json={"thread_id": thread.id, **(extra or {})},
        )
    )


@router.get("/threads")
def list_all_threads(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Lấy toàn bộ các cuộc thảo luận trên diễn đàn từ MySQL."""
    threads = (
        db.query(ForumThread)
        .options(joinedload(ForumThread.replies))
        .order_by(ForumThread.created_at.desc(), ForumThread.id.desc())
        .all()
    )
    upvoted_ids = _get_user_upvoted_thread_ids(db, current_user)
    return [_serialize_thread(t, upvoted_ids) for t in threads]


@router.get("/threads/{thread_id}")
def get_thread_detail(
    thread_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Lấy chi tiết bài thảo luận kèm danh sách phản hồi và tăng lượt xem."""
    thread = (
        db.query(ForumThread)
        .options(joinedload(ForumThread.replies))
        .filter(ForumThread.id == thread_id)
        .first()
    )
    if not thread:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết.")

    thread.views = int(thread.views or 0) + 1
    db.commit()
    db.refresh(thread)

    upvoted_ids = _get_user_upvoted_thread_ids(db, current_user)
    serialized = _serialize_thread(thread, upvoted_ids)
    event_hub.publish_topic_sync(
        "forum",
        "FORUM_THREAD_UPDATED",
        {
            "action": "view",
            "thread_id": thread.id,
            "views": thread.views,
            "thread": serialized,
        },
    )
    return serialized


@router.post("/threads")
def create_global_thread(
    req: CreateThreadRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tạo câu hỏi thảo luận mới và lưu vào MySQL."""
    if req.course_id is not None:
        course = db.query(Course).filter(Course.id == req.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Không tìm thấy khóa học.")
    if req.lesson_id is not None:
        lesson = db.query(Lesson).filter(Lesson.id == req.lesson_id).first()
        if not lesson:
            raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")

    role_val = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
    thread = ForumThread(
        course_id=req.course_id,
        lesson_id=req.lesson_id,
        user_id=current_user.id,
        author_name=current_user.full_name or current_user.email,
        author_role=role_val,
        title=req.title.strip(),
        content=req.content.strip(),
        upvotes=1,
        views=1,
    )
    db.add(thread)
    db.flush()

    # Người tạo tự động tính 1 upvote hợp lệ trong bảng ForumUpvote
    db.add(ForumUpvote(thread_id=thread.id, user_id=current_user.id))

    ai_reply_obj = None
    if req.ask_ai:
        try:
            llm = LLMService(tier="fast")
            if not llm.is_mock:
                ai_reply_text = llm.generate_content(
                    prompt=f"Câu hỏi: {req.title}\nNội dung: {req.content}\nHãy trả lời súc tích và chuyên nghiệp.",
                    system_instruction="Bạn là AI Coach hỗ trợ giải đáp học tập trên diễn đàn.",
                    tier="fast",
                    db=db,
                    user_id=current_user.id,
                    feature="forum_ai_coach",
                )
                ai_reply = ForumReply(
                    thread_id=thread.id,
                    user_id=None,
                    author_name="NexaLearn AI Coach 🤖",
                    author_role="AI_BOT",
                    is_ai=True,
                    content=ai_reply_text,
                )
                db.add(ai_reply)
                db.flush()
                ai_reply_obj = _serialize_reply(ai_reply)
        except Exception as exc:
            logger.warning(f"[Forums] AI auto-reply skipped: {exc}")

    _record_forum_activity(
        db,
        current_user.id,
        "THREAD_CREATED",
        thread,
        extra={"title": thread.title, "has_ai_reply": bool(ai_reply_obj)},
    )
    db.commit()
    db.refresh(thread)
    thread_loaded = (
        db.query(ForumThread)
        .options(joinedload(ForumThread.replies))
        .filter(ForumThread.id == thread.id)
        .first()
    )
    serialized_thread = _serialize_thread(thread_loaded, {thread.id})
    event_hub.publish_topic_sync(
        "forum",
        "FORUM_UPDATED",
        {
            "action": "thread_created",
            "thread_id": thread.id,
            "thread": serialized_thread,
            "reply": ai_reply_obj,
        },
    )
    if ai_reply_obj:
        record_and_push_notification(
            db,
            user_id=current_user.id,
            title="AI Coach đã phản hồi bài viết của bạn",
            message=f"NexaLearn AI Coach vừa giải đáp câu hỏi \"{thread.title}\".",
            notif_type="FORUM_REPLY",
            link=f"/forums?thread={thread.id}",
            payload={"thread_id": thread.id, "reply": ai_reply_obj},
        )
    return serialized_thread


@router.post("/threads/{thread_id}/upvote")
def upvote_thread(
    thread_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Bình chọn hữu ích cho bài viết (mỗi tài khoản chỉ được bình chọn 1 lần/bài viết)."""
    thread = (
        db.query(ForumThread)
        .options(joinedload(ForumThread.replies))
        .filter(ForumThread.id == thread_id)
        .first()
    )
    if not thread:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết.")

    existing_vote = (
        db.query(ForumUpvote)
        .filter(ForumUpvote.thread_id == thread_id, ForumUpvote.user_id == current_user.id)
        .first()
    )
    if existing_vote:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bạn đã bình chọn bài viết này rồi.",
        )

    vote = ForumUpvote(thread_id=thread_id, user_id=current_user.id)
    db.add(vote)
    try:
        thread.upvotes = int(thread.upvotes or 0) + 1
        _record_forum_activity(
            db,
            current_user.id,
            "UPVOTE",
            thread,
            extra={"upvotes": thread.upvotes},
        )
        db.commit()
        db.refresh(thread)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bạn đã bình chọn bài viết này rồi.",
        )

    serialized_thread = _serialize_thread(thread, {thread_id})
    event_hub.publish_topic_sync(
        "forum",
        "FORUM_UPDATED",
        {
            "action": "thread_upvoted",
            "thread_id": thread_id,
            "upvotes": thread.upvotes,
            "thread": serialized_thread,
        },
    )
    return {"success": True, "thread_id": thread_id, "upvotes": thread.upvotes}


@router.post("/threads/{thread_id}/replies")
def add_thread_reply(
    thread_id: int,
    req: ReplyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Thêm câu trả lời mới vào bài thảo luận trên MySQL."""
    thread = db.query(ForumThread).filter(ForumThread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết.")

    role_val = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
    new_reply = ForumReply(
        thread_id=thread_id,
        user_id=current_user.id,
        author_name=current_user.full_name or current_user.email,
        author_role=role_val,
        is_ai=False,
        content=req.content.strip(),
    )
    db.add(new_reply)
    db.flush()

    ai_reply_obj = None
    if req.ask_ai:
        try:
            llm = LLMService(tier="fast")
            if not llm.is_mock:
                ai_text = llm.generate_content(
                    prompt=f"Câu hỏi gốc: {thread.title}\nThảo luận: {req.content}\nHãy đưa ra câu trả lời giải thích học thuật sâu sắc.",
                    system_instruction="Bạn là NexaLearn AI Coach — Trợ giảng AI của hệ thống học tập NexaLearn hỗ trợ giải đáp học tập chi tiết.",
                    tier="fast",
                    db=db,
                    user_id=current_user.id,
                    feature="forum_ai_coach",
                )
                ai_reply = ForumReply(
                    thread_id=thread_id,
                    user_id=None,
                    author_name="NexaLearn AI Coach 🤖",
                    author_role="AI_BOT",
                    is_ai=True,
                    content=ai_text,
                )
                db.add(ai_reply)
                db.flush()
                ai_reply_obj = _serialize_reply(ai_reply)
        except Exception as exc:
            logger.warning(f"[Forums] AI reply skipped: {exc}")

    _record_forum_activity(
        db,
        current_user.id,
        "REPLY",
        thread,
        extra={"reply_id": new_reply.id, "has_ai_reply": bool(ai_reply_obj)},
    )
    db.commit()
    db.refresh(new_reply)

    thread_loaded = (
        db.query(ForumThread)
        .options(joinedload(ForumThread.replies))
        .filter(ForumThread.id == thread_id)
        .first()
    )
    upvoted_ids = _get_user_upvoted_thread_ids(db, current_user)
    serialized_reply = _serialize_reply(new_reply)
    serialized_thread = _serialize_thread(thread_loaded, upvoted_ids)

    event_hub.publish_topic_sync(
        "forum",
        "FORUM_UPDATED",
        {
            "action": "reply_created",
            "thread_id": thread_id,
            "reply": serialized_reply,
            "ai_reply": ai_reply_obj,
            "thread": serialized_thread,
        },
    )

    if thread.user_id is not None:
        if thread.user_id != current_user.id:
            record_and_push_notification(
                db,
                user_id=thread.user_id,
                title="Có phản hồi mới trên bài viết của bạn",
                message=f"{new_reply.author_name} đã trả lời trong \"{thread.title}\".",
                notif_type="FORUM_REPLY",
                link=f"/forums?thread={thread_id}",
                payload={"thread_id": thread_id, "reply": serialized_reply},
            )
        if ai_reply_obj:
            record_and_push_notification(
                db,
                user_id=thread.user_id,
                title="AI Coach đã trả lời bài viết của bạn",
                message=f"NexaLearn AI Coach vừa bổ sung giải đáp trong \"{thread.title}\".",
                notif_type="FORUM_REPLY",
                link=f"/forums?thread={thread_id}",
                payload={"thread_id": thread_id, "reply": ai_reply_obj},
            )

    return {
        "success": True,
        "reply": serialized_reply,
        "ai_reply": ai_reply_obj,
        "thread": serialized_thread,
    }


@router.get("/courses/{course_id}")
def get_course_threads(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Lấy danh sách các bài thảo luận của khóa học từ MySQL."""
    threads = (
        db.query(ForumThread)
        .options(joinedload(ForumThread.replies))
        .filter(ForumThread.course_id == course_id)
        .order_by(ForumThread.created_at.desc(), ForumThread.id.desc())
        .all()
    )
    upvoted_ids = _get_user_upvoted_thread_ids(db, current_user)
    return [_serialize_thread(t, upvoted_ids) for t in threads]


@router.post("/courses/{course_id}")
def create_course_thread(
    course_id: int,
    req: CreateThreadRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tạo thảo luận mới trong khóa học."""
    req.course_id = course_id
    return create_global_thread(req=req, current_user=current_user, db=db)
