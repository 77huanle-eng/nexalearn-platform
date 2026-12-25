"""
LangGraph Agent Orchestrator:
Điều phối luồng thực thi nhiệm vụ AI Agent đa bước:
State -> Planner -> Validator -> Step Execution Loop -> Document Generator -> Approval Gate
"""
import logging
import time
from typing import TypedDict, List, Dict, Any, Optional
from langgraph.graph import StateGraph, END

from app.core.realtime import event_hub, record_and_push_notification
from app.db.session import get_db_context
from app.models.task import Task, TaskStatus
from app.models.tool import (
    TaskStep,
    StepStatus,
    ToolExecution,
    ToolExecutionAttempt,
    ToolExecutionStatus,
)
from app.services.llm_service import LLMService
from app.services.plan_validator import PlanValidator
from app.tools.document_generator import DocumentGenerator
from app.agent.nodes.tool_executor_node import execute_agent_tool

logger = logging.getLogger(__name__)


def emit_task_realtime_event(
    db,
    task: Optional[Task],
    step: Optional[str] = None,
    message: str = "",
    notify: bool = False,
    notif_title: Optional[str] = None,
) -> None:
    """Phát sự kiện TASK_UPDATED + ADMIN_TELEMETRY_UPDATED và tạo Notification khi cần."""
    if task is None:
        return
    status_val = task.status.value if hasattr(task.status, "value") else str(task.status)
    payload = {
        "task_id": task.id,
        "status": status_val,
        "step": step,
        "message": message,
    }
    try:
        event_hub.publish_user_sync(task.user_id, "TASK_UPDATED", payload)
        event_hub.publish_admins_sync(
            "ADMIN_TELEMETRY_UPDATED",
            {"source": "task_lifecycle", "user_id": task.user_id, **payload},
        )
        if notify and status_val in ("WAITING_APPROVAL", "COMPLETED", "FAILED"):
            default_titles = {
                "WAITING_APPROVAL": f"Nhiệm vụ #{task.id} đang chờ phê duyệt",
                "COMPLETED": f"Nhiệm vụ #{task.id} đã hoàn thành",
                "FAILED": f"Nhiệm vụ #{task.id} thất bại",
            }
            record_and_push_notification(
                db,
                user_id=task.user_id,
                title=notif_title or default_titles.get(status_val, f"Cập nhật nhiệm vụ #{task.id}"),
                message=message or f"Trạng thái nhiệm vụ #{task.id}: {status_val}",
                notif_type=f"TASK_{status_val}",
                link="/tasks",
                payload=payload,
            )
    except Exception as exc:
        logger.debug(f"[TaskRealtime] Failed to emit event for task #{task.id}: {exc}")


# ============================================================
# 1. AGENT STATE DEFINITION
# ============================================================
class AgentState(TypedDict):
    task_id: int
    goal: str
    deliverables: List[str]
    email_delivery: bool
    recipient_email: Optional[str]
    plan: Optional[Dict[str, Any]]
    steps: List[Dict[str, Any]]
    current_step_idx: int
    sources: List[Dict[str, Any]]
    analysis: Optional[Dict[str, Any]]
    artifacts: List[Dict[str, Any]]
    status: str
    error_message: Optional[str]


# ============================================================
# 2. AGENT NODES
# ============================================================
def planner_node(state: AgentState) -> Dict[str, Any]:
    """Node 1: Phân tích mục tiêu và lập kế hoạch đa bước."""
    task_id = state["task_id"]
    goal = state["goal"]
    deliverables = state["deliverables"]
    logger.info(f"[Agent Node 1: Planner] Dang lap ke hoach cho Task #{task_id}")

    with get_db_context() as db:
        task = db.query(Task).filter(Task.id == task_id).first()
        task_user_id = task.user_id if task else None
        if task:
            task.status = TaskStatus.PLANNING
            db.commit()
            db.refresh(task)
            emit_task_realtime_event(
                db,
                task,
                step="planner",
                message="AI Agent đang phân tích mục tiêu và lập kế hoạch...",
            )

        llm = LLMService(tier="reasoning")
        raw_plan = llm.generate_plan(
            goal,
            deliverables,
            tier="reasoning",
            db=db,
            task_id=task_id,
            user_id=task_user_id,
        )
    return {"plan": raw_plan, "status": "PLANNING"}


