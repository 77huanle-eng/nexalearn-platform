import operator
from typing import TypedDict, Annotated, List, Dict, Any, Optional


class AgentState(TypedDict):
    task_id: int
    goal: str
    deliverables: List[str]
    email_delivery: bool
    recipient_email: Optional[str]
    plan: Optional[Dict[str, Any]]
    steps: List[Dict[str, Any]]
    current_step_idx: int
    sources: Annotated[List[Dict[str, Any]], operator.add]
    artifacts: Annotated[List[Dict[str, Any]], operator.add]
    reflection_notes: Optional[str]
    is_sufficient: bool
    status: str
    error_message: Optional[str]
