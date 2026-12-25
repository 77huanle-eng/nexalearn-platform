import logging
from typing import Dict, Any
from app.agent.state import AgentState
from app.db.session import get_db_context
from app.models.task import Task, TaskStatus

logger = logging.getLogger(__name__)


def delivery_node(state: AgentState) -> Dict[str, Any]:
    """Cổng Human-in-the-loop Gate: Chuyển task sang WAITING_APPROVAL."""
    task_id = state["task_id"]
    logger.info(f"[Node: DeliveryGate] Dừng tại Cổng phê duyệt. Task #{task_id} = WAITING_APPROVAL")

    with get_db_context() as db:
        task = db.query(Task).filter(Task.id == task_id).first()
        if task:
            task.status = TaskStatus.WAITING_APPROVAL

    return {"status": "WAITING_APPROVAL"}
