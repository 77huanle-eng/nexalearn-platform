import logging
from typing import Dict, Any
from app.agent.state import AgentState
from app.tools.document_generator import DocumentGenerator

logger = logging.getLogger(__name__)


def artifact_writer_node(state: AgentState) -> Dict[str, Any]:
    """Node tổng hợp và sinh tài liệu đầu ra (Word, Excel, PDF, CSV)."""
    task_id = state["task_id"]
    goal = state["goal"]
    deliverables = state.get("deliverables", ["docx"])
    sources = state.get("sources", [])
    plan = state.get("plan") or {}
    analysis = plan.get("_analysis")

    if not analysis:
        try:
            from app.db.session import get_db_context
            from app.models.tool import TaskStep

            with get_db_context() as db:
                analyze_step = (
                    db.query(TaskStep)
                    .filter(
                        TaskStep.task_id == task_id,
                        TaskStep.tool_name == "analyze_data",
                    )
                    .order_by(TaskStep.step_order.desc())
                    .first()
                )
                if analyze_step and isinstance(analyze_step.output_data, dict):
                    analysis = analyze_step.output_data
        except Exception as exc:
            logger.debug(f"[Node: ArtifactWriter] Khong doc duoc analyze_data step: {exc}")

    logger.info(f"[Node: ArtifactWriter] Sinh tai lieu {deliverables} cho Task #{task_id}")

    artifacts = DocumentGenerator.generate_deliverables(
        task_id=task_id,
        goal=goal,
        formats=deliverables,
        research_data={"sources": sources, "analysis": analysis}
    )

    return {"artifacts": artifacts}
