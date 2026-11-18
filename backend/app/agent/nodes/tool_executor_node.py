import hashlib
import json
import logging
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from app.agent.checkpointer import MySQLAgentCheckpointer
from app.agent.state import AgentState
from app.db.session import get_db_context
from app.models.course import Lesson
from app.models.source import Source
from app.models.tool import (
    StepStatus,
    TaskStep,
    ToolExecution,
    ToolExecutionAttempt,
    ToolExecutionStatus,
)
from app.models.video import VideoAsset, VideoSubtitle
from app.services.llm_service import LLMService
from app.tools.ai_web_crawler import AIWebCrawler
from app.tools.web_search_tool import WebSearchTool

logger = logging.getLogger(__name__)


def execute_agent_tool(
    task_id: int,
    goal: str,
    tool_name: str,
    input_data: Optional[Dict[str, Any]],
    collected_sources: List[Dict[str, Any]],
    existing_analysis: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]], Optional[Dict[str, Any]]]:
    """
    Thực thi công cụ Agent thực tế dùng chung cho cả CompleteAgentOrchestrator và AgentOrchestrator.
    Trả về: (output_data, newly_collected_sources, updated_analysis)
    """
    payload = input_data if isinstance(input_data, dict) else {}
    new_sources: List[Dict[str, Any]] = []
    updated_analysis = existing_analysis

    if tool_name == "web_search":
        query = str(payload.get("query") or goal)
        max_results = int(payload.get("num_results") or payload.get("max_results") or 3)
        found = WebSearchTool.search_and_save_sources(task_id, query, max_results=max_results)
        new_sources.extend(found)
        return {"sources_found": len(found), "query": query}, new_sources, updated_analysis

    if tool_name == "fetch_page":
        candidate_urls: List[str] = []
        if isinstance(payload.get("url"), str) and payload["url"].strip():
            candidate_urls.append(payload["url"].strip())
        if isinstance(payload.get("urls"), list):
            candidate_urls.extend(str(u).strip() for u in payload["urls"] if str(u).strip())
        if not candidate_urls:
            max_src = int(payload.get("max_sources") or payload.get("depth") or 3)
            for s in collected_sources[:max_src]:
                u = str(s.get("url") or "").strip()
                if u.startswith(("http://", "https://")) and u not in candidate_urls:
                    candidate_urls.append(u)

        if not candidate_urls:
            discovered = WebSearchTool.search_and_save_sources(
                task_id, str(payload.get("query") or goal), max_results=3
            )
            for s in discovered:
                u = str(s.get("url") or "").strip()
                if u.startswith(("http://", "https://")) and u not in candidate_urls:
                    candidate_urls.append(u)

        fetched_count = 0
        errors: List[str] = []
        today = datetime.utcnow().strftime("%Y-%m-%d")
        with get_db_context() as db:
            for url in candidate_urls[:5]:
                raw = AIWebCrawler.fetch_raw_content(url)
                if raw.get("success") is False or not raw.get("raw_text"):
                    errors.append(f"{url}: {raw.get('error') or 'no content'}")
                    continue
                fetched_count += 1
                excerpt = str(raw.get("raw_text") or "")[:2000]
                title = str(raw.get("title") or url)[:500]
                url_hash = hashlib.sha256(url[:2048].encode("utf-8")).hexdigest()
                existing_src = (
                    db.query(Source)
                    .filter(Source.task_id == task_id, Source.url_hash == url_hash)
                    .first()
                )
                if existing_src:
                    if len(excerpt) > len(existing_src.content_summary or ""):
                        existing_src.content_summary = excerpt
                    if title and title != url:
                        existing_src.title = title
                    db.flush()
                    new_sources.append({
                        "id": existing_src.id,
                        "url": existing_src.url,
                        "title": existing_src.title,
                        "summary": existing_src.content_summary,
                    })
                else:
                    src = Source(
                        task_id=task_id,
                        url=url[:2048],
                        url_hash=url_hash,
                        title=title,
                        content_summary=excerpt,
                        published_date=today,
                        reliability_score=0.90,
                    )
                    db.add(src)
                    db.flush()
                    new_sources.append({
                        "id": src.id,
                        "url": src.url,
                        "title": src.title,
                        "summary": src.content_summary,
                    })

        return (
            {
                "fetched_count": fetched_count,
                "urls_attempted": len(candidate_urls[:5]),
                "errors": errors,
            },
            new_sources,
            updated_analysis,
        )

    if tool_name == "transcript_tool":
        lesson_id_filter = payload.get("lesson_id")
        query_hint = str(payload.get("query") or goal or "").strip().lower()
        transcripts_data: List[Dict[str, Any]] = []

        with get_db_context() as db:
            q = (
                db.query(VideoSubtitle, VideoAsset, Lesson)
                .join(VideoAsset, VideoSubtitle.video_asset_id == VideoAsset.id)
                .join(Lesson, VideoAsset.lesson_id == Lesson.id)
                .filter(VideoSubtitle.full_transcript.isnot(None))
            )
            if lesson_id_filter:
                q = q.filter(Lesson.id == int(lesson_id_filter))
            rows = q.order_by(VideoSubtitle.id.desc()).limit(20).all()

            matched = []
            if query_hint and not lesson_id_filter:
                keywords = [w for w in query_hint.split() if len(w) >= 3]
                for sub, asset, lesson in rows:
                    haystack = f"{lesson.title or ''} {sub.full_transcript or ''}".lower()
                    if any(kw in haystack for kw in keywords):
                        matched.append((sub, asset, lesson))
            selected = (matched or rows)[:3]

            for sub, _asset, lesson in selected:
                text = (sub.full_transcript or "").strip()
                if not text:
                    continue
                transcripts_data.append({
                    "lesson_id": lesson.id,
                    "lesson_title": lesson.title,
                    "language_code": sub.language_code,
                    "excerpt": text[:1500],
                    "char_count": len(text),
                })
                new_sources.append({
                    "url": f"lesson://{lesson.id}/subtitle/{sub.language_code}",
                    "title": f"Transcript bài giảng: {lesson.title}",
                    "summary": text[:1500],
                })

        return (
            {
                "transcripts_found": len(transcripts_data),
                "transcripts": transcripts_data,
            },
            new_sources,
            updated_analysis,
        )

    if tool_name == "analyze_data":
        sources_for_analysis = list(collected_sources)
        if not sources_for_analysis:
            with get_db_context() as db:
                db_sources = db.query(Source).filter(Source.task_id == task_id).all()
                sources_for_analysis = [
                    {
                        "id": s.id,
                        "url": s.url,
                        "title": s.title,
                        "summary": s.content_summary,
                    }
                    for s in db_sources
                ]

        llm = LLMService(tier="reasoning")
        sources_json = json.dumps(
            [
                {
                    "title": s.get("title"),
                    "url": s.get("url"),
                    "summary": str(s.get("summary") or s.get("content_summary") or "")[:800],
                }
                for s in sources_for_analysis[:10]
            ],
            ensure_ascii=False,
        )
        prompt = (
            f"MỤC TIÊU: {goal}\n\n"
            f"NGUỒN DỮ LIỆU ĐÃ THU THẬP ({len(sources_for_analysis)} nguồn):\n{sources_json}\n\n"
            "Hãy phân tích, đối chiếu và tổng hợp bằng chứng thực tế từ các nguồn trên. "
            "Trả về DUY NHẤT JSON hợp lệ:\n"
            "{\n"
            '  "summary": "<Tóm tắt phân tích tổng quan>",\n'
            '  "insights": ["<Nhận định quan trọng 1>", "<Nhận định 2>"],\n'
            '  "metrics": [{"name": "<Chỉ số>", "value": "<Giá trị từ nguồn>", "trend": "<Đánh giá>", "source": "<Tên nguồn>"}],\n'
            '  "recommendations": ["<Khuyến nghị hành động 1>", "<Khuyến nghị 2>"]\n'
            "}"
        )
        with get_db_context() as db:
            raw_reply, _ = llm.generate_content_with_usage(
                prompt=prompt,
                system_instruction=(
                    "Bạn là chuyên gia phân tích dữ liệu. Chỉ dựa vào nguồn cung cấp, "
                    "không bịa số liệu, trả về DUY NHẤT JSON hợp lệ."
                ),
                tier="reasoning",
                db=db,
                task_id=task_id,
                feature="agent_analyze_data",
                max_tokens=2048,
                temperature=0.2,
            )
        parsed = LLMService._extract_json_dict(raw_reply)
        if not isinstance(parsed, dict) or not (parsed.get("summary") or parsed.get("insights")):
            raise RuntimeError("LLM analyze_data did not return valid analysis JSON.")

        parsed["sources_analyzed"] = len(sources_for_analysis)
        parsed["synthesized_by"] = "llm_reasoning"
        return parsed, new_sources, parsed

    if tool_name == "generate_document":
        return (
            {
                "ready_for_document_generation": True,
                "sources_count": len(collected_sources),
                "has_analysis": bool(existing_analysis),
            },
            new_sources,
            updated_analysis,
        )

    raise ValueError(f"Unsupported tool '{tool_name}'")


