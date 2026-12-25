# NexaLearn — Hướng dẫn cài đặt và chạy nhanh (QUICKSTART)

Tài liệu này hướng dẫn cài đặt hệ thống **NexaLearn LMS** trên môi trường sạch (Linux/Windows) từ gói bàn giao đồ án, sử dụng cơ sở dữ liệu mẫu tổng hợp (không chứa thông tin thật, bí mật hay tài khoản production).

---

## 1. Yêu cầu môi trường

- **Python**: 3.11+ (khuyến nghị 3.12)
- **Node.js**: 20+ và `npm`
- **MySQL**: 8.0+ (charset `utf8mb4`, collation `utf8mb4_unicode_ci`)
- **FFmpeg / FFprobe**: tùy chọn, dùng để đo độ phân giải/bitrate thực của video (`ffprobe`)
- **g++ / gcc**: tùy chọn cho Code Sandbox C/C++

---

## 2. Khởi tạo Cơ sở dữ liệu Demo (Đầy đủ bảng)

Tạo database rỗng và nạp file dump mẫu tổng hợp đi kèm trong gói bàn giao:

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS ai_agent_platform CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p ai_agent_platform < database_demo.sql
```

Tài khoản học viên demo quyền thấp (`STUDENT`) đi kèm trong `database_demo.sql`:
- **Email**: `demo.student@nexalearn.local`
- **Mật khẩu**: `DemoStudent@2026`
- **Quyền**: `STUDENT` (chỉ có quyền học tập, làm quiz, sandbox cá nhân; không có quyền quản trị).

> Lưu ý: Bạn cũng có thể tự đăng ký tài khoản mới trực tiếp trên màn hình `/catalog` hoặc `/login`.

---

## 3. Cấu hình và chạy Backend (FastAPI)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Trên Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Tạo file `backend/.env` từ `backend/.env.example`:

```bash
cp .env.example .env
```

Chỉnh tối thiểu các biến sau trong `backend/.env`:

```env
ENVIRONMENT=development
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=<mat_khau_mysql_cua_ban>
DB_NAME=ai_agent_platform
SECRET_KEY=<chuoi_ngau_nhien_64_ky_tu_hex>
FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://127.0.0.1:8000
```

Tạo `SECRET_KEY` an toàn nhanh:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Đồng bộ schema & chạy migration an toàn:

```bash
python -c "from dotenv import load_dotenv; load_dotenv('.env'); from app.db.session import engine, SessionLocal; from app.models import ensure_sync_schema; from app.qa_catalog_migration import migrate; print(ensure_sync_schema(engine)); db = SessionLocal(); print(migrate(db, apply=True)); db.commit(); db.close()"
```

Khởi động Backend API:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --env-file .env
```

Kiểm tra nhanh Backend + MySQL:

```bash
curl -s http://127.0.0.1:8000/health/db
curl -s http://127.0.0.1:8000/api/v1/sandbox/health
```

### Tùy chọn Production trên Ubuntu (Cô lập Code Sandbox bằng systemd)

Trong môi trường production Ubuntu (`deploy/ubuntu/`), dịch vụ `nexalearn-sandbox.service` chạy worker Unix socket dưới `DynamicUser=yes`, `PrivateNetwork=yes`, `ProtectSystem=strict`, `InaccessiblePaths=-/opt/nexalearn/backend/.env`, tách hoàn toàn tiến trình thực thi mã học viên khỏi tiến trình API chính:
- Đặt `SANDBOX_RUNNER_SOCKET=/run/nexalearn-sandbox/sandbox.sock` trên `nexalearn-backend.service`.
- Ở môi trường `development` local, để trống `SANDBOX_RUNNER_SOCKET=` để Sandbox dùng `subprocess` giới hạn `resource.setrlimit` và bộ lọc AST.

---

## 4. Cài đặt và chạy Frontend (React + Vite)

```bash
cd frontend
npm ci
npm run dev
```

Mở trình duyệt tại `http://localhost:5173`. Proxy `/api`, `/ws`, `/static`, `/health` mặc định trỏ về `http://127.0.0.1:8000`.

Build bản static production:

```bash
cd frontend
npm run build
```

---

## 5. Chạy kiểm thử tự động

Backend unittest (SQLite cô lập, không đụng DB thật):

```bash
cd backend
.venv/bin/python -m unittest discover -s tests -p 'test_*.py' -v
```

Frontend logic test:

```bash
cd frontend
node tests/lms-qa.test.mjs
```
