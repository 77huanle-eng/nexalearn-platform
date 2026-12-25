"""
Security Module:
- Băm & kiểm tra mật khẩu bằng salted PBKDF2-HMAC-SHA256 (tương thích Python 3.14), hỗ trợ xác minh hash HMAC cũ.
- Cấp phát và giải mã JWT Access Token & Refresh Token.
- Phân quyền theo vai trò (RBAC: ADMIN vs USER).
- Kiểm tra & khấu trừ Hạn mức sử dụng (Quota Enforcement) theo SD-01 & AD-08.
"""
from datetime import datetime, timedelta, timezone, date
import hashlib
import hmac
import os
import uuid
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.user import User, UsageQuota

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login")
oauth2_scheme_optional = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login", auto_error=False)
ALGORITHM = "HS256"
PBKDF2_PREFIX = "pbkdf2_sha256"
PBKDF2_ITERATIONS = 260000


# ============================================================
# 1. PASSWORD HASHING
# ============================================================
def get_password_hash(password: str) -> str:
    """Tạo salt ngẫu nhiên per-user và băm mật khẩu bằng PBKDF2-HMAC-SHA256."""
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"{PBKDF2_PREFIX}${PBKDF2_ITERATIONS}${salt.hex()}${dk.hex()}"


def _legacy_hmac_hash(password: str) -> str:
    """Tính hash HMAC-SHA256 cũ để xác minh tương thích ngược cho tài khoản hiện hữu."""
    salt = settings.SECRET_KEY[:16]
    return hmac.new(salt.encode("utf-8"), password.encode("utf-8"), hashlib.sha256).hexdigest()


def needs_rehash(hashed_password: str) -> bool:
    """Kiểm tra xem hash mật khẩu có cần nâng cấp lên PBKDF2 salted mới không."""
    return not (hashed_password or "").startswith(f"{PBKDF2_PREFIX}$")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Xác minh mật khẩu khớp với PBKDF2 salted hash hoặc HMAC hash cũ."""
    if not plain_password or not hashed_password:
        return False

    if hashed_password.startswith(f"{PBKDF2_PREFIX}$"):
        try:
            _, iter_str, salt_hex, expected_hex = hashed_password.split("$", 3)
            iterations = int(iter_str)
            salt = bytes.fromhex(salt_hex)
            computed = hashlib.pbkdf2_hmac(
                "sha256", plain_password.encode("utf-8"), salt, iterations
            ).hex()
            return hmac.compare_digest(computed, expected_hex)
        except (ValueError, TypeError):
            return False

    return hmac.compare_digest(_legacy_hmac_hash(plain_password), hashed_password)


# ============================================================
# 2. JWT TOKEN GENERATION & DECODING
# ============================================================
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Sinh JWT Access Token có thời hạn."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire, "iat": now, "type": "access"})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=ALGORITHM)


def create_refresh_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Sinh JWT Refresh Token tách biệt claim `type=refresh`."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta or timedelta(minutes=settings.REFRESH_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire, "iat": now, "type": "refresh", "jti": uuid.uuid4().hex})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_refresh_token(token: str) -> dict:
    """Giải mã và xác thực Refresh Token."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Refresh token không hợp lệ hoặc đã hết hạn.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("type") != "refresh":
            raise credentials_exception
        user_id_str = payload.get("sub")
        if user_id_str is None:
            raise credentials_exception
        int(user_id_str)
        return payload
    except (JWTError, ValueError, TypeError):
        raise credentials_exception


# ============================================================
# 3. AUTHENTICATION & RBAC DEPENDENCIES
# ============================================================
def _decode_access_user(token: str, db: Session) -> Optional[User]:
    """Giải mã access token và trả về User active hoặc None nếu không hợp lệ."""
    if not token or not isinstance(token, str):
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("type") != "access":
            return None
        user_id_str = payload.get("sub")
        if user_id_str is None:
            return None
        user_id = int(user_id_str)
    except (JWTError, ValueError, TypeError):
        return None

    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    return user if user and payload.get("sv", 0) == user.auth_session_version else None


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    """Lấy user hiện tại từ JWT Bearer token (bắt buộc 401 nếu thiếu/không hợp lệ)."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Không thể xác thực danh tính. Token không hợp lệ hoặc đã hết hạn.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    user = _decode_access_user(token, db)
    if user is None:
        raise credentials_exception
    return user


def get_optional_current_user(
    token: Optional[str] = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """Lấy user từ JWT Bearer token nếu có; trả về None nếu thiếu hoặc không hợp lệ."""
    if not token or not isinstance(token, str):
        return None
    return _decode_access_user(token, db)


def get_request_user(
    token: Optional[str] = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> User:
    """
    Xác thực người dùng bắt buộc (401 nếu thiếu hoặc token không hợp lệ).
    Giữ lại tên hàm để tương thích ngược với các router đang import, tuyệt đối không fallback Admin.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Yêu cầu đăng nhập. Token không tồn tại hoặc không hợp lệ.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not token or not isinstance(token, str):
        raise credentials_exception
    user = _decode_access_user(token, db)
    if user is None:
        raise credentials_exception
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Kiểm tra quyền ADMIN cho các API quản trị."""
    role_val = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
    if str(role_val).upper() != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yêu cầu quyền Quản trị viên (ADMIN) để thực hiện thao tác này.",
        )
    return current_user


def require_instructor(current_user: User = Depends(get_current_user)) -> User:
    """Kiểm tra quyền Giảng viên (INSTRUCTOR) hoặc Quản trị viên (ADMIN)."""
    role_val = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
    if str(role_val).upper() not in ("INSTRUCTOR", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yêu cầu quyền Giảng viên (INSTRUCTOR) hoặc Quản trị viên (ADMIN) để thực hiện thao tác này.",
        )
    return current_user


# ============================================================
# 4. QUOTA ENFORCEMENT (SD-01, AD-08)
# ============================================================
def check_and_consume_quota(user: User, db: Session) -> bool:
    """
    Kiểm tra và khấu trừ Quota tác vụ hàng ngày của người dùng theo cơ chế khóa dòng nguyên tử.
    Trả về True nếu còn quota, ngược lại raise 429 Too Many Requests.
    """
    today = date.today()
    quota_rec = (
        db.query(UsageQuota)
        .filter(UsageQuota.user_id == user.id, UsageQuota.quota_date == today)
        .with_for_update()
        .first()
    )

    if not quota_rec:
        quota_rec = UsageQuota(
            user_id=user.id,
            quota_date=today,
            daily_limit=user.daily_quota,
            used_count=0,
            reset_at=datetime.combine(today + timedelta(days=1), datetime.min.time()),
        )
        db.add(quota_rec)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            quota_rec = (
                db.query(UsageQuota)
                .filter(UsageQuota.user_id == user.id, UsageQuota.quota_date == today)
                .with_for_update()
                .first()
            )
            if not quota_rec:
                raise

    if quota_rec.used_count >= quota_rec.daily_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Bạn đã sử dụng hết hạn mức trong ngày ({quota_rec.used_count}/{quota_rec.daily_limit} tasks). "
                f"Vui lòng quay lại vào ngày mai hoặc liên hệ Quản trị viên để nâng hạn mức."
            ),
        )

    locked_user = db.query(User).filter(User.id == user.id).with_for_update().first()
    quota_rec.used_count += 1
    if locked_user is not None:
        locked_user.used_quota = (locked_user.used_quota or 0) + 1
    else:
        user.used_quota = (user.used_quota or 0) + 1
    db.commit()
    return True
