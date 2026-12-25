from datetime import datetime
from typing import Optional, List
from enum import Enum
from pydantic import BaseModel, Field, EmailStr, ConfigDict


# ============================================================
# ENUM SCHEMAS
# ============================================================
class TaskStatusEnum(str, Enum):
    PENDING = "PENDING"
    PLANNING = "PLANNING"
    WAITING_PLAN_APPROVAL = "WAITING_PLAN_APPROVAL"
    READY = "READY"
    RUNNING = "RUNNING"
    WAITING_APPROVAL = "WAITING_APPROVAL"
    NEEDS_REVISION = "NEEDS_REVISION"
    APPROVED = "APPROVED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class StepStatusEnum(str, Enum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"


class ApprovalTypeEnum(str, Enum):
    PLAN_APPROVAL = "PLAN_APPROVAL"
    DELIVERABLE_APPROVAL = "DELIVERABLE_APPROVAL"


class ArtifactTypeEnum(str, Enum):
    DOCX = "DOCX"
    XLSX = "XLSX"
    PDF = "PDF"
    CSV = "CSV"


# ============================================================
# REQUEST SCHEMAS
# ============================================================
class TaskCreateRequest(BaseModel):
    """Schema tạo task mới."""
    goal: str = Field(
        ...,
        min_length=10,
        max_length=5000,
        description="Mục tiêu công việc cần thực hiện",
        examples=["Nghiên cứu thị trường bất động sản TP.HCM trong tuần này"],
    )
    deliverables: List[str] = Field(
        default=["docx"],
        description="Danh sách định dạng tài liệu đầu ra",
        examples=[["docx", "xlsx"]],
    )
    email_delivery: bool = Field(
        default=False,
        description="Có gửi email kết quả sau khi phê duyệt không",
    )
    recipient_email: Optional[str] = Field(
        default=None,
        description="Email người nhận kết quả (bắt buộc nếu email_delivery=True)",
        examples=["user@example.com"],
    )

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "goal": "Nghiên cứu thị trường bất động sản TP.HCM trong tuần này",
                    "deliverables": ["docx", "xlsx"],
                    "email_delivery": True,
                    "recipient_email": "user@example.com",
                }
            ]
        }
    )


class ApprovalRequest(BaseModel):
    """Schema phê duyệt hoặc từ chối task."""
    feedback: Optional[str] = Field(
        default=None,
        max_length=2000,
        description="Nhận xét hoặc lý do từ chối",
    )


# ============================================================
# RESPONSE SCHEMAS
# ============================================================
class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str

    model_config = ConfigDict(from_attributes=True)


class TaskStepResponse(BaseModel):
    id: int
    step_order: int
    name: str
    description: Optional[str] = None
    tool_name: str
    status: StepStatusEnum
    input_data: Optional[dict] = None
    output_data: Optional[dict] = None
    retry_count: int = 0
    error_message: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class ArtifactResponse(BaseModel):
    id: int
    filename: str
    artifact_type: ArtifactTypeEnum
    file_path: str
    file_size_bytes: int
    checksum_sha256: str
    version: int
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ApprovalResponse(BaseModel):
    id: int
    task_id: int
    user_id: int
    approval_type: ApprovalTypeEnum
    status: str
    feedback: Optional[str] = None
    decided_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TaskResponse(BaseModel):
    id: int
    user_id: int
    goal: str
    status: TaskStatusEnum
    deliverables_config: Optional[list] = None
    email_delivery: bool
    recipient_email: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    steps_count: Optional[int] = None
    artifacts_count: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


class TaskDetailResponse(TaskResponse):
    """Chi tiết task bao gồm steps, artifacts, approvals."""
    steps: List[TaskStepResponse] = []
    artifacts: List[ArtifactResponse] = []
    approvals: List[ApprovalResponse] = []


class TaskListResponse(BaseModel):
    total: int
    tasks: List[TaskResponse]


class HealthResponse(BaseModel):
    status: str
    project: str
    environment: str
    timestamp: datetime


class HealthDBResponse(HealthResponse):
    database: str
    mysql_version: Optional[str] = None


class MessageResponse(BaseModel):
    message: str
    task_id: Optional[int] = None
    status: Optional[str] = None
