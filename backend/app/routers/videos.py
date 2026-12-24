"""
Router quản lý Video, Streaming HTTP 206, Phụ đề WebVTT, Tiến độ xem và Ghi chú video.
Hỗ trợ cả endpoint theo video_id và theo lesson_id.
"""
import os
import re
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, File, HTTPException, Header, Response, Request, Query, UploadFile, status
from fastapi.responses import StreamingResponse, PlainTextResponse, RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.plans import is_lesson_free_preview, is_user_vip_active, resolve_video_url_meta
from app.core.realtime import event_hub
from app.core.security import _decode_access_user, get_current_user, get_optional_current_user, require_instructor
from app.models.user import User, UserRole
from app.models.video import VideoAsset, VideoSubtitle, VideoProgress, VideoNote
from app.models.course import Course, CourseModule, Enrollment, Lesson
from app.services.course_service import CourseService

router = APIRouter(prefix="/api/v1/videos", tags=["Videos"])

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


class ProgressUpdateRequest(BaseModel):
    last_position_seconds: Optional[int] = None
    seconds_watched: Optional[int] = None
    progress_percentage: Optional[float] = None
    is_completed: bool = False


class NoteCreateRequest(BaseModel):
    timestamp_seconds: int = 0
    note_text: Optional[str] = None
    content: Optional[str] = None


def _resolve_storage_path(raw_path: str) -> str:
    if os.path.isabs(raw_path):
        return os.path.abspath(raw_path)
    return os.path.abspath(os.path.join(BASE_DIR, raw_path))


def _verify_lesson_enrollment(lesson: Lesson, user: User, db: Session, allow_preview: bool = False) -> Optional[Course]:
    """
    Kiểm tra quyền truy cập bài học dựa trên khóa học, gói Hội viên VIP, quyền học thử và trạng thái ghi danh.
    """
    if not lesson or not lesson.module_id:
        return None
    module = db.query(CourseModule).filter(CourseModule.id == lesson.module_id).first()
    if not module or not module.course_id:
        return None
    course = db.query(Course).filter(Course.id == module.course_id).first()
    if not course:
        return None

    is_admin = (
        getattr(user, "role", None) == UserRole.ADMIN
        or str(getattr(user, "role", "")).upper() == "ADMIN"
    )
    if getattr(course, "is_free", False) or is_admin or is_user_vip_active(user):
        return course

    if allow_preview:
        is_preview, _ = is_lesson_free_preview(lesson, db)
        if is_preview:
            return course

    enrollment = (
        db.query(Enrollment)
        .filter(
            Enrollment.user_id == user.id,
            Enrollment.course_id == course.id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
        )
        .first()
    )
    if not enrollment:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn cần đăng ký khóa học hoặc nâng cấp Gói Hội viên VIP để truy cập bài giảng này.",
        )
    return course


