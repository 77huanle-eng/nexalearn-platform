"""Create a NexaLearn administrator from the server terminal."""

import argparse
from getpass import getpass

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core.security import get_password_hash
from app.db.session import SessionLocal
from app.models import User, UserRole


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email")
    parser.add_argument("--name", default="NexaLearn Admin")
    args = parser.parse_args()

    try:
        email = validate_email(args.email.strip(), check_deliverability=False).normalized.lower()
    except EmailNotValidError as exc:
        parser.error(str(exc))
    name = args.name.strip()
    if not 2 <= len(name) <= 150 or len(email) > 255:
        parser.error("Họ tên cần từ 2 đến 150 ký tự và email tối đa 255 ký tự.")

    with SessionLocal() as db:
        existing = db.scalar(select(User).where(func.lower(User.email) == email))
        if existing:
            if existing.role == UserRole.ADMIN and existing.is_active:
                print(f"Tài khoản quản trị đã tồn tại: {email}")
                return
            parser.error("Email này đã được sử dụng. Hãy chọn email khác để tạo tài khoản quản trị.")

    password = getpass("Mật khẩu quản trị (ít nhất 12 ký tự): ")
    if len(password) < 12:
        parser.error("Mật khẩu quản trị cần ít nhất 12 ký tự.")
    if password != getpass("Nhập lại mật khẩu: "):
        parser.error("Hai mật khẩu không trùng nhau.")

    try:
        with SessionLocal.begin() as db:
            db.add(User(
                email=email,
                hashed_password=get_password_hash(password),
                full_name=name,
                role=UserRole.ADMIN,
                daily_quota=50,
            ))
    except IntegrityError:
        parser.error("Không tạo được tài khoản. Kiểm tra lại xem email đã được sử dụng chưa.")
    print(f"Đã tạo tài khoản quản trị: {email}")


if __name__ == "__main__":
    main()
