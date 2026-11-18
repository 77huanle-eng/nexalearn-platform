"""
Router Self-Evolving Curriculum Synthesizer:
Tự động tổng hợp và tiến hóa giáo trình từ arXiv và kho mã nguồn thế giới.
"""
from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.security import get_current_user
from app.models.user import User
from app.routers.crawler import validate_public_url
from app.services.curriculum_crawler_service import CurriculumCrawlerService

router = APIRouter(prefix="/api/v1/curriculum", tags=["Curriculum Synthesizer"])


class EvolveRequest(BaseModel):
    topic: Optional[str] = None
    domain: Optional[str] = None


@router.post("/generate")
@router.post("/evolve")
def evolve_curriculum(
    req: EvolveRequest,
    current_user: User = Depends(get_current_user),
):
    """Quét tri thức mới nhất từ YouTube & GitHub, bóc tách dữ liệu và nạp trực tiếp vào CSDL MySQL."""
    domain_target = (req.topic or req.domain or "Agentic AI & LangGraph StateGraph Architecture").strip()
    if domain_target.lower().startswith(("http://", "https://")):
        domain_target = validate_public_url(domain_target)
    return CurriculumCrawlerService.evolve_course_curriculum(domain=domain_target)