@router.get("/{lesson_id}")
@router.get("/lessons/{lesson_id}")
def get_lesson_video_detail(
    lesson_id: int,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Lấy chi tiết video, danh sách phụ đề/transcript và tiến độ xem của bài học (tối ưu hóa siêu tốc)."""
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        video_rec = db.query(VideoAsset).filter(VideoAsset.id == lesson_id).first()
        if video_rec and video_rec.lesson_id:
            lesson = db.query(Lesson).filter(Lesson.id == video_rec.lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")

    is_preview, preview_course = is_lesson_free_preview(lesson, db)
    course = preview_course
    if current_user:
        course = _verify_lesson_enrollment(lesson, current_user, db, allow_preview=True)
    else:
        if course and not is_preview and not getattr(course, "is_free", False) and getattr(course, "price", 0) > 0:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Vui lòng đăng nhập hoặc mua khóa học để xem các bài học tiếp theo.",
            )

    if not course and lesson.module_id:
        mod_rec = db.query(CourseModule).filter(CourseModule.id == lesson.module_id).first()
        if mod_rec and mod_rec.course_id:
            course = db.query(Course).filter(Course.id == mod_rec.course_id).first()

    video = db.query(VideoAsset).filter(VideoAsset.lesson_id == lesson.id).first()
    subtitles = db.query(VideoSubtitle).filter(VideoSubtitle.video_asset_id == video.id).all() if video else []
    progress = None
    notes = []
    if current_user:
        progress = (
            db.query(VideoProgress)
            .filter(VideoProgress.user_id == current_user.id, VideoProgress.lesson_id == lesson.id)
            .first()
        )
        notes = (
            db.query(VideoNote)
            .filter(VideoNote.user_id == current_user.id, VideoNote.lesson_id == lesson.id)
            .order_by(VideoNote.timestamp_seconds.asc())
            .all()
        )

    transcript_segments = []
    found_sub = (
        next((s for s in subtitles if s.language_code == "en" and s.full_transcript), None)
        or next((s for s in subtitles if s.full_transcript), None)
    )
    if found_sub and found_sub.full_transcript:
        raw_text = found_sub.full_transcript.strip()
        sentences = [s.strip() for s in re.split(r"[.\n\r]+", raw_text) if s.strip()]
        if len(sentences) <= 1:
            words = raw_text.split()
            chunk_size = 30
            sentences = [" ".join(words[i:i + chunk_size]) for i in range(0, len(words), chunk_size)]

        for idx, sentence in enumerate(sentences[:40]):
            time_match = re.search(r"(\d{1,2}):(\d{2})", sentence)
            if time_match:
                m, s = int(time_match.group(1)), int(time_match.group(2))
                start_sec = m * 60 + s
                time_str = f"{m:02d}:{s:02d}"
            else:
                start_sec = idx * 20
                time_str = f"{start_sec // 60:02d}:{start_sec % 60:02d}"

            clean_text = sentence.strip() + "."
            transcript_segments.append({
                "time": time_str,
                "seconds": start_sec,
                "text": clean_text,
                "text_en": clean_text,
                "text_vi": clean_text,
            })

    v_meta = resolve_video_url_meta(video)

    return {
        "id": lesson.id,
        "lesson_id": lesson.id,
        "title": lesson.title,
        "content": lesson.content or "",
        "duration_seconds": lesson.duration_seconds or (video.duration_seconds if video else 0) or 0,
        "video_id": v_meta["video_id"],
        "video_url": v_meta["video_url"],
        "is_youtube": v_meta["is_youtube"],
        "youtube_url": v_meta["youtube_url"],
        "is_preview": bool(is_preview),
        "progress_seconds": progress.last_position_seconds if progress else 0,
        "is_completed": progress.is_completed if progress else False,
        "transcripts": transcript_segments,
        "notes": [
            {
                "id": n.id,
                "timestamp_seconds": n.timestamp_seconds,
                "timestamp": f"{n.timestamp_seconds // 60:02d}:{n.timestamp_seconds % 60:02d}",
                "content": n.content,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in notes
        ],
        "course_id": course.id if course else None,
        "course_title": course.title if course else None,
        "course_category": course.category if course else None,
    }


@router.post("/lessons/{lesson_id}/progress")
def update_lesson_progress(
    lesson_id: int,
    req: ProgressUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cập nhật tiến độ xem theo lesson_id."""
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")

    _verify_lesson_enrollment(lesson, current_user, db)

    position = max(0, req.last_position_seconds if req.last_position_seconds is not None else (req.seconds_watched or 0))
    completed = bool(req.is_completed or (req.progress_percentage is not None and req.progress_percentage >= 90))

    progress = (
        db.query(VideoProgress)
        .filter(VideoProgress.user_id == current_user.id, VideoProgress.lesson_id == lesson_id)
        .first()
    )

    if not progress:
        progress = VideoProgress(
            user_id=current_user.id,
            lesson_id=lesson_id,
            last_position_seconds=position,
            is_completed=completed,
        )
        db.add(progress)
    else:
        progress.last_position_seconds = position
        if completed:
            progress.is_completed = True

    db.commit()
    db.refresh(progress)

    sync_res = None
    course_id = None
    if lesson.module_id:
        mod = db.query(CourseModule).filter(CourseModule.id == lesson.module_id).first()
        if mod:
            course_id = mod.course_id

    if completed:
        sync_res = CourseService.sync_enrollment_and_rewards(
            db=db,
            user_id=current_user.id,
            course_id=course_id,
            activity_type="LESSON_COMPLETE",
            lesson_id=lesson_id,
            metadata_json={
                "lesson_title": lesson.title,
                "position_seconds": position,
                "progress_percentage": req.progress_percentage,
            },
        )

    course_prog_val = None
    if sync_res and sync_res.get("progress"):
        p_data = sync_res.get("progress")
        if isinstance(p_data, dict):
            course_prog_val = p_data.get("progress_percent")
        else:
            course_prog_val = p_data
    elif course_id is not None:
        cp = CourseService.calculate_course_progress(db, current_user.id, course_id)
        course_prog_val = cp.get("progress_percent", 0.0)

    progress_payload = {
        "lesson_id": lesson_id,
        "last_position_seconds": progress.last_position_seconds,
        "is_completed": progress.is_completed,
        "course_progress": course_prog_val,
        "learning_streak": sync_res.get("learning_streak") if sync_res else None,
    }

    event_hub.publish_user_sync(
        current_user.id,
        "LESSON_PROGRESS_UPDATED",
        progress_payload,
    )

    if completed:
        event_hub.publish_user_sync(
            current_user.id,
            "LESSON_COMPLETED",
            {
                "lesson_id": lesson_id,
                "lesson_title": lesson.title,
                "course_id": course_id,
                **progress_payload,
            },
        )
        event_hub.publish_admins_sync(
            "ADMIN_TELEMETRY_UPDATED",
            {
                "source": "lesson_completed",
                "user_id": current_user.id,
                "lesson_id": lesson_id,
                "lesson_title": lesson.title,
            },
        )

    return {
        "success": True,
        "lesson_id": lesson_id,
        "last_position_seconds": progress.last_position_seconds,
        "is_completed": progress.is_completed,
        "course_progress": course_prog_val,
        "learning_streak": sync_res.get("learning_streak") if sync_res else None,
    }


@router.post("/{video_id}/progress")
def update_video_progress_by_video_id(
    video_id: int,
    req: ProgressUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cập nhật tiến độ xem theo video_id."""
    video = db.query(VideoAsset).filter(VideoAsset.id == video_id).first()
    if not video or not video.lesson_id:
        raise HTTPException(status_code=404, detail="Không tìm thấy video bài học.")
    return update_lesson_progress(lesson_id=video.lesson_id, req=req, current_user=current_user, db=db)


@router.get("/{video_id}/notes")
def get_video_notes_by_video_id(
    video_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy danh sách ghi chú theo video_id."""
    video = db.query(VideoAsset).filter(VideoAsset.id == video_id).first()
    if not video or not video.lesson_id:
        raise HTTPException(status_code=404, detail="Không tìm thấy video bài học.")
    return get_lesson_notes(lesson_id=video.lesson_id, current_user=current_user, db=db)


@router.post("/{video_id}/notes")
def create_video_note_by_video_id(
    video_id: int,
    req: NoteCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tạo ghi chú theo video_id."""
    video = db.query(VideoAsset).filter(VideoAsset.id == video_id).first()
    if not video or not video.lesson_id:
        raise HTTPException(status_code=404, detail="Không tìm thấy video bài học.")
    return create_lesson_note(lesson_id=video.lesson_id, req=req, current_user=current_user, db=db)


@router.get("/lessons/{lesson_id}/notes")
def get_lesson_notes(
    lesson_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy danh sách ghi chú của bài học."""
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")

    _verify_lesson_enrollment(lesson, current_user, db)

    notes = (
        db.query(VideoNote)
        .filter(VideoNote.user_id == current_user.id, VideoNote.lesson_id == lesson_id)
        .order_by(VideoNote.timestamp_seconds.asc())
        .all()
    )
    return [
        {
            "id": n.id,
            "timestamp_seconds": n.timestamp_seconds,
            "timestamp": f"{n.timestamp_seconds // 60:02d}:{n.timestamp_seconds % 60:02d}",
            "content": n.content,
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in notes
    ]


@router.post("/lessons/{lesson_id}/notes")
def create_lesson_note(
    lesson_id: int,
    req: NoteCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lưu ghi chú bài học mới."""
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")

    _verify_lesson_enrollment(lesson, current_user, db)

    text = req.content if req.content is not None else (req.note_text or "")
    if not text.strip():
        raise HTTPException(status_code=400, detail="Nội dung ghi chú không được để trống.")

    note = VideoNote(
        user_id=current_user.id,
        lesson_id=lesson_id,
        timestamp_seconds=max(0, req.timestamp_seconds),
        content=text.strip(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)

    note_payload = {
        "id": note.id,
        "lesson_id": note.lesson_id,
        "timestamp_seconds": note.timestamp_seconds,
        "timestamp": f"{note.timestamp_seconds // 60:02d}:{note.timestamp_seconds % 60:02d}",
        "content": note.content,
        "created_at": note.created_at.isoformat() if note.created_at else None,
    }
    event_hub.publish_user_sync(current_user.id, "NOTE_CREATED", note_payload)

    return note_payload


@router.get("/{video_id}/stream")
@router.head("/{video_id}/stream")
def stream_video(
    video_id: int,
    request: Request,
    quality: Optional[str] = Query("1080p"),
    range: Optional[str] = Header(None),
    token: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """
    Stream video chunk hỗ trợ HTTP 206 Partial Content, Range validation (416) và xử lý URL ngoài.
    Bắt buộc xác thực người dùng và kiểm tra ghi danh với khóa học trả phí.
    """
    raw_token = token
    if not raw_token and authorization:
        parts = authorization.split(" ")
        if len(parts) == 2 and parts[0].lower() == "bearer":
            raw_token = parts[1]
        elif len(parts) == 1:
            raw_token = parts[0]

    current_user = _decode_access_user(raw_token, db) if raw_token else None
    video = db.query(VideoAsset).filter(VideoAsset.id == video_id).first()
    if not video or not video.file_path:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy video #{video_id}.")

    lesson = db.query(Lesson).filter(Lesson.id == video.lesson_id).first() if video.lesson_id else None
    is_preview, preview_course = is_lesson_free_preview(lesson, db) if lesson else (False, None)
    is_free_course = bool(getattr(preview_course, "is_free", False)) if preview_course else False

    if not current_user:
        if not is_preview and not is_free_course:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Yêu cầu đăng nhập để truy cập stream video.",
                headers={"WWW-Authenticate": "Bearer"},
            )
    elif lesson:
        _verify_lesson_enrollment(lesson, current_user, db, allow_preview=True)

    raw_path = video.file_path.strip()
    lower_path = raw_path.lower()
    if lower_path.startswith(("http://", "https://")):
        if "youtube.com" in lower_path or "youtu.be" in lower_path:
            raise HTTPException(
                status_code=400,
                detail="Video sử dụng liên kết YouTube nhúng; không hỗ trợ stream MP4 trực tiếp.",
            )
        return RedirectResponse(url=raw_path, status_code=status.HTTP_307_TEMPORARY_REDIRECT)

    req_qual = (quality or "1080p").lower()
    base_file_path = _resolve_storage_path(raw_path)

    # Nếu có file biến thể theo chất lượng nằm cùng thư mục (vd: video_720p.mp4), ưu tiên dùng
    file_path = base_file_path
    if req_qual in ("1080p", "720p", "480p", "360p"):
        stem, ext = os.path.splitext(base_file_path)
        variant_path = f"{stem}_{req_qual}{ext}"
        if os.path.isfile(variant_path):
            file_path = variant_path

    if not os.path.isfile(file_path):
        raise HTTPException(status_code=404, detail="Tệp video không tồn tại trên máy chủ.")

    file_size = os.path.getsize(file_path)
    mime_type = video.mime_type or "video/mp4"

    quality_meta = {
        "1080p": {"res": "1920x1080", "bitrate": "4800kbps"},
        "720p": {"res": "1280x720", "bitrate": "2500kbps"},
        "480p": {"res": "854x480", "bitrate": "1500kbps"},
        "360p": {"res": "640x360", "bitrate": "1000kbps"},
        "auto": {"res": "Adaptive HD", "bitrate": "Auto"},
    }.get(req_qual, {"res": "1920x1080", "bitrate": "4800kbps"})

    common_headers = {
        "X-Video-Quality": req_qual.upper(),
        "X-Video-Resolution": quality_meta["res"],
        "X-Video-Bitrate": quality_meta["bitrate"],
        "Access-Control-Expose-Headers": "Content-Range, Accept-Ranges, Content-Length, X-Video-Quality, X-Video-Resolution, X-Video-Bitrate",
    }

    if request.method == "HEAD":
        headers = {
            "Accept-Ranges": "bytes",
            "Content-Length": str(file_size),
            "Content-Type": mime_type,
            **common_headers,
        }
        return Response(status_code=200, headers=headers)

    if range:
        range_match = re.fullmatch(r"bytes=(\d*)-(\d*)", range.strip())
        if not range_match or file_size == 0:
            return Response(
                status_code=416,
                headers={"Content-Range": f"bytes */{file_size}"},
            )

        start_str, end_str = range_match.group(1), range_match.group(2)
        if start_str == "" and end_str == "":
            return Response(
                status_code=416,
                headers={"Content-Range": f"bytes */{file_size}"},
            )

        if start_str == "":
            suffix_len = int(end_str)
            if suffix_len <= 0:
                return Response(
                    status_code=416,
                    headers={"Content-Range": f"bytes */{file_size}"},
                )
            start = max(0, file_size - suffix_len)
            end = file_size - 1
        else:
            start = int(start_str)
            end = int(end_str) if end_str != "" else file_size - 1
            if start >= file_size:
                return Response(
                    status_code=416,
                    headers={"Content-Range": f"bytes */{file_size}"},
                )
            end = min(end, file_size - 1)
            if start > end:
                return Response(
                    status_code=416,
                    headers={"Content-Range": f"bytes */{file_size}"},
                )

        chunk_size = (end - start) + 1

        def chunk_generator():
            with open(file_path, "rb") as f:
                f.seek(start)
                remaining = chunk_size
                while remaining > 0:
                    read_size = min(64 * 1024, remaining)
                    data = f.read(read_size)
                    if not data:
                        break
                    remaining -= len(data)
                    yield data

        headers = {
            "Content-Range": f"bytes {start}-{end}/{file_size}",
            "Accept-Ranges": "bytes",
            "Content-Length": str(chunk_size),
            "Content-Type": mime_type,
            **common_headers,
        }
        return StreamingResponse(chunk_generator(), status_code=206, headers=headers)

    def full_file_generator():
        with open(file_path, "rb") as f:
            while chunk := f.read(64 * 1024):
                yield chunk

    headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(file_size),
        "Content-Type": mime_type,
        **common_headers,
    }
    return StreamingResponse(full_file_generator(), status_code=200, headers=headers)


@router.get("/{video_id}/subtitles/{lang}")
def get_video_subtitles(
    video_id: int,
    lang: str = "vi",
    token: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Lấy phụ đề WebVTT của video theo ngôn ngữ."""
    raw_token = token
    if not raw_token and authorization:
        parts = authorization.split(" ")
        if len(parts) == 2 and parts[0].lower() == "bearer":
            raw_token = parts[1]
        elif len(parts) == 1:
            raw_token = parts[0]
    current_user = _decode_access_user(raw_token, db) if raw_token else None

    sub = (
        db.query(VideoSubtitle)
        .filter(VideoSubtitle.video_asset_id == video_id, VideoSubtitle.language_code == lang)
        .first()
    )
    if not sub:
        raise HTTPException(
            status_code=404,
            detail=f"Không tìm thấy phụ đề ngôn ngữ '{lang}' cho video #{video_id}.",
        )

    video = db.query(VideoAsset).filter(VideoAsset.id == video_id).first()
    if video and video.lesson_id:
        lesson = db.query(Lesson).filter(Lesson.id == video.lesson_id).first()
        if lesson:
            if not current_user:
                mod = db.query(CourseModule).filter(CourseModule.id == lesson.module_id).first() if lesson.module_id else None
                course = db.query(Course).filter(Course.id == mod.course_id).first() if mod and mod.course_id else None
                if course and not getattr(course, "is_free", False):
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail="Yêu cầu đăng nhập để truy cập phụ đề video.",
                    )
            else:
                _verify_lesson_enrollment(lesson, current_user, db)

    if sub.vtt_file_path:
        vtt_path = _resolve_storage_path(sub.vtt_file_path)
        if os.path.isfile(vtt_path):
            with open(vtt_path, "r", encoding="utf-8") as f:
                content = f.read()
            return PlainTextResponse(content, media_type="text/vtt")

    if sub.full_transcript:
        vtt_content = f"WEBVTT\n\n1\n00:00:01.000 --> 00:05:00.000\n{sub.full_transcript.strip()}\n"
        return PlainTextResponse(vtt_content, media_type="text/vtt")


@router.post("/lessons/{lesson_id}/upload", summary="Upload tệp video MP4/WebM trực tiếp lên máy chủ NexaLearn")
async def upload_lesson_video(
    lesson_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(require_instructor),
    db: Session = Depends(get_db),
):
    """
    Cho phép Giảng viên / Quản trị viên tải tệp video (.mp4, .webm, .mov) trực tiếp lên server
    để phát qua HTTP 206 Streaming nội bộ (`/api/v1/videos/{video_id}/stream`), không phụ thuộc YouTube.
    """
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")

    filename = (file.filename or "lesson_video.mp4").strip()
    _, ext = os.path.splitext(filename.lower())
    if ext not in (".mp4", ".webm", ".mov", ".m4v"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ hỗ trợ định dạng video .mp4, .webm, .mov hoặc .m4v.",
        )

    videos_dir = os.path.join(BASE_DIR, "storage", "videos")
    os.makedirs(videos_dir, exist_ok=True)
    safe_name = f"lesson_{lesson_id}_{uuid.uuid4().hex[:8]}{ext}"
    abs_path = os.path.join(videos_dir, safe_name)
    rel_path = f"./storage/videos/{safe_name}"

    total_bytes = 0
    with open(abs_path, "wb") as out:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            total_bytes += len(chunk)
            if total_bytes > 500 * 1024 * 1024:
                out.close()
                os.remove(abs_path)
                raise HTTPException(status_code=413, detail="Tệp video vượt quá giới hạn 500 MB.")
            out.write(chunk)

    mime_map = {
        ".mp4": "video/mp4",
        ".m4v": "video/mp4",
        ".webm": "video/webm",
        ".mov": "video/quicktime",
    }
    mime_type = mime_map.get(ext, "video/mp4")

    video = db.query(VideoAsset).filter(VideoAsset.lesson_id == lesson_id).first()
    if not video:
        video = VideoAsset(
            lesson_id=lesson_id,
            file_path=rel_path,
            file_size_bytes=total_bytes,
            mime_type=mime_type,
            duration_seconds=lesson.duration_seconds or 600,
        )
        db.add(video)
    else:
        video.file_path = rel_path
        video.file_size_bytes = total_bytes
        video.mime_type = mime_type
    db.commit()
    db.refresh(video)

    return {
        "success": True,
        "video_id": video.id,
        "lesson_id": lesson_id,
        "stream_url": f"/api/v1/videos/{video.id}/stream",
        "file_size_bytes": total_bytes,
        "message": "Đã tải video nội bộ lên máy chủ NexaLearn thành công!",
    }

    raise HTTPException(status_code=404, detail="Tệp phụ đề không tồn tại trên máy chủ.")
