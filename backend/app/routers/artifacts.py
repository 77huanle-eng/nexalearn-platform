"""
Artifacts Router: Xem chi tiết và tải xuống tài liệu an toàn (DOCX, XLSX, PDF).
Khớp với UC-04 Artifact and Document Management & AD-05.
"""
import os
import hashlib
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.artifact import Artifact, ArtifactCitation
from app.models.task import Task
from app.models.user import User, UserRole
from app.core.security import get_current_user

router = APIRouter(prefix="/api/v1/artifacts", tags=["Artifacts & Deliverables"])


@router.get("/{artifact_id}/download")
def download_artifact(
    artifact_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Tải file thành phẩm của Task.
    - Kiểm tra quyền sở hữu: chỉ chủ nhân task hoặc ADMIN mới được tải (UC-04).
    - Kiểm tra toàn vẹn file: xác minh SHA-256 Checksum trước khi truyền file.
    """
    artifact = db.query(Artifact).filter(Artifact.id == artifact_id, Artifact.is_active == True).first()
    if not artifact:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy tài liệu ID={artifact_id}")

    task = db.query(Task).filter(Task.id == artifact.task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhiệm vụ liên kết với tài liệu này")

    # Kiểm tra quyền truy cập (Người tạo task hoặc ADMIN)
    if task.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền tải tài liệu của nhiệm vụ này.",
        )

    # Kiểm tra file vật lý tồn tại trên đĩa
    if not os.path.exists(artifact.file_path):
        raise HTTPException(
            status_code=404,
            detail=f"Tệp tin vật lý '{artifact.filename}' không còn tồn tại trên máy chủ.",
        )

    # Xác thực Checksum toàn vẹn
    with open(artifact.file_path, "rb") as f:
        file_bytes = f.read()
        calculated_sha = hashlib.sha256(file_bytes).hexdigest()

    if calculated_sha != artifact.checksum_sha256:
        raise HTTPException(
            status_code=500,
            detail="Cảnh báo bảo mật: File đã bị thay đổi trái phép (Checksum không khớp).",
        )

    # Phân loại MIME type
    media_types = {
        "DOCX": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "XLSX": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "PDF": "application/pdf",
        "CSV": "text/csv",
    }
    media_type = media_types.get(artifact.artifact_type.value, "application/octet-stream")

    return FileResponse(
        path=artifact.file_path,
        media_type=media_type,
        filename=artifact.filename,
    )


@router.get("/{artifact_id}/citations")
def get_artifact_citations(
    artifact_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lấy danh sách các trích dẫn và liên kết nguồn web cho Artifact (Evidence Grounding)."""
    artifact = db.query(Artifact).filter(Artifact.id == artifact_id, Artifact.is_active == True).first()
    if not artifact:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy tài liệu ID={artifact_id}")

    task = db.query(Task).filter(Task.id == artifact.task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhiệm vụ liên kết với tài liệu này")

    if task.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền xem trích dẫn của tài liệu này.",
        )

    citations = db.query(ArtifactCitation).filter(ArtifactCitation.artifact_id == artifact_id).all()
    results = []
    for c in citations:
        results.append({
            "id": c.id,
            "section_name": c.section_name,
            "excerpt": c.excerpt,
            "source_id": c.source_id,
            "source_url": c.source.url if c.source else None,
            "source_title": c.source.title if c.source else None,
        })
    return results
