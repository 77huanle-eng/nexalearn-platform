"""Isolated HTTP regression tests. Never use the deployed database or payment providers."""
import asyncio
import os
from datetime import datetime, timedelta
from pathlib import Path
import secrets
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

os.environ.update(
    ENVIRONMENT="testing", SECRET_KEY=secrets.token_urlsafe(48), ANTHROPIC_API_KEY="",
    GEMINI_API_KEY="", SMTP_HOST="", SEPAY_API_KEY=secrets.token_urlsafe(24),
    SEPAY_ACCOUNT_NUMBER="0000000000", FRONTEND_URL="https://nexalearn.example.test",
)

import httpx
from sqlalchemy import create_engine, event, func, select
from sqlalchemy.dialects.mysql import BIGINT, LONGTEXT, MEDIUMTEXT
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.security import create_access_token, get_password_hash
from app.db.session import get_db
from app.main import app
from app.models import Base, Certificate, Course, CourseModule, Enrollment, Lesson, Quiz, QuizQuestion, QuizSubmission, User, UserRole, VideoAsset, VideoSubtitle
from app.models.course import LessonType
from app.models.platform_sync import LearningActivityEvent
from app.routers import videos
from app.services import certificate_generator


@compiles(BIGINT, "sqlite")
def sqlite_integer(type_, compiler, **kwargs):
    return "INTEGER"


@compiles(LONGTEXT, "sqlite")
@compiles(MEDIUMTEXT, "sqlite")
def sqlite_text(type_, compiler, **kwargs):
    return "TEXT"


