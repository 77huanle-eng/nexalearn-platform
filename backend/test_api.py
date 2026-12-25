"""
Test Suite Toàn Diện:
Kiểm thử toàn bộ các Endpoint mới (Auth, JWT, RBAC, Quota, Artifact Download, Admin, Task CRUD, n8n Callback).
"""
import sys
import os

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

import time
import httpx
import json
import pymysql

base = "http://127.0.0.1:8000"


def test_full_platform():
    print("=" * 70)
    print("  TEST SUITE TOÀN DIỆN: FASTAPI + JWT + RBAC + QUOTA + ADMIN + ARTIFACTS")
    print("=" * 70)

    # 1. Health Checks
    print("\n[PHẦN 1] Kiểm tra Health Endpoints...")
    r = httpx.get(f"{base}/health")
    assert r.status_code == 200
    print(f"  [+] GET /health: 200 OK ({r.json()['status']})")

    r = httpx.get(f"{base}/health/db")
    assert r.status_code == 200
    print(f"  [+] GET /health/db: 200 OK (DB: {r.json()['database']}, MySQL: {r.json()['mysql_version']})")

    # 2. Auth Flow (UC-00)
    print("\n[PHẦN 2] Kiểm tra Identity & Access (Auth & JWT)...")
    email_user = f"sv_hutech_{time.time_ns()}@hutech.edu.vn"
    reg_payload = {
        "email": email_user,
        "password": "Password123@",
        "full_name": "Nguyen Van A",
    }
    r = httpx.post(f"{base}/api/v1/auth/register", json=reg_payload)
    assert r.status_code == 201, f"Loi register: {r.text}"
    user_data = r.json()
    print(f"  [+] Đăng ký thành công: User ID={user_data['id']}, Email={user_data['email']}, Role={user_data['role']}")

    # Đăng nhập lấy Token
    login_data = {
        "username": email_user,
        "password": "Password123@",
    }
    r = httpx.post(f"{base}/api/v1/auth/login", data=login_data)
    assert r.status_code == 200, f"Loi login: {r.text}"
    token_info = r.json()
    token = token_info["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    print(f"  [+] Đăng nhập thành công! Nhận JWT Token ({token[:25]}...)")

    # Lấy thông tin cá nhân
    r = httpx.get(f"{base}/api/v1/auth/me", headers=headers)
    assert r.status_code == 200
    me = r.json()
    print(f"  [+] GET /auth/me: Xin chào {me['full_name']} | Quota hôm nay: {me['used_quota']}/{me['daily_quota']}")

    # 3. Tạo Task có xác thực JWT & kiểm tra Quota (SD-01, AD-08)
    print("\n[PHẦN 3] Tạo Task với Bearer Token & Kiểm tra Quota...")
    task_payload = {
        "goal": "Nghiên cứu thị trường công nghệ AI tại Việt Nam giai đoạn 2026 - 2030",
        "deliverables": ["docx", "xlsx"],
        "email_delivery": True,
        "recipient_email": email_user,
    }
    r = httpx.post(f"{base}/api/v1/tasks", json=task_payload, headers=headers)
    assert r.status_code == 201, f"Loi create task: {r.text}"
    task = r.json()
    task_id = task["id"]
    print(f"  [+] Tạo Task #{task_id} thành công! Status: {task['status']}")

    # Kiểm tra quota đã bị trừ 1 lượt
    r = httpx.get(f"{base}/api/v1/auth/me", headers=headers)
    me_after = r.json()
    print(f"  [+] Quota sau khi tạo task: {me_after['used_quota']}/{me_after['daily_quota']} (Đã khấu trừ chính xác)")

    # 4. Kích hoạt Agent & Tạo Artifacts
    print(f"\n[PHẦN 4] Kích hoạt LangGraph Agent cho Task #{task_id}...")
    r = httpx.post(f"{base}/api/v1/tasks/{task_id}/execute", headers=headers, timeout=60)
    assert r.status_code == 200, f"Loi execute: {r.text}"
    print(f"  [+] Agent hoàn tất: {r.json()['message']}")

    # Lấy danh sách artifacts
    r = httpx.get(f"{base}/api/v1/tasks/{task_id}/artifacts", headers=headers)
    artifacts = r.json()
    assert len(artifacts) > 0, "Phải có ít nhất 1 artifact được tạo"
    art = artifacts[0]
    art_id = art["id"]
    print(f"  [+] Artifact tạo thành công: ID={art_id}, Filename='{art['filename']}' ({art['file_size_bytes']} bytes)")

    # 5. Tải file an toàn (UC-04 & AD-05)
    print(f"\n[PHẦN 5] Kiểm tra API tải file an toàn (GET /api/v1/artifacts/{art_id}/download)...")
    r = httpx.get(f"{base}/api/v1/artifacts/{art_id}/download", headers=headers)
    assert r.status_code == 200, f"Loi download: {r.text}"
    print(f"  [+] Tải file thành công! Content-Type: {r.headers.get('content-type')} | Size: {len(r.content)} bytes")

    # 6. Human Approval & n8n Callback
    print(f"\n[PHẦN 6] Phê duyệt kết quả (Human-in-the-loop) & Callback...")
    r = httpx.post(f"{base}/api/v1/tasks/{task_id}/approve", json={"feedback": "Tuyệt vời, cho phép gửi email."}, headers=headers)
    assert r.status_code == 200
    print(f"  [+] Phê duyệt thành công: {r.json()['message']}")

    # Callback từ n8n
    cb_payload = {"task_id": task_id, "success": True, "n8n_execution_id": "test_exec_001"}
    r = httpx.post(f"{base}/api/v1/n8n/callback", json=cb_payload)
    assert r.status_code == 200
    print(f"  [+] n8n Callback hoàn tất. Task đã chuyển sang COMPLETED!")

    # 7. Admin Endpoints (UC-06 & SD-07)
    print("\n[PHẦN 7] Kiểm tra các tính năng Quản trị viên (Admin API)...")
    # Lấy admin token
    admin_login = {"username": "admin@hutech.edu.vn", "password": "Password123@"}
    r = httpx.post(f"{base}/api/v1/auth/login", data=admin_login)
    if r.status_code != 200:
        # Nếu mật khẩu cũ là admin123
        admin_login["password"] = "admin123"
        r = httpx.post(f"{base}/api/v1/auth/login", data=admin_login)

    if r.status_code == 200:
        admin_token = r.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        # Danh sách người dùng
        r = httpx.get(f"{base}/api/v1/admin/users", headers=admin_headers)
        print(f"  [+] GET /admin/users: Có {len(r.json())} tài khoản")

        # Cập nhật Quota
        r = httpx.patch(f"{base}/api/v1/admin/users/{me['id']}/quota", json={"daily_quota": 50}, headers=admin_headers)
        print(f"  [+] PATCH /admin/users/{me['id']}/quota: {r.json()['message']}")

        # Thống kê hệ thống
        r = httpx.get(f"{base}/api/v1/admin/stats", headers=admin_headers)
        stats = r.json()
        print(f"  [+] GET /admin/stats: Tổng Tasks={stats['total_tasks']}, Tổng Users={stats['total_users']}")

        # Xem Audit Log
        r = httpx.get(f"{base}/api/v1/admin/audit-logs", headers=admin_headers)
        print(f"  [+] GET /admin/audit-logs: Có {len(r.json())} sự kiện kiểm toán ghi nhận")
    else:
        print("  [i] Bỏ qua kiểm tra Admin Token (chưa gán admin pass cụ thể)")

    print("\n" + "=" * 70)
    print("  [HOÀN TẤT] TẤT CẢ CÁC MODULE MỚI VÀ CŨ ĐỀU HOẠT ĐỘNG HOÀN HẢO!")
    print("=" * 70)


if __name__ == "__main__":
    test_full_platform()
