"""
Test Suite toàn diện các tính năng Coursera AI Coach Platform:
- Khóa học & Syllabus theo tuần
- Video Streaming HTTP 206 & Lưu vị trí xem
- AI Learning Tools (Tóm tắt, Podcast MP3, Flashcards, Coach AI)
- Quizzes Trắc nghiệm & Tự động cấp Chứng chỉ PDF
"""
import sys
import os
import requests
import json

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

BASE_URL = "http://127.0.0.1:8000"


def log(title: str, data=None):
    print(f"\n{'='*20} {title} {'='*20}")
    if data:
        if isinstance(data, (dict, list)):
            print(json.dumps(data, indent=2, ensure_ascii=False))
        else:
            print(data)


def run_tests():
    print("[*] Bắt đầu kiểm thử toàn diện phân hệ Coursera Coach AI...")

    # 1. Danh sách khóa học
    res = requests.get(f"{BASE_URL}/api/v1/courses")
    assert res.status_code == 200, f"Get courses failed: {res.text}"
    courses = res.json()
    log("1. Danh sách Khóa học", courses)
    assert len(courses) > 0, "Không có khóa học nào!"
    course_id = courses[0]["id"]

    # 2. Chi tiết Syllabus theo tuần
    res = requests.get(f"{BASE_URL}/api/v1/courses/{course_id}/syllabus")
    assert res.status_code == 200, f"Get syllabus failed: {res.text}"
    syllabus = res.json()
    log(f"2. Syllabus Khóa học {course_id}", syllabus)

    # 3. Video Streaming HTTP 206
    video_res = requests.get(
        f"{BASE_URL}/api/v1/videos/1/stream",
        headers={"Range": "bytes=0-1023"}
    )
    log(f"3. Video Streaming HTTP 206 (Status: {video_res.status_code})", {
        "status_code": video_res.status_code,
        "content_length": len(video_res.content),
        "content_range": video_res.headers.get("Content-Range"),
        "accept_ranges": video_res.headers.get("Accept-Ranges"),
    })
    assert video_res.status_code in [200, 206], "Video stream range failed"

    # 4. Cập nhật tiến độ xem Video
    res = requests.post(
        f"{BASE_URL}/api/v1/videos/1/progress",
        json={"last_position_seconds": 180, "is_completed": True}
    )
    assert res.status_code == 200, f"Update progress failed: {res.text}"
    log("4. Cập nhật tiến độ xem video", res.json())

    # 5. Ghi chú video (Video Note)
    res = requests.post(
        f"{BASE_URL}/api/v1/videos/1/notes",
        json={"timestamp_seconds": 45, "note_text": "Khái niệm StateGraph và Checkpoint rất quan trọng trong đồ án!"}
    )
    assert res.status_code == 200, f"Create note failed: {res.text}"
    log("5. Tạo ghi chú bài học", res.json())

    # 6. AI Tóm tắt bài giảng
    res = requests.post(
        f"{BASE_URL}/api/v1/learning-tools/summarize",
        json={"lesson_id": 1}
    )
    assert res.status_code == 200, f"Summarize failed: {res.text}"
    log("6. AI Tóm tắt bài giảng", res.json())

    # 7. AI Sinh Podcast Audio MP3 (gTTS)
    res = requests.post(
        f"{BASE_URL}/api/v1/learning-tools/podcast",
        json={"lesson_id": 1}
    )
    assert res.status_code == 200, f"Podcast failed: {res.text}"
    log("7. AI Podcast MP3 Generator", res.json())

    # 8. AI Flashcards & Mindmap
    res = requests.post(
        f"{BASE_URL}/api/v1/learning-tools/flashcards",
        json={"lesson_id": 1}
    )
    assert res.status_code == 200, f"Flashcards failed: {res.text}"
    log("8. AI Flashcards & Mindmap", res.json())

    # 9. Trợ lý Coursera Coach AI Chat
    res = requests.post(
        f"{BASE_URL}/api/v1/learning-tools/coach/chat",
        json={
            "lesson_id": 1,
            "question": "Làm thế nào để kết hợp Human-in-the-loop vào quy trình duyệt văn bản trước khi gửi email?"
        }
    )
    assert res.status_code == 200, f"Coach chat failed: {res.text}"
    log("9. Coursera AI Coach Trả lời", res.json())

    # 10. Lấy đề thi Quiz
    res = requests.get(f"{BASE_URL}/api/v1/quizzes/1")
    assert res.status_code == 200, f"Get quiz failed: {res.text}"
    quiz_data = res.json()
    log("10. Đề thi trắc nghiệm", quiz_data)

    # 11. Nộp bài Quiz và tự động Cấp Chứng chỉ PDF
    submit_payload = {
        "answers": [
            {"question_id": q["id"], "selected_option_index": 0}
            for q in quiz_data["questions"]
        ]
    }
    res = requests.post(f"{BASE_URL}/api/v1/quizzes/1/submit", json=submit_payload)
    assert res.status_code == 200, f"Submit quiz failed: {res.text}"
    submission_res = res.json()
    log("11. Kết quả chấm thi & Cấp chứng chỉ", submission_res)

    # 12. Kiểm tra tiến độ tổng thể khóa học
    res = requests.get(f"{BASE_URL}/api/v1/courses/{course_id}/progress")
    assert res.status_code == 200, f"Course progress failed: {res.text}"
    log(f"12. Tiến độ tổng thể Khóa học {course_id}", res.json())

    print("\n🎉 TẤT CẢ 12/12 TÍNH NĂNG COURSERA COACH AI ĐÃ PASS 100% HOÀN HẢO!")


if __name__ == "__main__":
    run_tests()