class LMSRegressionTest(unittest.TestCase):
    def setUp(self):
        self.sandbox = TemporaryDirectory()
        self.addCleanup(self.sandbox.cleanup)
        self.root = Path(self.sandbox.name)
        self.db_engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})

        @event.listens_for(self.db_engine, "connect")
        def enable_foreign_keys(connection, _record):
            connection.execute("PRAGMA foreign_keys = ON")

        self.addCleanup(self.db_engine.dispose)
        Base.metadata.create_all(self.db_engine)
        self.sessions = sessionmaker(bind=self.db_engine, autoflush=False)
        self.password = secrets.token_urlsafe(20)
        with self.sessions.begin() as db:
            teacher = User(email="teacher@example.test", full_name="Giảng viên QA",
                           hashed_password=get_password_hash(self.password), role=UserRole.INSTRUCTOR)
            self.student = User(email="student@example.test", full_name="Học viên QA",
                                hashed_password=get_password_hash(self.password), role=UserRole.STUDENT)
            free = Course(title="Excel QA", slug="excel-qa", instructor=teacher,
                          price=0, original_price=0, is_free=True)
            module = CourseModule(course=free, title="Dữ liệu", week_number=1)
            video = Lesson(module=module, lesson_order=1, title="Xem PivotTable",
                           lesson_type=LessonType.VIDEO, duration_seconds=10)
            asset = VideoAsset(lesson=video, file_path="storage/videos/qa.mp4", duration_seconds=10)
            reading = Lesson(module=module, lesson_order=2, title="Đọc tài liệu", lesson_type=LessonType.READING)
            quiz_lesson = Lesson(module=module, lesson_order=3, title="Quiz Excel", lesson_type=LessonType.QUIZ)
            quiz = Quiz(lesson=quiz_lesson, title="Excel Quiz", passing_score_percent=80)
            question = QuizQuestion(quiz=quiz, question_text="PivotTable dùng để làm gì?",
                                    options=["Tổng hợp", "Nén ảnh"], correct_option_index=0)
            paid = Course(title="React QA", slug="react-qa", instructor=teacher,
                          price=399000, original_price=499000, is_free=False)
            paid_module = CourseModule(course=paid, title="Component", week_number=1)
            paid_lesson = Lesson(module=paid_module, lesson_order=1, title="Quiz React", lesson_type=LessonType.QUIZ)
            paid_quiz = Quiz(lesson=paid_lesson, title="React test")
            db.add_all([self.student, question, asset, reading, paid_quiz])
            db.flush()
            self.student_id = self.student.id
            self.ids = dict(teacher=teacher.id, course=free.id, video=video.id, asset=asset.id, reading=reading.id,
                            quiz_lesson=quiz_lesson.id, quiz=quiz.id, question=question.id,
                            paid=paid.id, paid_quiz=paid_quiz.id)

        def override():
            with self.sessions() as db:
                yield db

        app.dependency_overrides[get_db] = override
        self.addCleanup(app.dependency_overrides.pop, get_db, None)
        if os.getenv("NEXALEARN_QA_INLINE") == "1":
            # Managed sandboxes can block asyncio's cross-thread wakeup socket.
            async def inline_sync(func, *args, **kwargs):
                return func(*args)
            thread_patch = patch("anyio.to_thread.run_sync", side_effect=inline_sync)
            thread_patch.start()
            self.addCleanup(thread_patch.stop)
        self.headers = {"Authorization": f"Bearer {create_access_token({'sub': str(self.student_id), 'sv': 0})}"}

    def request(self, method, path, **options):
        options.setdefault("headers", self.headers)

        async def send():
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app, raise_app_exceptions=True),
                                         base_url="http://testserver") as client:
                return await client.request(method, "/api/v1" + path, **options)

        return asyncio.run(send())

    def get(self, path, **options):
        return self.request("GET", path, **options)

    def post(self, path, content=None, **options):
        return self.request("POST", path, json=content, **options)

    def test_registration_and_session_revocation(self):
        response = self.post("/auth/register", {"email": "newlearner@example.test",
                             "full_name": "Học viên mới", "password": self.password}, headers={})
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(response.json()["role"], "STUDENT")
        response = self.post("/auth/login", {"email": "student@example.test", "password": "invalid"}, headers={})
        self.assertEqual(response.status_code, 401)
        login = self.post("/auth/login", {"email": "student@example.test", "password": self.password}, headers={})
        self.assertEqual(login.status_code, 200, login.text)
        self.headers = {"Authorization": "Bearer " + login.json()["access_token"]}
        self.assertEqual(self.get("/auth/me").status_code, 200)
        self.assertEqual(self.get("/admin/stats").status_code, 403)
        refresh = {"refresh_token": login.json()["refresh_token"]}
        self.assertEqual(self.post("/auth/refresh", refresh, headers={}).status_code, 200)
        self.assertEqual(self.post("/auth/logout-all").status_code, 200)
        self.assertEqual(self.get("/auth/me").status_code, 401)
        self.assertEqual(self.post("/auth/refresh", refresh, headers={}).status_code, 401)

    def test_previous_enrollment_survives_refresh_and_schema_sync(self):
        from app.models import ensure_sync_schema, VideoProgress
        with self.sessions.begin() as db:
            course = db.get(Course, self.ids["course"])
            course.is_published = False
            module = course.modules[0]
            db.add_all([Lesson(module=module, lesson_order=n, title=f"QA {n}", lesson_type=LessonType.READING)
                        for n in (4, 5)])
            row = Enrollment(user_id=self.student_id, course_id=course.id, status="ACTIVE", progress_percent=20)
            db.add(row)
            db.add(VideoProgress(user_id=self.student_id, lesson_id=self.ids["reading"], is_completed=True))
            db.flush()
            original_id = row.id
        for _ in range(2):
            ensure_sync_schema(self.db_engine)
            response = self.get("/courses/", params={"enrolled_only": True})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual([(c["id"], c["completed_lessons"], c["total_lessons"], c["progress"])
                              for c in response.json()], [(self.ids["course"], 1, 5, 20)])
            self.assertEqual(response.json()[0]["learn_url"], f"/learn/{self.ids['video']}")
            with self.sessions() as db:
                self.assertEqual(db.scalar(select(Enrollment.id)), original_id)
            self.assertEqual(self.get("/auth/activity-streak").json()["week_lessons_completed"], 1)

    def test_seek_and_repeated_requests_do_not_raise_course_metrics(self):
        self.post(f"/courses/{self.ids['course']}/enroll")
        path = f"/videos/lessons/{self.ids['video']}/progress"
        now = datetime.utcnow()
        with patch.object(videos, "datetime") as clock:
            for sec, position in [(0, 0), (1, 10), (2, 10), (2, 10)]:
                clock.utcnow.return_value = now + timedelta(seconds=sec)
                reply = self.post(path, {"playback_heartbeat": True, "last_position_seconds": position})
                self.assertEqual(reply.status_code, 200)
                self.assertFalse(reply.json()["is_completed"])
                self.assertEqual(reply.json()["verified_watch_seconds"], 0)
        for _ in range(2):
            self.assertFalse(self.get(f"/videos/lessons/{self.ids['video']}").json()["is_completed"])
            metrics = self.get("/auth/activity-streak").json()
            self.assertEqual((metrics["week_lessons_completed"], metrics["week_study_seconds"]), (0, 0))

    def test_mysql_quiz_migration_preserves_ids_and_is_repeatable(self):
        from app.qa_catalog_migration import migrate
        with self.sessions.begin() as db:
            course = db.get(Course, self.ids["course"])
            course.slug, course.title = "youtube-mysql-truy-van", "MySQL QA"
            db.flush()
            self.assertTrue(migrate(db, apply=False))
            original = db.get(QuizQuestion, self.ids["question"]).question_text
            for _ in range(2):
                migrate(db, apply=True)
                q = db.scalars(select(QuizQuestion).where(QuizQuestion.quiz_id == self.ids["quiz"])).all()
                self.assertEqual(len(q), 11)
                self.assertEqual(db.get(QuizQuestion, self.ids["question"]).question_text, original)
                self.assertEqual(len({item.question_text for item in q}), 11)

    def test_google_login_starts_with_the_configured_callback(self):
        callback = "https://staging.example.test/api/v1/auth/oauth/google/callback"
        with patch.multiple(settings, GOOGLE_CLIENT_ID="qa-client.apps.googleusercontent.com",
                            GOOGLE_CLIENT_SECRET=secrets.token_urlsafe(24), GOOGLE_REDIRECT_URI=callback):
            response = self.get("/auth/oauth/google/start?mode=login", headers={})
            self.assertEqual(response.status_code, 200, response.text)
            payload = response.json()
            self.assertEqual(payload["mode"], "oauth2")
            self.assertEqual(payload["provider"], "google")
            url = urlsplit(payload["auth_url"])
            self.assertEqual((url.scheme, url.netloc, url.path),
                             ("https", "accounts.google.com", "/o/oauth2/v2/auth"))
            query = parse_qs(url.query)
            self.assertEqual(query["redirect_uri"], [callback])
            self.assertEqual(query["client_id"], [settings.GOOGLE_CLIENT_ID])
            self.assertEqual(query["response_type"], ["code"])
            self.assertTrue(query["state"][0])
            self.assertNotIn(settings.GOOGLE_CLIENT_SECRET, response.text)

    def test_unconfigured_google_login_reports_unavailable_on_staging(self):
        with patch.multiple(settings, ENVIRONMENT="staging", GOOGLE_CLIENT_ID="", GOOGLE_CLIENT_SECRET=""):
            response = self.get("/auth/oauth/google/start?mode=login", headers={})
        self.assertEqual(response.status_code, 503)

    def test_email_verification_is_not_an_access_token(self):
        from unittest.mock import Mock
        sender = Mock(return_value={"delivered": True, "channel": "test"})
        with patch("app.routers.auth.EmailService.send_system_email", sender):
            response = self.post("/auth/email/verification/request")
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(self.post("/auth/email/verification/request").status_code, 429)
        token = sender.call_args.args[-1].split("#")[-1]
        self.assertEqual(self.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code, 401)
        result = self.post("/auth/email/verification/confirm", {"token": token}, headers={})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertTrue(self.get("/auth/me").json()["email_verified"])

    def test_instructor_and_admin_have_distinct_permissions(self):
        teacher = create_access_token({"sub": str(self.ids["teacher"]), "sv": 0})
        teacher_headers = {"Authorization": f"Bearer {teacher}"}
        self.assertEqual(self.get("/admin/stats", headers=teacher_headers).status_code, 403)
        quiz = self.get(f"/quizzes/{self.ids['quiz']}", headers=teacher_headers)
        self.assertEqual(quiz.status_code, 200, quiz.text)
        self.assertEqual(quiz.json()["questions"][0]["correct_option_index"], 0)
        with self.sessions.begin() as db:
            admin = User(email="admin@example.test", full_name="Admin QA", role=UserRole.ADMIN,
                         hashed_password=get_password_hash(self.password))
            db.add(admin)
            db.flush()
            token = create_access_token({"sub": str(admin.id), "sv": 0})
        admin_stats = self.get("/admin/stats", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(admin_stats.status_code, 200, admin_stats.text)

    def test_course_to_certificate_flow(self):
        course_id = self.ids["course"]
        self.assertEqual(self.get("/courses/", params={"search": "Excel", "limit": 1}).json()[0]["id"], course_id)
        self.assertEqual(self.get(f"/courses/{course_id}").status_code, 200)
        self.assertLess(self.post(f"/courses/{course_id}/enroll").status_code, 300)
        self.assertEqual(self.get("/quizzes/999999").status_code, 404)
        self.assertEqual(self.get(f"/quizzes/{self.ids['paid_quiz']}").status_code, 403)
        quiz = self.get(f"/quizzes/by-lesson/{self.ids['quiz_lesson']}").json()
        self.assertEqual(quiz["id"], self.ids["quiz"])
        self.assertNotIn("correct_option_index", quiz["questions"][0])

        progress_url = f"/videos/lessons/{self.ids['video']}/progress"
        result = self.post(progress_url, {"last_position_seconds": 0, "is_completed": True})
        self.assertFalse(result.json()["is_completed"])
        self.assertEqual(result.json()["course_progress"], 0)
        self.assertEqual(self.post(f"/videos/lessons/{self.ids['quiz_lesson']}/progress",
                                   {"is_completed": True}).status_code, 409)
        first_sample = datetime.utcnow()
        with patch.object(videos, "datetime") as clock:
            clock.utcnow.side_effect = [first_sample, first_sample + timedelta(seconds=6)]
            self.post(progress_url, {"last_position_seconds": 0, "playback_heartbeat": True})
            result = self.post(progress_url, {"last_position_seconds": 10, "playback_heartbeat": True})
        self.assertTrue(result.json()["is_completed"], result.text)
        self.assertEqual(result.json()["verified_watch_seconds"], 10)
        self.post(progress_url, {"last_position_seconds": 10, "playback_heartbeat": True})

        attempt = f"/quizzes/{quiz['id']}/submit"
        answer = {"question_id": self.ids["question"], "selected_option_index": 0}
        self.assertEqual(self.post(attempt, {"answers": [answer, answer]}).status_code, 422)
        self.assertFalse(self.post(attempt, {"answers": [{**answer, "selected_option_index": 1}]}).json()["is_passed"])
        self.assertIsNone(self.post(attempt, {"answers": [answer]}).json()["certificate_issued"])
        with patch.object(certificate_generator, "CERTIFICATES_DIR", str(self.root)):
            response = self.post(f"/videos/lessons/{self.ids['reading']}/progress", {"is_completed": True})
            self.assertEqual(response.json()["course_progress"], 100)
            second_pass = self.post(attempt, {"answers": [answer]})
            self.assertEqual(second_pass.status_code, 200, second_pass.text)
            cert = second_pass.json()["certificate_issued"]
            pdf = self.get(f"/quizzes/certificate/{cert['certificate_id']}/download")
            self.assertTrue(pdf.content.startswith(b"%PDF"))
            if os.getenv("NEXALEARN_QA_PDF"):
                Path(os.environ["NEXALEARN_QA_PDF"]).write_bytes(pdf.content)
        self.assertEqual(self.get(f"/quizzes/certificates/verify/{cert['certificate_code']}").json()["course_title"], "Excel QA")
        self.assertEqual(self.get("/quizzes/certificates/verify/UNKNOWN").status_code, 404)
        week = self.get("/auth/activity-streak").json()
        self.assertEqual(week["week_lessons_completed"], 3)
        self.assertEqual(week["week_study_seconds"], 6)
        with self.sessions() as db:
            self.assertEqual(db.scalar(select(func.count()).select_from(Certificate)), 1)
            self.assertEqual(db.scalar(select(func.count()).select_from(QuizSubmission)), 3)
            self.assertEqual(db.scalar(select(func.count()).select_from(LearningActivityEvent)
                             .where(LearningActivityEvent.event_type == "LESSON_COMPLETE")), 2)

    def test_subtitles_use_timed_and_declared_language(self):
        path = self.root / "subtitles-en.vtt"
        path.write_text("WEBVTT\n\n00:00:02.250 --> 00:00:04.500\nEnglish example.\n", encoding="utf-8")
        with self.sessions.begin() as db:
            db.add(VideoSubtitle(video_asset_id=self.ids["asset"], language_code="en", vtt_file_path=str(path)))
        detail = self.get(f"/videos/lessons/{self.ids['video']}").json()
        self.assertEqual(detail["transcripts"][0]["seconds"], 2.25)
        self.assertEqual(detail["transcripts"][0]["end_en"], 4.5)
        self.assertEqual(detail["transcripts"][0]["text_en"], "English example.")
        self.assertNotIn("text_vi", detail["transcripts"][0])
        self.assertEqual(self.get(f"/videos/{self.ids['asset']}/subtitles/vi").status_code, 404)

    def test_unavailable_learning_tools_are_reported(self):
        lesson = self.ids["reading"]
        with patch("app.routers.learning_tools.SummarizerService.summarize_lesson", return_value={"source": "fallback"}):
            self.assertEqual(self.post("/learning-tools/summarize", {"lesson_id": lesson}).status_code, 503)
        with patch("app.routers.learning_tools.FlashcardService.generate_cards_and_mindmap", return_value={"source": "fallback"}):
            self.assertEqual(self.get(f"/learning-tools/flashcards/{lesson}").status_code, 503)
        with patch("app.routers.learning_tools.TTSService.generate_podcast_audio", return_value={"success": False}):
            self.assertEqual(self.get(f"/learning-tools/podcast/{lesson}").status_code, 503)

    @unittest.skipUnless(shutil.which("ffmpeg"), "FFmpeg is required for real binary media fixtures")
    def test_local_mp4_range_and_podcast_metadata(self):
        video_path = self.root / "storage/videos/qa.mp4"
        video_path.parent.mkdir(parents=True)
        audio_path = self.root / "qa.mp3"
        common = ["ffmpeg", "-v", "error", "-nostdin"]
        subprocess.run([*common, "-f", "lavfi", "-i", "color=c=blue:s=64x48:r=4", "-t", "2",
                        "-threads", "1", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(video_path)],
                       check=True, timeout=15)
        subprocess.run([*common, "-f", "lavfi", "-i", "sine=frequency=440", "-t", "2",
                        "-threads", "1", "-c:a", "libmp3lame", str(audio_path)], check=True, timeout=15)
        with patch.object(videos, "BASE_DIR", str(self.root)):
            response = self.get(f"/videos/{self.ids['asset']}/stream",
                                headers={**self.headers, "Range": "bytes=0-31"})
        self.assertEqual(response.status_code, 206, response.text)
        self.assertEqual(response.headers.get("content-type"), "video/mp4")
        self.assertEqual(response.headers.get("content-range"), f"bytes 0-31/{video_path.stat().st_size}")
        self.assertEqual(response.content, video_path.read_bytes()[:32])
        audio = {"success": True, "filepath": str(audio_path), "relative_url": "/static/audios/qa.mp3",
                 "transcript": "Âm thanh kiểm thử."}
        with patch("app.routers.learning_tools.TTSService.generate_podcast_audio", return_value=audio):
            response = self.get(f"/learning-tools/podcast/{self.ids['reading']}")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertGreaterEqual(response.json()["duration_seconds"], 2)
        self.assertEqual(response.json()["audio_url"], "/static/audios/qa.mp3")

    def test_combo_count_and_discount_come_from_course_prices(self):
        from types import SimpleNamespace
        from app.core.plans import serialize_plan_for_client
        courses = [SimpleNamespace(id=i, title=f"Course {i}", price=490000) for i in (1, 2)]
        with self.sessions() as db, patch("app.core.plans.resolve_combo_courses", return_value=courses):
            plan = serialize_plan_for_client("COMBO_CERT_PRO", db)
        self.assertEqual(plan["course_count"], 2)
        self.assertEqual(plan["original_price"], 980000)
        self.assertEqual(plan["price"], 890000)
        self.assertEqual(plan["discount_percent"], 9)
        self.assertEqual(plan["name"], "Combo 2 khóa học")

    def test_payment_order_uses_server_price_and_webhook_is_idempotent(self):
        data = {"course_id": str(self.ids["paid"]), "amount": 399000}
        self.assertEqual(self.post("/payment/create-order", {**data, "amount": 1000}).status_code, 400)
        response = self.post("/payment/create-order", data)
        self.assertEqual(response.status_code, 200, response.text)
        code = response.json()["data"]["order_code"]
        from datetime import date
        event_data = {"id": 1, "content": code, "transferType": "in", "transferAmount": 399000,
                      "gateway": "TEST", "transactionDate": date.today().isoformat()}
        headers = {"Authorization": f"Apikey {settings.SEPAY_API_KEY}"}
        self.assertEqual(self.post("/payment/sepay/webhook", event_data, headers={}).status_code, 401)
        first = self.post("/payment/sepay/webhook", event_data, headers=headers)
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(first.json().get("status"), "PAID")
        replay = self.post("/payment/sepay/webhook", event_data, headers=headers)
        self.assertTrue(replay.json()["already_paid"])
        with self.sessions() as db:
            self.assertEqual(db.scalar(select(func.count()).select_from(Enrollment)
                             .where(Enrollment.course_id == self.ids["paid"])), 1)

    def test_pause_resume_after_30s_still_verifies_and_completes_video(self):
        self.post(f"/courses/{self.ids['course']}/enroll")
        path = f"/videos/lessons/{self.ids['video']}/progress"
        now = datetime.utcnow()
        with patch.object(videos, "datetime") as clock:
            # Watch 0 -> 5s, pause for 60s, resume and continue 5 -> 10s
            for sec, pos in [(0, 0), (5, 5), (65, 6), (70, 10)]:
                clock.utcnow.return_value = now + timedelta(seconds=sec)
                reply = self.post(path, {"playback_heartbeat": True, "last_position_seconds": pos})
                self.assertEqual(reply.status_code, 200)
        self.assertTrue(reply.json()["is_completed"])
        self.assertEqual(reply.json()["verified_watch_seconds"], 10)

    def test_catalog_migration_restores_lost_history_without_overwriting_new_data(self):
        from app.models.payment import Order, OrderStatus
        from app.qa_catalog_migration import migrate
        with self.sessions.begin() as db:
            student = db.get(User, self.student_id)
            teacher = db.get(User, self.ids["teacher"])
            excel = db.get(Course, self.ids["course"])
            excel.slug = "youtube-excel-python-phan-tich"
            excel.title = "Phân tích dữ liệu với Excel và Python"
            langgraph = Course(title="AI Agents và LangGraph Thực Chiến", slug="youtube-langgraph-thuc-chien",
                               instructor=teacher, price=899000, original_price=899000, is_free=False)
            lg_mod = CourseModule(course=langgraph, title="LangGraph", week_number=1)
            lg_les = Lesson(module=lg_mod, lesson_order=1, title="LangGraph Intro", lesson_type=LessonType.READING)
            mysql = Course(title="MySQL từ thiết kế bảng đến truy vấn", slug="youtube-mysql-truy-van",
                           instructor=teacher, price=0, original_price=0, is_free=True)
            my_mod = CourseModule(course=mysql, title="SQL", week_number=1)
            my_les = Lesson(module=my_mod, lesson_order=1, title="Select SQL", lesson_type=LessonType.READING)
            empty_stub = Course(title="Empty Stub Course", slug="empty-stub", instructor=teacher, is_published=True)
            db.add_all([lg_les, my_les, empty_stub])
            db.flush()
            # Pre-update lost Excel lesson completion (deleted course_id=991) and paid LangGraph order (992)
            db.add(LearningActivityEvent(
                user_id=self.student_id, event_type="LESSON_COMPLETE", course_id=991, lesson_id=991,
                metadata_json={"lesson_title": "Bài 1.1: Phân tích dữ liệu bằng Excel: Khóa học thực hành", "position_seconds": 10},
            ))
            db.add(Order(
                order_code="NXL-OLD-LG", user_id=self.student_id, user_email=student.email,
                user_name=student.full_name, course_id="992",
                course_title="Kiến Trúc AI Agent Đa Bước & LangGraph Chuyên Sâu",
                amount=490000, status=OrderStatus.PAID, payment_method="WALLET",
            ))
            # Post-update enrollment & progress that MUST NOT be overwritten
            db.add(Enrollment(user_id=self.student_id, course_id=mysql.id, status="ACTIVE", progress_percent=100))
            db.flush()
            langgraph_id, mysql_id = langgraph.id, mysql.id

        for _ in range(2):
            with self.sessions.begin() as db:
                migrate(db, apply=True)

        with self.sessions() as db:
            enrolled_ids = set(db.scalars(select(Enrollment.course_id).where(Enrollment.user_id == self.student_id)).all())
            self.assertEqual(enrolled_ids, {self.ids["course"], langgraph_id, mysql_id})
            mysql_enr = db.scalar(select(Enrollment).where(Enrollment.user_id == self.student_id, Enrollment.course_id == mysql_id))
            self.assertEqual(mysql_enr.progress_percent, 100)

    def test_stats_consistency_across_profile_streak_and_my_courses(self):
        self.post(f"/courses/{self.ids['course']}/enroll")
        with self.sessions.begin() as db:
            # Inject an orphaned VIDEO_WATCH event from a deleted course (999) + duplicate LESSON_COMPLETE
            db.add(LearningActivityEvent(
                user_id=self.student_id, event_type="VIDEO_WATCH", course_id=999, lesson_id=999,
                metadata_json={"verified_seconds": 2880},
            ))
            db.add(LearningActivityEvent(
                user_id=self.student_id, event_type="LESSON_COMPLETE", course_id=self.ids["course"],
                lesson_id=self.ids["reading"], metadata_json={"lesson_title": "Đọc tài liệu"},
            ))
        self.post(f"/videos/lessons/{self.ids['reading']}/progress", {"is_completed": True})
        self.post(f"/videos/lessons/{self.ids['reading']}/progress", {"is_completed": True})
        me = self.get("/auth/me").json()
        streak = self.get("/auth/activity-streak").json()
        my_courses = self.get("/courses/", params={"enrolled_only": True}).json()
        self.assertEqual(me["total_hours_learned"], 0.0)
        self.assertEqual(streak["week_study_seconds"], 0)
        self.assertEqual(streak["week_lessons_completed"], 1)
        self.assertEqual(my_courses[0]["completed_lessons"], 1)

    @unittest.skipUnless(shutil.which("ffmpeg"), "FFmpeg is required for real binary media fixtures")
    def test_stream_headers_report_actual_720p_not_fake_1080p(self):
        video_path = self.root / "storage/videos/qa.mp4"
        video_path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([
            "ffmpeg", "-v", "error", "-nostdin", "-f", "lavfi", "-i", "color=c=blue:s=1280x720:r=4",
            "-t", "2", "-threads", "1", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(video_path),
        ], check=True, timeout=20)
        with patch.object(videos, "BASE_DIR", str(self.root)):
            response = self.request("HEAD", f"/videos/{self.ids['asset']}/stream")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("x-video-resolution"), "1280x720")
        self.assertEqual(response.headers.get("x-video-quality"), "720P")
        self.assertNotEqual(response.headers.get("x-video-resolution"), "1920x1080")

    def test_zero_byte_mp3_triggers_regeneration_and_atomic_write(self):
        from app.services import tts_service
        with patch.object(tts_service, "AUDIO_DIR", str(self.root)):
            mp3 = self.root / "podcast_lesson_99_vi.mp3"
            mp3.write_bytes(b"")
            (self.root / "podcast_lesson_99_vi.mp3.sha256").write_text("stale", encoding="utf-8")
            with patch.object(tts_service, "_synthesize_with_edge_tts", side_effect=lambda txt, v, out: Path(out).write_bytes(b"ID3" + b"\xff\xfb\x90\x00" * 400)):
                res = tts_service.TTSService.generate_podcast_audio(99, "Noi dung bai hoc thu nghiem.", "Bai 99", lang="vi")
            self.assertTrue(res["success"])
            self.assertGreater(mp3.stat().st_size, 1024)

    def test_identity_verification_defaults_unverified(self):
        me = self.get("/auth/me")
        self.assertEqual(me.status_code, 200)
        body = me.json()
        self.assertEqual(body.get("identity_verification_status"), "UNVERIFIED")
        self.assertFalse(body.get("identity_verification_supported"))

    def test_python_and_mysql_quizzes_seeded_to_at_least_ten_questions(self):
        from app.qa_catalog_migration import migrate
        with self.sessions.begin() as db:
            teacher = db.get(User, self.ids["teacher"])
            py_course = Course(
                title="Python thực hành", slug="youtube-python-thuc-hanh",
                instructor=teacher, price=0, original_price=0, is_free=True,
            )
            my_course = Course(
                title="MySQL thực hành", slug="youtube-mysql-truy-van",
                instructor=teacher, price=0, original_price=0, is_free=True,
            )
            py_mod = CourseModule(course=py_course, title="Python", week_number=1)
            my_mod = CourseModule(course=my_course, title="MySQL", week_number=1)
            py_les = Lesson(module=py_mod, lesson_order=1, title="Quiz Python", lesson_type=LessonType.QUIZ)
            my_les = Lesson(module=my_mod, lesson_order=1, title="Quiz MySQL", lesson_type=LessonType.QUIZ)
            db.add_all([py_les, my_les])
            db.flush()
            py_quiz = Quiz(lesson_id=py_les.id, title="Đánh giá Python", passing_score_percent=70)
            my_quiz = Quiz(lesson_id=my_les.id, title="Đánh giá MySQL", passing_score_percent=70)
            db.add_all([py_quiz, my_quiz])
            db.flush()
            db.add(QuizQuestion(quiz_id=py_quiz.id, question_text="Câu gốc Python?", options=["A", "B"], correct_option_index=0))
            db.add(QuizQuestion(quiz_id=my_quiz.id, question_text="Câu gốc MySQL?", options=["A", "B"], correct_option_index=0))
            db.flush()
            py_qid, my_qid = py_quiz.id, my_quiz.id

        with self.sessions.begin() as db:
            migrate(db, apply=True)

        with self.sessions() as db:
            py_cnt = db.scalar(select(func.count(QuizQuestion.id)).where(QuizQuestion.quiz_id == py_qid))
            my_cnt = db.scalar(select(func.count(QuizQuestion.id)).where(QuizQuestion.quiz_id == my_qid))
            self.assertGreaterEqual(py_cnt, 11)
            self.assertGreaterEqual(my_cnt, 11)

    def test_sandbox_health_and_execution_verdicts(self):
        health = self.get("/sandbox/health")
        self.assertEqual(health.status_code, 200)
        self.assertTrue(health.json()["ready"])
        self.assertTrue(health.json()["compilers"]["python"])

        ok_res = self.post("/sandbox/execute", {"code": "print(6*7)", "language": "python"})
        self.assertEqual(ok_res.status_code, 200)
        self.assertEqual(ok_res.json()["verdict"], "AC")
        self.assertEqual(ok_res.json()["stdout"].strip(), "42")

        blocked = self.post("/sandbox/execute", {"code": "import os\nprint(os.listdir('.'))", "language": "python"})
        self.assertEqual(blocked.status_code, 200)
        self.assertEqual(blocked.json()["verdict"], "BLOCKED")

        ce = self.post("/sandbox/execute", {"code": "def broken(", "language": "python"})
        self.assertEqual(ce.status_code, 200)
        self.assertEqual(ce.json()["verdict"], "CE")

        wa = self.post("/sandbox/execute", {
            "code": "print(190)",
            "language": "python",
            "test_cases": [{"input": "", "expected_output": "180"}],
        })
        self.assertEqual(wa.status_code, 200)
        self.assertEqual(wa.json()["verdict"], "WA")

        tle = self.post("/sandbox/execute", {
            "code": "while True:\n    pass",
            "language": "python",
            "timeout_seconds": 1,
        })
        self.assertEqual(tle.status_code, 200)
        self.assertEqual(tle.json()["verdict"], "TLE")

    def test_degrees_webinars_auto_classify_past_events(self):
        res = self.get("/degrees/webinars")
        self.assertEqual(res.status_code, 200)
        items = res.json()["items"]
        nov_items = [w for w in items if w["id"] in ("webinar-1", "webinar-2")]
        self.assertEqual(len(nov_items), 2)
        for wb in nov_items:
            self.assertEqual(wb["event_status"], "past")
            self.assertIsNone(wb["seatsLeft"])

    def test_tc34_invalid_quiz_and_unenrolled_quiz_never_creates_enrollment(self):
        self.assertEqual(self.get("/quizzes/999999").status_code, 404)
        self.assertEqual(self.get(f"/quizzes/{self.ids['paid_quiz']}").status_code, 403)
        self.assertEqual(self.get(f"/quizzes/{self.ids['quiz']}").status_code, 200)
        with self.sessions() as db:
            self.assertEqual(db.scalar(select(func.count(Enrollment.id)).where(Enrollment.user_id == self.student_id)), 0)

    def test_mysql_subtitles_seeded_with_matching_en_vi_timestamps(self):
        from app.qa_catalog_migration import migrate
        with self.sessions.begin() as db:
            teacher = db.get(User, self.ids["teacher"])
            my_course = Course(
                title="MySQL từ thiết kế bảng đến truy vấn", slug="youtube-mysql-truy-van",
                instructor=teacher, price=0, original_price=0, is_free=True,
            )
            mod = CourseModule(course=my_course, title="SQL", week_number=1)
            les = Lesson(module=mod, lesson_order=1, title="Select Statement in MySQL",
                         lesson_type=LessonType.VIDEO, duration_seconds=660)
            asset = VideoAsset(lesson=les, file_path="./storage/videos/youtube-HYD8KjPB9F8-720p.mp4", duration_seconds=660)
            db.add(asset)
            db.flush()
            les_id, asset_id = les.id, asset.id

        with self.sessions.begin() as db:
            migrate(db, apply=True)

        detail = self.get(f"/videos/lessons/{les_id}")
        self.assertEqual(detail.status_code, 200)
        transcripts = detail.json()["transcripts"]
        self.assertEqual(len(transcripts), 96)
        self.assertTrue(all(t.get("text_en") and t.get("text_vi") and t.get("end_en") == t.get("end_vi") for t in transcripts))
        self.assertEqual(self.get(f"/videos/{asset_id}/subtitles/en").status_code, 200)
        self.assertEqual(self.get(f"/videos/{asset_id}/subtitles/vi").status_code, 200)


if __name__ == "__main__":
    unittest.main(verbosity=2)
