"""
Router Thesis Co-Pilot & AI Professor Swarm:
Trợ lý AI hướng dẫn viết đề cương và bài báo khóa luận tốt nghiệp chuẩn HUTECH / IEEE.
Kết nối n8n `thesis_research` -> Semantic Scholar API + Claude Sonnet (`tier="reasoning"`),
và xuất tài liệu Word `.docx` đa chương thực thụ bằng `python-docx`.
"""
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import get_request_user
from app.db.session import get_db
from app.models.user import User
from app.services.thesis_service import ThesisCoPilotService

router = APIRouter(prefix="/api/v1/thesis", tags=["Thesis Co-Pilot"])


class OutlineRequest(BaseModel):
    topic: str = Field(..., min_length=5)
    field: Optional[str] = "Công nghệ Thông tin & Trí tuệ Nhân tạo"


class ChapterWriteRequest(BaseModel):
    topic: str
    chapter_title: str
    user_notes: Optional[str] = ""
    papers: Optional[List[Dict[str, Any]]] = None


@router.get("/papers")
def search_academic_papers(
    query: str = Query("AI Agent LangGraph", min_length=2),
    limit: int = Query(5, ge=1, le=15),
    current_user: User = Depends(get_request_user),
    db: Session = Depends(get_db),
):
    """Tìm kiếm bài báo khoa học thực tế qua n8n `thesis_research` hoặc Semantic Scholar / arXiv API."""
    return ThesisCoPilotService.search_academic_papers(
        query=query,
        limit=limit,
        user_id=current_user.id,
        db=db,
    )


@router.post("/outline")
def generate_outline(
    req: OutlineRequest,
    current_user: User = Depends(get_request_user),
    db: Session = Depends(get_db),
):
    """Sinh đề cương khóa luận 5 chương chi tiết chuẩn học thuật có trích dẫn thật."""
    return ThesisCoPilotService.generate_thesis_outline(
        topic=req.topic,
        field=req.field or "Công nghệ Thông tin & Trí tuệ Nhân tạo",
        user_id=current_user.id,
        db=db,
    )


@router.post("/write-chapter")
def write_chapter(
    req: ChapterWriteRequest,
    current_user: User = Depends(get_request_user),
    db: Session = Depends(get_db),
):
    """Viết chi tiết một chương học thuật kèm bảng biểu và trích dẫn thật."""
    chapter_content = ThesisCoPilotService.write_thesis_chapter(
        topic=req.topic,
        chapter_title=req.chapter_title,
        user_notes=req.user_notes or "",
        papers=req.papers,
        user_id=current_user.id,
        db=db,
    )
    return {
        "chapter_title": req.chapter_title,
        "content": chapter_content,
    }


@router.get("/export-docx")
def export_thesis_docx(
    topic: str = Query("Khoa_Luan_Tot_Nghiep"),
    field: str = Query("Công nghệ Thông tin & Trí tuệ Nhân tạo"),
    current_user: User = Depends(get_request_user),
    db: Session = Depends(get_db),
):
    """Xuất tài liệu Microsoft Word (.docx) đa chương thực thụ bằng python-docx."""
    author = current_user.full_name or current_user.email or "Học viên NexaLearn"
    docx_bytes = ThesisCoPilotService.build_thesis_docx(
        topic=topic,
        field=field,
        author_name=author,
        user_id=current_user.id,
        db=db,
    )
    safe_filename = "".join(c if c.isalnum() or c in ("_", "-") else "_" for c in topic.replace(" ", "_"))[:60]
    return Response(
        content=docx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="Thesis_{safe_filename or "Report"}.docx"'},
    )
