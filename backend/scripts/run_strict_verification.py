import sys
import json
import requests

import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from app.db.session import SessionLocal
from app.models.user import User
from app.models.course import Course, CourseModule, Lesson, Enrollment
from app.models.payment import Order
from app.models.platform_sync import WalletTransaction, LearningActivityEvent
from app.models.video import VideoProgress
from app.core.security import get_password_hash
from app.services.course_service import CourseService

BASE_URL = "http://127.0.0.1:8000"

def get_db():
    return SessionLocal()

def clean_user_16():
    db = get_db()
    try:
        db.query(Enrollment).filter(Enrollment.user_id == 16).delete()
        db.query(Order).filter(Order.user_id == 16).delete()
        db.query(WalletTransaction).filter(WalletTransaction.user_id == 16).delete()
        db.query(VideoProgress).filter(VideoProgress.user_id == 16).delete()
        db.query(LearningActivityEvent).filter(LearningActivityEvent.user_id == 16).delete()
        u = db.query(User).filter(User.id == 16).first()
        if u:
            u.wallet_balance = 1500000
            u.hashed_password = get_password_hash("123456")
        db.commit()
    finally:
        db.close()

def run_verification():
    print("=" * 60)
    print("STARTING STRICT ENROLLMENT GATING LIVE END-TO-END VERIFICATION")
    print("=" * 60)
    
    # Clean baseline setup
    clean_user_16()
    
    db = get_db()
    try:
        user_16 = db.query(User).filter(User.id == 16).first()
        assert user_16 is not None, "User 16 not found"
        print(f"TARGET USER: ID={user_16.id}, Email={user_16.email}, Role={user_16.role}")
        
        # 0. Baseline DB check
        initial_enr_cnt = db.query(Enrollment).filter(Enrollment.user_id == 16).count()
        print(f"[MySQL] Verified baseline enrollments for user 16: {initial_enr_cnt} rows")
        assert initial_enr_cnt == 0, f"Expected 0 enrollments initially, found {initial_enr_cnt}"
    finally:
        db.close()
    
    # Login via API
    login_res = requests.post(
        f"{BASE_URL}/api/v1/auth/login",
        json={"username": "77huanle@gmail.com", "password": "123456"},
        timeout=10
    )
    print(f"\n[Auth] POST /api/v1/auth/login -> Status: {login_res.status_code}")
    assert login_res.status_code == 200, f"Login failed: {login_res.text}"
    token = login_res.json().get("access_token")
    assert token, "No access token in login response"
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    print(f"[Auth] Acquired bearer token: {token[:30]}...")
    
    print("\n" + "=" * 50)
    print("STEP 2: LIVE UNENROLLED VERIFICATION (USER 16, 0 ENROLLMENTS)")
    print("=" * 50)
    
    # 2a. GET /api/v1/courses
    r_courses = requests.get(f"{BASE_URL}/api/v1/courses", headers=headers, timeout=10)
    print(f"[API] GET /api/v1/courses -> Status: {r_courses.status_code}")
    assert r_courses.status_code == 200, f"Unexpected status {r_courses.status_code}"
    courses_data = r_courses.json()
    course_list = courses_data.get("courses", courses_data) if isinstance(courses_data, dict) else courses_data
    enrolled_courses = [c for c in course_list if c.get("is_enrolled") is True]
    non_zero_progress = [c for c in course_list if (c.get("progress") or 0) > 0]
    print(f"[API] Total courses returned: {len(course_list)}")
    print(f"[API] Enrolled courses count: {len(enrolled_courses)}")
    print(f"[API] Courses with progress > 0.0: {len(non_zero_progress)}")
    assert len(enrolled_courses) == 0, f"Expected 0 enrolled courses, found {len(enrolled_courses)}"
    assert len(non_zero_progress) == 0, f"Expected 0 courses with progress > 0, found {len(non_zero_progress)}"
    print("-> PASS: All courses return is_enrolled: false and progress: 0.0")
    
    # 2b. GET /api/v1/videos/lessons/15
    r_lesson15 = requests.get(f"{BASE_URL}/api/v1/videos/lessons/15", headers=headers, timeout=10)
    print(f"\n[API] GET /api/v1/videos/lessons/15 -> Status: {r_lesson15.status_code}")
    print(f"[API] GET /api/v1/videos/lessons/15 -> Body: {r_lesson15.text}")
    assert r_lesson15.status_code == 403, f"Expected 403, got {r_lesson15.status_code}"
    assert r_lesson15.json().get("detail") == "Bạn cần đăng ký khóa học này để truy cập nội dung bài giảng."
    print("-> PASS: Returns HTTP 403 Forbidden with exact detail: 'Bạn cần đăng ký khóa học này để truy cập nội dung bài giảng.'")
    
    # 2c. POST /api/v1/videos/lessons/15/progress
    r_prog = requests.post(
        f"{BASE_URL}/api/v1/videos/lessons/15/progress",
        headers=headers,
        json={"progress_percentage": 100, "completed": True},
        timeout=10
    )
    print(f"\n[API] POST /api/v1/videos/lessons/15/progress -> Status: {r_prog.status_code}")
    print(f"[API] POST /api/v1/videos/lessons/15/progress -> Body: {r_prog.text}")
    assert r_prog.status_code == 403, f"Expected 403, got {r_prog.status_code}"
    assert r_prog.json().get("detail") == "Bạn cần đăng ký khóa học này để truy cập nội dung bài giảng."
    print("-> PASS: Returns HTTP 403 Forbidden")
    
    # 2d. GET /api/v1/learning-tools/podcast/15
    r_pod = requests.get(f"{BASE_URL}/api/v1/learning-tools/podcast/15", headers=headers, timeout=10)
    print(f"\n[API] GET /api/v1/learning-tools/podcast/15 -> Status: {r_pod.status_code}")
    print(f"[API] GET /api/v1/learning-tools/podcast/15 -> Body: {r_pod.text}")
    assert r_pod.status_code == 403, f"Expected 403, got {r_pod.status_code}"
    assert r_pod.json().get("detail") == "Bạn cần đăng ký khóa học này để sử dụng công cụ học tập."
    print("-> PASS: Returns HTTP 403 Forbidden")
    
    # 2e. CourseService.sync_enrollment_and_rewards direct call
    print("\n[Service] Calling CourseService.sync_enrollment_and_rewards directly on unenrolled course 9...")
    db = get_db()
    try:
        sync_result = CourseService.sync_enrollment_and_rewards(
            db=db,
            user_id=16,
            course_id=9,
            activity_type="LESSON_COMPLETE",
            lesson_id=15,
        )
        print(f"[Service] CourseService.sync_enrollment_and_rewards return value: {sync_result}")
        assert sync_result is None, f"Expected None, got {sync_result}"
        
        enr_after_sync = db.query(Enrollment).filter(Enrollment.user_id == 16).count()
        print(f"[MySQL] Enrollments count in MySQL after sync call: {enr_after_sync}")
        assert enr_after_sync == 0, f"Expected 0 enrollments, found {enr_after_sync}"
    finally:
        db.close()
    print("-> PASS: CourseService.sync_enrollment_and_rewards returns None and does NOT insert any Enrollment row")
    
    print("\n" + "=" * 50)
    print("STEP 3: LIVE ENROLLED VERIFICATION (USER 16, COURSE 9)")
    print("=" * 50)
    
    # 3a. POST /api/v1/payment/pay-with-wallet for course 9
    r_pay = requests.post(
        f"{BASE_URL}/api/v1/payment/pay-with-wallet",
        headers=headers,
        json={"course_ids": [9]},
        timeout=10
    )
    print(f"[API] POST /api/v1/payment/pay-with-wallet -> Status: {r_pay.status_code}")
    print(f"[API] POST /api/v1/payment/pay-with-wallet -> Body: {r_pay.text}")
    assert r_pay.status_code == 200, f"Expected 200, got {r_pay.status_code}"
    pay_data = r_pay.json()
    order_code = pay_data.get("order_code")
    print(f"[API] Enrollment order code created: {order_code}")
    assert pay_data.get("status") == "PAID"
    assert 9 in pay_data.get("enrolled_course_ids", [])
    
    # Check MySQL DB
    db = get_db()
    try:
        enr_c9 = db.query(Enrollment).filter(Enrollment.user_id == 16, Enrollment.course_id == 9).first()
        assert enr_c9 is not None, "Enrollment for course 9 not found in DB"
        print(f"[MySQL] Course 9 enrollment row confirmed: id={enr_c9.id}, status={enr_c9.status}, progress={enr_c9.progress_percent}")
    finally:
        db.close()
    print("-> PASS: POST /api/v1/payment/pay-with-wallet returned 200 and created Enrollment row")
    
    # 3b. GET /api/v1/courses
    r_courses_enrolled = requests.get(f"{BASE_URL}/api/v1/courses", headers=headers, timeout=10)
    print(f"\n[API] GET /api/v1/courses -> Status: {r_courses_enrolled.status_code}")
    assert r_courses_enrolled.status_code == 200
    courses_enrolled_data = r_courses_enrolled.json()
    c_list = courses_enrolled_data.get("courses", courses_enrolled_data) if isinstance(courses_enrolled_data, dict) else courses_enrolled_data
    c9_api = next((c for c in c_list if c.get("id") == 9), None)
    assert c9_api is not None, "Course 9 not found in API list"
    print(f"[API] Course 9 in courses list: title='{c9_api.get('title')}', is_enrolled={c9_api.get('is_enrolled')}, progress={c9_api.get('progress')}")
    assert c9_api.get("is_enrolled") is True, "Course 9 is_enrolled should be True"
    print("-> PASS: Course 9 now returns is_enrolled: true")
    
    # 3c. GET /api/v1/videos/lessons/15
    r_lesson15_enrolled = requests.get(f"{BASE_URL}/api/v1/videos/lessons/15", headers=headers, timeout=30)
    print(f"\n[API] GET /api/v1/videos/lessons/15 -> Status: {r_lesson15_enrolled.status_code}")
    assert r_lesson15_enrolled.status_code == 200, f"Expected 200, got {r_lesson15_enrolled.status_code}"
    l15_data = r_lesson15_enrolled.json()
    print(f"[API] Lesson 15 content: id={l15_data.get('id')}, title='{l15_data.get('title')}', video_url='{l15_data.get('video_url')}'")
    assert l15_data.get("id") == 15, "Lesson ID mismatch"
    print("-> PASS: GET /api/v1/videos/lessons/15 returns HTTP 200 with video and lesson content")
    
    # 3d. POST /api/v1/videos/lessons/15/progress
    r_prog_enrolled = requests.post(
        f"{BASE_URL}/api/v1/videos/lessons/15/progress",
        headers=headers,
        json={"progress_percentage": 100, "completed": True},
        timeout=10
    )
    print(f"\n[API] POST /api/v1/videos/lessons/15/progress -> Status: {r_prog_enrolled.status_code}")
    print(f"[API] POST /api/v1/videos/lessons/15/progress -> Body: {r_prog_enrolled.text}")
    assert r_prog_enrolled.status_code == 200, f"Expected 200, got {r_prog_enrolled.status_code}"
    prog_data = r_prog_enrolled.json()
    assert prog_data.get("success") is True
    assert prog_data.get("is_completed") is True
    print("-> PASS: POST /api/v1/videos/lessons/15/progress succeeds with 200 and updates progress to 100%")
    
    # 3e. CLEAN UP
    print("\n" + "=" * 50)
    print("CLEANING UP TEST DATA TO BASELINE")
    print("=" * 50)
    clean_user_16()
    
    # Verification of clean baseline in MySQL
    db = get_db()
    try:
        clean_enr = db.query(Enrollment).filter(Enrollment.user_id == 16).count()
        clean_orders = db.query(Order).filter(Order.user_id == 16).count()
        clean_txs = db.query(WalletTransaction).filter(WalletTransaction.user_id == 16).count()
        clean_prog = db.query(VideoProgress).filter(VideoProgress.user_id == 16).count()
        clean_bal = db.query(User).filter(User.id == 16).first().wallet_balance
        
        print(f"[MySQL Clean Baseline] Enrollments rows: {clean_enr}")
        print(f"[MySQL Clean Baseline] Orders rows: {clean_orders}")
        print(f"[MySQL Clean Baseline] Wallet Transactions rows: {clean_txs}")
        print(f"[MySQL Clean Baseline] Video Progress rows: {clean_prog}")
        print(f"[MySQL Clean Baseline] User 16 Wallet Balance: {clean_bal:,} ₫")
        
        assert clean_enr == 0, f"Expected 0 enrollments, found {clean_enr}"
        assert clean_orders == 0, f"Expected 0 orders, found {clean_orders}"
        assert clean_txs == 0, f"Expected 0 transactions, found {clean_txs}"
        assert clean_prog == 0, f"Expected 0 progress records, found {clean_prog}"
        assert clean_bal == 1500000, f"Expected 1,500,000 balance, found {clean_bal}"
    finally:
        db.close()
    print("-> PASS: User 16 and MySQL returned cleanly to pristine baseline (0 enrollments, 0 orders, 0 progress)")
    
    print("\n" + "=" * 60)
    print("ALL LIVE END-TO-END VERIFICATION CHECKS PASSED PERFECTLY!")
    print("=" * 60)

if __name__ == "__main__":
    run_verification()
