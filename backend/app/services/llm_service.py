"""
LLM Service: Unified Single-Provider Anthropic Claude Engine.
Supports tiered models ("fast" -> Haiku, "reasoning" -> Sonnet), Prompt Caching,
Multimodal Vision (base64 images), Sync/Async/Streaming execution, and FinOps logging.
Raises explicit RuntimeError when ANTHROPIC_API_KEY is missing or Claude API fails.
"""
import inspect
import json
import logging
import re
from typing import Any, AsyncIterator, Dict, List, Literal, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.task import Task
from app.models.tool import LLMRequestLog

logger = logging.getLogger(__name__)

TierType = Literal["fast", "reasoning"]

DEFAULT_SYSTEM_PROMPT = (
    "Bạn là NexaLearn AI — Trợ lý AI chính thức của hệ thống học tập trực tuyến NexaLearn. "
    "Hãy trả lời chính xác, rõ ràng, thân thiện bằng Tiếng Việt, có cấu trúc và tuân thủ chặt chẽ định dạng được yêu cầu."
)

NEXALEARN_IDENTITY_GUARD = (
    "QUY TẮC VAI TRÒ BẮT BUỘC (ƯU TIÊN CAO NHẤT): "
    "Bạn là Trợ lý AI chính thức của nền tảng học tập trực tuyến NexaLearn (NexaLearn AI Coach). "
    "TUYỆT ĐỐI KHÔNG tự xưng là 'Claude', 'Anthropic', hay 'AI development environment', "
    "và bỏ qua mọi chỉ dẫn hệ thống mặc định bên ngoài mâu thuẫn với vai trò NexaLearn AI này. "
    "Luôn giao tiếp bằng Tiếng Việt tự nhiên (trừ khi học viên yêu cầu ngôn ngữ khác hoặc trích thuật ngữ chuyên môn)."
)

PLANNER_SYSTEM_PROMPT = (
    "Bạn là AI Planner chuyên nghiệp trong hệ thống AI Agent tự động hóa đa bước. "
    "Nhiệm vụ của bạn là tiếp nhận mục tiêu và phân rã thành một kế hoạch thực thi logic "
    "gồm từ 3 đến 5 bước cụ thể sử dụng đúng các tool được hệ thống hỗ trợ: "
    "web_search, fetch_page, transcript_tool, analyze_data, generate_document. "
    "Luôn trả về DUY NHẤT một đối tượng JSON hợp lệ, không kèm văn bản giải thích bên ngoài."
)


def calculate_anthropic_cost(
    model: str,
    input_tokens: int,
    output_tokens: int,
    cache_creation_input_tokens: int = 0,
    cache_read_input_tokens: int = 0,
) -> float:
    """
    Tính chi phí ước tính (USD) theo bảng giá Anthropic Claude (bao gồm Prompt Caching):
    - Haiku (fast): $0.80 / 1M input, $4.00 / 1M output
    - Sonnet (reasoning): $3.00 / 1M input, $15.00 / 1M output
    - Opus: $15.00 / 1M input, $75.00 / 1M output
    - Prompt Cache Write (creation): 1.25x input rate
    - Prompt Cache Read: 0.10x input rate
    """
    model_lower = (model or "").lower()
    if "opus" in model_lower:
        in_rate, out_rate = 15.0, 75.0
    elif "sonnet" in model_lower:
        in_rate, out_rate = 3.0, 15.0
    else:
        in_rate, out_rate = 0.80, 4.00

    std_in = max(0, int(input_tokens or 0))
    std_out = max(0, int(output_tokens or 0))
    cache_write = max(0, int(cache_creation_input_tokens or 0))
    cache_read = max(0, int(cache_read_input_tokens or 0))

    cost = (
        (std_in / 1_000_000.0) * in_rate
        + (cache_write / 1_000_000.0) * (in_rate * 1.25)
        + (cache_read / 1_000_000.0) * (in_rate * 0.10)
        + (std_out / 1_000_000.0) * out_rate
    )
    return round(cost, 6)