def validator_node(state: AgentState) -> Dict[str, Any]:
    """Node 2: Kiểm tra tính hợp lệ của kế hoạch và lưu steps vào CSDL."""
    task_id = state["task_id"]
    plan = state.get("plan") or {}
    logger.info(f"[Agent Node 2: Validator] Kiem tra tinh hop le ke hoach Task #{task_id}")

    is_valid, err_msg, cleaned_steps = PlanValidator.validate(plan)
    if not is_valid:
        logger.error(f"[-] Kế hoạch không hợp lệ: {err_msg}")
        with get_db_context() as db:
            task = db.query(Task).filter(Task.id == task_id).first()
            if task:
                task.status = TaskStatus.FAILED
                task.error_message = f"Ke hoach khong hop le: {err_msg}"
                db.commit()
                db.refresh(task)
                emit_task_realtime_event(
                    db,
                    task,
                    step="validator",
                    message=f"Kế hoạch không hợp lệ: {err_msg}",
                    notify=True,
                )
        return {"status": "FAILED", "error_message": err_msg}

    # Lưu steps vào database
    with get_db_context() as db:
        # Xóa các step cũ nếu có
        db.query(TaskStep).filter(TaskStep.task_id == task_id).delete()
        for s in cleaned_steps:
            step_record = TaskStep(
                task_id=task_id,
                step_order=s["step_order"],
                name=s["name"],
                description=s["description"],
                tool_name=s["tool_name"],
                input_data=s["input_data"],
                status=StepStatus.PENDING,
            )
            db.add(step_record)

        task = db.query(Task).filter(Task.id == task_id).first()
        if task:
            task.status = TaskStatus.RUNNING
            db.commit()
            db.refresh(task)
            emit_task_realtime_event(
                db,
                task,
                step="validator",
                message=f"Kế hoạch hợp lệ ({len(cleaned_steps)} bước). Bắt đầu thực thi...",
            )

    return {
        "steps": cleaned_steps,
        "current_step_idx": 0,
        "status": "RUNNING",
        "error_message": None,
    }


