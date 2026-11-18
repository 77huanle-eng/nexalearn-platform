"""
Đồng bộ dữ liệu khóa học & tài khoản quản trị từ MySQL cục bộ sang MySQL Cloud miễn phí (Aiven / TiDB Cloud).
Cách chạy:
  $env:TARGET_DATABASE_URL="mysql://user:pass@host:port/dbname?ssl-mode=REQUIRED"
  backend\venv\Scripts\python.exe backend\scripts\migrate_local_to_cloud_db.py
"""
import os
import ssl
import sys
from urllib.parse import urlparse, unquote

from sqlalchemy import create_engine, inspect, text

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.config import settings
from app.models import Base, ensure_sync_schema

TABLES_IN_ORDER = [
    "users",
    "student_profiles",
    "courses",
    "course_modules",
    "lessons",
    "video_assets",
    "video_subtitles",
    "quizzes",
    "quiz_questions",
    "interview_questions",
    "partner_course_proposals",
]


def build_target_engine(raw_url: str):
    parsed = urlparse(raw_url.strip())
    user = unquote(parsed.username or "")
    pwd = unquote(parsed.password or "")
    host = parsed.hostname or ""
    port = parsed.port or 3306
    db_name = (parsed.path or "").lstrip("/") or "defaultdb"
    from urllib.parse import quote_plus

    uri = f"mysql+pymysql://{quote_plus(user)}:{quote_plus(pwd)}@{host}:{port}/{db_name}?charset=utf8mb4"
    ctx = ssl.create_default_context()
    if "aivencloud.com" in host.lower():
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
    return create_engine(uri, connect_args={"ssl": ctx, "connect_timeout": 15})


def main():
    target_url = (os.getenv("TARGET_DATABASE_URL") or "").strip()
    if not target_url:
        print("[-] Thiếu biến môi trường TARGET_DATABASE_URL (VD: mysql://user:pass@host:port/dbname)")
        sys.exit(1)

    src_engine = create_engine(settings.SQLALCHEMY_DATABASE_URI)
    dst_engine = build_target_engine(target_url)

    print("[*] Đang tạo cấu trúc bảng trên Cloud MySQL...")
    ensure_sync_schema(dst_engine)
    Base.metadata.create_all(bind=dst_engine)

    src_inspector = inspect(src_engine)
    dst_inspector = inspect(dst_engine)
    src_tables = set(src_inspector.get_table_names())
    dst_tables = set(dst_inspector.get_table_names())

    with src_engine.connect() as src_conn, dst_engine.begin() as dst_conn:
        dst_conn.execute(text("SET FOREIGN_KEY_CHECKS = 0"))
        for table in TABLES_IN_ORDER:
            if table not in src_tables or table not in dst_tables:
                continue
            dst_cols = {c["name"] for c in dst_inspector.get_columns(table)}
            src_cols = [c["name"] for c in src_inspector.get_columns(table) if c["name"] in dst_cols]
            if not src_cols:
                continue
            col_list = ", ".join(f"`{c}`" for c in src_cols)
            rows = src_conn.execute(text(f"SELECT {col_list} FROM `{table}`")).mappings().all()
            if not rows:
                print(f"  - {table}: 0 dòng (bỏ qua)")
                continue
            placeholders = ", ".join(f":{c}" for c in src_cols)
            insert_sql = text(f"INSERT IGNORE INTO `{table}` ({col_list}) VALUES ({placeholders})")
            for row in rows:
                dst_conn.execute(insert_sql, dict(row))
            print(f"  [+] {table}: đã đồng bộ {len(rows)} dòng")
        dst_conn.execute(text("SET FOREIGN_KEY_CHECKS = 1"))

    print("[+] Hoàn tất đồng bộ dữ liệu sang MySQL Cloud!")


if __name__ == "__main__":
    main()
