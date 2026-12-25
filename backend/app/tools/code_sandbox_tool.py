"""
Smart Code Sandbox & AI Security Code Reviewer:
Thực thi mã nguồn trong subprocess cô lập (`python -I`, `node`, `g++`), chạy toàn bộ Test Cases,
phân tích độ phức tạp thuật toán (Big O) bằng AST và rà quét tĩnh bảo mật (AST Security Analysis).
"""
import ast
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from typing import Any, Dict, List, Optional, Tuple, Union

try:
    import resource
except ImportError:  # pragma: no cover - Windows lacks POSIX resource module
    resource = None


class _ComplexitySecurityVisitor(ast.NodeVisitor):
    """AST visitor measuring loop nesting depth, recursion, sorting, and security risks."""

    DANGEROUS_IMPORTS = {
        "os", "subprocess", "socket", "shutil", "ctypes", "importlib",
        "multiprocessing", "threading", "pty", "fcntl", "resource",
        "pickle", "marshal", "http", "urllib", "requests", "httpx",
        "aiohttp", "pathlib", "webbrowser", "tempfile",
    }
    DANGEROUS_CALLS = {"eval", "exec", "compile", "__import__", "breakpoint", "input_unsafe"}
    DANGEROUS_ATTRS = {
        "__subclasses__", "__globals__", "__builtins__", "__code__",
        "__mro__", "__bases__", "__class__", "__dict__", "__getattribute__",
    }

    def __init__(self) -> None:
        self.current_loop_depth = 0
        self.max_loop_depth = 0
        self.has_sort = False
        self.current_func: Optional[str] = None
        self.func_recursive_calls: Dict[str, int] = {}
        self.func_has_memo: Dict[str, bool] = {}
        self.alloc_in_loop = False
        self.has_collection_alloc = False
        self.blocked_reasons: List[str] = []
        self.security_warnings: List[str] = []

    def visit_Import(self, node: ast.Import) -> None:
        for alias in node.names:
            root_mod = alias.name.split(".")[0]
            if root_mod in self.DANGEROUS_IMPORTS:
                self.blocked_reasons.append(f"Không cho phép import module '{alias.name}' trong Sandbox.")
        self.generic_visit(node)

    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        if node.module:
            root_mod = node.module.split(".")[0]
            if root_mod in self.DANGEROUS_IMPORTS:
                self.blocked_reasons.append(f"Không cho phép import từ module '{node.module}' trong Sandbox.")
        self.generic_visit(node)

    def visit_Attribute(self, node: ast.Attribute) -> None:
        if node.attr in self.DANGEROUS_ATTRS:
            self.blocked_reasons.append(f"Truy cập thuộc tính nội bộ '{node.attr}' bị chặn bởi chính sách Sandbox.")
        self.generic_visit(node)

    def _visit_func(self, node: Union[ast.FunctionDef, ast.AsyncFunctionDef]) -> None:
        prev_func = self.current_func
        self.current_func = node.name
        self.func_recursive_calls.setdefault(node.name, 0)
        for dec in node.decorator_list:
            dec_src = ast.unparse(dec) if hasattr(ast, "unparse") else ""
            if "cache" in dec_src or "lru_cache" in dec_src:
                self.func_has_memo[node.name] = True
        self.generic_visit(node)
        self.current_func = prev_func

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self._visit_func(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self._visit_func(node)

    def _enter_loop(self, node: ast.AST) -> None:
        self.current_loop_depth += 1
        if self.current_loop_depth > self.max_loop_depth:
            self.max_loop_depth = self.current_loop_depth
        self.generic_visit(node)
        self.current_loop_depth -= 1

    def visit_For(self, node: ast.For) -> None:
        self._enter_loop(node)

    def visit_AsyncFor(self, node: ast.AsyncFor) -> None:
        self._enter_loop(node)

    def visit_While(self, node: ast.While) -> None:
        self._enter_loop(node)

    def visit_ListComp(self, node: ast.ListComp) -> None:
        self.has_collection_alloc = True
        if self.current_loop_depth > 0:
            self.alloc_in_loop = True
        self._enter_loop(node)

    def visit_SetComp(self, node: ast.SetComp) -> None:
        self.has_collection_alloc = True
        self._enter_loop(node)

    def visit_DictComp(self, node: ast.DictComp) -> None:
        self.has_collection_alloc = True
        self._enter_loop(node)

    def visit_GeneratorExp(self, node: ast.GeneratorExp) -> None:
        self._enter_loop(node)

    def visit_List(self, node: ast.List) -> None:
        if len(node.elts) > 0 or self.current_loop_depth > 0:
            self.has_collection_alloc = True
        self.generic_visit(node)

    def visit_Dict(self, node: ast.Dict) -> None:
        self.has_collection_alloc = True
        self.generic_visit(node)

    def visit_Set(self, node: ast.Set) -> None:
        self.has_collection_alloc = True
        self.generic_visit(node)

    def visit_Call(self, node: ast.Call) -> None:
        func_name = None
        if isinstance(node.func, ast.Name):
            func_name = node.func.id
            if func_name in self.DANGEROUS_CALLS:
                self.blocked_reasons.append(f"Hàm '{func_name}()' bị chặn trong Sandbox.")
                self.security_warnings.append(f"Cảnh báo RCE: Phát hiện lời gọi '{func_name}()' không an toàn.")
            if func_name == "open":
                # Chặn đọc/ghi tệp tùy ý; chỉ cho phép open(0) đọc stdin nếu cần
                is_stdin_fd = (
                    len(node.args) == 1
                    and isinstance(node.args[0], ast.Constant)
                    and node.args[0].value == 0
                    and not node.keywords
                )
                if not is_stdin_fd:
                    self.blocked_reasons.append("Truy cập hệ thống tệp qua open() bị chặn trong Sandbox.")
            if func_name == "sorted":
                self.has_sort = True
            if func_name in ("dict", "list", "set"):
                self.has_collection_alloc = True
            if self.current_func and func_name == self.current_func:
                self.func_recursive_calls[self.current_func] = (
                    self.func_recursive_calls.get(self.current_func, 0) + 1
                )
        elif isinstance(node.func, ast.Attribute):
            if node.func.attr == "sort":
                self.has_sort = True
            elif node.func.attr in ("system", "popen", "spawn", "execv", "execve", "fork"):
                self.blocked_reasons.append(f"Lời gọi hệ thống '.{node.func.attr}()' bị chặn.")
                self.security_warnings.append(f"Cảnh báo Command Injection: '.{node.func.attr}()'.")
            elif node.func.attr == "execute" and node.args:
                arg0 = node.args[0]
                if isinstance(arg0, (ast.JoinedStr, ast.BinOp)):
                    self.security_warnings.append(
                        "Cảnh báo SQL Injection: Phát hiện ghép chuỗi/f-string trực tiếp trong .execute()."
                    )

        self.generic_visit(node)

    def visit_JoinedStr(self, node: ast.JoinedStr) -> None:
        try:
            raw = ast.unparse(node).lower() if hasattr(ast, "unparse") else ""
        except Exception:
            raw = ""
        if any(kw in raw for kw in ("select ", "insert ", "update ", "delete ")) and " from " in raw or " where " in raw:
            self.security_warnings.append("Cảnh báo SQL Injection: Câu lệnh SQL dùng f-string nội suy biến.")
        self.generic_visit(node)

    def visit_BinOp(self, node: ast.BinOp) -> None:
        if isinstance(node.op, (ast.Mod, ast.Add)):
            try:
                raw = ast.unparse(node).lower() if hasattr(ast, "unparse") else ""
            except Exception:
                raw = ""
            if any(kw in raw for kw in ("select ", "insert ", "update ", "delete ")) and ("%" in raw or "+" in raw):
                self.security_warnings.append("Cảnh báo SQL Injection: Câu lệnh SQL nối chuỗi/format không tham số hóa.")
        self.generic_visit(node)


def _analyze_python_ast(code: str) -> Dict[str, Any]:
    """Parse Python code via AST to compute Big-O complexity and security audit."""
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        return {
            "syntax_valid": False,
            "syntax_error": f"SyntaxError (dòng {exc.lineno}): {exc.msg}",
            "error_line": exc.lineno or 1,
            "blocked_reasons": [],
            "security_warnings": [f"Lỗi cú pháp tại dòng {exc.lineno}: {exc.msg}"],
            "estimated_complexity": "N/A",
            "time_complexity": "N/A",
            "space_complexity": "N/A",
        }

    visitor = _ComplexitySecurityVisitor()
    visitor.visit(tree)

    max_rec_calls = max(visitor.func_recursive_calls.values(), default=0)
    has_unmemoized_branch_rec = any(
        count >= 2 and not visitor.func_has_memo.get(fn, False)
        for fn, count in visitor.func_recursive_calls.items()
    )

    depth = visitor.max_loop_depth
    if has_unmemoized_branch_rec:
        time_comp = "O(2^N)"
        note = "Đệ quy phân nhánh chưa memoization — khuyến nghị thêm @lru_cache hoặc Quy hoạch động"
    elif depth >= 3:
        time_comp = f"O(N^{depth})"
        note = f"Vòng lặp lồng nhau cấp {depth} — cân nhắc tối ưu cấu trúc dữ liệu"
    elif depth == 2:
        time_comp = "O(N^2)"
        note = "Vòng lặp lồng nhau 2 cấp — có thể tối ưu bằng Hash Map / Two Pointers nếu N lớn"
    elif visitor.has_sort and depth <= 1:
        time_comp = "O(N log N)"
        note = "Sử dụng sắp xếp chuẩn (Timsort)"
    elif depth == 1 or max_rec_calls == 1:
        time_comp = "O(N)"
        note = "Duyệt tuyến tính"
    else:
        time_comp = "O(1)"
        note = "Độ phức tạp hằng số"

    if visitor.alloc_in_loop or max_rec_calls >= 1 or visitor.has_collection_alloc:
        space_comp = "O(N)"
    else:
        space_comp = "O(1)"

    return {
        "syntax_valid": True,
        "syntax_error": None,
        "error_line": None,
        "blocked_reasons": visitor.blocked_reasons,
        "security_warnings": visitor.security_warnings,
        "estimated_complexity": f"{time_comp} ({note})",
        "time_complexity": time_comp,
        "space_complexity": space_comp,
    }


def _normalize_test_cases(
    test_cases: Optional[List[Dict[str, Any]]],
    default_stdin: str = "",
) -> List[Dict[str, Any]]:
    if not test_cases:
        return [{"input": default_stdin or "", "expected_output": None, "has_expected": False}]
    normalized: List[Dict[str, Any]] = []
    for tc in test_cases:
        if not isinstance(tc, dict):
            continue
        tc_in = tc.get("input")
        if tc_in is None:
            tc_in = tc.get("stdin", "")
        has_exp = False
        exp = None
        for key in ("expected_output", "expected", "expected_stdout", "output"):
            if key in tc and tc[key] is not None:
                exp = str(tc[key])
                has_exp = True
                break
        normalized.append({
            "input": "" if tc_in is None else str(tc_in),
            "expected_output": exp,
            "has_expected": has_exp,
        })
    return normalized or [{"input": default_stdin or "", "expected_output": None, "has_expected": False}]


def _clean_output(text: str) -> str:
    return "\n".join(line.rstrip() for line in (text or "").replace("\r\n", "\n").strip().splitlines())


class CodeSandboxTool:
    @staticmethod
    def _win_creation_flags() -> int:
        return int(getattr(subprocess, "CREATE_NO_WINDOW", 0)) if os.name == "nt" else 0

    @staticmethod
    def _preexec_limits(timeout_seconds: int, as_limit_mb: int = 1024):
        if resource is None or os.name == "nt":
            return None

        def _apply() -> None:
            cpu_sec = max(2, int(timeout_seconds) + 1)
            for limit_name, soft, hard in (
                (getattr(resource, "RLIMIT_CPU", None), cpu_sec, cpu_sec + 1),
                (getattr(resource, "RLIMIT_FSIZE", None), 1024 * 1024, 1024 * 1024),
                (getattr(resource, "RLIMIT_NOFILE", None), 64, 64),
                (getattr(resource, "RLIMIT_AS", None), as_limit_mb * 1024 * 1024, as_limit_mb * 1024 * 1024),
            ):
                if limit_name is None:
                    continue
                try:
                    cur_soft, cur_hard = resource.getrlimit(limit_name)
                    if cur_hard != resource.RLIM_INFINITY:
                        soft = min(soft, cur_hard)
                        hard = min(hard, cur_hard)
                    resource.setrlimit(limit_name, (soft, hard))
                except Exception:
                    pass

        return _apply

    @classmethod
    def _run_subprocess_cases(
        cls,
        cmd: List[str],
        cwd: str,
        cases: List[Dict[str, Any]],
        timeout_seconds: int,
        extra_path: Optional[str] = None,
        as_limit_mb: int = 1024,
    ) -> Tuple[List[Dict[str, Any]], float, str, str, Optional[str]]:
        base_path = os.environ.get("PATH", "")
        if extra_path:
            base_path = f"{extra_path}{os.pathsep}{base_path}"
        safe_env = {
            "PATH": base_path,
            "PYTHONIOENCODING": "utf-8",
            "PYTHONUTF8": "1",
        }
        if os.name == "nt":
            for win_var in ("SYSTEMROOT", "TEMP", "TMP"):
                if win_var in os.environ:
                    safe_env[win_var] = os.environ[win_var]

        test_results: List[Dict[str, Any]] = []
        total_ms = 0.0
        first_stdout = ""
        first_stderr = ""
        first_error: Optional[str] = None
        limit_fn = cls._preexec_limits(timeout_seconds, as_limit_mb=as_limit_mb)

        for idx, tc in enumerate(cases, start=1):
            t0 = time.perf_counter()
            tc_status = "AC"
            tc_stdout = ""
            tc_stderr = ""
            tc_passed = False

            try:
                proc = subprocess.run(
                    cmd,
                    input=tc["input"],
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=timeout_seconds,
                    cwd=cwd,
                    env=safe_env,
                    preexec_fn=limit_fn,
                    creationflags=cls._win_creation_flags(),
                )
                elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
                total_ms += elapsed_ms
                tc_stdout = proc.stdout or ""
                tc_stderr = proc.stderr or ""

                if proc.returncode != 0:
                    tc_status = "RE"
                    tc_passed = False
                    if first_error is None:
                        first_error = tc_stderr.strip() or f"Process exited with code {proc.returncode}"
                elif tc["has_expected"]:
                    actual_norm = _clean_output(tc_stdout)
                    expected_norm = _clean_output(tc["expected_output"] or "")
                    tc_passed = actual_norm == expected_norm
                    tc_status = "AC" if tc_passed else "WA"
                    if not tc_passed and first_error is None:
                        first_error = f"Test #{idx} sai kết quả: mong đợi '{expected_norm}', nhận được '{actual_norm}'."
                else:
                    tc_passed = True
                    tc_status = "AC"

            except subprocess.TimeoutExpired as tex:
                elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
                total_ms += elapsed_ms
                tc_status = "TLE"
                tc_passed = False
                tc_stdout = (tex.stdout or "") if isinstance(tex.stdout, str) else ""
                tc_stderr = f"Time Limit Exceeded (> {timeout_seconds}s)"
                if first_error is None:
                    first_error = tc_stderr

            if idx == 1:
                first_stdout = tc_stdout
                first_stderr = tc_stderr

            test_results.append({
                "test_case": idx,
                "status": tc_status,
                "passed": tc_passed,
                "input": tc["input"],
                "expected_output": tc["expected_output"],
                "actual_output": tc_stdout,
                "stderr": tc_stderr,
                "execution_time_ms": elapsed_ms,
            })

        return test_results, round(total_ms, 2), first_stdout, first_stderr, first_error

    @classmethod
    def execute_python_code(
        cls,
        code: str,
        test_cases: Optional[List[Dict[str, Any]]] = None,
        timeout_seconds: int = 5,
        stdin: str = "",
    ) -> Dict[str, Any]:
        """Thực thi mã Python trong subprocess cô lập (`python -I`), chạy đủ test cases và phân tích AST."""
        timeout_seconds = max(1, min(int(timeout_seconds or 5), 15))
        analysis = _analyze_python_ast(code)

        if not analysis["syntax_valid"]:
            return {
                "success": False,
                "verdict": "CE",
                "language": "python",
                "stdout": "",
                "stderr": analysis["syntax_error"],
                "error": analysis["syntax_error"],
                "error_line": analysis["error_line"],
                "execution_time_ms": 0.0,
                "passed_tests": 0,
                "total_tests": len(test_cases or []) or 1,
                "test_results": [],
                "estimated_complexity": analysis["estimated_complexity"],
                "time_complexity": analysis["time_complexity"],
                "space_complexity": analysis["space_complexity"],
                "security_audit": {
                    "issues_count": len(analysis["security_warnings"]),
                    "warnings": analysis["security_warnings"],
                },
            }

        if analysis["blocked_reasons"]:
            err = "; ".join(analysis["blocked_reasons"])
            return {
                "success": False,
                "verdict": "BLOCKED",
                "language": "python",
                "stdout": "",
                "stderr": err,
                "error": f"Lệnh bị chặn do vi phạm chính sách bảo mật Sandbox: {err}",
                "execution_time_ms": 0.0,
                "passed_tests": 0,
                "total_tests": len(test_cases or []) or 1,
                "test_results": [],
                "estimated_complexity": analysis["estimated_complexity"],
                "time_complexity": analysis["time_complexity"],
                "space_complexity": analysis["space_complexity"],
                "security_audit": {
                    "issues_count": len(analysis["blocked_reasons"]) + len(analysis["security_warnings"]),
                    "warnings": analysis["blocked_reasons"] + analysis["security_warnings"],
                },
            }

        cases = _normalize_test_cases(test_cases, default_stdin=stdin)

        with tempfile.TemporaryDirectory(prefix="nexa_py_", ignore_cleanup_errors=True) as tmpdir:
            tmpfile = os.path.join(tmpdir, "solution.py")
            with open(tmpfile, "w", encoding="utf-8") as f:
                f.write(code)

            test_results, total_ms, first_stdout, first_stderr, first_error = cls._run_subprocess_cases(
                cmd=[sys.executable, "-I", tmpfile],
                cwd=tmpdir,
                cases=cases,
                timeout_seconds=timeout_seconds,
            )

        passed_count = sum(1 for r in test_results if r["passed"])
        all_passed = passed_count == len(test_results)
        verdict = "AC" if all_passed else next((r["status"] for r in test_results if not r["passed"]), "WA")
        warnings = analysis["security_warnings"]

        return {
            "success": all_passed,
            "verdict": verdict,
            "language": "python",
            "stdout": first_stdout,
            "stderr": first_stderr,
            "error": first_error,
            "execution_time_ms": total_ms,
            "passed_tests": passed_count,
            "total_tests": len(test_results),
            "test_results": test_results,
            "estimated_complexity": analysis["estimated_complexity"],
            "time_complexity": analysis["time_complexity"],
            "space_complexity": analysis["space_complexity"],
            "security_audit": {
                "issues_count": len(warnings),
                "warnings": warnings or ["Mã nguồn đạt kiểm tra tĩnh AST Sandbox."],
            },
        }

    @classmethod
    def _call_worker_socket(cls, socket_path: str, payload: Dict[str, Any], timeout: float = 30.0) -> Optional[Dict[str, Any]]:
        if not socket_path or not hasattr(socket, "AF_UNIX"):
            return None
        try:
            with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as sock:
                sock.settimeout(timeout)
                sock.connect(socket_path)
                sock.sendall((json.dumps(payload) + "\n").encode("utf-8"))
                chunks: List[bytes] = []
                while True:
                    chunk = sock.recv(65536)
                    if not chunk:
                        break
                    chunks.append(chunk)
                    if b"\n" in chunk:
                        break
            raw = b"".join(chunks).decode("utf-8", errors="replace").strip()
            return json.loads(raw) if raw else None
        except OSError:
            return None

    @classmethod
    def get_capabilities(cls) -> Dict[str, Any]:
        """Kiểm tra trạng thái thực tế của Sandbox worker và các trình biên dịch trên máy chủ."""
        sock_path = os.environ.get("SANDBOX_RUNNER_SOCKET", "").strip()
        if sock_path:
            worker_res = cls._call_worker_socket(sock_path, {"action": "health"}, timeout=3.0)
            if isinstance(worker_res, dict):
                return worker_res
            return {
                "ready": False,
                "isolated": False,
                "mode": "unix-socket",
                "compilers": {"python": False, "javascript": False, "cpp": False, "c": False, "java": False},
                "reason": "Trình chạy mã cô lập phía máy chủ đang tạm ngừng.",
            }

        compilers = {
            "python": bool(sys.executable),
            "javascript": bool(shutil.which("node")),
            "cpp": bool(shutil.which("g++")),
            "c": bool(shutil.which("gcc") or shutil.which("g++")),
            "java": bool(shutil.which("javac") and shutil.which("java")),
        }
        return {
            "ready": bool(compilers["python"]),
            "isolated": os.environ.get("SANDBOX_WORKER_ISOLATED") == "1",
            "mode": "isolated-worker" if os.environ.get("SANDBOX_WORKER_ISOLATED") == "1" else "local-rlimit",
            "compilers": compilers,
            "reason": None if compilers["python"] else "Không tìm thấy Python runtime trên máy chủ.",
        }

    @classmethod
    def execute_code(
        cls,
        code: str,
        language: str = "python",
        test_cases: Optional[List[Dict[str, Any]]] = None,
        timeout_seconds: int = 5,
        stdin: str = "",
        _bypass_socket: bool = False,
    ) -> Dict[str, Any]:
        """Thực thi mã nguồn đa ngôn ngữ (Python, JavaScript/Node, C/C++, Java)."""
        lang = (language or "python").strip().lower()
        timeout_seconds = max(1, min(int(timeout_seconds or 5), 15))
        sock_path = os.environ.get("SANDBOX_RUNNER_SOCKET", "").strip()
        if sock_path and not _bypass_socket:
            worker_res = cls._call_worker_socket(
                sock_path,
                {
                    "action": "execute",
                    "code": code,
                    "language": lang,
                    "test_cases": test_cases,
                    "timeout_seconds": timeout_seconds,
                    "stdin": stdin,
                },
                timeout=float(timeout_seconds + 35),
            )
            if isinstance(worker_res, dict):
                return worker_res
            return {
                "success": False,
                "verdict": "UNAVAILABLE",
                "worker_unavailable": True,
                "language": lang,
                "stdout": "",
                "stderr": "Trình chạy mã cô lập phía máy chủ đang tạm ngừng.",
                "error": "Không thể kết nối máy chủ Sandbox worker.",
                "execution_time_ms": 0.0,
                "passed_tests": 0,
                "total_tests": len(test_cases or []) or 1,
                "test_results": [],
            }

        if lang in ("python", "py", "python3"):
            return cls.execute_python_code(
                code=code,
                test_cases=test_cases,
                timeout_seconds=timeout_seconds,
                stdin=stdin,
            )

        cases = _normalize_test_cases(test_cases, default_stdin=stdin)

        if lang in ("javascript", "js", "node", "nodejs"):
            node_bin = shutil.which("node")
            if not node_bin:
                return {
                    "success": False,
                    "verdict": "UNAVAILABLE",
                    "language": lang,
                    "stdout": "",
                    "stderr": "Node.js runtime không có trên PATH máy chủ.",
                    "error": "Node.js runtime chưa được cài đặt trên máy chủ Sandbox.",
                    "execution_time_ms": 0.0,
                    "passed_tests": 0,
                    "total_tests": len(cases),
                    "test_results": [],
                }
            # Chặn truy cập module nguy hiểm ngoại trừ fs (đọc stdin fd 0)
            if re.search(r"require\s*\(\s*['\"](?:child_process|net|http|https|dgram|vm|worker_threads)['\"]\s*\)", code):
                return {
                    "success": False,
                    "verdict": "BLOCKED",
                    "language": lang,
                    "stdout": "",
                    "stderr": "Module bị chặn bởi chính sách bảo mật Sandbox.",
                    "error": "Lệnh bị chặn do sử dụng module hệ thống/mạng không được phép.",
                    "execution_time_ms": 0.0,
                    "passed_tests": 0,
                    "total_tests": len(cases),
                    "test_results": [],
                }
            with tempfile.TemporaryDirectory(prefix="nexa_js_", ignore_cleanup_errors=True) as tmpdir:
                tmpfile = os.path.join(tmpdir, "solution.js")
                with open(tmpfile, "w", encoding="utf-8") as f:
                    f.write(code)
                test_results, total_ms, first_stdout, first_stderr, first_error = cls._run_subprocess_cases(
                    cmd=[node_bin, tmpfile],
                    cwd=tmpdir,
                    cases=cases,
                    timeout_seconds=timeout_seconds,
                    as_limit_mb=2048,
                )
            passed_count = sum(1 for r in test_results if r["passed"])
            all_passed = passed_count == len(test_results)
            verdict = "AC" if all_passed else next((r["status"] for r in test_results if not r["passed"]), "WA")
            return {
                "success": all_passed,
                "verdict": verdict,
                "language": lang,
                "stdout": first_stdout,
                "stderr": first_stderr,
                "error": first_error,
                "execution_time_ms": total_ms,
                "passed_tests": passed_count,
                "total_tests": len(test_results),
                "test_results": test_results,
            }

        if lang in ("cpp", "c++", "cpp20", "c"):
            compiler = shutil.which("g++") if lang != "c" else (shutil.which("gcc") or shutil.which("g++"))
            if not compiler:
                return {
                    "success": False,
                    "verdict": "UNAVAILABLE",
                    "language": lang,
                    "stdout": "",
                    "stderr": "Trình biên dịch C/C++ (g++/gcc) chưa được cài đặt trên máy chủ.",
                    "error": "Trình biên dịch C/C++ (g++/gcc) không khả dụng trên máy chủ Sandbox.",
                    "execution_time_ms": 0.0,
                    "passed_tests": 0,
                    "total_tests": len(cases),
                    "test_results": [],
                }
            ext = ".c" if lang == "c" else ".cpp"
            compile_timeout = 30
            with tempfile.TemporaryDirectory(prefix="nexa_cpp_", ignore_cleanup_errors=True) as tmpdir:
                src_file = os.path.join(tmpdir, f"main{ext}")
                bin_file = os.path.join(tmpdir, "main.exe" if os.name == "nt" else "main")
                with open(src_file, "w", encoding="utf-8") as f:
                    f.write(code)
                compile_flags = (
                    ["-O1", "-pipe", "-std=c++20", src_file, "-o", bin_file]
                    if lang != "c"
                    else ["-O1", "-pipe", src_file, "-o", bin_file]
                )
                try:
                    comp = subprocess.run(
                        [compiler, *compile_flags],
                        stdin=subprocess.DEVNULL,
                        capture_output=True,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        timeout=compile_timeout,
                        cwd=tmpdir,
                        creationflags=cls._win_creation_flags(),
                    )
                except subprocess.TimeoutExpired:
                    return {
                        "success": False,
                        "verdict": "CE",
                        "language": lang,
                        "stdout": "",
                        "stderr": f"Compilation timed out (>{compile_timeout}s).",
                        "error": f"Quá thời gian biên dịch (>{compile_timeout}s).",
                        "execution_time_ms": 0.0,
                        "passed_tests": 0,
                        "total_tests": len(cases),
                        "test_results": [],
                    }
                if comp.returncode != 0:
                    return {
                        "success": False,
                        "verdict": "CE",
                        "language": lang,
                        "stdout": "",
                        "stderr": comp.stderr or "Compilation failed.",
                        "error": comp.stderr or "Lỗi biên dịch mã nguồn C/C++.",
                        "execution_time_ms": 0.0,
                        "passed_tests": 0,
                        "total_tests": len(cases),
                        "test_results": [],
                    }
                test_results, total_ms, first_stdout, first_stderr, first_error = cls._run_subprocess_cases(
                    cmd=[bin_file],
                    cwd=tmpdir,
                    cases=cases,
                    timeout_seconds=timeout_seconds,
                    extra_path=os.path.dirname(compiler),
                )
            passed_count = sum(1 for r in test_results if r["passed"])
            all_passed = passed_count == len(test_results)
            verdict = "AC" if all_passed else next((r["status"] for r in test_results if not r["passed"]), "WA")
            return {
                "success": all_passed,
                "verdict": verdict,
                "language": lang,
                "stdout": first_stdout,
                "stderr": first_stderr,
                "error": first_error,
                "execution_time_ms": total_ms,
                "passed_tests": passed_count,
                "total_tests": len(test_results),
                "test_results": test_results,
            }

        if lang in ("java", "java21"):
            javac_bin = shutil.which("javac")
            java_bin = None
            if javac_bin:
                sibling_java = os.path.join(
                    os.path.dirname(javac_bin),
                    "java.exe" if os.name == "nt" else "java",
                )
                if os.path.isfile(sibling_java):
                    java_bin = sibling_java
            if not java_bin:
                java_bin = shutil.which("java")

            if not javac_bin or not java_bin:
                return {
                    "success": False,
                    "verdict": "UNAVAILABLE",
                    "language": lang,
                    "stdout": "",
                    "stderr": "JDK (javac/java) chưa được cài đặt trên máy chủ Sandbox.",
                    "error": "Trình biên dịch Java (javac/java) không khả dụng trên máy chủ Sandbox.",
                    "execution_time_ms": 0.0,
                    "passed_tests": 0,
                    "total_tests": len(cases),
                    "test_results": [],
                }

            class_match = re.search(r"public\s+class\s+([A-Za-z_][A-Za-z0-9_]*)", code)
            main_class = class_match.group(1) if class_match else "Main"
            compile_timeout = 30
            with tempfile.TemporaryDirectory(prefix="nexa_java_", ignore_cleanup_errors=True) as tmpdir:
                src_file = os.path.join(tmpdir, f"{main_class}.java")
                with open(src_file, "w", encoding="utf-8") as f:
                    f.write(code)
                try:
                    comp = subprocess.run(
                        [javac_bin, "-encoding", "UTF-8", src_file],
                        stdin=subprocess.DEVNULL,
                        capture_output=True,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        timeout=compile_timeout,
                        cwd=tmpdir,
                        creationflags=cls._win_creation_flags(),
                    )
                except subprocess.TimeoutExpired:
                    return {
                        "success": False,
                        "verdict": "CE",
                        "language": lang,
                        "stdout": "",
                        "stderr": f"Java compilation timed out (>{compile_timeout}s).",
                        "error": f"Quá thời gian biên dịch Java (>{compile_timeout}s).",
                        "execution_time_ms": 0.0,
                        "passed_tests": 0,
                        "total_tests": len(cases),
                        "test_results": [],
                    }
                if comp.returncode != 0:
                    return {
                        "success": False,
                        "verdict": "CE",
                        "language": lang,
                        "stdout": "",
                        "stderr": comp.stderr or "Java compilation failed.",
                        "error": comp.stderr or "Lỗi biên dịch mã nguồn Java.",
                        "execution_time_ms": 0.0,
                        "passed_tests": 0,
                        "total_tests": len(cases),
                        "test_results": [],
                    }
                test_results, total_ms, first_stdout, first_stderr, first_error = cls._run_subprocess_cases(
                    cmd=[java_bin, "-cp", tmpdir, main_class],
                    cwd=tmpdir,
                    cases=cases,
                    timeout_seconds=timeout_seconds,
                    extra_path=os.path.dirname(java_bin),
                    as_limit_mb=2048,
                )
            passed_count = sum(1 for r in test_results if r["passed"])
            all_passed = passed_count == len(test_results)
            verdict = "AC" if all_passed else next((r["status"] for r in test_results if not r["passed"]), "WA")
            return {
                "success": all_passed,
                "verdict": verdict,
                "language": lang,
                "stdout": first_stdout,
                "stderr": first_stderr,
                "error": first_error,
                "execution_time_ms": total_ms,
                "passed_tests": passed_count,
                "total_tests": len(test_results),
                "test_results": test_results,
            }

        return {
            "success": False,
            "verdict": "UNSUPPORTED",
            "language": lang,
            "stdout": "",
            "stderr": f"Ngôn ngữ '{language}' chưa được hỗ trợ thực thi trực tiếp trên Sandbox máy chủ.",
            "error": f"Ngôn ngữ '{language}' chưa được hỗ trợ thực thi trực tiếp trên Sandbox máy chủ (hỗ trợ: Python, JavaScript, C/C++, Java).",
            "execution_time_ms": 0.0,
            "passed_tests": 0,
            "total_tests": len(cases),
            "test_results": [],
        }
