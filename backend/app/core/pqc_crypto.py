"""
Cryptographic Signing & Integrity Verification Engine (HMAC-SHA256).
Uses canonical JSON serialization and constant-time HMAC-SHA256 verification
keyed by `settings.SECRET_KEY`.
"""
import hashlib
import hmac
import json
from typing import Any, Dict, Optional

from app.core.config import settings


class PQCCryptoEngine:
    """Cryptographic payload signing and verification engine using HMAC-SHA256."""

    ALGORITHM = "HMAC-SHA256"

    @classmethod
    def _resolve_signing_key(cls, secret_key: Optional[str] = None) -> bytes:
        raw_key = (secret_key if secret_key is not None else settings.SECRET_KEY) or ""
        raw_key = raw_key.strip()
        if not raw_key:
            raise RuntimeError("SECRET_KEY is not configured for HMAC-SHA256 signing.")
        return raw_key.encode("utf-8")

    @classmethod
    def canonicalize_payload(cls, payload: Dict[str, Any]) -> bytes:
        """Serialize payload into deterministic canonical UTF-8 JSON bytes."""
        if not isinstance(payload, dict):
            raise TypeError("Payload must be a dictionary.")
        return json.dumps(
            payload,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=False,
        ).encode("utf-8")

    @classmethod
    def sign_payload(cls, payload: Dict[str, Any], secret_key: Optional[str] = None) -> str:
        """Sign canonical payload bytes using HMAC-SHA256 and return hex digest."""
        key_bytes = cls._resolve_signing_key(secret_key)
        canonical_bytes = cls.canonicalize_payload(payload)
        return hmac.new(key_bytes, canonical_bytes, hashlib.sha256).hexdigest()

    @classmethod
    def verify_signature(
        cls,
        payload: Dict[str, Any],
        signature: str,
        secret_key: Optional[str] = None,
    ) -> bool:
        """Verify HMAC-SHA256 signature over canonical payload using constant-time comparison."""
        if not isinstance(signature, str) or not signature.strip():
            return False
        expected_signature = cls.sign_payload(payload, secret_key=secret_key)
        return hmac.compare_digest(expected_signature, signature.strip())
