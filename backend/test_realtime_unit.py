import asyncio
import unittest
from unittest.mock import MagicMock, patch

from app.core import realtime
from app.core.realtime import event_hub, record_and_push_notification, serialize_notification
from app.models.platform_sync import Notification


class TestRealtimeCore(unittest.TestCase):
    def setUp(self):
        self.loop = asyncio.new_event_loop()
        asyncio.set_event_loop(self.loop)
        realtime.set_event_loop(self.loop)

    def tearDown(self):
        realtime.set_event_loop(None)
        self.loop.close()

    def test_sse_lifecycle_and_publish(self):
        user_id = 99999
        queue = event_hub.register_sse(user_id=user_id, role="STUDENT", topics=["catalog", "test_topic"])
        self.assertIsNotNone(queue)

        # Test sync publish to user
        ok = event_hub.publish_user_sync(user_id, "TEST_USER_EVENT", {"hello": "world"})
        self.assertTrue(ok)
        self.loop.run_until_complete(asyncio.sleep(0.05))

        self.assertFalse(queue.empty())
        item = queue.get_nowait()
        self.assertEqual(item["type"], "TEST_USER_EVENT")
        self.assertEqual(item["data"], {"hello": "world"})

        # Test sync publish to topic
        ok_topic = event_hub.publish_topic_sync("catalog", "CATALOG_UPDATED", {"action": "CREATED"})
        self.assertTrue(ok_topic)
        self.loop.run_until_complete(asyncio.sleep(0.05))

        self.assertFalse(queue.empty())
        item_topic = queue.get_nowait()
        self.assertEqual(item_topic["type"], "CATALOG_UPDATED")

        # Test sync publish to role
        ok_role = event_hub.publish_role_sync("STUDENT", "ROLE_ANNOUNCEMENT", {"msg": "students only"})
        self.assertTrue(ok_role)
        self.loop.run_until_complete(asyncio.sleep(0.05))

        self.assertFalse(queue.empty())
        item_role = queue.get_nowait()
        self.assertEqual(item_role["type"], "ROLE_ANNOUNCEMENT")

        # Test unregister
        event_hub.unregister_sse(queue)
        ok_after = event_hub.publish_user_sync(user_id, "TEST_AFTER", {})
        self.loop.run_until_complete(asyncio.sleep(0.05))
        self.assertTrue(queue.empty())

    def test_record_and_push_notification_non_existent_user(self):
        mock_db = MagicMock()
        mock_db.query.return_value.filter.return_value.first.return_value = None

        queue = event_hub.register_sse(user_id=123456, role="STUDENT")
        try:
            notif = record_and_push_notification(
                mock_db,
                user_id=123456,
                title="Test Title",
                message="Test Message",
                notif_type="SYSTEM",
            )
            self.assertIsNone(notif)
            self.loop.run_until_complete(asyncio.sleep(0.05))

            self.assertFalse(queue.empty())
            delivered = queue.get_nowait()
            self.assertEqual(delivered["type"], "NOTIFICATION")
            self.assertEqual(delivered["data"]["title"], "Test Title")
            self.assertEqual(delivered["data"]["user_id"], 123456)
            self.assertIsNone(delivered["data"]["id"])
        finally:
            event_hub.unregister_sse(queue)

    def test_record_and_push_notification_db_commit_failure_handled(self):
        mock_db = MagicMock()
        mock_db.query.return_value.filter.return_value.first.return_value = (1,)
        mock_db.commit.side_effect = RuntimeError("DB Connection Lost")

        queue = event_hub.register_sse(user_id=789, role="STUDENT")
        try:
            notif = record_and_push_notification(
                mock_db,
                user_id=789,
                title="Commit Fail",
                message="Testing rollback on failure",
                commit=True,
            )
            mock_db.rollback.assert_called()
            self.loop.run_until_complete(asyncio.sleep(0.05))

            self.assertFalse(queue.empty())
            delivered = queue.get_nowait()
            self.assertEqual(delivered["type"], "NOTIFICATION")
            self.assertEqual(delivered["data"]["title"], "Commit Fail")
        finally:
            event_hub.unregister_sse(queue)

    def test_crawler_sync_publishes_catalog_event(self):
        from app.routers.crawler import sync_node4_to_database, SyncPayloadRequest
        from app.models.user import User

        queue = event_hub.register_sse(user_id=101, role="ADMIN", topics=["catalog"])
        mock_db = MagicMock()
        mock_db.query.return_value.filter.return_value.first.return_value = (1,)

        mock_user = MagicMock(spec=User)
        mock_user.id = 101

        payload = SyncPayloadRequest(course_title="AI Engineering Test", category="AI")

        with patch("app.routers.crawler._get_crawler") as mock_get_crawler:
            mock_crawler_cls = MagicMock()
            mock_crawler_cls.sync_to_database.return_value = {"course_id": 99, "status": "CREATED"}
            mock_get_crawler.return_value = mock_crawler_cls

            res = sync_node4_to_database(payload=payload, current_user=mock_user, db=mock_db)
            self.assertEqual(res["status"], "SUCCESS")

        self.loop.run_until_complete(asyncio.sleep(0.05))
        event_types = []
        while not queue.empty():
            item = queue.get_nowait()
            event_types.append(item["type"])

        self.assertIn("CATALOG_UPDATED", event_types)
        self.assertIn("NOTIFICATION", event_types)
        event_hub.unregister_sse(queue)

    def test_video_progress_publishes_event(self):
        from app.routers.videos import update_lesson_progress, ProgressUpdateRequest
        from app.models.user import User
        from app.models.course import Lesson, CourseModule, Enrollment
        from app.models.video import VideoProgress

        queue = event_hub.register_sse(user_id=202, role="STUDENT")
        mock_db = MagicMock()

        mock_user = MagicMock(spec=User)
        mock_user.id = 202
        mock_user.role = "STUDENT"

        mock_lesson = MagicMock(spec=Lesson)
        mock_lesson.id = 55
        mock_lesson.module_id = 10
        mock_lesson.title = "Lesson 1"

        mock_module = MagicMock(spec=CourseModule)
        mock_module.id = 10
        mock_module.course_id = 5

        # Query mock setup
        def query_side_effect(model, *args, **kwargs):
            q = MagicMock()
            is_lesson = (model is Lesson) or (getattr(model, "class_", None) is Lesson)
            is_module = (model is CourseModule) or (getattr(model, "class_", None) is CourseModule)
            is_enrollment = (model is Enrollment) or (getattr(model, "class_", None) is Enrollment)
            is_video = (model is VideoProgress) or (getattr(model, "class_", None) is VideoProgress)

            if is_lesson:
                q.filter.return_value.first.return_value = mock_lesson
                q.filter.return_value.all.return_value = [(55,)]
            elif is_module:
                q.filter.return_value.first.return_value = mock_module
                q.filter.return_value.all.return_value = [mock_module]
            elif is_enrollment:
                q.filter.return_value.first.return_value = MagicMock()
            elif is_video:
                q.filter.return_value.first.return_value = None
                q.filter.return_value.all.return_value = []
            else:
                q.filter.return_value.first.return_value = None
                q.filter.return_value.all.return_value = []
            return q

        mock_db.query.side_effect = query_side_effect

        req = ProgressUpdateRequest(last_position_seconds=120, is_completed=False)
        with patch("app.routers.videos._verify_lesson_enrollment"):
            res = update_lesson_progress(lesson_id=55, req=req, current_user=mock_user, db=mock_db)
            self.assertTrue(res["success"])

        self.loop.run_until_complete(asyncio.sleep(0.05))
        self.assertFalse(queue.empty())
        item = queue.get_nowait()
        self.assertEqual(item["type"], "LESSON_PROGRESS_UPDATED")
        self.assertEqual(item["data"]["lesson_id"], 55)
        self.assertEqual(item["data"]["last_position_seconds"], 120)
        event_hub.unregister_sse(queue)

    def test_learning_tools_save_note_publishes_event(self):
        from app.routers.learning_tools import save_learning_note, NoteRequest
        from app.models.user import User
        from app.models.course import Lesson

        queue = event_hub.register_sse(user_id=303, role="STUDENT")
        mock_db = MagicMock()

        mock_user = MagicMock(spec=User)
        mock_user.id = 303

        mock_lesson = MagicMock(spec=Lesson)
        mock_lesson.id = 77

        mock_db.query.return_value.filter.return_value.first.return_value = mock_lesson

        req = NoteRequest(lesson_id=77, content="Key takeaway on transformer architecture", timestamp_seconds=65)
        with patch("app.routers.learning_tools._verify_lesson_enrollment"):
            res = save_learning_note(req=req, current_user=mock_user, db=mock_db)
            self.assertTrue(res["success"])

        self.loop.run_until_complete(asyncio.sleep(0.05))
        self.assertFalse(queue.empty())
        item = queue.get_nowait()
        self.assertEqual(item["type"], "NOTE_CREATED")
        self.assertEqual(item["data"]["content"], "Key takeaway on transformer architecture")
        self.assertEqual(item["data"]["timestamp_seconds"], 65)
        event_hub.unregister_sse(queue)


if __name__ == "__main__":
    unittest.main()
