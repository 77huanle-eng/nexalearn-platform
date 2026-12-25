"""
Router quản lý Video, Streaming HTTP 206, Phụ đề WebVTT, Tiến độ xem và Ghi chú video.
Hỗ trợ cả endpoint theo video_id và theo lesson_id.
"""
import json
import os
import re
import shutil
import subprocess
import uuid
from datetime import datetime
from math import ceil
from typing import Optional
from fastapi import APIRouter, Depends, File, HTTPException, Header, Response, Request, Query, UploadFile, status
from fastapi.responses import StreamingResponse, PlainTextResponse, RedirectResponse
from pydantic import BaseModel
import webvtt
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.plans import is_lesson_free_preview, is_user_vip_active, resolve_video_url_meta
from app.core.realtime import event_hub
from app.core.security import _decode_access_user, get_current_user, get_optional_current_user, require_instructor
from app.models.user import User, UserRole
from app.models.video import VideoAsset, VideoSubtitle, VideoProgress, VideoNote
from app.models.course import Course, CourseModule, Enrollment, Lesson, LessonType
from app.models.platform_sync import LearningActivityEvent
from app.services.course_service import CourseService

router = APIRouter(prefix="/api/v1/videos", tags=["Videos"])

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


class ProgressUpdateRequest(BaseModel):
    last_position_seconds: Optional[int] = None
    seconds_watched: Optional[int] = None
    progress_percentage: Optional[float] = None
    is_completed: bool = False
    playback_heartbeat: bool = False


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
    if course.is_free or is_admin or course.instructor_id == user.id or is_user_vip_active(user):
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

    captions_by_time = {}
    for subtitle in subtitles:
        language = (subtitle.language_code or "").lower().split("-")[0]
        if language not in {"vi", "en"} or not subtitle.vtt_file_path:
            continue
        path = _resolve_storage_path(subtitle.vtt_file_path)
        if not os.path.isfile(path):
            continue
        try:
            for cue in webvtt.read(path):
                start = cue.start_in_seconds
                seconds = round(start + cue.start_time.milliseconds / 1000, 3)
                timestamp = f"{start // 60:02d}:{start % 60:02d}"
                segment = captions_by_time.setdefault(seconds, {"seconds": seconds, "time": timestamp})
                segment[f"end_{language}"] = round(cue.end_in_seconds + cue.end_time.milliseconds / 1000, 3)
                segment[f"text_{language}"] = cue.text
                segment.setdefault("text", cue.text)
        except (OSError, ValueError, webvtt.errors.WebVTTError):
            continue
    transcript_segments = [captions_by_time[key] for key in sorted(captions_by_time)]

    v_meta = resolve_video_url_meta(video)

    return {
        "id": lesson.id,
        "lesson_id": lesson.id,
        "title": lesson.title,
        "content": lesson.content or "",
        "duration_seconds": lesson.duration_seconds or (video.duration_seconds if video else 0) or 0,
        "file_size_bytes": video.file_size_bytes if video else None,
        "video_id": v_meta["video_id"],
        "video_url": v_meta["video_url"],
        "is_youtube": v_meta["is_youtube"],
        "youtube_url": v_meta["youtube_url"],
        "is_preview": bool(is_preview),
        "progress_seconds": progress.last_position_seconds if progress else 0,
        "verified_watch_seconds": progress.verified_watch_seconds if progress else 0,
        "lesson_type": lesson.lesson_type.value,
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


def apply_playback_heartbeat(progress: VideoProgress, position: int, now: datetime, last_credit=None) -> int:
    previous_sample = progress.last_heartbeat_at
    verified = progress.verified_watch_seconds
    elapsed = (now - previous_sample).total_seconds() if previous_sample else 0
    if previous_sample and elapsed < 1:
        return 0

    if last_credit and previous_sample:
        elapsed = min(elapsed, (now - last_credit).total_seconds())
    previous_position = progress.last_position_seconds
    advance = position - previous_position
    # Credit continuous playback at up to 2x. A seek or a stale sample only resets the baseline.
    if 1 <= elapsed <= 30 and previous_position <= verified and 0 < advance <= ceil(2 * elapsed):
        progress.verified_watch_seconds = max(verified, position)
    elif elapsed > 30 and previous_position <= verified and 0 <= advance <= 15:
        # Resuming after a pause (>30s): reset heartbeat clock without advancing position past verified.
        progress.last_heartbeat_at = now
        return 0
    progress.last_position_seconds = position
    progress.last_heartbeat_at = now
    return progress.verified_watch_seconds - verified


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

    course = _verify_lesson_enrollment(lesson, current_user, db)
    if not course:
        raise HTTPException(status_code=404, detail="Bài học chưa thuộc khóa học.")
    if lesson.lesson_type == LessonType.QUIZ:
        raise HTTPException(status_code=409, detail="Bài kiểm tra chỉ hoàn thành khi có lượt thi đạt.")

    # Serialize per-user progress creation and updates without touching legacy duplicate rows.
    db.query(User.id).filter(User.id == current_user.id).with_for_update().one()
    progress = (
        db.query(VideoProgress)
        .filter(VideoProgress.user_id == current_user.id, VideoProgress.lesson_id == lesson_id)
        .order_by(VideoProgress.is_completed.desc(), VideoProgress.verified_watch_seconds.desc(), VideoProgress.id)
        .with_for_update()
        .first()
    )
    if progress is None:
        progress = VideoProgress(user_id=current_user.id, lesson_id=lesson_id,
                                 verified_watch_seconds=0, last_position_seconds=0, is_completed=False)
        db.add(progress)

    if course.is_free or is_user_vip_active(current_user):
        CourseService.ensure_enrollment(db, current_user.id, course.id, commit=False)

    was_completed = progress.is_completed
    now = datetime.utcnow()
    if lesson.lesson_type == LessonType.VIDEO:
        video = db.query(VideoAsset).filter(VideoAsset.lesson_id == lesson_id).first()
        duration = (video.duration_seconds if video else 0) or lesson.duration_seconds or 0
        if not video or duration <= 0:
            raise HTTPException(status_code=409, detail="Video chưa có thời lượng hợp lệ.")
        position = min(duration, max(0, req.last_position_seconds if req.last_position_seconds is not None else (req.seconds_watched or 0)))
        if req.playback_heartbeat and not was_completed:
            previous_sample = progress.last_heartbeat_at
            # The user lock also serializes heartbeats received from different tabs.
            last_credit = None
            if previous_sample:
                last_credit = db.query(LearningActivityEvent.created_at).filter(
                    LearningActivityEvent.user_id == current_user.id,
                    LearningActivityEvent.event_type == "VIDEO_WATCH",
                    LearningActivityEvent.created_at > previous_sample,
                ).order_by(LearningActivityEvent.created_at.desc()).limit(1).with_for_update().scalar()
            credited = apply_playback_heartbeat(progress, position, now, last_credit)
            if credited:
                db.add(LearningActivityEvent(
                    user_id=current_user.id, course_id=course.id, lesson_id=lesson_id,
                    event_type="VIDEO_WATCH", created_at=now,
                    metadata_json={"verified_seconds": min(credited, round((now - (last_credit or previous_sample)).total_seconds()))},
                ))
        progress.is_completed = was_completed or progress.verified_watch_seconds >= ceil(duration * 0.9)
    elif lesson.lesson_type == LessonType.READING:
        progress.is_completed = was_completed or req.is_completed

    completed = progress.is_completed and not was_completed
    course_id = course.id
    # A failed completion must roll back both the progress row and its reward/event.
    if completed:
        db.flush()
    else:
        db.commit()

    sync_res = None
    if completed:
        sync_res = CourseService.sync_enrollment_and_rewards(
            db=db,
            user_id=current_user.id,
            course_id=course_id,
            activity_type="LESSON_COMPLETE",
            lesson_id=lesson_id,
            metadata_json={
                "lesson_title": lesson.title,
                "position_seconds": progress.last_position_seconds,
                },
        )
        if sync_res is None:
            db.commit()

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
        "verified_watch_seconds": progress.verified_watch_seconds,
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
        "verified_watch_seconds": progress.verified_watch_seconds,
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


_VIDEO_PROBE_CACHE: dict[tuple[str, int, int], dict[str, str]] = {}


def _probe_video_meta(file_path: str, file_size: int, duration_seconds: int = 0) -> dict[str, str]:
    """Đọc độ phân giải và bitrate thực tế của tệp video, không gán nhãn 1080p giả."""
    try:
        mtime_ns = os.stat(file_path).st_mtime_ns
    except OSError:
        mtime_ns = 0
    cache_key = (file_path, file_size, mtime_ns)
    cached = _VIDEO_PROBE_CACHE.get(cache_key)
    if cached is not None:
        return cached

    width = 0
    height = 0
    bitrate_kbps = 0
    ffprobe_bin = shutil.which("ffprobe")
    if ffprobe_bin:
        try:
            proc = subprocess.run(
                [
                    ffprobe_bin, "-v", "error", "-select_streams", "v:0",
                    "-show_entries", "stream=width,height,bit_rate:format=duration,bit_rate",
                    "-of", "json", file_path,
                ],
                capture_output=True, text=True, timeout=5, check=False,
            )
            if proc.returncode == 0 and proc.stdout:
                info = json.loads(proc.stdout)
                stream = (info.get("streams") or [{}])[0]
                fmt = info.get("format") or {}
                width = int(stream.get("width") or 0)
                height = int(stream.get("height") or 0)
                raw_br = stream.get("bit_rate") or fmt.get("bit_rate")
                if raw_br:
                    bitrate_kbps = max(1, round(int(float(raw_br)) / 1000))
                if not duration_seconds and fmt.get("duration"):
                    duration_seconds = max(1, round(float(fmt["duration"])))
        except Exception:
            pass

    if not bitrate_kbps and duration_seconds > 0 and file_size > 0:
        bitrate_kbps = max(1, round(file_size * 8 / duration_seconds / 1000))

    if height >= 1080:
        quality_label = "1080p"
    elif height >= 720:
        quality_label = "720p"
    elif height >= 480:
        quality_label = "480p"
    elif height > 0:
        quality_label = f"{height}p"
    else:
        match = re.search(r"(1080p|720p|480p|360p)", os.path.basename(file_path), re.IGNORECASE)
        quality_label = match.group(1).lower() if match else "source"

    res_str = f"{width}x{height}" if width > 0 and height > 0 else "unknown"
    bitrate_str = f"{bitrate_kbps}kbps" if bitrate_kbps > 0 else "unknown"
    meta = {"quality": quality_label, "res": res_str, "bitrate": bitrate_str}
    _VIDEO_PROBE_CACHE[cache_key] = meta
    return meta


@router.get("/{video_id}/stream")
@router.head("/{video_id}/stream")
def stream_video(
    video_id: int,
    request: Request,
    quality: Optional[str] = Query("auto"),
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

    req_qual = (quality or "auto").lower()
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

    duration_hint = int((video.duration_seconds or 0) or (lesson.duration_seconds if lesson else 0) or 0)
    quality_meta = _probe_video_meta(file_path, file_size, duration_hint)

    common_headers = {
        "X-Video-Quality": quality_meta["quality"].upper(),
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

    raise HTTPException(status_code=404, detail="Bài học chưa có phụ đề được đồng bộ thời gian.")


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