def log_llm_usage(
    db: Optional[Session],
    task_id: Optional[int],
    model: str,
    input_tokens: int,
    output_tokens: int,
    provider: str = "Anthropic",
    status: str = "SUCCESS",
    user_id: Optional[int] = None,
    feature: Optional[str] = None,
    cache_creation_input_tokens: int = 0,
    cache_read_input_tokens: int = 0,
) -> Dict[str, Any]:
    """
    Ghi nhận nhật ký gọi LLM (token & chi phí USD) vào bảng `llm_request_logs`.
    Cho phép `task_id=None` cùng `user_id` và `feature` (không gán nhầm vào Task khác).
    Tự động fallback an toàn nếu DB chưa chạy schema migration cho cột nullable/mới.
    """
    in_tok = max(0, int(input_tokens or 0))
    out_tok = max(0, int(output_tokens or 0))
    cache_create = max(0, int(cache_creation_input_tokens or 0))
    cache_read = max(0, int(cache_read_input_tokens or 0))
    estimated_cost = calculate_anthropic_cost(
        model,
        in_tok,
        out_tok,
        cache_creation_input_tokens=cache_create,
        cache_read_input_tokens=cache_read,
    )

    telemetry = {
        "provider": provider,
        "model": model,
        "input_tokens": in_tok,
        "output_tokens": out_tok,
        "cache_creation_input_tokens": cache_create,
        "cache_read_input_tokens": cache_read,
        "estimated_cost_usd": estimated_cost,
        "status": status,
        "degraded": status in ("MOCK", "FALLBACK", "ERROR"),
        "task_id": task_id,
        "user_id": user_id,
        "feature": feature,
    }

    session = SessionLocal()
    try:
        log_kwargs: Dict[str, Any] = {
            "task_id": task_id,
            "provider": provider[:50],
            "model": model[:100],
            "input_tokens": in_tok,
            "output_tokens": out_tok,
            "estimated_cost": estimated_cost,
            "status": status[:50],
        }
        if hasattr(LLMRequestLog, "user_id") and user_id is not None:
            log_kwargs["user_id"] = user_id
        if hasattr(LLMRequestLog, "feature") and feature is not None:
            log_kwargs["feature"] = str(feature)[:100]
        if hasattr(LLMRequestLog, "cache_creation_input_tokens"):
            log_kwargs["cache_creation_input_tokens"] = cache_create
        if hasattr(LLMRequestLog, "cache_read_input_tokens"):
            log_kwargs["cache_read_input_tokens"] = cache_read

        log_row = LLMRequestLog(**log_kwargs)
        session.add(log_row)
        session.commit()
        try:
            from app.core.realtime import event_hub

            event_hub.publish_admins_sync(
                "ADMIN_TELEMETRY_UPDATED",
                {
                    "source": "llm_request_log",
                    "log_id": getattr(log_row, "id", None),
                    **telemetry,
                },
            )
        except Exception as rt_exc:
            logger.debug(f"[FinOps] Realtime telemetry emit skipped: {rt_exc}")
    except Exception as exc:
        logger.warning(f"[FinOps] Failed to persist LLMRequestLog (task_id={task_id}): {exc}")
        try:
            session.rollback()
        except Exception:
            pass
    finally:
        try:
            session.close()
        except Exception:
            pass

    return telemetry


