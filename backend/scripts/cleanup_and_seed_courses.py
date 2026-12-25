"""Audit broken media and seed missing NexaLearn courses in one MySQL transaction."""

import argparse
from dataclasses import dataclass, replace
import fcntl
import grp
import os
from pathlib import Path
import pwd
import shutil
import stat
import sys
from urllib.parse import urlsplit

from crawl_youtube_courses import (
    BACKEND, TOPICS, VIDEO_DIR, LowDiskSpace, Topic, add_course, check_disk,
    collect_videos, existing_course, load_database, youtube_options,
)


SOURCE_TOPICS = {topic.slug: topic for topic in TOPICS}
CATALOG = (
    SOURCE_TOPICS["python-thuc-hanh"],
    Topic(
        "html-css-js", "HTML, CSS và JavaScript nhập môn", "Phát triển web",
        r"\bhtml\b|\bcss\b|\bjavascript\b",
        ("HTML CSS beginner tutorial semantic responsive", "JavaScript DOM events beginner tutorial"),
        "HTML mô tả nội dung và cấu trúc, CSS điều khiển cách trình bày, còn JavaScript "
        "xử lý tương tác. Dùng phần tử có ngữ nghĩa, thiết kế linh hoạt và gắn trình xử lý sự kiện "
        "cho các hành động người dùng có thể thực hiện.",
        "Kỹ thuật nào nhận thông báo khi người dùng nhấn một nút?",
        ("@media", "addEventListener", "display: grid", "href"), 1,
        "addEventListener đăng ký hàm chạy khi một sự kiện như click được phát.",
    ),
    Topic(
        "git-github-can-ban", "Git và GitHub cho người mới", "DevOps",
        r"\bgit\b|\bgithub\b",
        ("Git GitHub beginner tutorial add commit branch", "GitHub pull request git merge tutorial"),
        "Dùng git status để kiểm tra thay đổi rồi git add để chọn nội dung cho lần commit tiếp theo. "
        "Một nhánh cho phép phát triển riêng; pull request giúp trao đổi và duyệt thay đổi trước khi gộp.",
        "Lệnh nào đưa thay đổi vào staging area trước khi commit?",
        ("git clone", "git status", "git add", "git log"), 2,
        "git add chọn phiên bản hiện tại của các thay đổi để đưa vào commit tiếp theo.",
    ),
    SOURCE_TOPICS["mysql-truy-van"],
    replace(
        SOURCE_TOPICS["fastapi-rest-api"], slug="fastapi-fullstack-production",
        title="FastAPI Fullstack Production", price=599000,
        searches=("FastAPI tutorial full stack CRUD REST API", "FastAPI production deployment Docker tutorial"),
    ),
    replace(SOURCE_TOPICS["react-vite-thuc-hanh"], slug="react-vite-thuc-chien",
            title="React và Vite Thực Chiến", price=499000),
    replace(SOURCE_TOPICS["langgraph-ai-agents"], slug="langgraph-thuc-chien",
            title="AI Agents và LangGraph Thực Chiến", price=899000),
    replace(
        SOURCE_TOPICS["pandas-phan-tich"], slug="excel-python-phan-tich",
        title="Phân tích dữ liệu với Excel và Python",
        keyword=r"\bexcel\b|\bpandas\b", price=399000,
        searches=("Excel PivotTable data analysis tutorial", "Python pandas data analysis groupby tutorial"),
        reading="Dùng PivotTable để so sánh tổng và trung bình giữa các nhóm trong Excel. "
                + SOURCE_TOPICS["pandas-phan-tich"].reading,
    ),
    SOURCE_TOPICS["docker-container"],
    SOURCE_TOPICS["linux-terminal"],
)


@dataclass(frozen=True)
class Cleanup:
    broken: tuple
    lessons: tuple
    modules: tuple
    courses: tuple


