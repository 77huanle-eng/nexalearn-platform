from datetime import datetime
import enum
from sqlalchemy import Column, String, Text, Integer, DateTime, Enum
from sqlalchemy.dialects.mysql import BIGINT
from app.db.base import Base


class OrderStatus(str, enum.Enum):
    PENDING = "PENDING"
    PAID = "PAID"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class Order(Base):
    __tablename__ = "orders"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    order_code = Column(String(64), unique=True, nullable=False, index=True)
    user_id = Column(BIGINT(unsigned=True), nullable=True)
    user_email = Column(String(255), nullable=True)
    user_name = Column(String(255), nullable=True)
    course_id = Column(String(255), nullable=True)
    course_title = Column(String(255), nullable=True)
    amount = Column(Integer, default=490000, nullable=False)
    currency = Column(String(10), default="VND", nullable=False)
    status = Column(Enum(OrderStatus), default=OrderStatus.PENDING, nullable=False, index=True)
    payment_method = Column(String(64), default="SEPAY_VIETQR", nullable=False)
    bank_gateway = Column(String(64), default="SHINHAN", nullable=True)
    account_number = Column(String(64), default="0000000001", nullable=True)
    transaction_id = Column(String(128), nullable=True)
    reference_code = Column(String(128), nullable=True)
    content = Column(Text, nullable=True)
    paid_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
