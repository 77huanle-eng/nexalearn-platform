"""
Router AI Web Crawler & Data Synchronization
Cung cấp API cào dữ liệu từ Web/Blog (Apify, Crawlee, Tech Docs),
tổng hợp bằng AI và tự động đồng bộ thẳng vào Database MySQL, kèm kiểm tra chống SSRF.
"""
import ipaddress
import logging
import socket
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import get_optional_current_user
from app.db.session import get_db
from app.models.course import Course, InterviewQuestion, Lesson
from app.models.user import User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/crawler", tags=["AI Web Crawler & Ingestion"])


def _get_crawler():
    """Lazy load AIWebCrawler to prevent heavy Playwright/Claude SDK import on startup."""
    from app.tools.ai_web_crawler import AIWebCrawler
    return AIWebCrawler


def validate_public_url(raw_url: str) -> str:
    """Kiểm tra URL hợp lệ (http/https) và chặn truy cập IP nội bộ / loopback (SSRF)."""
    url = (raw_url or "").strip()
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc or not parsed.hostname:
        raise HTTPException(status_code=400, detail="URL phải bắt đầu bằng http:// hoặc https:// và có tên miền hợp lệ.")

    hostname = parsed.hostname.strip().lower()
    if hostname in ("localhost", "localhost.localdomain") or hostname.endswith((".local", ".internal")):
        raise HTTPException(status_code=400, detail="URL nội bộ không được phép truy cập (SSRF protection).")

    # Kiểm tra trực tiếp nếu hostname là IP literal
    try:
        ip_obj = ipaddress.ip_address(hostname)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        ):
            raise HTTPException(status_code=400, detail="Địa chỉ IP nội bộ/loopback bị chặn (SSRF protection).")
        return url
    except ValueError:
        pass

    # Phân giải DNS và kiểm tra toàn bộ IP trả về
    try:
        addr_info = socket.getaddrinfo(hostname, None)
    except socket.gaierror:
        raise HTTPException(status_code=400, detail=f"Không thể phân giải tên miền '{hostname}'.")

    for entry in addr_info:
        ip_str = entry[4][0].split("%")[0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Tên miền phân giải về địa chỉ IP nội bộ/loopback bị chặn (SSRF protection).",
                )
        except ValueError:
            continue

    return url


class CrawlSyncRequest(BaseModel):
    url: str
    topic_hint: Optional[str] = None
    auto_save_to_db: Optional[bool] = True
    target_type: Optional[str] = "course"  # "course" | "article" | "raw"


class ExtractOnlyRequest(BaseModel):
    url: str


class SyncPayloadRequest(BaseModel):
    course_title: str
    category: Optional[str] = "AI & Machine Learning"
    level: Optional[str] = "Mid"
    youtube_embed_url: Optional[str] = ""
    github_repo_url: Optional[str] = ""
    summary: Optional[str] = ""
    lesson_content_markdown: Optional[str] = ""
    interview_questions: Optional[List[Dict[str, Any]]] = []
    tags: Optional[List[str]] = []


