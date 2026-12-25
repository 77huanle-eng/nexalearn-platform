from typing import List
from pydantic import BaseModel, Field


class StepSchema(BaseModel):
    step_order: int = Field(..., description="Thứ tự thực thi bước (1, 2, 3...)")
    name: str = Field(..., description="Tên ngắn gọn của bước")
    description: str = Field(..., description="Mô tả chi tiết hành động cần làm")
    tool_name: str = Field(..., description="Công cụ cần gọi: web_search, transcript_tool, analyze_data, generate_document")
    input_data: dict = Field(default_factory=dict, description="Tham số đầu vào cho tool")


class PlanSchema(BaseModel):
    task_goal: str
    estimated_steps: int
    steps: List[StepSchema]


class ReflectionOutputSchema(BaseModel):
    is_sufficient: bool = Field(..., description="True nếu dữ liệu đã đủ để kết luận, False nếu cần tìm thêm")
    reasoning: str = Field(..., description="Lập luận đánh giá tính đầy đủ của thông tin")
    missing_aspects: List[str] = Field(default_factory=list, description="Các khía cạnh còn thiếu nếu có")
