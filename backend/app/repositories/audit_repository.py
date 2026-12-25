from typing import Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.audit_log import AuditLog
from app.models.tool import LLMRequestLog


class AuditRepository:
    def __init__(self, db: Session):
        self.db = db

    def record_audit(self, action: str, user_id: Optional[int] = None, task_id: Optional[int] = None, details: Optional[Dict[str, Any]] = None, ip: Optional[str] = None) -> AuditLog:
        log = AuditLog(
            user_id=user_id,
            task_id=task_id,
            action=action,
            details=details,
            ip_address=ip
        )
        self.db.add(log)
        self.db.commit()
        return log

    def record_llm_request(self, task_id: int, model: str, in_tokens: int, out_tokens: int, cost: float, status: str = "SUCCESS", provider: str = "Google") -> LLMRequestLog:
        log = LLMRequestLog(
            task_id=task_id,
            provider=provider,
            model=model,
            input_tokens=in_tokens,
            output_tokens=out_tokens,
            estimated_cost=cost,
            status=status
        )
        self.db.add(log)
        self.db.commit()
        return log

    def get_token_analytics(self) -> Dict[str, Any]:
        result = self.db.query(
            func.sum(LLMRequestLog.input_tokens).label("total_in"),
            func.sum(LLMRequestLog.output_tokens).label("total_out"),
            func.sum(LLMRequestLog.estimated_cost).label("total_cost")
        ).first()

        return {
            "total_input_tokens": int(result.total_in or 0),
            "total_output_tokens": int(result.total_out or 0),
            "total_estimated_cost_usd": float(result.total_cost or 0.0),
        }
