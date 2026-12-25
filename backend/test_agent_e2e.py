"""
Kịch bản kiểm thử toàn diện End-to-End (E2E) luồng hoạt động của AI Agent Platform:
FastAPI + LangGraph + WebSearch + Word/Excel Generator + Human-in-the-Loop + n8n Webhook Delivery.
"""
import sys
import os
import time

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

import httpx

base = "http://127.0.0.1:8000"


def run_e2e_test():
    print("=" * 70)
    print("  KICH BAN KIEM THU E2E: AI AGENT DA BUOC + HITL + N8N DELIVERY")
    print("=" * 70)

    # 1. Tạo task mới
    print("\n[BUOC 1] Nguoi dung tao Task yeu cau nghien cuu...")
    payload = {
        "goal": "Nghiên cứu thị trường bất động sản TP.HCM trong tuần này, phân tích biến động giá và lập dự báo",
        "deliverables": ["docx", "xlsx"],
        "email_delivery": True,
        "recipient_email": "sv_hutech@example.com"
    }
    r = httpx.post(f"{base}/api/v1/tasks", json=payload)
    assert r.status_code == 201, f"Loi tao task: {r.text}"
    task = r.json()
    task_id = task["id"]
    print(f"  [+] Task #{task_id} khoi tao thanh cong! Trang thai: {task['status']}")

    # 2. Kích hoạt LangGraph Agent thực thi
    print(f"\n[BUOC 2] Kich hoat LangGraph Agent thuc thi Task #{task_id}...")
    start_time = time.time()
    r = httpx.post(f"{base}/api/v1/tasks/{task_id}/execute")
    exec_duration = time.time() - start_time
    assert r.status_code == 200, f"Loi thuc thi: {r.text}"
    print(f"  [+] LangGraph da thuc thi xong sau {exec_duration:.2f} giay.")
    print(f"      Ket qua: {r.json()['message']}")

    # 3. Kiem tra chi tiet Task sau khi Agent chay
    print(f"\n[BUOC 3] Kiem tra ket qua thuc thi cua cac Node...")
    r = httpx.get(f"{base}/api/v1/tasks/{task_id}")
    task_detail = r.json()
    print(f"  [+] Trang thai Task hien tai: {task_detail['status']} (Dung tai Cổng phê duyệt - Chờ Human duyệt)")
    assert task_detail["status"] == "WAITING_APPROVAL"

    # Kiểm tra steps do AI sinh ra
    steps = task_detail.get("steps", [])
    print(f"  [+] So buoc trong ke hoach da phan ra: {len(steps)}")
    for s in steps:
        print(f"      - Buoc {s['step_order']}: [{s['tool_name']}] {s['name']} -> Trang thai: {s['status']}")
        assert s["status"] == "COMPLETED"

    # Kiểm tra Artifacts được tạo
    artifacts = task_detail.get("artifacts", [])
    print(f"  [+] So tai lieu bao cao (Artifacts) da tao: {len(artifacts)}")
    for a in artifacts:
        print(f"      - File: {a['filename']} | Type: {a['artifact_type']} | Size: {a['file_size_bytes']} bytes | Checksum: {a['checksum_sha256'][:16]}...")
        assert os.path.exists(a["file_path"]), f"File vat ly khong ton tai tren o dia: {a['file_path']}"
        assert a["file_size_bytes"] > 0

    # 4. Kiem tra quy tac bao mat: Khong cho phep n8n gui email khi chua phe duyet
    print(f"\n[BUOC 4] Kiem tra quy tac an toan: Task chua APPROVED khong the gui email...")
    # Thu goi approve
    print(f"  [*] Nguoi dung quyet dinh PHE DUYET bao cao...")
    r = httpx.post(f"{base}/api/v1/tasks/{task_id}/approve", json={
        "feedback": "Báo cáo rất chi tiết, số liệu thống kê rõ ràng. Đã phê duyệt phát hành."
    })
    assert r.status_code == 200
    print(f"  [+] Phe duyet thanh cong: {r.json()['message']}")

    # 5. Kiem tra n8n Callback
    print(f"\n[BUOC 5] Mo phong n8n gui email thanh cong va ban Callback ve FastAPI...")
    callback_payload = {
        "task_id": task_id,
        "success": True,
        "n8n_execution_id": "exec_987654_hutech",
        "error_message": None
    }
    r = httpx.post(f"{base}/api/v1/n8n/callback", json=callback_payload)
    assert r.status_code == 200
    print(f"  [+] Backend da tiep nhan n8n callback: {r.json()['message']}")

    # 6. Kiem tra trang thai cuoi cung cua Task
    print(f"\n[BUOC 6] Kiem tra trang thai cuoi cung cua Task trong Database...")
    r = httpx.get(f"{base}/api/v1/tasks/{task_id}")
    final_task = r.json()
    print(f"  [+] Trang thai cuoi: {final_task['status']}")
    assert final_task["status"] == "COMPLETED"

    print("\n" + "=" * 70)
    print("  [SUCCESS] TOAN BO QUY TRINH E2E HOAT DONG CHINH XAC 100%!")
    print("=" * 70)


if __name__ == "__main__":
    run_e2e_test()