@router.post("/sync-db")
def sync_node4_to_database(
    payload: SyncPayloadRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Nhận JSON Schema chuẩn và đồng bộ trực tiếp vào MySQL.
    """
    AIWebCrawler = _get_crawler()
    try:
        user_id = current_user.id if current_user else None
        res = AIWebCrawler.sync_to_database(payload.model_dump(), user_id=user_id)

        # Real-time event broadcasting
        event_hub.publish_topic_sync(
            "catalog",
            "CATALOG_UPDATED",
            {
                "action": "CREATED",
                "course_title": payload.course_title,
                "category": payload.category,
                "level": payload.level,
                "sync_result": res,
            },
        )
        event_hub.publish_admins_sync(
            "ADMIN_EVENT",
            {
                "kind": "COURSE_SYNCED",
                "title": payload.course_title,
                "category": payload.category,
                "user_id": user_id,
            },
        )
        if current_user:
            record_and_push_notification(
                db,
                user_id=current_user.id,
                title="Đồng bộ khóa học thành công",
                message=f"Khóa học '{payload.course_title}' đã được đồng bộ vào hệ thống.",
                notif_type="COURSE",
                commit=True,
            )

        return {
            "status": "SUCCESS",
            "database_sync": res,
            "message": "Đã đồng bộ thành công khóa học, video và câu hỏi phỏng vấn vào MySQL!",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi đồng bộ Database: {str(e)}")


@router.post("/ingest-url")
def ingest_url_full_pipeline(
    req: CrawlSyncRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Quy trình trọn gói tự động (kiểm tra chống SSRF và cho phép nạp khóa học):
    1. Nhận diện YouTube, GitHub Repo hoặc Web Docs.
    2. Trích xuất nội dung và cấu trúc hóa bằng AI.
    3. Đồng bộ vào MySQL nếu auto_save_to_db=True.
    """
    AIWebCrawler = _get_crawler()
    clean_url = (req.url or "").strip()
    if not clean_url:
        raise HTTPException(status_code=400, detail="Vui lòng cung cấp URL hoặc chủ đề cần kiến tạo.")

    if clean_url.startswith(("http://", "https://")):
        target_url = validate_public_url(clean_url)
    else:
        target_url = clean_url

    try:
        crawled_items = AIWebCrawler.crawl_url(target_url)
        if not crawled_items:
            raise HTTPException(status_code=400, detail="Không thể bóc tách dữ liệu từ URL hoặc chủ đề đã cung cấp.")

        user_id = current_user.id if current_user else None
        synced_results = []
        for item in crawled_items:
            structured = AIWebCrawler.structure_with_ai(
                raw_data=item,
                topic_hint=req.topic_hint or "",
                user_id=user_id,
            )
            if req.auto_save_to_db:
                db_res = AIWebCrawler.sync_to_database(structured, user_id=user_id)
                synced_results.append({
                    "source": item.get("title"),
                    "database_sync": db_res,
                    "structured": structured,
                })
            else:
                synced_results.append({
                    "source": item.get("title"),
                    "structured": structured,
                })

        if req.auto_save_to_db and synced_results:
            event_hub.publish_topic_sync(
                "catalog",
                "CATALOG_UPDATED",
                {
                    "action": "BATCH_CREATED",
                    "count": len(synced_results),
                    "source_url": target_url,
                },
            )
            event_hub.publish_admins_sync(
                "ADMIN_EVENT",
                {
                    "kind": "COURSES_INGESTED",
                    "source_url": target_url,
                    "count": len(synced_results),
                    "user_id": user_id,
                },
            )
            if current_user:
                record_and_push_notification(
                    db,
                    user_id=current_user.id,
                    title="Kiến tạo khóa học hoàn tất",
                    message=f"Đã kiến tạo và đồng bộ thành công {len(synced_results)} nội dung từ {clean_url}.",
                    notif_type="COURSE",
                    commit=True,
                )

        return {
            "status": "SUCCESS",
            "total_items": len(synced_results),
            "results": synced_results,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[Crawler API] Ingest pipeline error: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Lỗi kiến tạo khóa học: {str(e)}",
        )


@router.get("/interview-questions")
def get_crawled_interview_questions(
    role: Optional[str] = Query(None, description="Lọc theo vị trí (AI & Machine Learning, Backend, etc.)"),
    difficulty: Optional[str] = Query(None, description="Lọc theo cấp độ (Junior, Mid, Senior)"),
    limit: int = 20,
    db: Session = Depends(get_db),
):
    """Lấy danh sách câu hỏi phỏng vấn kỹ thuật từ các học liệu đã cào."""
    q = db.query(InterviewQuestion)
    if role:
        q = q.filter(InterviewQuestion.role.ilike(f"%{role}%"))
    if difficulty:
        q = q.filter(InterviewQuestion.difficulty.ilike(f"%{difficulty}%"))
    items = q.order_by(InterviewQuestion.id.desc()).limit(limit).all()
    return [
        {
            "id": i.id,
            "role": i.role,
            "topic": i.topic,
            "difficulty": i.difficulty,
            "question": i.question,
            "key_points_expected": i.key_points_expected,
            "created_at": i.created_at.isoformat() if i.created_at else None,
        }
        for i in items
    ]


@router.post("/crawl-and-sync")
def crawl_and_sync_data(
    req: CrawlSyncRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Cào dữ liệu từ URL công nghệ (đã kiểm tra SSRF), dùng AI bóc tách cấu trúc và đồng bộ vào MySQL.
    """
    AIWebCrawler = _get_crawler()
    clean_url = (req.url or "").strip()
    if not clean_url:
        raise HTTPException(status_code=400, detail="Vui lòng cung cấp URL hoặc chủ đề cần kiến tạo.")

    if clean_url.startswith(("http://", "https://")):
        target_url = validate_public_url(clean_url)
    else:
        target_url = clean_url

    raw_result = AIWebCrawler.fetch_raw_content(target_url)

    user_id = current_user.id if current_user else None
    structured = AIWebCrawler.structure_with_ai(
        raw_data=raw_result,
        target_type=req.target_type or "course",
        topic_hint=req.topic_hint or "",
        user_id=user_id,
    )

    db_result = None
    if req.auto_save_to_db:
        db_result = AIWebCrawler.sync_to_database(structured, user_id=user_id)
        course_title = structured.get("course_title") or structured.get("title") or raw_result.get("title") or "Khóa học mới"
        event_hub.publish_topic_sync(
            "catalog",
            "CATALOG_UPDATED",
            {
                "action": "CREATED",
                "course_title": course_title,
                "source_url": target_url,
                "sync_result": db_result,
            },
        )
        event_hub.publish_admins_sync(
            "ADMIN_EVENT",
            {
                "kind": "COURSE_CRAWLED",
                "title": course_title,
                "source_url": target_url,
                "user_id": user_id,
            },
        )
        if current_user:
            record_and_push_notification(
                db,
                user_id=current_user.id,
                title="Cào và đồng bộ khóa học thành công",
                message=f"Đã cào dữ liệu và tạo khóa học '{course_title}' thành công.",
                notif_type="COURSE",
                commit=True,
            )

    return {
        "status": "SUCCESS",
        "source_url": target_url,
        "scraped_title": raw_result.get("title"),
        "structured_data": structured,
        "database_sync": db_result,
        "message": "Đã cào dữ liệu thành công và đồng bộ thẳng về cơ sở dữ liệu MySQL!",
    }


@router.post("/extract-url")
def extract_url_content(
    req: ExtractOnlyRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Bóc tách nội dung thô từ một URL công khai (có kiểm tra chống SSRF)."""
    AIWebCrawler = _get_crawler()
    target_url = validate_public_url(req.url)
    raw = AIWebCrawler.fetch_raw_content(target_url)
    return {
        "url": target_url,
        "title": raw.get("title"),
        "raw_text_preview": raw.get("raw_text", "")[:1000],
        "content_length": raw.get("content_length", 0),
        "status": "FETCHED",
    }


@router.get("/supported-sources")
def get_supported_sources():
    """Danh sách các loại nguồn dữ liệu và trình phân tích mà bộ cào hỗ trợ."""
    return [
        {
            "source_type": "youtube",
            "name": "YouTube Video / Playlist",
            "category": "Video & Transcript",
            "description": "Trích xuất metadata và phụ đề/transcript từ URL YouTube công khai.",
        },
        {
            "source_type": "github",
            "name": "GitHub Repository",
            "category": "Source Code & Documentation",
            "description": "Đọc README, cấu trúc repository và tài liệu kỹ thuật từ URL GitHub công khai.",
        },
        {
            "source_type": "web",
            "name": "Public Web Page / Tech Docs",
            "category": "HTML Article & Documentation",
            "description": "Phân tích nội dung văn bản HTML từ URL http/https công khai (có kiểm tra SSRF).",
        },
    ]


@router.get("/stats")
def get_crawler_stats(db: Session = Depends(get_db)):
    """Thống kê tổng số khóa học và bài học trong hệ thống."""
    total_courses = db.query(Course).count()
    total_lessons = db.query(Lesson).count()
    return {
        "total_courses_in_db": total_courses,
        "total_lessons_in_db": total_lessons,
        "crawler_engine_status": "READY",
        "engine": "Crawlee Architecture (Playwright / BeautifulSoup + Claude LLM)",
    }
