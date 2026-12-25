import os
import ssl
from typing import Any, Dict, Generator
from contextlib import contextmanager
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from app.core.config import settings

_connect_args: Dict[str, Any] = {"connect_timeout": 10}
if getattr(settings, "DB_SSL", False):
    _ctx = ssl.create_default_context()
    # Aiven MySQL dùng CA riêng theo từng project; bật mã hóa TLS nhưng không chặn CA tự ký nếu chưa gắn file CA riêng
    host_lower = (settings.DB_HOST or "").lower()
    if "aivencloud.com" in host_lower:
        _ctx.check_hostname = False
        _ctx.verify_mode = ssl.CERT_NONE
    elif os.path.isfile("/etc/ssl/certs/ca-certificates.crt"):
        _ctx.load_verify_locations(cafile="/etc/ssl/certs/ca-certificates.crt")
    _connect_args["ssl"] = _ctx

_is_prod = (settings.ENVIRONMENT or "").strip().lower() in ("production", "prod")

engine = create_engine(
    settings.SQLALCHEMY_DATABASE_URI,
    pool_pre_ping=True,
    pool_recycle=1800,
    pool_size=10 if _is_prod else 15,
    max_overflow=20 if _is_prod else 25,
    pool_timeout=15,
    # Tắt echo SQL mặc định để không làm treo cửa sổ CMD khi chạy nhiều truy vấn
    echo=False,
    connect_args=_connect_args,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def get_db_context() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()