"""
NexaLearn n8n All Workflows Auto-Importer (Python Edition)
Tự động nạp, kích hoạt (Active=1) và đăng ký Webhook cho cả 3 workflows:
1. NexaLearn AI Crawler & Ingestion Pipeline (`ai-crawler-trigger`)
2. NexaLearn Claude Master AI Hub (`claude-ai-hub`)
3. Coursera AI Agent Delivery (`ai-agent-delivery`)

Cách chạy:
- Tự động tìm database:
    python import_workflows.py
- Truyền file database cụ thể:
    python import_workflows.py C:/Users/ADMIN/.n8n/database.sqlite
"""

import os
import sys
import json
import sqlite3
from pathlib import Path

WORKFLOW_SPECS = [
    {
        "file_name": "n8n_ai_crawler_workflow.json",
        "default_id": "crawlerin0000001",
        "default_version_id": "4a93d905-801f-47fc-ae16-84efff141421",
        "webhook_path": "ai-crawler-trigger",
        "webhook_node_name": "Node 1b: Webhook Trigger",
        "method": "POST",
    },
    {
        "file_name": "n8n_claude_master_hub.json",
        "default_id": "claudehub0000001",
        "default_version_id": "e75f80b2-4d0f-4f62-b7d6-3e498cbe6f76",
        "webhook_path": "claude-ai-hub",
        "webhook_node_name": "Webhook: Claude AI Hub",
        "method": "POST",
    },
    {
        "file_name": "n8n_delivery_workflow.json",
        "default_id": "kqyzvAfgETuUHpxK",
        "default_version_id": "4a93d905-801f-47fc-ae16-84efff141423",
        "webhook_path": "ai-agent-delivery",
        "webhook_node_name": "AI Agent Webhook",
        "method": "POST",
    },
]


def find_db_path() -> str:
    if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
        return sys.argv[1]

    candidates = [
        os.path.expanduser("~/.n8n/database.sqlite"),
        "/home/node/.n8n/database.sqlite",
        str(Path.cwd() / "database.sqlite"),
        str(Path(__file__).parent / "database.sqlite"),
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    return candidates[0]


def main():
    db_path = find_db_path()
    print(f"[*] Connecting to n8n SQLite database: {db_path}")

    if not os.path.exists(db_path):
        print(f"[!] File database chưa tồn tại tại: {db_path}")
        print("    Nếu n8n đang chạy trong Docker hoặc thư mục khác, hãy truyền đường dẫn:")
        print("    python import_workflows.py <path_to_database.sqlite>")
        return

    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.execute("PRAGMA foreign_keys = OFF;")

    script_dir = Path(__file__).parent

    for spec in WORKFLOW_SPECS:
        fpath = script_dir / spec["file_name"]
        if not fpath.exists():
            print(f"[!] Không tìm thấy file {fpath}, bỏ qua.")
            continue

        with open(fpath, "r", encoding="utf-8") as f:
            data = json.load(f)

        wf_id = data.get("id") or spec["default_id"]
        version_id = data.get("versionId") or spec["default_version_id"]
        wf_name = data.get("name") or spec["file_name"]
        nodes_json = json.dumps(data.get("nodes", []), ensure_ascii=False)
        conn_json = json.dumps(data.get("connections", {}), ensure_ascii=False)
        settings_json = json.dumps(data.get("settings", {}), ensure_ascii=False)

        # 1. Upsert workflow_entity
        cur.execute("SELECT id FROM workflow_entity WHERE id = ?", (wf_id,))
        if cur.fetchone():
            cur.execute(
                """
                UPDATE workflow_entity
                SET name = ?,
                    active = 1,
                    nodes = ?,
                    connections = ?,
                    settings = ?,
                    versionId = ?,
                    activeVersionId = ?,
                    triggerCount = 1,
                    updatedAt = STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW')
                WHERE id = ?
                """,
                (wf_name, nodes_json, conn_json, settings_json, version_id, version_id, wf_id),
            )
        else:
            cur.execute(
                """
                INSERT INTO workflow_entity (id, name, active, nodes, connections, settings, versionId, activeVersionId, triggerCount, createdAt, updatedAt)
                VALUES (?, ?, 1, ?, ?, ?, ?, ?, 1, STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW'), STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW'))
                """,
                (wf_id, wf_name, nodes_json, conn_json, settings_json, version_id, version_id),
            )

        # 2. Cập nhật workflow_history
        cur.execute("DELETE FROM workflow_history WHERE workflowId = ?", (wf_id,))
        cur.execute(
            """
            INSERT INTO workflow_history (versionId, workflowId, authors, nodes, connections, name, autosaved, nodeGroups)
            VALUES (?, ?, 'Admin', ?, ?, ?, 0, '[]')
            """,
            (version_id, wf_id, nodes_json, conn_json, wf_name),
        )

        # 3. Cập nhật workflow_published_version
        cur.execute("DELETE FROM workflow_published_version WHERE workflowId = ?", (wf_id,))
        cur.execute(
            """
            INSERT INTO workflow_published_version (workflowId, publishedVersionId)
            VALUES (?, ?)
            """,
            (wf_id, version_id),
        )

        # 4. Tìm webhook node trong nodes
        webhook_path = spec["webhook_path"]
        webhook_node_name = spec["webhook_node_name"]
        method = spec["method"]
        webhook_id = webhook_path

        for n in data.get("nodes", []):
            if "webhook" in (n.get("type") or "").lower() and n.get("parameters", {}).get("path"):
                webhook_path = n["parameters"]["path"]
                webhook_node_name = n.get("name") or webhook_node_name
                method = n.get("parameters", {}).get("httpMethod") or method
                webhook_id = n.get("webhookId") or webhook_path
                break

        # 5. Cập nhật webhook_entity
        cur.execute("DELETE FROM webhook_entity WHERE workflowId = ?", (wf_id,))
        cur.execute(
            """
            INSERT INTO webhook_entity (workflowId, webhookPath, method, node, webhookId, pathLength)
            VALUES (?, ?, ?, ?, ?, 1)
            """,
            (wf_id, webhook_path, method, webhook_node_name, webhook_id),
        )

        print(f"[+] Kích hoạt: '{wf_name}' -> Webhook: /webhook/{webhook_path} [{method}]")

    cur.execute("PRAGMA foreign_keys = ON;")
    conn.commit()
    conn.close()
    print("[SUCCESS] Đã nạp và kích hoạt thành công toàn bộ 3 workflow n8n!")


if __name__ == "__main__":
    main()

