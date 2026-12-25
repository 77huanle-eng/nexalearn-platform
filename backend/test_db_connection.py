import sys
import os

sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from app.core.config import settings
from app.db.session import engine
from app.db.base import Base
import app.models  # noqa: F401 - load all models
from sqlalchemy import text


def main():
    print(f"[*] Ket noi toi MySQL: {settings.DB_HOST}:{settings.DB_PORT}/{settings.DB_NAME}")
    try:
        with engine.connect() as conn:
            version = conn.execute(text("SELECT VERSION()")).scalar()
            print(f"[+] Ket noi MySQL thanh cong! Version: {version}")

        print("[*] Dang dong bo metadata va tao bang...")
        Base.metadata.create_all(bind=engine)
        print("[+] Toan bo bang da san sang!")

        with engine.connect() as conn:
            tables = conn.execute(text("SHOW TABLES")).fetchall()
            print(f"[+] So bang hien co: {len(tables)}")
            for t in tables:
                print(f"    - {t[0]}")

        print("\n[OK] GIAI DOAN 2 HOAN TAT - Database va Models san sang!")

    except Exception as e:
        print(f"[-] LOI: {e}")
        print("    Kiem tra lai DB_HOST, DB_USER, DB_PASSWORD trong file .env")
        sys.exit(1)


if __name__ == "__main__":
    main()