def step_executor_node(state: AgentState) -> Dict[str, Any]:
    """Node 3: Thực thi từng bước công việc và gọi Tool thực tế tương ứng."""
    task_id = state["task_id"]
    goal = state.get("goal", "")
    steps = state.get("steps", [])
    idx = state.get("current_step_idx", 0)

    if idx >= len(steps):
        return {"current_step_idx": idx}

    step_info = steps[idx]
    tool_name = step_info["tool_name"]
    step_order = step_info["step_order"]
    logger.info(
        f"[Agent Node 3: Executor] Thuc thi Buoc {step_order}/{len(steps)}: '{step_info['name']}' dung Tool '{tool_name}'"
    )

    sources = list(state.get("sources", []))
    analysis = state.get("analysis")

    # Cập nhật trạng thái step trong DB thành RUNNING
    with get_db_context() as db:
        db_step = db.query(TaskStep).filter(
            TaskStep.task_id == task_id,
            TaskStep.step_order == step_order
        ).first()
        if db_step:
            db_step.status = StepStatus.RUNNING
        task = db.query(Task).filter(Task.id == task_id).first()
        db.commit()
        if task:
            emit_task_realtime_event(
                db,
                task,
                step=f"step_{step_order}",
                message=f"Đang thực thi bước {step_order}/{len(steps)}: {step_info['name']}",
            )

    # Gọi tool thực tế với đo thời gian thật
    t0 = time.perf_counter()
    step_output: Dict[str, Any] = {}
    exec_status = ToolExecutionStatus.SUCCESS
    step_status = StepStatus.COMPLETED
    err_msg: Optional[str] = None

    try:
        step_output, new_sources, updated_analysis = execute_agent_tool(
            task_id=task_id,
            goal=goal,
            tool_name=tool_name,
            input_data=step_info.get("input_data"),
            collected_sources=sources,
            existing_analysis=analysis,
        )
        analysis = updated_analysis
        seen_urls = {s.get("url") for s in sources if isinstance(s, dict) and s.get("url")}
        for s in new_sources:
            u = s.get("url") if isinstance(s, dict) else None
            if not u or u not in seen_urls:
                sources.append(s)
                if u:
                    seen_urls.add(u)
            else:
                for i, existing in enumerate(sources):
                    if isinstance(existing, dict) and existing.get("url") == u:
                        if len(str(s.get("summary") or "")) > len(str(existing.get("summary") or "")):
                            sources[i] = s
                        break
    except Exception as exc:
        logger.error(f"[Agent Node 3: Executor] Tool '{tool_name}' that bai: {exc}", exc_info=True)
        exec_status = ToolExecutionStatus.FAILED
        step_status = StepStatus.FAILED
        err_msg = str(exc)
        step_output = {"error": err_msg, "tool_name": tool_name}

    elapsed_ms = max(1, int((time.perf_counter() - t0) * 1000))

    # Cập nhật DB: step status và ghi nhận ToolExecution + ToolExecutionAttempt
    with get_db_context() as db:
        db_step = db.query(TaskStep).filter(
            TaskStep.task_id == task_id,
            TaskStep.step_order == step_order
        ).first()
        if db_step:
            db_step.status = step_status
            db_step.output_data = step_output
            if err_msg:
                db_step.error_message = err_msg[:1000]

            prev_attempts = db.query(ToolExecution).filter(ToolExecution.task_step_id == db_step.id).count()
            attempt_no = prev_attempts + 1

            tool_exec = ToolExecution(
                task_step_id=db_step.id,
                tool_name=tool_name,
                input_payload=step_info.get("input_data"),
                output_payload=step_output,
                status=exec_status,
                attempt_number=attempt_no,
                execution_time_ms=elapsed_ms,
                error_log=err_msg[:1000] if err_msg else None,
            )
            db.add(tool_exec)
            db.flush()

            db.add(
                ToolExecutionAttempt(
                    tool_execution_id=tool_exec.id,
                    attempt_number=attempt_no,
                    status=exec_status,
                    error_message=err_msg[:1000] if err_msg else None,
                    duration_ms=elapsed_ms,
                )
            )

    return {
        "current_step_idx": idx + 1,
        "sources": sources,
        "analysis": analysis,
    }


def document_generator_node(state: AgentState) -> Dict[str, Any]:
    """Node 4: Tự động khởi tạo báo cáo tài liệu (Word/Excel/PDF/CSV) và lưu Artifact."""
    task_id = state["task_id"]
    goal = state["goal"]
    deliverables = state.get("deliverables", ["docx"])
    sources = state.get("sources", [])
    analysis = state.get("analysis")
    logger.info(f"[Agent Node 4: Document Generator] Tao file {deliverables} cho Task #{task_id}")

    with get_db_context() as db:
        task = db.query(Task).filter(Task.id == task_id).first()
        if task:
            emit_task_realtime_event(
                db,
                task,
                step="doc_generator",
                message=f"Đang tổng hợp và xuất tài liệu {', '.join(deliverables)}...",
            )

    artifacts = DocumentGenerator.generate_deliverables(
        task_id=task_id,
        goal=goal,
        formats=deliverables,
        research_data={"sources": sources, "analysis": analysis}
    )

    return {"artifacts": artifacts}


