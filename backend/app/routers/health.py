"""
API Routes: Health Check Endpoints
"""
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.core.config import settings
from app.db.session import get_db
from app.schemas import HealthResponse, HealthDBResponse

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
@router.get("/api/v1/health", response_model=HealthResponse)
def health_check():
    """Kiểm tra trạng thái hoạt động của API server."""
    return HealthResponse(
        status="healthy",
        project=settings.PROJECT_NAME,
        environment=settings.ENVIRONMENT,
        timestamp=datetime.now(timezone.utc),
    )


@router.get("/health/db", response_model=HealthDBResponse)
@router.get("/api/v1/health/db", response_model=HealthDBResponse)
def health_db_check(db: Session = Depends(get_db)):
    """Kiểm tra kết nối database MySQL."""
    try:
        result = db.execute(text("SELECT VERSION()"))
        mysql_version = result.scalar()
        return HealthDBResponse(
            status="healthy",
            project=settings.PROJECT_NAME,
            environment=settings.ENVIRONMENT,
            timestamp=datetime.now(timezone.utc),
            database="connected",
            mysql_version=mysql_version,
        )
    except Exception:
        logger.exception("[Health] Database connectivity check failed")
        payload = HealthDBResponse(
            status="unhealthy",
            project=settings.PROJECT_NAME,
            environment=settings.ENVIRONMENT,
            timestamp=datetime.now(timezone.utc),
            database="unavailable",
            mysql_version=None,
        )
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=payload.model_dump(mode="json"),
        )
