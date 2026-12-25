import json
import os
from typing import List, Optional, Tuple, Union
from urllib.parse import quote_plus
from pydantic_settings import BaseSettings
from pydantic import PrivateAttr, field_validator, model_validator

# Kho lưu trữ khóa bí mật nằm ngoài thư mục dự án (không bao giờ lọt vào code/Git)
_EXTERNAL_SECRETS_FILE = os.path.join(os.path.expanduser("~"), ".nexalearn", "secrets.env")


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    DEBUG: bool = False
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "NexaLearn AI Platform"

    # MySQL
    DB_HOST: str = "127.0.0.1"
    DB_PORT: int = 3306
    DB_USER: str = "root"
    DB_PASSWORD: str = ""
    DB_NAME: str = "ai_agent_platform"
    DB_SSL: bool = False

    # Security
    SECRET_KEY: str = "dev-secret-key-change-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    REFRESH_TOKEN_EXPIRE_MINUTES: int = 10080  # 7 days

    # CORS
    CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]

    # Anthropic Claude (Primary Single-Provider AI)
    ANTHROPIC_API_KEY: str = ""
    ANTHROPIC_BASE_URL: str = ""
    ANTHROPIC_FAST_MODEL: str = "claude-3-5-haiku-latest"
    ANTHROPIC_REASONING_MODEL: str = "claude-3-5-sonnet-latest"

    # Gemini (Deprecated: kept for backwards compatibility)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    # Native Backend Automation (Disabled n8n, 100% Native Backend Processing)
    USE_N8N: bool = False
    PREFER_DIRECT_LLM: bool = True
    N8N_WEBHOOK_URL: str = "http://localhost:5888/webhook/ai-agent-delivery"
    N8N_AI_HUB_WEBHOOK_URL: str = "http://localhost:5888/webhook/claude-ai-hub"
    N8N_WEBHOOK_SECRET: str = ""

    # SePay Payment Gateway
    SEPAY_BANK: str = "VPBank"
    SEPAY_ACCOUNT_NUMBER: str = ""
    SEPAY_ACCOUNT_NAME: str = ""
    SEPAY_API_KEY: str = ""
    SEPAY_SANDBOX_API_URL: str = "https://userapi-sandbox.sepay.vn/v2"

    # Optional SMTP Delivery
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_USE_TLS: bool = True

    # OAuth 2.0 Social Login & Account Linking (Google, Facebook, Apple)
    FRONTEND_URL: str = "http://localhost:5173"
    BACKEND_URL: str = "http://127.0.0.1:8000"
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = ""
    FACEBOOK_CLIENT_ID: str = ""
    FACEBOOK_CLIENT_SECRET: str = ""
    FACEBOOK_REDIRECT_URI: str = ""
    APPLE_CLIENT_ID: str = ""
    APPLE_CLIENT_SECRET: str = ""
    APPLE_REDIRECT_URI: str = ""

    # Storage
    ARTIFACTS_DIR: str = "./storage/artifacts"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: Union[List[str], str]) -> List[str]:
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return []
            if raw.startswith("["):
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, list):
                        return [str(o).strip() for o in parsed if str(o).strip()]
                except ValueError:
                    pass
            return [origin.strip() for origin in raw.split(",") if origin.strip()]
        return [str(o).strip() for o in value if str(o).strip()]

    @model_validator(mode="after")
    def _validate_production_secrets(self) -> "Settings":
        # Tự động nhận cấu hình MySQL từ Railway (MYSQLHOST / MYSQLPORT / MYSQLUSER / MYSQLPASSWORD / MYSQLDATABASE / MYSQL_URL)
        railway_host = (os.getenv("MYSQLHOST") or "").strip()
        railway_url = (os.getenv("MYSQL_URL") or os.getenv("DATABASE_URL") or "").strip()
        if self.DB_HOST in ("127.0.0.1", "localhost") and railway_host:
            self.DB_HOST = railway_host
            if os.getenv("MYSQLPORT"):
                try:
                    self.DB_PORT = int(os.getenv("MYSQLPORT", "3306"))
                except ValueError:
                    pass
            if os.getenv("MYSQLUSER"):
                self.DB_USER = os.getenv("MYSQLUSER", self.DB_USER)
            if os.getenv("MYSQLPASSWORD") is not None:
                self.DB_PASSWORD = os.getenv("MYSQLPASSWORD", "")
            if os.getenv("MYSQLDATABASE"):
                self.DB_NAME = os.getenv("MYSQLDATABASE", self.DB_NAME)
        elif self.DB_HOST in ("127.0.0.1", "localhost") and railway_url.startswith("mysql"):
            from urllib.parse import urlparse, unquote

            parsed = urlparse(railway_url)
            if parsed.hostname:
                self.DB_HOST = parsed.hostname
            if parsed.port:
                self.DB_PORT = int(parsed.port)
            if parsed.username:
                self.DB_USER = unquote(parsed.username)
            if parsed.password is not None:
                self.DB_PASSWORD = unquote(parsed.password)
            if parsed.path and parsed.path.strip("/"):
                self.DB_NAME = parsed.path.strip("/")
            if "ssl" in (parsed.query or "").lower():
                self.DB_SSL = True

        # Tự động bật SSL TLS cho các nhà cung cấp MySQL Cloud miễn phí (TiDB Cloud, Aiven, PlanetScale...)
        host_lower = (self.DB_HOST or "").lower()
        if any(
            suffix in host_lower
            for suffix in ("tidbcloud.com", "aivencloud.com", "psdb.cloud", "rds.amazonaws.com")
        ):
            self.DB_SSL = True

        # Tự động cập nhật FRONTEND_URL / BACKEND_URL / CORS_ORIGINS trên Render / HF Spaces / Railway
        public_origin = ""
        railway_domain = (os.getenv("RAILWAY_PUBLIC_DOMAIN") or "").strip()
        render_url = (os.getenv("RENDER_EXTERNAL_URL") or "").strip().rstrip("/")
        hf_host = (os.getenv("SPACE_HOST") or "").strip()
        if render_url:
            public_origin = render_url
        elif hf_host:
            public_origin = f"https://{hf_host}"
        elif railway_domain:
            public_origin = f"https://{railway_domain}"

        if public_origin:
            if self.FRONTEND_URL.startswith("http://localhost") or self.FRONTEND_URL.startswith("http://127.0.0.1"):
                self.FRONTEND_URL = public_origin
            if self.BACKEND_URL.startswith("http://localhost") or self.BACKEND_URL.startswith("http://127.0.0.1"):
                self.BACKEND_URL = public_origin
            if isinstance(self.CORS_ORIGINS, list) and public_origin not in self.CORS_ORIGINS:
                self.CORS_ORIGINS.append(public_origin)

        env = (self.ENVIRONMENT or "").strip().lower()
        if env in ("production", "prod"):
            if (
                not self.SECRET_KEY
                or self.SECRET_KEY == "dev-secret-key-change-in-production"
                or len(self.SECRET_KEY) < 32
            ):
                raise ValueError(
                    "SECRET_KEY must be set to a strong (>=32 chars) secret in production."
                )
        return self

    _resolved_db_key: Optional[Tuple[str, str, int, str, str, str]] = PrivateAttr(default=None)
    _resolved_db_uri: Optional[str] = PrivateAttr(default=None)

    def _build_db_uri(self, password: str) -> str:
        user = quote_plus(self.DB_USER)
        pwd_str = f":{quote_plus(password)}" if password else ""
        return (
            f"mysql+pymysql://{user}{pwd_str}"
            f"@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"
            f"?charset=utf8mb4"
        )

    def _resolve_db_uri(self) -> str:
        env = (self.ENVIRONMENT or "").strip().lower()
        cache_key = (
            env,
            self.DB_HOST,
            self.DB_PORT,
            self.DB_USER,
            self.DB_PASSWORD,
            self.DB_NAME,
        )
        if self._resolved_db_uri is not None and self._resolved_db_key == cache_key:
            return self._resolved_db_uri

        resolved_pwd = self.DB_PASSWORD or ""
        if env == "development" and self.DB_HOST in ("127.0.0.1", "localhost") and resolved_pwd:
            try:
                import pymysql

                conn = pymysql.connect(
                    host=self.DB_HOST,
                    port=self.DB_PORT,
                    user=self.DB_USER,
                    password=resolved_pwd,
                    connect_timeout=1,
                )
                conn.close()
            except Exception as exc:
                err_code = exc.args[0] if getattr(exc, "args", None) else None
                if err_code == 1045:
                    try:
                        conn = pymysql.connect(
                            host=self.DB_HOST,
                            port=self.DB_PORT,
                            user=self.DB_USER,
                            password="",
                            connect_timeout=1,
                        )
                        conn.close()
                        resolved_pwd = ""
                    except Exception:
                        pass

        uri = self._build_db_uri(resolved_pwd)
        self._resolved_db_key = cache_key
        self._resolved_db_uri = uri
        return uri

    @property
    def SQLALCHEMY_DATABASE_URI(self) -> str:
        return self._resolve_db_uri()

    model_config = {
        "env_file": (
            os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".env"),
            _EXTERNAL_SECRETS_FILE,
        ),
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


settings = Settings()