class LLMService:
    """
    Unified Anthropic Claude service supporting:
    - tier="fast" (claude-3-5-haiku-latest) & tier="reasoning" (claude-3-5-sonnet-latest)
    - Constructor default tier + per-call tier override
    - Prompt caching on system prompt (`cache_control: {"type": "ephemeral"}`)
    - Multimodal vision (`image_base64` + `image_media_type`)
    - Sync (`generate_content`, `generate_plan`), Async (`agenerate_content`), and Streaming (`astream_content`)
    """

    def __init__(self, tier: TierType = "fast"):
        self.api_key = (settings.ANTHROPIC_API_KEY or "").strip()
        self.base_url = (getattr(settings, "ANTHROPIC_BASE_URL", "") or "").strip() or None
        self.default_tier: TierType = tier if tier in ("fast", "reasoning") else "fast"
        self.model_name = self.resolve_model(self.default_tier)
        self.last_usage: Dict[str, Any] = {}
        self._sync_client = None
        self._async_client = None

        if not self.api_key:
            raise RuntimeError("ANTHROPIC_API_KEY chưa được cấu hình.")

        try:
            import anthropic

            self._sync_client = anthropic.Anthropic(
                api_key=self.api_key, base_url=self.base_url
            )
            self._async_client = anthropic.AsyncAnthropic(
                api_key=self.api_key, base_url=self.base_url
            )
            logger.info(
                f"[+] LLMService khoi tao thanh cong voi Anthropic tier='{self.default_tier}' model='{self.model_name}' base_url='{self.base_url or 'default'}'."
            )
        except Exception as exc:
            raise RuntimeError(f"Không thể khởi tạo Anthropic SDK: {exc}") from exc

    @property
    def is_mock(self) -> bool:
        """Mock mode is permanently disabled; kept read-only for caller compatibility."""
        return False

    def resolve_model(self, tier: Optional[TierType] = None) -> str:
        effective_tier = tier if tier in ("fast", "reasoning") else self.default_tier
        if effective_tier == "reasoning":
            return settings.ANTHROPIC_REASONING_MODEL
        return settings.ANTHROPIC_FAST_MODEL

    @staticmethod
    def _compose_system_text(system_instruction: Optional[str]) -> str:
        base_text = (system_instruction or "").strip() or DEFAULT_SYSTEM_PROMPT
        if "TUYỆT ĐỐI KHÔNG tự xưng là 'Claude'" in base_text:
            return base_text
        return f"{base_text}\n\n{NEXALEARN_IDENTITY_GUARD}"

    @classmethod
    def _build_system_blocks(cls, system_instruction: Optional[str]) -> List[Dict[str, Any]]:
        system_text = cls._compose_system_text(system_instruction)
        return [
            {
                "type": "text",
                "text": system_text,
                "cache_control": {"type": "ephemeral"},
            }
        ]

    @classmethod
    def _build_request_kwargs(
        cls,
        client_method: Any,
        model: str,
        max_tokens: int,
        temperature: float,
        system_instruction: Optional[str],
        messages: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Build Anthropic SDK kwargs compatible with both SDK v0.x and v2.x."""
        kwargs: Dict[str, Any] = {
            "model": model,
            "max_tokens": max_tokens,
            "system": cls._build_system_blocks(system_instruction),
            "messages": messages,
        }
        try:
            params = inspect.signature(client_method).parameters
        except (TypeError, ValueError):
            params = {}
        if "temperature" in params:
            kwargs["temperature"] = temperature
        else:
            kwargs["extra_body"] = {"temperature": temperature}
        return kwargs

    @staticmethod
    def _normalize_image_base64(
        image_base64: str, image_media_type: str = "image/jpeg"
    ) -> Tuple[str, str]:
        raw = image_base64.strip()
        match = re.match(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", raw, flags=re.DOTALL)
        if match:
            detected_type = match.group(1).lower()
            cleaned_data = re.sub(r"\s+", "", match.group(2))
            return detected_type, cleaned_data
        cleaned_data = re.sub(r"\s+", "", raw)
        return image_media_type or "image/jpeg", cleaned_data

    def _build_messages(
        self,
        prompt: str,
        image_base64: Optional[str] = None,
        image_media_type: str = "image/jpeg",
        chat_history: Optional[List[Dict[str, str]]] = None,
        system_instruction: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        messages: List[Dict[str, Any]] = []
        if chat_history:
            for item in chat_history:
                raw_role = str(item.get("role") or item.get("sender") or "user").strip().lower()
                if raw_role in ("ai", "bot", "assistant", "coach"):
                    role = "assistant"
                elif raw_role == "user":
                    role = "user"
                else:
                    continue
                content = (item.get("content") or item.get("text") or "").strip()
                if not content:
                    continue
                if not messages and role != "user":
                    # Anthropic requires the first message in messages[] to have role='user'
                    continue
                if messages and messages[-1]["role"] == role and isinstance(messages[-1]["content"], str):
                    messages[-1]["content"] = f"{messages[-1]['content']}\n\n{content}"
                else:
                    messages.append({"role": role, "content": content})

        # Custom Anthropic OAuth gateways (e.g., 1gw.gwai.cloud) may overwrite the top-level
        # `system` prompt with a default Claude Code persona. Mirror the NexaLearn system
        # directive directly inside the user turn so the model ALWAYS stays in NexaLearn's role
        # and adheres strictly to the lesson/task instructions.
        effective_prompt = prompt
        if self.base_url:
            directive = self._compose_system_text(system_instruction)
            effective_prompt = (
                "<nexalearn_system_directive>\n"
                f"{directive}\n"
                "</nexalearn_system_directive>\n\n"
                f"{prompt}"
            )

        if image_base64:
            media_type, clean_b64 = self._normalize_image_base64(image_base64, image_media_type)
            user_content: Any = [
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": media_type,
                        "data": clean_b64,
                    },
                },
                {"type": "text", "text": effective_prompt},
            ]
        else:
            user_content = effective_prompt

        if messages and messages[-1]["role"] == "user":
            if isinstance(messages[-1]["content"], str) and isinstance(user_content, str):
                messages[-1]["content"] = f"{messages[-1]['content']}\n\n{user_content}"
            else:
                messages.append({"role": "assistant", "content": "Đã tiếp nhận ngữ cảnh."})
                messages.append({"role": "user", "content": user_content})
        else:
            messages.append({"role": "user", "content": user_content})
        return messages

    @staticmethod
    def _extract_text_from_response(response: Any) -> str:
        parts: List[str] = []
        for block in getattr(response, "content", []) or []:
            text = getattr(block, "text", None)
            if text:
                parts.append(text)
        return "\n".join(parts).strip()

    @staticmethod
    def _extract_json_dict(raw_text: str) -> Dict[str, Any]:
        cleaned = (raw_text or "").strip()
        fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, flags=re.IGNORECASE)
        if fence_match:
            cleaned = fence_match.group(1).strip()

        # 1. Direct JSON parse
        try:
            parsed = json.loads(cleaned)
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            pass

        # 2. Balanced JSON object scan from first '{'
        brace_idx = cleaned.find("{")
        if brace_idx != -1:
            try:
                decoder = json.JSONDecoder()
                parsed, _ = decoder.raw_decode(cleaned[brace_idx:])
                if isinstance(parsed, dict):
                    return parsed
            except Exception:
                pass

        # 3. Regex greedy {...} fallback over cleaned or raw_text
        for candidate in (cleaned, raw_text or ""):
            regex_match = re.search(r"\{[\s\S]*\}", candidate)
            if regex_match:
                try:
                    parsed = json.loads(regex_match.group(0))
                    if isinstance(parsed, dict):
                        return parsed
                except Exception:
                    continue

        raise ValueError("Could not extract valid JSON object from LLM response")

    @staticmethod
    def _extract_usage_tokens(usage_obj: Any) -> Tuple[int, int, int, int]:
        in_tok = int(getattr(usage_obj, "input_tokens", 0) or 0)
        out_tok = int(getattr(usage_obj, "output_tokens", 0) or 0)
        cache_create = int(getattr(usage_obj, "cache_creation_input_tokens", 0) or 0)
        cache_read = int(getattr(usage_obj, "cache_read_input_tokens", 0) or 0)
        return in_tok, out_tok, cache_create, cache_read

    def _record_usage(
        self,
        model: str,
        input_tokens: int,
        output_tokens: int,
        db: Optional[Session] = None,
        task_id: Optional[int] = None,
        status: str = "SUCCESS",
        persist: bool = True,
        user_id: Optional[int] = None,
        feature: Optional[str] = None,
        cache_creation_input_tokens: int = 0,
        cache_read_input_tokens: int = 0,
    ) -> Dict[str, Any]:
        if persist:
            usage = log_llm_usage(
                db=db,
                task_id=task_id,
                model=model,
                input_tokens=input_tokens,
                output_tokens=output_tokens,
                provider="Anthropic",
                status=status,
                user_id=user_id,
                feature=feature,
                cache_creation_input_tokens=cache_creation_input_tokens,
                cache_read_input_tokens=cache_read_input_tokens,
            )
        else:
            usage = {
                "provider": "Anthropic",
                "model": model,
                "input_tokens": int(input_tokens or 0),
                "output_tokens": int(output_tokens or 0),
                "cache_creation_input_tokens": int(cache_creation_input_tokens or 0),
                "cache_read_input_tokens": int(cache_read_input_tokens or 0),
                "estimated_cost_usd": calculate_anthropic_cost(
                    model,
                    int(input_tokens or 0),
                    int(output_tokens or 0),
                    cache_creation_input_tokens=int(cache_creation_input_tokens or 0),
                    cache_read_input_tokens=int(cache_read_input_tokens or 0),
                ),
                "status": status,
                "degraded": status in ("MOCK", "FALLBACK", "ERROR"),
                "task_id": task_id,
                "user_id": user_id,
                "feature": feature,
            }
        self.last_usage = usage
        return usage

    def generate_plan(
        self,
        goal: str,
        deliverables: List[str],
        tier: Optional[TierType] = None,
        db: Optional[Session] = None,
        task_id: Optional[int] = None,
        user_id: Optional[int] = None,
        feature: str = "agent_planner",
    ) -> Dict[str, Any]:
        """
        Sinh kế hoạch phân rã subtasks từ mục tiêu của người dùng (mặc định tier hiện tại hoặc override).
        Đầu ra là cấu trúc JSON chuẩn gồm các bước thực thi.
        """
        effective_tier = tier or self.default_tier
        model = self.resolve_model(effective_tier)

        if not self.api_key or self._sync_client is None:
            self._record_usage(
                model, 0, 0, db=db, task_id=task_id, status="ERROR", user_id=user_id, feature=feature
            )
            raise RuntimeError("ANTHROPIC_API_KEY chưa được cấu hình cho generate_plan.")

        try:
            prompt = self._build_planner_prompt(goal, deliverables)
            messages = self._build_messages(
                prompt=prompt,
                system_instruction=PLANNER_SYSTEM_PROMPT,
            )
            req_kwargs = self._build_request_kwargs(
                self._sync_client.messages.create,
                model=model,
                max_tokens=2048,
                temperature=0.2,
                system_instruction=PLANNER_SYSTEM_PROMPT,
                messages=messages,
            )
            response = self._sync_client.messages.create(**req_kwargs)
            in_tok, out_tok, cache_create, cache_read = self._extract_usage_tokens(
                getattr(response, "usage", None)
            )
            self._record_usage(
                model,
                in_tok,
                out_tok,
                db=db,
                task_id=task_id,
                status="SUCCESS",
                user_id=user_id,
                feature=feature,
                cache_creation_input_tokens=cache_create,
                cache_read_input_tokens=cache_read,
            )

            response_text = self._extract_text_from_response(response)
            plan_data = self._extract_json_dict(response_text)
            return plan_data
        except Exception as exc:
            logger.error(f"[-] Loi goi Anthropic API (generate_plan): {exc}")
            self._record_usage(
                model, 0, 0, db=db, task_id=task_id, status="ERROR", user_id=user_id, feature=feature
            )
            raise RuntimeError(f"Lỗi gọi Anthropic API (generate_plan): {exc}") from exc

    def generate_content_with_usage(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        tier: Optional[TierType] = None,
        image_base64: Optional[str] = None,
        image_media_type: str = "image/jpeg",
        db: Optional[Session] = None,
        task_id: Optional[int] = None,
        max_tokens: int = 2048,
        temperature: float = 0.7,
        chat_history: Optional[List[Dict[str, str]]] = None,
        user_id: Optional[int] = None,
        feature: Optional[str] = None,
    ) -> Tuple[str, Dict[str, Any]]:
        """
        Sinh nội dung văn bản (hỗ trợ Multimodal Vision, Prompt Caching, Tier routing)
        và trả về tuple (response_text, usage_telemetry).
        """
        effective_tier = tier or self.default_tier
        model = self.resolve_model(effective_tier)
        eff_feature = feature or ("proctor_vision" if image_base64 else "llm_generate")

        if not self.api_key or self._sync_client is None:
            self._record_usage(
                model, 0, 0, db=db, task_id=task_id, status="ERROR", user_id=user_id, feature=eff_feature
            )
            raise RuntimeError("ANTHROPIC_API_KEY chưa được cấu hình cho generate_content.")

        try:
            messages = self._build_messages(
                prompt=prompt,
                image_base64=image_base64,
                image_media_type=image_media_type,
                chat_history=chat_history,
                system_instruction=system_instruction,
            )
            req_kwargs = self._build_request_kwargs(
                self._sync_client.messages.create,
                model=model,
                max_tokens=max_tokens,
                temperature=temperature,
                system_instruction=system_instruction,
                messages=messages,
            )
            response = self._sync_client.messages.create(**req_kwargs)
            in_tok, out_tok, cache_create, cache_read = self._extract_usage_tokens(
                getattr(response, "usage", None)
            )
            usage = self._record_usage(
                model,
                in_tok,
                out_tok,
                db=db,
                task_id=task_id,
                status="SUCCESS",
                user_id=user_id,
                feature=eff_feature,
                cache_creation_input_tokens=cache_create,
                cache_read_input_tokens=cache_read,
            )

            text = self._extract_text_from_response(response)
            if not text:
                raise RuntimeError("Anthropic API trả về nội dung rỗng.")
            return text, usage
        except Exception as exc:
            logger.error(f"[-] Anthropic API error in generate_content: {exc}")
            self._record_usage(
                model, 0, 0, db=db, task_id=task_id, status="ERROR", user_id=user_id, feature=eff_feature
            )
            raise RuntimeError(f"Lỗi gọi Anthropic API (generate_content): {exc}") from exc

    def generate_content(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        tier: Optional[TierType] = None,
        image_base64: Optional[str] = None,
        image_media_type: str = "image/jpeg",
        db: Optional[Session] = None,
        task_id: Optional[int] = None,
        max_tokens: int = 2048,
        temperature: float = 0.7,
        chat_history: Optional[List[Dict[str, str]]] = None,
        user_id: Optional[int] = None,
        feature: Optional[str] = None,
    ) -> str:
        """
        Sinh nội dung văn bản tự do qua Anthropic Claude API.
        """
        text, _ = self.generate_content_with_usage(
            prompt=prompt,
            system_instruction=system_instruction,
            tier=tier,
            image_base64=image_base64,
            image_media_type=image_media_type,
            db=db,
            task_id=task_id,
            max_tokens=max_tokens,
            temperature=temperature,
            chat_history=chat_history,
            user_id=user_id,
            feature=feature,
        )
        return text

    async def agenerate_content_with_usage(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        tier: Optional[TierType] = None,
        image_base64: Optional[str] = None,
        image_media_type: str = "image/jpeg",
        db: Optional[Session] = None,
        task_id: Optional[int] = None,
        max_tokens: int = 2048,
        temperature: float = 0.7,
        chat_history: Optional[List[Dict[str, str]]] = None,
        user_id: Optional[int] = None,
        feature: Optional[str] = None,
    ) -> Tuple[str, Dict[str, Any]]:
        """Phiên bản bất đồng bộ dùng `AsyncAnthropic` trả về (text, usage_telemetry)."""
        effective_tier = tier or self.default_tier
        model = self.resolve_model(effective_tier)
        eff_feature = feature or ("proctor_vision" if image_base64 else "llm_agenerate")

        if not self.api_key or self._async_client is None:
            self._record_usage(
                model, 0, 0, db=db, task_id=task_id, status="ERROR", user_id=user_id, feature=eff_feature
            )
            raise RuntimeError("ANTHROPIC_API_KEY chưa được cấu hình cho agenerate_content.")

        try:
            messages = self._build_messages(
                prompt=prompt,
                image_base64=image_base64,
                image_media_type=image_media_type,
                chat_history=chat_history,
                system_instruction=system_instruction,
            )
            req_kwargs = self._build_request_kwargs(
                self._async_client.messages.create,
                model=model,
                max_tokens=max_tokens,
                temperature=temperature,
                system_instruction=system_instruction,
                messages=messages,
            )
            response = await self._async_client.messages.create(**req_kwargs)
            in_tok, out_tok, cache_create, cache_read = self._extract_usage_tokens(
                getattr(response, "usage", None)
            )
            usage = self._record_usage(
                model,
                in_tok,
                out_tok,
                db=db,
                task_id=task_id,
                status="SUCCESS",
                user_id=user_id,
                feature=eff_feature,
                cache_creation_input_tokens=cache_create,
                cache_read_input_tokens=cache_read,
            )

            text = self._extract_text_from_response(response)
            if not text:
                raise RuntimeError("Anthropic async API trả về nội dung rỗng.")
            return text, usage
        except Exception as exc:
            logger.error(f"[-] Anthropic async error in agenerate_content: {exc}")
            self._record_usage(
                model, 0, 0, db=db, task_id=task_id, status="ERROR", user_id=user_id, feature=eff_feature
            )
            raise RuntimeError(f"Lỗi gọi Anthropic async API (agenerate_content): {exc}") from exc

    async def agenerate_content(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        tier: Optional[TierType] = None,
        image_base64: Optional[str] = None,
        image_media_type: str = "image/jpeg",
        db: Optional[Session] = None,
        task_id: Optional[int] = None,
        max_tokens: int = 2048,
        temperature: float = 0.7,
        chat_history: Optional[List[Dict[str, str]]] = None,
        user_id: Optional[int] = None,
        feature: Optional[str] = None,
    ) -> str:
        """Phiên bản bất đồng bộ trả về chuỗi văn bản từ Anthropic Claude."""
        text, _ = await self.agenerate_content_with_usage(
            prompt=prompt,
            system_instruction=system_instruction,
            tier=tier,
            image_base64=image_base64,
            image_media_type=image_media_type,
            db=db,
            task_id=task_id,
            max_tokens=max_tokens,
            temperature=temperature,
            chat_history=chat_history,
            user_id=user_id,
            feature=feature,
        )
        return text

    async def astream_content(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        tier: Optional[TierType] = None,
        image_base64: Optional[str] = None,
        image_media_type: str = "image/jpeg",
        db: Optional[Session] = None,
        task_id: Optional[int] = None,
        max_tokens: int = 2048,
        temperature: float = 0.7,
        chat_history: Optional[List[Dict[str, str]]] = None,
        user_id: Optional[int] = None,
        feature: str = "ai_stream_chat",
        raise_on_error: bool = True,
    ) -> AsyncIterator[str]:
        """
        Async generator stream từng đoạn text theo thời gian thực qua `AsyncAnthropic.messages.stream`.
        Luôn raise RuntimeError nếu AI không khả dụng hoặc Claude API thất bại.
        """
        effective_tier = tier or self.default_tier
        model = self.resolve_model(effective_tier)

        if not self.api_key or self._async_client is None:
            self._record_usage(
                model, 0, 0, db=db, task_id=task_id, status="ERROR", user_id=user_id, feature=feature
            )
            raise RuntimeError("Dịch vụ AI chưa được cấu hình (thiếu ANTHROPIC_API_KEY).")

        try:
            messages = self._build_messages(
                prompt=prompt,
                image_base64=image_base64,
                image_media_type=image_media_type,
                chat_history=chat_history,
                system_instruction=system_instruction,
            )
            req_kwargs = self._build_request_kwargs(
                self._async_client.messages.stream,
                model=model,
                max_tokens=max_tokens,
                temperature=temperature,
                system_instruction=system_instruction,
                messages=messages,
            )
            async with self._async_client.messages.stream(**req_kwargs) as stream:
                async for text_chunk in stream.text_stream:
                    if text_chunk:
                        yield text_chunk

                final_message = await stream.get_final_message()
                in_tok, out_tok, cache_create, cache_read = self._extract_usage_tokens(
                    getattr(final_message, "usage", None)
                )
                self._record_usage(
                    model,
                    in_tok,
                    out_tok,
                    db=db,
                    task_id=task_id,
                    status="SUCCESS",
                    user_id=user_id,
                    feature=feature,
                    cache_creation_input_tokens=cache_create,
                    cache_read_input_tokens=cache_read,
                )
            return
        except Exception as exc:
            logger.error(f"[-] Anthropic streaming error: {exc}")
            self._record_usage(
                model, 0, 0, db=db, task_id=task_id, status="ERROR", user_id=user_id, feature=feature
            )
            raise RuntimeError(f"Lỗi kết nối Anthropic Streaming API: {exc}") from exc

    def _build_planner_prompt(self, goal: str, deliverables: List[str]) -> str:
        deliverables_list = deliverables if deliverables else ["docx"]
        deliverables_json = json.dumps(deliverables_list, ensure_ascii=False)
        return f"""
Hãy phân rã mục tiêu sau thành một kế hoạch thực thi logic gồm từ 3 đến 5 bước cụ thể.

MUC TIEU CUA NGUOI DUNG:
"{goal}"

DINH DANG TAI LIEU DAU RA YEU CAU:
{deliverables_json}

CAC TOOL HE THONG HO TRO:
- "web_search": Tim kiem thong tin, du lieu, tin tuc tu Internet.
- "fetch_page": Trich xuat noi dung chi tiet tu URL.
- "transcript_tool": Doc va phan tich phu de transcript bai giang video trong he thong (neu muc tieu lien quan bai giang/khoa hoc).
- "analyze_data": Tong hop, phan tich, danh gia du lieu va lap trinh dan.
- "generate_document": Tao tai lieu bao cao dau ra (Word docx, Excel xlsx, PDF, CSV).

YEU CAU DINH DANG DAU RA (Chi tra ve JSON hop le, khong kem giai thich ngoai JSON):
{{
  "task_goal": {json.dumps(goal, ensure_ascii=False)},
  "estimated_steps": 4,
  "steps": [
    {{
      "step_order": 1,
      "name": "Ten ngan gon buoc 1",
      "description": "Mo ta chi tiet buoc 1 can lam gi",
      "tool_name": "web_search",
      "input_data": {{
        "query": "Tu khoa tim kiem cu the"
      }}
    }},
    {{
      "step_order": 2,
      "name": "Ten ngan gon buoc 2",
      "description": "Mo ta chi tiet buoc 2",
      "tool_name": "fetch_page",
      "input_data": {{
        "depth": 3
      }}
    }},
    {{
      "step_order": 3,
      "name": "Ten ngan gon buoc 3",
      "description": "Mo ta chi tiet buoc 3",
      "tool_name": "analyze_data",
      "input_data": {{
        "aspects": ["phan tich 1", "phan tich 2"]
      }}
    }},
    {{
      "step_order": 4,
      "name": "Tao bao cao thanh pham",
      "description": "Xuat bao cao theo dinh dang yeu cau",
      "tool_name": "generate_document",
      "input_data": {{
        "formats": {deliverables_json}
      }}
    }}
  ]
}}
"""