def approval_gate_node(state: AgentState) -> Dict[str, Any]:
    """
    Node 5: Cổng chờ phê duyệt (Human-in-the-loop Gate).
    Chuyển trạng thái task sang WAITING_APPROVAL để chờ người dùng review và quyết định gửi email.
    """
    task_id = state["task_id"]
    logger.info(f"[Agent Node 5: Approval Gate] Chuyen Task #{task_id} sang trang thai WAITING_APPROVAL")

    with get_db_context() as db:
        task = db.query(Task).filter(Task.id == task_id).first()
        if task:
            task.status = TaskStatus.WAITING_APPROVAL
            db.commit()
            db.refresh(task)
            emit_task_realtime_event(
                db,
                task,
                step="approval_gate",
                message="Agent đã hoàn thành thực thi và tạo tài liệu. Đang chờ bạn phê duyệt.",
                notify=True,
            )

    return {"status": "WAITING_APPROVAL"}


# ============================================================
# 3. CONDITIONAL ROUTING LOGIC
# ============================================================
def should_continue_steps(state: AgentState) -> str:
    """Kiểm tra xem còn bước nào cần thực thi hay đã xong toàn bộ."""
    if state.get("status") == "FAILED":
        return "end"

    idx = state.get("current_step_idx", 0)
    steps = state.get("steps", [])
    if idx < len(steps):
        return "continue"
    return "generate_documents"


# ============================================================
# 4. BUILD LANGGRAPH WORKFLOW
# ============================================================
def build_agent_graph():
    workflow = StateGraph(AgentState)

    # Thêm nodes
    workflow.add_node("planner", planner_node)
    workflow.add_node("validator", validator_node)
    workflow.add_node("executor", step_executor_node)
    workflow.add_node("doc_generator", document_generator_node)
    workflow.add_node("approval_gate", approval_gate_node)

    # Thiết lập entry point
    workflow.set_entry_point("planner")

    # Các cạnh nối (Edges)
    workflow.add_edge("planner", "validator")

    # Cạnh điều kiện từ validator
    def after_validator(state: AgentState) -> str:
        if state.get("status") == "FAILED":
            return "end"
        return "executor"

    workflow.add_conditional_edges(
        "validator",
        after_validator,
        {
            "executor": "executor",
            "end": END,
        }
    )

    # Cạnh điều kiện trong executor loop
    workflow.add_conditional_edges(
        "executor",
        should_continue_steps,
        {
            "continue": "executor",
            "generate_documents": "doc_generator",
            "end": END,
        }
    )

    workflow.add_edge("doc_generator", "approval_gate")
    workflow.add_edge("approval_gate", END)

    return workflow.compile()


class AgentOrchestrator:
    """Class wrapper để chạy agent flow từ FastAPI."""
    _app = None

    @classmethod
    def get_app(cls):
        if cls._app is None:
            cls._app = build_agent_graph()
        return cls._app

    @classmethod
    def run_task(cls, task_id: int, goal: str, deliverables: List[str], email_delivery: bool = False, recipient_email: Optional[str] = None) -> Dict[str, Any]:
        """Kích hoạt và thực thi toàn bộ quy trình Agent cho một Task."""
        app = cls.get_app()
        initial_state: AgentState = {
            "task_id": task_id,
            "goal": goal,
            "deliverables": deliverables,
            "email_delivery": email_delivery,
            "recipient_email": recipient_email,
            "plan": None,
            "steps": [],
            "current_step_idx": 0,
            "sources": [],
            "analysis": None,
            "artifacts": [],
            "status": "PENDING",
            "error_message": None,
        }
        try:
            final_state = app.invoke(initial_state)
            return final_state
        except Exception as exc:
            logger.error(f"[AgentOrchestrator] Task #{task_id} failed: {exc}")
            with get_db_context() as db:
                task = db.query(Task).filter(Task.id == task_id).first()
                if task and task.status != TaskStatus.FAILED:
                    task.status = TaskStatus.FAILED
                    task.error_message = str(exc)[:1000]
                    db.commit()
                    db.refresh(task)
                    emit_task_realtime_event(
                        db,
                        task,
                        step="failed",
                        message=f"Thực thi nhiệm vụ thất bại: {str(exc)[:300]}",
                        notify=True,
                    )
            raise
