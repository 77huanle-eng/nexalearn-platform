"""
Plan Validator: Kiểm tra tính hợp lệ của kế hoạch thực thi trước khi đưa vào Agent Loop.
- Kiểm tra danh sách steps (phải từ 1 đến 10 bước).
- Kiểm tra thứ tự step_order liên tục.
- Kiểm tra tên công cụ (tool_name) có nằm trong danh mục hệ thống hỗ trợ.
"""
from typing import Dict, Any, List, Tuple

SUPPORTED_TOOLS = {
    "web_search",
    "fetch_page",
    "transcript_tool",
    "analyze_data",
    "generate_document",
}


class PlanValidator:
    @staticmethod
    def validate(plan: Dict[str, Any]) -> Tuple[bool, str, List[Dict[str, Any]]]:
        """
        Xác thực kế hoạch JSON.
        Trả về: (is_valid: bool, error_message: str, cleaned_steps: list)
        """
        if not isinstance(plan, dict):
            return False, "Plan phải là một JSON object", []

        steps = plan.get("steps")
        if not steps or not isinstance(steps, list):
            return False, "Plan phải chứa mảng 'steps' không rỗng", []

        if len(steps) < 1:
            return False, "Plan phải có ít nhất 1 bước thực thi", []

        if len(steps) > 10:
            return False, "Số lượng bước thực thi không được vượt quá 10", []

        cleaned_steps = []
        expected_order = 1

        for step in steps:
            if not isinstance(step, dict):
                return False, f"Mỗi bước trong plan phải là một object, nhận được: {type(step)}", []

            name = step.get("name")
            if not name or not isinstance(name, str) or len(name.strip()) == 0:
                return False, f"Bước thứ {expected_order} thiếu trường 'name' hợp lệ", []

            tool_name = step.get("tool_name")
            if not isinstance(tool_name, str) or tool_name.strip() not in SUPPORTED_TOOLS:
                return False, f"Tool '{tool_name}' ở bước '{name}' không nằm trong danh mục hỗ trợ: {sorted(SUPPORTED_TOOLS)}", []

            raw_order = step.get("step_order")
            if raw_order is not None:
                try:
                    parsed_order = int(raw_order)
                except (TypeError, ValueError):
                    return False, f"Trường step_order ở bước '{name}' phải là số nguyên", []
                if parsed_order != expected_order:
                    return False, f"Thứ tự step_order không liên tục ở bước '{name}': kỳ vọng {expected_order}, nhận được {parsed_order}", []
            else:
                parsed_order = expected_order

            cleaned_steps.append({
                "step_order": parsed_order,
                "name": name.strip(),
                "description": str(step.get("description") or ""),
                "tool_name": tool_name.strip(),
                "input_data": step.get("input_data") if isinstance(step.get("input_data"), dict) else {},
            })
            expected_order += 1

        return True, "", cleaned_steps
