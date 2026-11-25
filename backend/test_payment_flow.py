"""
Comprehensive SePay VietQR Payment Flow & Webhook Verification Test Suite:
- Authentication verification (Apikey / Bearer)
- Order creation & initial PENDING state
- Webhook transferType != 'in' ignore
- Webhook underpayment rejection
- Webhook successful processing with wallet credit
- Webhook replay idempotency (no double-credit)
- Cleanup and restoration to baseline
"""
import os
import sys

sys.path.insert(0, os.path.abspath("backend"))

from fastapi import HTTPException
from app.core.config import settings
from app.db.session import SessionLocal
from app.models.payment import Order, OrderStatus
from app.models.user import User
from app.models.platform_sync import WalletTransaction
from app.routers.payment import (
    CreateOrderRequest,
    SepayWebhookPayload,
    _verify_sepay_webhook_auth,
    check_order_status,
    create_payment_order,
    handle_sepay_webhook,
)

def run_tests():
    db = SessionLocal()
    test_user = db.query(User).filter(User.role == "STUDENT").first()
    if not test_user:
        test_user = db.query(User).first()
    assert test_user is not None, "No user found in MySQL database!"

    initial_bal = int(test_user.wallet_balance or 0)
    print(f"Testing with User: id={test_user.id}, email={test_user.email}, initial_balance={initial_bal:,} VND")

    test_order_code = "NAP999888"

    # Clean any leftover test order from previous runs
    existing = db.query(Order).filter(Order.order_code == test_order_code).first()
    if existing:
        db.delete(existing)
        db.commit()

    try:
        # 1. Test Webhook Auth Verification
        print("\n--- 1. Testing Webhook Auth Verification ---")
        orig_key = settings.SEPAY_API_KEY
        settings.SEPAY_API_KEY = "test-secret-sepay-key-12345"

        # Missing auth header -> must raise 401
        try:
            _verify_sepay_webhook_auth(None)
            assert False, "Should have raised 401 for missing header"
        except HTTPException as e:
            assert e.status_code == 401
            print("  [PASS] Missing Authorization header correctly rejected (401).")

        # Wrong key -> must raise 401
        try:
            _verify_sepay_webhook_auth("Apikey wrong-secret-key")
            assert False, "Should have raised 401 for wrong key"
        except HTTPException as e:
            assert e.status_code == 401
            print("  [PASS] Invalid API key correctly rejected (401).")

        # Correct key with Apikey prefix -> must pass
        _verify_sepay_webhook_auth("Apikey test-secret-sepay-key-12345")
        print("  [PASS] Valid 'Apikey <key>' header passed authentication.")

        # Correct key with Bearer prefix -> must pass
        _verify_sepay_webhook_auth("Bearer test-secret-sepay-key-12345")
        print("  [PASS] Valid 'Bearer <key>' header passed authentication.")

        # Restore settings
        settings.SEPAY_API_KEY = orig_key

        # 2. Test Create Order
        print("\n--- 2. Testing Order Creation ---")
        req = CreateOrderRequest(
            order_code=test_order_code,
            course_id="WALLET_TOPUP",
            course_title="Nạp tiền Ví Học Viên VietQR Napas 24/7",
            amount=50000,
            user_email=test_user.email,
            user_name=test_user.full_name or "Test User",
        )
        res1 = create_payment_order(req, test_user, db)
        assert res1["success"] is True
        assert res1["data"]["order_code"] == test_order_code
        assert res1["data"]["status"] == "PENDING"
        print(f"  [PASS] Order created: code={res1['data']['order_code']}, status={res1['data']['status']}")

        # 3. Check Order Status (Initial PENDING)
        print("\n--- 3. Testing Order Status Check (PENDING) ---")
        res2 = check_order_status(test_order_code, test_user, db)
        assert res2["status"] == "PENDING"
        print(f"  [PASS] Initial order status verified: {res2['status']}")

        valid_auth = f"Apikey {settings.SEPAY_API_KEY}" if settings.SEPAY_API_KEY else None

        # 4. Webhook: Ignore transferType != 'in'
        print("\n--- 4. Testing Webhook Non-Inbound Ignore ---")
        out_payload = SepayWebhookPayload(
            id=9999001,
            transferType="out",
            transferAmount=50000,
            content=test_order_code,
        )
        res_out = handle_sepay_webhook(out_payload, valid_auth, db)
        assert res_out.get("ignored") is True
        print("  [PASS] transferType='out' was safely ignored.")

        # 5. Webhook: Reject Underpayment
        print("\n--- 5. Testing Webhook Underpayment Rejection ---")
        under_payload = SepayWebhookPayload(
            id=9999002,
            transferType="in",
            transferAmount=20000,  # 20k < 50k
            content=test_order_code,
        )
        res_under = handle_sepay_webhook(under_payload, valid_auth, db)
        assert res_under["status"] == "UNDERPAID"
        assert res_under["success"] is False
        db.refresh(test_user)
        assert (test_user.wallet_balance or 0) == initial_bal, "Balance should not change on underpayment!"
        print("  [PASS] Underpayment rejected without modifying wallet balance.")

        # 6. Webhook: Successful Processing
        print("\n--- 6. Testing Webhook Fulfillment & Wallet Top-up ---")
        paid_payload = SepayWebhookPayload(
            id=9999003,
            gateway=settings.SEPAY_BANK or "VPBank",
            accountNumber=settings.SEPAY_ACCOUNT_NUMBER or "0000000000",
            transferType="in",
            transferAmount=50000,
            content=test_order_code,
            referenceCode="REF-999888-TOPUP",
        )
        res_paid = handle_sepay_webhook(paid_payload, valid_auth, db)
        assert res_paid["status"] == "PAID"
        assert res_paid["success"] is True

        db.refresh(test_user)
        expected_bal = initial_bal + 50000
        assert int(test_user.wallet_balance) == expected_bal, (
            f"Expected {expected_bal}, got {test_user.wallet_balance}"
        )
        print(f"  [PASS] Webhook fulfilled: wallet credited +50,000 VND -> {test_user.wallet_balance:,} VND.")

        # 7. Webhook: Idempotency Replay
        print("\n--- 7. Testing Webhook Idempotency (Replay) ---")
        res_replay = handle_sepay_webhook(paid_payload, valid_auth, db)
        assert res_replay["status"] == "PAID"
        assert res_replay.get("already_paid") is True

        db.refresh(test_user)
        assert int(test_user.wallet_balance) == expected_bal, "Replay must NOT credit wallet again!"
        print("  [PASS] Replay handled idempotently (already_paid=True, zero double-credit).")

    finally:
        # Cleanup
        print("\n--- Cleanup ---")
        order_to_del = db.query(Order).filter(Order.order_code == test_order_code).first()
        if order_to_del:
            db.delete(order_to_del)
        tx_to_del = (
            db.query(WalletTransaction)
            .filter(
                WalletTransaction.user_id == test_user.id,
                WalletTransaction.reference_code == test_order_code,
            )
            .first()
        )
        if tx_to_del:
            db.delete(tx_to_del)
        test_user.wallet_balance = initial_bal
        db.commit()
        db.refresh(test_user)
        print(f"  [PASS] Cleaned up test order and restored wallet balance to {test_user.wallet_balance:,} VND.")
        db.close()

    print("\n>>> ALL SEPAY PAYMENT FLOW & WEBHOOK TESTS PASSED (100%) <<<")


if __name__ == "__main__":
    run_tests()
