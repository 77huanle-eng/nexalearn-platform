import logging
from typing import Any, Dict, List

from app.agent.checkpointer import MySQLAgentCheckpointer
from app.agent.prompts import CRITIC_SYSTEM_PROMPT
from app.agent.state import AgentState
from app.db.session import get_db_context
from app.models.tool import StepStatus, TaskStep
from app.services.llm_service import LLMService

logger = logging.getLogger(__name__)
MAX_REFLECTION_RETRIES = 2


def _build_reflection_prompt(goal: str, sources: List[Dict[str, Any]]) -> str:
    if not sources:
        sources_summary = "(Chưa có nguồn tài liệu nào được thu thập.)"
    else:
        lines: List[str] = []
        for idx, src in enumerate(sources[:8], start=1):
            title = src.get("title") or "Untitled"
            url = src.get("url") or ""
            snippet = (src.get("summary") or src.get("snippet") or src.get("content") or "")[:300]
            lines.append(f"{idx}. {title} ({url})\n   Nội dung: {snippet}")
        sources_summary = "\n".join(lines)

    return (
        f"MỤC TIÊU NHIỆM VỤ:\n{goal}\n\n"
        f"DANH SÁCH NGUỒN DỮ LIỆU ĐÃ THU THẬP ({len(sources)} nguồn):\n"
        f"{sources_summary}\n\n"
        "Hãy đánh giá độ đầy đủ, tính xác thực và độ bao phủ của các nguồn trên so với mục tiêu. "
        "Trả về DUY NHẤT JSON hợp lệ theo định dạng:\n"
        '{"is_sufficient": true/false, "reasoning": "...", "missing_aspects": ["..."]}'
    )


def reflection_node(state: AgentState) -> Dict[str, Any]:
    """
    Node phản biện: Đánh giá độ đầy đủ của bằng chứng bằng Anthropic Claude Reasoning (`tier="reasoning"`)
    và ghi nhận FinOps telemetry vào `llm_request_logs`.
    """
    task_id = state["task_id"]
    goal = state.get("goal", "")
    sources = state.get("sources", [])
    logger.info(
        f"[Node: Reflection] Danh gia do phu du lieu cho Task #{task_id}. Tong so nguon: {len(sources)}"
    )

    llm = LLMService(tier="reasoning")
    prompt = _build_reflection_prompt(goal, sources)
    with get_db_context() as db:
        raw_reply, _usage = llm.generate_content_with_usage(
            prompt=prompt,
            system_instruction=CRITIC_SYSTEM_PROMPT,
            tier="reasoning",
            db=db,
            task_id=task_id,
            temperature=0.2,
            max_tokens=1024,
        )

    parsed = LLMService._extract_json_dict(raw_reply)
    if not isinstance(parsed, dict) or "is_sufficient" not in parsed:
        raise RuntimeError(
            f"[Node: Reflection] LLM did not return valid JSON with 'is_sufficient' for Task #{task_id}."
        )

    is_sufficient = bool(parsed["is_sufficient"])
    reasoning = str(parsed.get("reasoning") or "").strip()
    if not reasoning:
        reasoning = (
            f"Đã đánh giá {len(sources)} nguồn dữ liệu cho nhiệm vụ."
            if is_sufficient
            else "Dữ liệu hiện tại chưa đủ độ bao phủ theo đánh giá phản biện."
        )
    missing_aspects: List[str] = []
    raw_missing = parsed.get("missing_aspects") or []
    if isinstance(raw_missing, list):
        missing_aspects = [str(item) for item in raw_missing if item]
        if missing_aspects and not is_sufficient:
            reasoning = f"{reasoning} (Thiếu: {', '.join(missing_aspects)})"

    plan = dict(state.get("plan") or {})
    steps = list(state.get("steps") or [])
    retries = int(plan.get("_reflection_retries", 0) or 0)

    if not is_sufficient and retries < MAX_REFLECTION_RETRIES:
        next_order = (max((int(s.get("step_order", 0) or 0) for s in steps), default=len(steps)) + 1)
        follow_up_query = f"{goal} {' '.join(missing_aspects[:3])}".strip()[:240]
        follow_up_step = {
            "step_order": next_order,
            "name": f"Bổ sung tìm kiếm thông tin (vòng {retries + 1})",
            "tool_name": "web_search",
            "input_data": {"query": follow_up_query},
        }
        try:
            with get_db_context() as db:
                db_step = TaskStep(
                    task_id=task_id,
                    step_order=next_order,
                    name=follow_up_step["name"],
                    tool_name="web_search",
                    input_data=follow_up_step["input_data"],
                    status=StepStatus.PENDING,
                )
                db.add(db_step)
        except Exception as db_exc:
            logger.warning(f"[Node: Reflection] Khong luu duoc TaskStep bo sung: {db_exc}")

        steps.append(follow_up_step)
        retries += 1
        plan["_reflection_retries"] = retries
        logger.info(
            f"[Node: Reflection] Task #{task_id} chua du nguon -> bo sung buoc web_search #{next_order} (retry {retries}/{MAX_REFLECTION_RETRIES})"
        )

    MySQLAgentCheckpointer.save_checkpoint(
        task_id,
        f"task_{task_id}",
        "after_reflection",
        {
            "is_sufficient": is_sufficient,
            "sources_count": len(sources),
            "missing_aspects": missing_aspects,
            "retries": retries,
        },
    )

    return {
        "is_sufficient": is_sufficient,
        "reflection_notes": reasoning,
        "plan": plan,
        "steps": steps,
    }