def broken_reason(asset_id: int | None, file_path: str | None) -> str | None:
    if asset_id is None:
        return "Thiếu bản ghi video_assets"
    path = (file_path or "").strip()
    if not path:
        return "file_path rỗng"
    bare_youtube = path.lower().startswith(("youtube.com/", "www.youtube.com/",
                                            "youtube-nocookie.com/", "www.youtube-nocookie.com/"))
    try:
        url = urlsplit(f"//{path}" if bare_youtube else path)
    except ValueError:
        return "Đường dẫn video không hợp lệ"
    host = (url.hostname or "").lower().removesuffix(".")
    youtube = any(host == domain or host.endswith(f".{domain}")
                  for domain in ("youtube.com", "youtube-nocookie.com"))
    if youtube and (url.path.lower() == "/embed" or url.path.lower().startswith("/embed/")):
        return "URL nhúng YouTube"

    # Other direct remote URLs are outside the local file check.
    if url.scheme in ("http", "https") or url.netloc:
        return None
    local_path = Path(os.path.abspath(BACKEND / path.replace("\\", "/")))
    if not local_path.is_relative_to(VIDEO_DIR):
        return None
    try:
        info = local_path.stat()
    except (FileNotFoundError, NotADirectoryError):
        return "File local không tồn tại"
    if not stat.S_ISREG(info.st_mode) or info.st_size == 0:
        return "File local không hợp lệ hoặc 0 byte"
    return None


def scan(db, *, lock=False) -> Cleanup:
    from sqlalchemy import select
    from app.models import Course, CourseModule, Lesson, VideoAsset
    from app.models.course import LessonType

    query = select(
        Course.id.label("course_id"), Course.title.label("course_title"),
        CourseModule.id.label("module_id"), CourseModule.title.label("module_title"),
        Lesson.id.label("lesson_id"), Lesson.title.label("lesson_title"), Lesson.lesson_type,
        VideoAsset.id.label("asset_id"), VideoAsset.file_path,
    ).select_from(Course).outerjoin(
        CourseModule, CourseModule.course_id == Course.id,
    ).outerjoin(
        Lesson, Lesson.module_id == CourseModule.id,
    ).outerjoin(
        VideoAsset, VideoAsset.lesson_id == Lesson.id,
    ).order_by(Course.id, CourseModule.id, Lesson.id)
    rows = db.execute(query.with_for_update() if lock else query).all()

    broken = {}
    affected_courses = set()
    affected_modules = set()
    courses_with_video = set()
    for row in rows:
        if row.lesson_type != LessonType.VIDEO:
            continue
        reason = broken_reason(row.asset_id, row.file_path)
        if reason is None:
            courses_with_video.add(row.course_id)
        else:
            broken[row.lesson_id] = (row.lesson_id, row.lesson_title, row.file_path, reason)
            affected_courses.add(row.course_id)
            affected_modules.add(row.module_id)

    course_ids = affected_courses - courses_with_video
    lessons = {
        (row.lesson_id, row.lesson_title) for row in rows if row.lesson_id is not None
        and (row.lesson_id in broken or row.course_id in course_ids)
    }
    lesson_ids = {lesson_id for lesson_id, _title in lessons}
    nonempty_modules = {row.module_id for row in rows
                        if row.lesson_id is not None and row.lesson_id not in lesson_ids}
    modules = {(row.module_id, row.module_title) for row in rows if row.module_id is not None
               and (row.course_id in course_ids
                    or (row.module_id in affected_modules and row.module_id not in nonempty_modules))}
    courses = {(row.course_id, row.course_title) for row in rows if row.course_id in course_ids}
    return Cleanup(tuple(broken.values()), tuple(sorted(lessons)), tuple(sorted(modules)),
                   tuple(sorted(courses)))


def show_plan(plan: Cleanup) -> None:
    print(f"Phát hiện {len(plan.broken)} bài VIDEO lỗi.")
    for lesson_id, title, path, reason in plan.broken:
        print(f"  VIDEO #{lesson_id} {title}: {reason} ({path or 'không có đường dẫn'})")
    for label, records in (("Khóa", plan.courses), ("Chương", plan.modules), ("Bài", plan.lessons)):
        print(f"Cần kiểm tra {len(records)} {label.lower()}.")
        for record_id, title in records:
            print(f"  {label} #{record_id}: {title}")


def show_dependent_counts(db, plan: Cleanup) -> None:
    from sqlalchemy import func, select
    from app.models import Quiz, QuizQuestion, VideoAsset, VideoSubtitle

    lessons = [lesson_id for lesson_id, _title in plan.lessons]
    if not lessons:
        return
    counts = {"video_subtitles": 0, "video_assets": 0, "quiz_questions": 0, "quizzes": 0}
    for offset in range(0, len(lessons), 500):
        batch = lessons[offset:offset + 500]
        videos = select(VideoAsset.id).where(VideoAsset.lesson_id.in_(batch))
        quizzes = select(Quiz.id).where(Quiz.lesson_id.in_(batch))
        for model, criterion in (
            (VideoSubtitle, VideoSubtitle.video_asset_id.in_(videos)),
            (VideoAsset, VideoAsset.lesson_id.in_(batch)),
            (QuizQuestion, QuizQuestion.quiz_id.in_(quizzes)),
            (Quiz, Quiz.lesson_id.in_(batch)),
        ):
            counts[model.__tablename__] += db.scalar(select(func.count()).select_from(model).where(criterion))
    for table, count in counts.items():
        print(f"  {table}: {count} bản ghi phụ thuộc")


