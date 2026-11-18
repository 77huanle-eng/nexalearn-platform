"""
Certificate Integrity Service: Quản lý chữ ký HMAC-SHA256 xác thực văn bằng và chứng chỉ số.
"""
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.core.pqc_crypto import PQCCryptoEngine


class PQCService:
    @classmethod
    def issue_certificate_stamp(
        cls,
        student_id: int,
        student_name: str,
        course_id: int,
        course_name: str,
        completion_date: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Tạo chữ ký HMAC-SHA256 trên metadata chuẩn hóa của chứng chỉ."""
        cert_uuid = str(uuid.uuid4())
        date_str = completion_date or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

        metadata = {
            "certificate_id": cert_uuid,
            "institution": "HUTECH Institute of AI & Applied Engineering",
            "student_id": student_id,
            "student_name": student_name,
            "course_id": course_id,
            "course_title": course_name,
            "issued_at": date_str,
            "algorithm": PQCCryptoEngine.ALGORITHM,
        }

        signature = PQCCryptoEngine.sign_payload(metadata)

        return {
            "certificate_uuid": cert_uuid,
            "metadata": metadata,
            "signature": signature,
            "algorithm": PQCCryptoEngine.ALGORITHM,
            "is_tamper_evident": True,
        }

    @classmethod
    def verify_certificate_stamp(
        cls,
        payload: Dict[str, Any],
        signature: str,
    ) -> Dict[str, Any]:
        """Xác thực chữ ký HMAC-SHA256 của chứng chỉ trên payload chuẩn hóa."""
        is_valid = PQCCryptoEngine.verify_signature(payload=payload, signature=signature)
        return {
            "valid": is_valid,
            "algorithm": PQCCryptoEngine.ALGORITHM,
        }
