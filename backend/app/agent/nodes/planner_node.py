import logging
from typing import Dict, Any
from app.agent.state import AgentState
from app.db.session import get_db_context
from app.models.task import Task, TaskStatus, TaskPlan
from app.models.tool import TaskStep, StepStatus
from app.services.llm_service import LLMService
from app.services.plan_validator import PlanValidator
from app.agent.checkpointer import MySQLAgentCheckpointer

logger = logging.getLogger(__name__)


def planner_node(state: AgentState) -> Dict[str, Any]:
    task_id = state["task_id"]
    goal = state["goal"]
    deliverables = state.get("deliverables", ["docx"])

    logger.info(f"[Node: Planner] Bat dau lap ke hoach cho Task #{task_id}")

    with get_db_context() as db:
        task = db.query(Task).filter(Task.id == task_id).first()
        if task:
            task.status = TaskStatus.PLANNING

        llm = LLMService(tier="reasoning")
        raw_plan = llm.generate_plan(
            goal,
            deliverables,
            tier="reasoning",
            db=db,
            task_id=task_id,
        )

    is_valid, err_msg, cleaned_steps = PlanValidator.validate(raw_plan)
    if not is_valid:
        logger.error(f"[-] Ke hoach khong hop le: {err_msg}")
        with get_db_context() as db:
            task = db.query(Task).filter(Task.id == task_id).first()
            if task:
                task.status = TaskStatus.FAILED
                task.error_message = err_msg
        return {"status": "FAILED", "error_message": err_msg}

    # Lưu TaskPlan và TaskSteps vào Database
    with get_db_context() as db:
        tp = TaskPlan(
            task_id=task_id,
            version=1,
            plan_json=raw_plan,
            status="ACTIVE",
        )
        db.add(tp)

        # Xóa các step cũ nếu có
        db.query(TaskStep).filter(TaskStep.task_id == task_id).delete()
        for s in cleaned_steps:
            db_step = TaskStep(
                task_id=task_id,
                step_order=s["step_order"],
                name=s["name"],
                description=s["description"],
                tool_name=s["tool_name"],
                input_data=s["input_data"],
                status=StepStatus.PENDING,
            )
            db.add(db_step)

        task = db.query(Task).filter(Task.id == task_id).first()
        if task:
            task.status = TaskStatus.RUNNING

    MySQLAgentCheckpointer.save_checkpoint(task_id, f"task_{task_id}", "after_planner", {
        "status": "RUNNING",
        "steps_count": len(cleaned_steps)
    })

    return {
        "plan": raw_plan,
        "steps": cleaned_steps,
        "current_step_idx": 0,
        "status": "RUNNING",
        "error_message": None,
    }
