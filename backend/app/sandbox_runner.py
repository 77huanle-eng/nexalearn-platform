"""Isolated Unix-socket worker for NexaLearn Code Sandbox."""
import importlib.util
import json
import logging
import os
from pathlib import Path
import socketserver
import stat
from typing import Any, Dict

os.environ["SANDBOX_WORKER_ISOLATED"] = "1"
os.environ.pop("SANDBOX_RUNNER_SOCKET", None)

_TOOL_PATH = Path(__file__).resolve().parent / "tools" / "code_sandbox_tool.py"
_SPEC = importlib.util.spec_from_file_location("_nexalearn_sandbox_tool", _TOOL_PATH)
assert _SPEC and _SPEC.loader
_MOD = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(_MOD)
CodeSandboxTool = _MOD.CodeSandboxTool

logger = logging.getLogger(__name__)


class _SandboxTCPHandler(socketserver.StreamRequestHandler):
    def handle(self) -> None:
        raw = self.rfile.readline(262144)
        if not raw:
            return
        try:
            payload: Dict[str, Any] = json.loads(raw.decode("utf-8", errors="replace"))
        except json.JSONDecodeError:
            resp = {"success": False, "verdict": "CE", "error": "Invalid sandbox request payload."}
            self.wfile.write((json.dumps(resp) + "\n").encode("utf-8"))
            return

        action = payload.get("action")
        if action == "health":
            resp = CodeSandboxTool.get_capabilities()
        else:
            resp = CodeSandboxTool.execute_code(
                code=str(payload.get("code") or ""),
                language=str(payload.get("language") or "python"),
                test_cases=payload.get("test_cases"),
                timeout_seconds=int(payload.get("timeout_seconds") or 5),
                stdin=str(payload.get("stdin") or ""),
                _bypass_socket=True,
            )
        self.wfile.write((json.dumps(resp) + "\n").encode("utf-8"))


class ThreadedUnixStreamServer(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    daemon_threads = True
    allow_reuse_address = True


def main() -> None:
    socket_path = os.environ.get("SANDBOX_SOCKET_PATH", "/run/nexalearn-sandbox/sandbox.sock")
    os.makedirs(os.path.dirname(socket_path), exist_ok=True)
    if os.path.exists(socket_path):
        os.unlink(socket_path)
    with ThreadedUnixStreamServer(socket_path, _SandboxTCPHandler) as server:
        os.chmod(socket_path, stat.S_IRUSR | stat.S_IWUSR | stat.S_IRGRP | stat.S_IWGRP | stat.S_IROTH | stat.S_IWOTH)
        logger.info("NexaLearn isolated sandbox worker listening on %s", socket_path)
        server.serve_forever()


if __name__ == "__main__":
    main()