def prepare_courses(sessions, topics: tuple[Topic, ...], plan: Cleanup, max_height: int):
    from yt_dlp import YoutubeDL
    from yt_dlp.utils import DownloadError

    with sessions() as db:
        pending = missing_courses(db, topics)
    options = youtube_options(max_height)
    ready = []
    for topic in pending:
        print(f"Đang chuẩn bị: {topic.title} ({topic.price:,} VND)", flush=True)
        try:
            videos = collect_videos(YoutubeDL, DownloadError, options, topic, max_height)
        except DownloadError as exc:
            print(f"  YouTube không trả được dữ liệu: {exc}", flush=True)
            continue
        if len(videos) == 2:
            ready.append((topic, videos))
        else:
            print(f"  Chưa tìm được hai video CC BY phù hợp cho {topic.title}.", flush=True)
    return pending, ready


def missing_courses(db, topics, excluded=()):
    from app.models import Course

    pending = []
    for topic in topics:
        course = existing_course(db, Course, topic, excluded)
        if course is None:
            pending.append(topic)
        else:
            matching_price = course.price == 0 if topic.price == 0 else (course.price or 0) > 0
            if not course.is_published or course.is_free != (topic.price == 0) or not matching_price:
                raise RuntimeError(f"Khóa #{course.id} {course.title} đã có nhưng khác nhóm giá "
                                   "hoặc chưa xuất bản. Dữ liệu hiện có được giữ lại.")
    return pending


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true", help="Chỉ đọc DB và liệt kê dữ liệu lỗi.")
    mode.add_argument("--apply", action="store_true", help="Giữ nguyên khóa hiện có và thêm khóa còn thiếu.")
    parser.add_argument("--limit", type=int, default=8, help="Số chủ đề cần có, từ 8 đến 10.")
    parser.add_argument("--max-height", type=int, default=720)
    args = parser.parse_args()
    if not 8 <= args.limit <= len(CATALOG) or not 144 <= args.max_height <= 720:
        parser.error("--limit phải nằm trong 8–10 và --max-height trong 144–720.")
    account = pwd.getpwnam("nexalearn")
    group = grp.getgrnam("nexalearn")
    if (os.geteuid(), os.getegid()) != (account.pw_uid, group.gr_gid):
        parser.error("Chạy script bằng tài khoản dịch vụ nexalearn.")
    sessions = load_database()

    if args.dry_run:
        with sessions() as db:
            plan = scan(db)
            show_plan(plan)
            show_dependent_counts(db, plan)
        return 0

    for binary in ("ffmpeg", "ffprobe"):
        if not shutil.which(binary):
            parser.error(f"Thiếu {binary}. Cài gói ffmpeg trên VPS.")
    VIDEO_DIR.mkdir(parents=True, exist_ok=True, mode=0o750)
    topics = CATALOG[:args.limit]
    with (VIDEO_DIR / ".youtube-crawler.lock").open("a") as storage_lock:
        try:
            fcntl.flock(storage_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            parser.exit(1, "Một phiên tải video khác đang chạy.\n")
        with sessions() as db:
            plan = scan(db)
        show_plan(plan)
        try:
            check_disk(VIDEO_DIR, 0)
            pending, ready = prepare_courses(sessions, topics, plan, args.max_height)
        except LowDiskSpace as exc:
            parser.exit(1, f"{exc} Chưa thay đổi MySQL.\n")
        if len(ready) != len(pending):
            parser.exit(1, f"Chỉ chuẩn bị được {len(ready)}/{len(pending)} khóa cần thêm. "
                           "Chưa thay đổi MySQL.\n")

        with sessions.begin() as db:
            if scan(db, lock=True) != plan:
                parser.exit(1, "Danh sách lỗi đã thay đổi trong lúc tải. Chưa xóa dữ liệu; hãy chạy lại.\n")
            created = sum(add_course(db, topic, videos) for topic, videos in ready)
            if missing_courses(db, topics):
                raise RuntimeError("Danh mục cuối giao dịch thiếu khóa học. MySQL đã hoàn tác.")
    print(f"Đã thêm {created} khóa. Các bài có video lỗi cần sửa tại ID hiện có.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
