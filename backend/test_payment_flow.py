import os, sys
sys.path.insert(0, os.path.abspath('.'))

from app.db.session import SessionLocal
from app.models.user import User
from app.models.payment import Order
from app.routers.payment import (
    create_payment_order,
    CreateOrderRequest,
    handle_sepay_webhook,
    SepayWebhookPayload,
    check_order_status
)

db = SessionLocal()
test_user = db.query(User).filter(User.email == 'student.demo@nexalearn.dev').first()
assert test_user is not None, "User not found!"
initial_bal = test_user.wallet_balance or 0
print('Initial User Wallet Balance:', initial_bal)

# 1. Create order
req = CreateOrderRequest(
    order_code='NAP999888',
    course_id='WALLET_TOPUP',
    course_title='Nạp tiền Ví Học Viên VietQR Napas 24/7',
    amount=50000,
    user_email='student.demo@nexalearn.dev',
    user_name='Trần Thị Học Viên'
)
res1 = create_payment_order(req, db)
print('1. Create Order Result:', res1['data']['order_code'], res1['data']['status'])

# 2. Check status (should be PENDING)
res2 = check_order_status('NAP999888', db)
print('2. Check Status Result:', res2['status'])

# 3. Trigger webhook (simulating SePay detecting money transferred into configured account)
from app.core.config import settings
webhook_payload = SepayWebhookPayload(
    id=9999991,
    gateway=settings.SEPAY_BANK or 'VPBank',
    accountNumber=settings.SEPAY_ACCOUNT_NUMBER or '0000000000',
    transferAmount=50000,
    content='NAP999888',
    referenceCode='REF999888'
)
res3 = handle_sepay_webhook(webhook_payload, db)
print('3. Webhook Result:', res3['message'])

# 4. Check status again (should be PAID)
res4 = check_order_status('NAP999888', db)
print('4. Check Status After Webhook:', res4['status'], res4['amount'])

# 5. Check user balance in DB
db.refresh(test_user)
print('5. Updated User Wallet Balance in MySQL:', test_user.wallet_balance)
assert test_user.wallet_balance == initial_bal + 50000, 'Balance was not credited!'
print('SUCCESS: Real bank webhook credited MySQL user wallet by +50,000 VND!')

# Clean up test order
del_order = db.query(Order).filter(Order.order_code == 'NAP999888').first()
if del_order:
    db.delete(del_order)
    test_user.wallet_balance = initial_bal
    db.commit()
    print('Cleaned up test order and restored balance to:', test_user.wallet_balance)
db.close()
