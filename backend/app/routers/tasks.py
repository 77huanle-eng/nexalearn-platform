"""
API Routes: Task Management Endpoints
Bao gồm CRUD task, approve, reject, cancel, steps, artifacts.
"""
from datetime import datetime, timezone
import hashlib
import hmac
import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import check_and_consume_quota, get_current_user
from app.db.session import get_db
from app.models.approval import Approval, ApprovalStatus, ApprovalType
from app.models.artifact import Artifact
from app.models.audit_log import AuditLog
from app.models.task import Task, TaskStatus
from app.models.tool import TaskStep
from app.models.user import User, UserRole
from app.repositories.task_repository import TaskRepository
from app.schemas import (
    ApprovalRequest,
    ApprovalResponse,
    ArtifactResponse,
    MessageResponse,
    TaskCreateRequest,
    TaskDetailResponse,
    TaskListResponse,
    TaskResponse,
    TaskStatusEnum,
    TaskStepResponse,
)
from app.services.agent_orchestrator import AgentOrchestrator, emit_task_realtime_event
from app.services.email_service import EmailService

router = APIRouter(prefix="/api/v1", tags=["Tasks"])


def _ensure_task_access(task: Task, current_user: User) -> None:
    """Enforce task ownership (owner or ADMIN)."""
    if task.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền truy cập hoặc thao tác trên nhiệm vụ này.",
        )


