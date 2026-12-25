import logging
from typing import Optional, Dict, Any
from app.db.session import get_db_context
from app.models.task import ExecutionCheckpoint

logger = logging.getLogger(__name__)


class MySQLAgentCheckpointer:
    """Lưu và khôi phục checkpoint trạng thái của Agent vào MySQL."""

    @staticmethod
    def save_checkpoint(task_id: int, thread_id: str, checkpoint_ref: str, state_data: Dict[str, Any]) -> None:
        try:
            with get_db_context() as db:
                # Chuyển đổi dữ liệu state sang JSON an toàn
                clean_state = {k: v for k, v in state_data.items() if not k.startswith("_")}
                cp = ExecutionCheckpoint(
                    task_id=task_id,
                    thread_id=thread_id,
                    checkpoint_ref=checkpoint_ref,
                    state_snapshot=clean_state,
                )
                db.add(cp)
            logger.info(f"[Checkpoint] Da luu checkpoint '{checkpoint_ref}' cho Task #{task_id}")
        except Exception as e:
            logger.error(f"[Checkpoint] Loi luu checkpoint: {e}")

    @staticmethod
    def load_latest_checkpoint(task_id: int) -> Optional[Dict[str, Any]]:
        try:
            with get_db_context() as db:
                cp = (
                    db.query(ExecutionCheckpoint)
                    .filter(ExecutionCheckpoint.task_id == task_id)
                    .order_by(ExecutionCheckpoint.id.desc())
                    .first()
                )
                if cp:
                    return cp.state_snapshot
            return None
        except Exception as e:
            logger.error(f"[Checkpoint] Loi doc checkpoint: {e}")
            return None
