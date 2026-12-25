import logging
from typing import Dict, Any, List, Optional
from langgraph.graph import StateGraph, END

from app.agent.state import AgentState
from app.agent.nodes.planner_node import planner_node
from app.agent.nodes.tool_executor_node import tool_executor_node
from app.agent.nodes.reflection_node import reflection_node
from app.agent.nodes.artifact_writer_node import artifact_writer_node
from app.agent.nodes.delivery_node import delivery_node

logger = logging.getLogger(__name__)


def should_continue_execution(state: AgentState) -> str:
    if state.get("status") == "FAILED":
        return "end"

    idx = state.get("current_step_idx", 0)
    steps = state.get("steps", [])
    if idx < len(steps):
        return "continue"
    return "reflect"


def after_reflection_condition(state: AgentState) -> str:
    if state.get("is_sufficient", True):
        return "write_artifact"
    steps = state.get("steps") or []
    idx = state.get("current_step_idx", 0)
    if idx < len(steps):
        logger.info(
            f"[Graph: Reflection] Task #{state.get('task_id')} quay lai executor chay buoc bo sung {idx + 1}/{len(steps)}"
        )
        return "executor"
    # Ghi nhận phản biện chưa đủ dữ liệu nhưng đã hết lượt thử lại -> tiến tới tổng hợp báo cáo
    logger.warning(
        f"[Graph: Reflection] Task #{state.get('task_id')} chưa đủ nguồn tối ưu: {state.get('reflection_notes')}"
    )
    return "write_artifact"


def build_complete_agent_graph():
    workflow = StateGraph(AgentState)

    # 1. Thêm các đỉnh
    workflow.add_node("planner", planner_node)
    workflow.add_node("executor", tool_executor_node)
    workflow.add_node("reflection", reflection_node)
    workflow.add_node("writer", artifact_writer_node)
    workflow.add_node("delivery", delivery_node)

    # 2. Điểm xuất phát
    workflow.set_entry_point("planner")

    # 3. Cạnh điều kiện sau Planner
    def check_plan_success(state: AgentState) -> str:
        if state.get("status") == "FAILED":
            return "end"
        return "executor"

    workflow.add_conditional_edges("planner", check_plan_success, {
        "executor": "executor",
        "end": END
    })

    # 4. Vòng lặp thực thi các bước
    workflow.add_conditional_edges("executor", should_continue_execution, {
        "continue": "executor",
        "reflect": "reflection",
        "end": END
    })

    # 5. Phản biện và sinh tài liệu (cho phép quay lại executor khi chưa đủ nguồn)
    workflow.add_conditional_edges("reflection", after_reflection_condition, {
        "executor": "executor",
        "write_artifact": "writer",
    })

    workflow.add_edge("writer", "delivery")
    workflow.add_edge("delivery", END)

    return workflow.compile()


class CompleteAgentOrchestrator:
    _compiled_graph = None

    @classmethod
    def get_graph(cls):
        if cls._compiled_graph is None:
            cls._compiled_graph = build_complete_agent_graph()
        return cls._compiled_graph

    @classmethod
    def run(cls, task_id: int, goal: str, deliverables: List[str], email_delivery: bool = False, recipient: Optional[str] = None) -> Dict[str, Any]:
        graph = cls.get_graph()
        init_state: AgentState = {
            "task_id": task_id,
            "goal": goal,
            "deliverables": deliverables,
            "email_delivery": email_delivery,
            "recipient_email": recipient,
            "plan": None,
            "steps": [],
            "current_step_idx": 0,
            "sources": [],
            "artifacts": [],
            "reflection_notes": None,
            "is_sufficient": True,
            "status": "PENDING",
            "error_message": None,
        }
        return graph.invoke(init_state)