def tool_executor_node(state: AgentState) -> Dict[str, Any]:
    task_id = state["task_id"]
    steps = state.get("steps", [])
    idx = state.get("current_step_idx", 0)

    if idx >= len(steps):
        return {"current_step_idx": idx}

    step_info = steps[idx]
    tool_name = step_info["tool_name"]
    step_order = step_info["step_order"]
    plan_obj = dict(state.get("plan") or {})
    existing_analysis = plan_obj.get("_analysis")

    logger.info(f"[Node: ToolExecutor] Chay Buoc {step_order}: '{step_info['name']}' voi Tool '{tool_name}'")

    with get_db_context() as db:
        step_rec = db.query(TaskStep).filter(
            TaskStep.task_id == task_id,
            TaskStep.step_order == step_order,
        ).first()
        if step_rec:
            step_rec.status = StepStatus.RUNNING
            step_rec.started_at = datetime.utcnow()

    sources_found: List[Dict[str, Any]] = []
    output_data: Dict[str, Any] = {}
    success = False
    attempt_history: List[Dict[str, Any]] = []
    overall_start = time.perf_counter()

    max_retries = 3
    for attempt in range(1, max_retries + 1):
        attempt_start = time.perf_counter()
        try:
            output_data, new_sources, updated_analysis = execute_agent_tool(
                task_id=task_id,
                goal=state.get("goal", ""),
                tool_name=tool_name,
                input_data=step_info.get("input_data"),
                collected_sources=list(state.get("sources") or []),
                existing_analysis=existing_analysis,
            )
            sources_found.extend(new_sources)
            if updated_analysis is not None:
                plan_obj["_analysis"] = updated_analysis
            attempt_ms = max(1, int((time.perf_counter() - attempt_start) * 1000))
            attempt_history.append({
                "attempt_no": attempt,
                "status": "SUCCESS",
                "error_message": None,
                "duration_ms": attempt_ms,
            })
            success = True
            break
        except Exception as e:
            attempt_ms = max(1, int((time.perf_counter() - attempt_start) * 1000))
            attempt_history.append({
                "attempt_no": attempt,
                "status": "FAILED",
                "error_message": str(e),
                "duration_ms": attempt_ms,
            })
            logger.warning(f"[Retry {attempt}/{max_retries}] Loi goi tool {tool_name}: {e}")
            output_data = {"error": str(e)}
            if attempt < max_retries:
                time.sleep(0.5 * (2 ** (attempt - 1)))

    duration_ms = max(1, int((time.perf_counter() - overall_start) * 1000))
    total_attempts = len(attempt_history) or 1

    with get_db_context() as db:
        step_rec = db.query(TaskStep).filter(
            TaskStep.task_id == task_id,
            TaskStep.step_order == step_order,
        ).first()
        if step_rec:
            step_rec.status = StepStatus.COMPLETED if success else StepStatus.FAILED
            step_rec.output_data = output_data
            step_rec.retry_count = max(0, total_attempts - 1)
            step_rec.completed_at = datetime.utcnow()
            if not success:
                step_rec.error_message = str(output_data.get("error") or "Tool execution failed")

            tool_exec = ToolExecution(
                task_step_id=step_rec.id,
                tool_name=tool_name,
                input_payload=step_info.get("input_data"),
                output_payload=output_data,
                status=ToolExecutionStatus.SUCCESS if success else ToolExecutionStatus.FAILED,
                attempt_number=total_attempts,
                execution_time_ms=duration_ms,
                error_log=None if success else str(output_data.get("error") or ""),
            )
            db.add(tool_exec)
            db.flush()

            for att in attempt_history:
                db.add(
                    ToolExecutionAttempt(
                        tool_execution_id=tool_exec.id,
                        attempt_no=att["attempt_no"],
                        status=att["status"],
                        error_message=att["error_message"],
                        duration_ms=att["duration_ms"],
                    )
                )

    MySQLAgentCheckpointer.save_checkpoint(
        task_id,
        f"task_{task_id}",
        f"after_step_{step_order}",
        {
            "completed_step": step_order,
            "success": success,
            "attempt_number": total_attempts,
            "duration_ms": duration_ms,
        },
    )

    return {
        "current_step_idx": idx + 1,
        "sources": sources_found,
        "plan": plan_obj,
    }