# ============================================================
# POST /api/v1/tasks - Tạo task mới
# ============================================================
@router.post("/tasks", response_model=TaskResponse, status_code=201)
def create_task(
    request: TaskCreateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Tạo một task mới với mục tiêu công việc.
    Quy trình chuẩn theo SD-01 & AD-08:
    1. Xác thực người dùng
    2. Kiểm tra tính hợp lệ của đầu vào
    3. Kiểm tra và khấu trừ Quota
    4. Tạo bản ghi Task (status = PENDING)
    """
    if request.email_delivery and not request.recipient_email:
        raise HTTPException(
            status_code=422,
            detail="recipient_email là bắt buộc khi email_delivery=True",
        )

    valid_formats = {"docx", "xlsx", "pdf", "csv"}
    for fmt in request.deliverables:
        if fmt.lower() not in valid_formats:
            raise HTTPException(
                status_code=422,
                detail=f"Định dạng '{fmt}' không hợp lệ. Chấp nhận: {valid_formats}",
            )

    check_and_consume_quota(user, db)

    repo = TaskRepository(db)
    task = repo.create_task(
        user_id=user.id,
        goal=request.goal,
        deliverables=request.deliverables,
        email_delivery=request.email_delivery,
        recipient_email=request.recipient_email,
    )

    audit = AuditLog(
        user_id=user.id,
        task_id=task.id,
        action="TASK_CREATED",
        details={"goal": request.goal[:200], "deliverables": request.deliverables},
    )
    db.add(audit)
    db.commit()
    db.refresh(task)

    emit_task_realtime_event(
        db,
        task,
        step="created",
        message="Nhiệm vụ mới đã được khởi tạo.",
    )

    return _task_to_response(task)


# ============================================================
# GET /api/v1/tasks - Danh sách tasks
# ============================================================
@router.get("/tasks", response_model=TaskListResponse)
def list_tasks(
    status: Optional[str] = Query(None, description="Lọc theo trạng thái"),
    skip: int = Query(0, ge=0, description="Số bản ghi bỏ qua"),
    limit: int = Query(20, ge=1, le=100, description="Số bản ghi tối đa"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Lấy danh sách tasks của người dùng hiện tại với phân trang và lọc theo trạng thái."""
    query = db.query(Task).filter(Task.user_id == user.id)

    if status:
        try:
            status_enum = TaskStatus(status.upper())
            query = query.filter(Task.status == status_enum)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Trạng thái '{status}' không hợp lệ")

    total = query.count()
    tasks = query.order_by(Task.created_at.desc()).offset(skip).limit(limit).all()

    return TaskListResponse(
        total=total,
        tasks=[_task_to_response(t) for t in tasks],
    )


# ============================================================
# GET /api/v1/tasks/{task_id} - Chi tiết task
# ============================================================
@router.get("/tasks/{task_id}", response_model=TaskDetailResponse)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lấy chi tiết một task bao gồm steps, artifacts và approvals."""
    task = _get_task_or_404(task_id, db)
    _ensure_task_access(task, current_user)
    return _task_to_detail_response(task)


# ============================================================
# GET /api/v1/tasks/{task_id}/steps - Danh sách steps
# ============================================================
@router.get("/tasks/{task_id}/steps", response_model=list[TaskStepResponse])
def get_task_steps(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lấy danh sách các bước thực thi của task."""
    task = _get_task_or_404(task_id, db)
    _ensure_task_access(task, current_user)
    steps = (
        db.query(TaskStep)
        .filter(TaskStep.task_id == task.id)
        .order_by(TaskStep.step_order)
        .all()
    )
    return [TaskStepResponse.model_validate(s) for s in steps]


# ============================================================
# GET /api/v1/tasks/{task_id}/artifacts - Danh sách artifacts
# ============================================================
@router.get("/tasks/{task_id}/artifacts", response_model=list[ArtifactResponse])
def get_task_artifacts(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lấy danh sách tài liệu đầu ra của task."""
    task = _get_task_or_404(task_id, db)
    _ensure_task_access(task, current_user)
    artifacts = (
        db.query(Artifact)
        .filter(Artifact.task_id == task.id, Artifact.is_active == True)
        .all()
    )
    return [ArtifactResponse.model_validate(a) for a in artifacts]


# ============================================================
# POST /api/v1/tasks/{task_id}/execute - Kích hoạt Agent chạy task
# ============================================================
@router.post("/tasks/{task_id}/execute", response_model=MessageResponse)
def execute_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Kích hoạt LangGraph Agent thực thi kế hoạch đa bước cho Task.
    Luồng: LLM phân tích -> Tạo steps -> Web search -> Tạo tài liệu Word/Excel -> Chuyển sang WAITING_APPROVAL.
    """
    task = _get_task_or_404(task_id, db)
    _ensure_task_access(task, current_user)
    if task.status not in (TaskStatus.PENDING, TaskStatus.NEEDS_REVISION):
        raise HTTPException(
            status_code=409,
            detail=f"Task ở trạng thái '{task.status.value}' không thể kích hoạt thực thi.",
        )

    AgentOrchestrator.run_task(
        task_id=task.id,
        goal=task.goal,
        deliverables=task.deliverables_config or ["docx"],
        email_delivery=task.email_delivery,
        recipient_email=task.recipient_email,
    )

    db.refresh(task)
    return MessageResponse(
        message=f"Agent đã hoàn thành quy trình thực thi. Trạng thái hiện tại: {task.status.value}",
        task_id=task.id,
        status=task.status.value,
    )


# ============================================================
# POST /api/v1/tasks/{task_id}/approve - Phê duyệt task
# ============================================================
@router.post("/tasks/{task_id}/approve", response_model=MessageResponse)
def approve_task(
    task_id: int,
    request: ApprovalRequest = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Phê duyệt task. Chỉ cho phép khi task ở trạng thái WAITING_APPROVAL.
    Sau khi phê duyệt, nếu có yêu cầu gửi email thì hệ thống sẽ kích hoạt n8n delivery.
    """
    task = _get_task_or_404(task_id, db)
    _ensure_task_access(task, user)

    if task.status != TaskStatus.WAITING_APPROVAL:
        raise HTTPException(
            status_code=409,
            detail=f"Không thể phê duyệt task ở trạng thái '{task.status.value}'. "
                   f"Task phải ở trạng thái WAITING_APPROVAL.",
        )

    approval = Approval(
        task_id=task.id,
        user_id=user.id,
        approval_type=ApprovalType.DELIVERABLE_APPROVAL,
        status=ApprovalStatus.APPROVED,
        feedback=request.feedback if request else None,
        decided_at=datetime.now(timezone.utc),
    )
    db.add(approval)

    task.status = TaskStatus.APPROVED

    audit = AuditLog(
        user_id=user.id,
        task_id=task.id,
        action="TASK_APPROVED",
        details={"feedback": request.feedback if request else None},
    )
    db.add(audit)
    db.commit()

    delivery_info = ""
    if task.email_delivery:
        try:
            deliv_res = EmailService.trigger_n8n_delivery(task_id=task.id, user_id=user.id)
            if deliv_res.get("delivered"):
                delivery_info = " và đã kích hoạt luồng gửi email n8n"
            else:
                delivery_info = " và sự kiện gửi email đã được lưu vào Outbox"
        except Exception as e:
            delivery_info = f" (Lỗi kích hoạt email: {str(e)})"
        emit_task_realtime_event(
            db,
            task,
            step="approved",
            message=f"Task đã được phê duyệt{delivery_info}",
        )
    else:
        task.status = TaskStatus.COMPLETED
        db.commit()
        db.refresh(task)
        emit_task_realtime_event(
            db,
            task,
            step="completed",
            message="Task đã được phê duyệt và hoàn thành.",
            notify=True,
        )

    return MessageResponse(
        message=f"Task đã được phê duyệt thành công{delivery_info}",
        task_id=task.id,
        status=task.status.value,
    )


# ============================================================
# POST /api/v1/n8n/callback - n8n báo kết quả gửi email về backend
# ============================================================
@router.post("/n8n/callback", response_model=MessageResponse)
async def n8n_callback(request: Request, db: Session = Depends(get_db)):
    """
    Webhook Callback nhận kết quả từ n8n sau khi thực hiện gửi email.
    Khi N8N_WEBHOOK_SECRET được cấu hình, bắt buộc xác thực header X-N8N-Signature (HMAC-SHA256)
    hoặc X-N8N-Secret.
    """
    raw_body = await request.body()
    secret = (settings.N8N_WEBHOOK_SECRET or "").strip()
    if secret:
        sig_header = (request.headers.get("x-n8n-signature") or "").strip()
        secret_header = (
            request.headers.get("x-n8n-secret")
            or request.headers.get("x-webhook-secret")
            or ""
        ).strip()

        verified = False
        if sig_header:
            expected_sig = "sha256=" + hmac.new(
                secret.encode("utf-8"), raw_body, hashlib.sha256
            ).hexdigest()
            verified = hmac.compare_digest(sig_header, expected_sig)
        elif secret_header:
            verified = hmac.compare_digest(secret_header, secret)

        if not verified:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Xác thực webhook n8n không hợp lệ.",
            )

    try:
        payload = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise HTTPException(status_code=400, detail="Payload JSON không hợp lệ.")

    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Payload phải là JSON object.")

    task_id = payload.get("task_id")
    if not task_id:
        raise HTTPException(status_code=400, detail="Thiếu trường 'task_id'")

    task = _get_task_or_404(int(task_id), db)
    success = bool(payload.get("success", False))
    execution_id = payload.get("n8n_execution_id")
    error_message = payload.get("error_message")

    from app.models.email_log import EmailLog, EmailStatus
    email_log = (
        db.query(EmailLog)
        .filter(EmailLog.task_id == task.id)
        .order_by(EmailLog.id.desc())
        .first()
    )
    if email_log:
        if success:
            email_log.status = EmailStatus.SENT
            email_log.n8n_execution_id = str(execution_id) if execution_id else None
            email_log.sent_at = datetime.now(timezone.utc)
            task.status = TaskStatus.COMPLETED
        else:
            email_log.status = EmailStatus.FAILED
            email_log.n8n_execution_id = str(execution_id) if execution_id else None
            email_log.error_details = str(error_message) if error_message else None
            task.status = TaskStatus.FAILED
            if error_message:
                task.error_message = str(error_message)[:1000]
    elif success:
        task.status = TaskStatus.COMPLETED

    db.commit()
    db.refresh(task)

    emit_task_realtime_event(
        db,
        task,
        step="email_delivery",
        message=(
            "Email báo cáo đã được gửi thành công."
            if success
            else f"Gửi email thất bại: {error_message or 'Unknown error'}"
        ),
        notify=True,
    )

    return MessageResponse(
        message="Callback từ n8n đã được ghi nhận thành công",
        task_id=task.id,
        status=task.status.value,
    )


# ============================================================
# POST /api/v1/tasks/{task_id}/reject - Từ chối task
# ============================================================
@router.post("/tasks/{task_id}/reject", response_model=MessageResponse)
def reject_task(
    task_id: int,
    request: ApprovalRequest = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Từ chối task. Chỉ cho phép khi task ở trạng thái WAITING_APPROVAL.
    """
    task = _get_task_or_404(task_id, db)
    _ensure_task_access(task, user)

    if task.status != TaskStatus.WAITING_APPROVAL:
        raise HTTPException(
            status_code=409,
            detail=f"Không thể từ chối task ở trạng thái '{task.status.value}'. "
                   f"Task phải ở trạng thái WAITING_APPROVAL.",
        )

    approval = Approval(
        task_id=task.id,
        user_id=user.id,
        approval_type=ApprovalType.DELIVERABLE_APPROVAL,
        status=ApprovalStatus.REJECTED,
        feedback=request.feedback if request else None,
        decided_at=datetime.now(timezone.utc),
    )
    db.add(approval)

    task.status = TaskStatus.FAILED
    task.error_message = (
        f"Bị từ chối: {request.feedback}"
        if request and request.feedback
        else "Bị từ chối bởi người dùng"
    )

    audit = AuditLog(
        user_id=user.id,
        task_id=task.id,
        action="TASK_REJECTED",
        details={"feedback": request.feedback if request else None},
    )
    db.add(audit)
    db.commit()
    db.refresh(task)

    emit_task_realtime_event(
        db,
        task,
        step="rejected",
        message=task.error_message or "Task đã bị từ chối.",
        notify=True,
    )

    return MessageResponse(
        message="Task đã bị từ chối",
        task_id=task.id,
        status=task.status.value,
    )


# ============================================================
# POST /api/v1/tasks/{task_id}/cancel - Hủy task
# ============================================================
@router.post("/tasks/{task_id}/cancel", response_model=MessageResponse)
def cancel_task(
    task_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Hủy task. Cho phép khi task chưa COMPLETED, APPROVED hoặc CANCELLED.
    """
    task = _get_task_or_404(task_id, db)
    _ensure_task_access(task, user)

    non_cancellable = {TaskStatus.COMPLETED, TaskStatus.APPROVED, TaskStatus.CANCELLED}
    if task.status in non_cancellable:
        raise HTTPException(
            status_code=409,
            detail=f"Không thể hủy task ở trạng thái '{task.status.value}'.",
        )

    task.status = TaskStatus.CANCELLED

    audit = AuditLog(
        user_id=user.id,
        task_id=task.id,
        action="TASK_CANCELLED",
    )
    db.add(audit)
    db.commit()
    db.refresh(task)

    emit_task_realtime_event(
        db,
        task,
        step="cancelled",
        message="Task đã được hủy.",
    )

    return MessageResponse(
        message="Task đã được hủy",
        task_id=task.id,
        status=task.status.value,
    )


# ============================================================
# HELPER FUNCTIONS
# ============================================================
def _get_task_or_404(task_id: int, db: Session) -> Task:
    """Lấy task theo ID hoặc trả 404."""
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail=f"Task với id={task_id} không tồn tại")
    return task


def _task_to_response(task: Task) -> TaskResponse:
    """Chuyển đổi Task model sang TaskResponse."""
    return TaskResponse(
        id=task.id,
        user_id=task.user_id,
        goal=task.goal,
        status=TaskStatusEnum(task.status.value) if hasattr(task.status, "value") else task.status,
        deliverables_config=task.deliverables_config,
        email_delivery=task.email_delivery,
        recipient_email=task.recipient_email,
        error_message=task.error_message,
        created_at=task.created_at,
        updated_at=task.updated_at,
        steps_count=len(task.steps) if task.steps else 0,
        artifacts_count=len(task.artifacts) if task.artifacts else 0,
    )


def _task_to_detail_response(task: Task) -> TaskDetailResponse:
    """Chuyển đổi Task model sang TaskDetailResponse bao gồm steps/artifacts/approvals."""
    return TaskDetailResponse(
        id=task.id,
        user_id=task.user_id,
        goal=task.goal,
        status=TaskStatusEnum(task.status.value) if hasattr(task.status, "value") else task.status,
        deliverables_config=task.deliverables_config,
        email_delivery=task.email_delivery,
        recipient_email=task.recipient_email,
        error_message=task.error_message,
        created_at=task.created_at,
        updated_at=task.updated_at,
        steps_count=len(task.steps) if task.steps else 0,
        artifacts_count=len(task.artifacts) if task.artifacts else 0,
        steps=[TaskStepResponse.model_validate(s) for s in task.steps],
        artifacts=[ArtifactResponse.model_validate(a) for a in task.artifacts if a.is_active],
        approvals=[ApprovalResponse.model_validate(a) for a in task.approvals],
    )
