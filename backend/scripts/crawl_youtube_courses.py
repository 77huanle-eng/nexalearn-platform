"""Publish open educational YouTube videos as local NexaLearn courses."""

import argparse
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import fcntl
import grp
import json
import math
import os
from pathlib import Path
import pwd
import re
import secrets
import shutil
import stat
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import urlencode


BACKEND = Path("/opt/nexalearn/backend")
VIDEO_DIR = BACKEND / "storage/videos"
CATALOG_USER = "youtube-catalog@nexalearn.invalid"
MIB = 1024**2
VIDEO_LIMIT = 384 * MIB
FREE_RESERVE = 1024 * MIB
MUX_MARGIN = 32 * MIB
VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
CC_BY = "Creative Commons Attribution license (reuse allowed)"


@dataclass(frozen=True)
class Topic:
    slug: str
    title: str
    category: str
    keyword: str
    searches: tuple[str, str]
    reading: str
    question: str
    options: tuple[str, str, str, str]
    correct: int
    explanation: str
    price: int = 0


TOPICS = (
    Topic(
        "python-thuc-hanh", "Python thực hành cho người mới", "Lập trình", r"\bpython\b",
        ("Python beginner tutorial lists loops functions", "Python beginner tutorial files exceptions"),
        "List dùng để giữ dãy phần tử, còn dict ánh xạ khóa tới giá trị. Tách phần xử lý lặp lại "
        "thành hàm nhận tham số và trả kết quả. Khi làm việc với file, dùng with để tài nguyên "
        "được đóng tự động và chỉ bắt các ngoại lệ bạn thực sự xử lý được.",
        "Câu lệnh nào giúp đóng file tự động khi rời khối xử lý?",
        ("for", "with", "yield", "import"), 1,
        "Context manager trong khối with đóng file ngay cả khi một ngoại lệ xảy ra.",
    ),
    Topic(
        "fastapi-rest-api", "Xây dựng REST API với FastAPI", "Phát triển web", r"\bfastapi\b",
        ("FastAPI tutorial Python CRUD REST API", "FastAPI Pydantic schema validation tutorial"),
        "Khai báo đường dẫn và phương thức HTTP cho mỗi thao tác. Dùng Pydantic để kiểm tra "
        "dữ liệu đầu vào và định dạng phản hồi. Phân biệt lỗi dữ liệu với trường hợp tài nguyên "
        "không tồn tại, rồi thử lại in/out tại tài liệu OpenAPI.",
        "FastAPI thường dùng mô hình Pydantic để làm gì với JSON gửi lên?",
        ("Dựng container", "Lưu ảnh", "Kiểm tra kiểu và ràng buộc dữ liệu", "Cấp chứng chỉ TLS"), 2,
        "Mô hình Pydantic mô tả các trường hợp lệ trước khi logic nghiệp vụ xử lý yêu cầu.",
    ),
    Topic(
        "react-vite-thuc-hanh", "React và Vite qua dự án thực hành",
        "Phát triển web", r"\breact\b(?!\s+native\b)|\bvite\b",
        ("React Vite project setup tutorial", "React Vite components state hooks tutorial"),
        "Vite cung cấp máy chủ phát triển và lệnh build. Hãy chia giao diện thành component, "
        "truyền dữ liệu qua props và dùng state cho dữ liệu có thể thay đổi. Với state dạng "
        "mảng hoặc đối tượng, tạo giá trị mới khi cập nhật.",
        "Khi cần cập nhật mảng đang nằm trong React state, nên làm gì?",
        ("Tạo mảng mới và gọi hàm cập nhật state", "Sửa trực tiếp rồi bỏ qua setter",
         "Viết lại HTML bằng document.write", "Cài lại Vite"), 0,
        "Tham chiếu mảng mới giúp React nhận biết thay đổi và tránh sửa dữ liệu cũ.",
    ),
    Topic(
        "mysql-truy-van", "MySQL từ thiết kế bảng đến truy vấn", "Cơ sở dữ liệu", r"\bmysql\b",
        ("MySQL SQL tutorial tables select where", "MySQL joins aggregation group by tutorial"),
        "Dùng khóa chính để nhận diện bản ghi và khóa ngoại để mô tả quan hệ. WHERE lọc "
        "dòng trước khi tổng hợp, trong khi HAVING lọc các nhóm sau GROUP BY. Đọc kế hoạch "
        "EXPLAIN trước khi thêm chỉ mục cho truy vấn chậm.",
        "Mệnh đề nào lọc kết quả theo điều kiện COUNT sau GROUP BY?",
        ("WHERE", "ORDER BY", "LIMIT", "HAVING"), 3,
        "HAVING được áp dụng sau khi hình thành các nhóm và tính giá trị tổng hợp.",
    ),
    Topic(
        "excel-phan-tich", "Phân tích dữ liệu bằng Excel", "Phân tích dữ liệu", r"\bexcel\b",
        ("Excel data analysis tutorial tables formulas XLOOKUP", "Excel PivotTable data analysis tutorial"),
        "Biến dữ liệu nguồn thành bảng với tiêu đề rõ ràng, kiểu dữ liệu nhất quán và một hàng "
        "cho mỗi quan sát. Dùng hàm tra cứu để bổ sung thuộc tính và PivotTable để tổng hợp "
        "theo nhóm. Kiểm tra lại các phép tính khi bảng nguồn thay đổi.",
        "Công cụ nào phù hợp để tính tổng doanh thu theo từng tháng và từng khu vực?",
        ("Freeze Panes", "PivotTable", "Spell Check", "Page Break"), 1,
        "PivotTable gom dữ liệu theo chiều phân tích và tính các số tổng hợp như Sum.",
    ),
    Topic(
        "pandas-phan-tich", "Phân tích dữ liệu với Python và pandas",
        "Phân tích dữ liệu", r"\bpandas\b",
        ("Pandas Python DataFrame CSV beginner tutorial", "Pandas data analysis merge groupby tutorial"),
        "Đọc dữ liệu vào DataFrame và kiểm tra cột, kiểu, giá trị thiếu trước khi phân tích. "
        "Dùng merge để nối bảng theo khóa và groupby để tổng hợp theo nhóm. Xác minh số dòng "
        "trước và sau phép nối để phát hiện khóa bị lặp.",
        "Thao tác pandas nào phù hợp để tính doanh thu trung bình theo khu vực?",
        ("rename rồi drop", "sort_index rồi head", "groupby theo khu vực rồi mean",
         "fillna rồi to_csv"), 2,
        "groupby chia các dòng theo khu vực và mean tính trung bình trong từng nhóm.",
    ),
    Topic(
        "langgraph-ai-agents", "Xây dựng AI Agents với LangGraph",
        "AI & Machine Learning", r"\blanggraph\b|\bai agents?\b",
        ("LangGraph AI agent tutorial state graph nodes edges Python",
         "LangGraph checkpoint conditional edges tools AI agents tutorial"),
        "Một đồ thị dùng state để truyền dữ liệu giữa các node. Edge quyết định node tiếp "
        "theo, trong đó edge có điều kiện có thể chọn bước gọi công cụ hoặc kết thúc. "
        "Checkpoint lưu tiến độ để có thể khôi phục hoặc tạm dừng để duyệt.",
        "Checkpoint có vai trò nào trong một workflow LangGraph?",
        ("Lưu trạng thái để tiếp tục chạy về sau", "Xóa mọi state giữa hai node",
         "Thay thế API của mô hình", "Bắt mọi edge chạy song song"), 0,
        "Checkpoint lưu trạng thái tại các mốc để workflow có thể tiếp tục từ lần trước.",
    ),
    Topic(
        "docker-container", "Docker thực hành với image và container", "DevOps", r"\bdocker\b",
        ("Docker tutorial images containers Dockerfile", "Docker Compose volumes networking tutorial"),
        "Dockerfile mô tả cách tạo image; container là phiên bản đang chạy của image. Dùng "
        "volume cho dữ liệu cần giữ lâu dài. Compose mô tả các dịch vụ, mạng và volume của "
        "một ứng dụng nhiều thành phần trong cùng file cấu hình.",
        "Dữ liệu MySQL trong container nên đặt ở đâu để giữ lại khi thay container?",
        ("Trong image base", "Trong log stdout", "Trong lớp ghi tạm", "Trong volume"), 3,
        "Volume có vòng đời riêng với container và có thể gắn lại khi tạo container mới.",
    ),
    Topic(
        "linux-terminal", "Linux và terminal cho người mới", "DevOps", r"\blinux\b|\bbash\b",
        ("Linux terminal beginner tutorial shell files commands", "Linux permissions chmod processes tutorial"),
        "Vận dụng pwd, ls, cd để định hướng trong hệ thống tệp. Quyền đọc, ghi và thực thi "
        "được đặt riêng cho chủ sở hữu, nhóm và người khác. Chuyển đầu ra qua pipe khi "
        "muốn dùng kết quả của lệnh này làm đầu vào lệnh tiếp theo.",
        "Ký hiệu nào chuyển đầu ra của lệnh thứ nhất sang đầu vào lệnh thứ hai?",
        ("&", "|", ">", ";"), 1,
        "Pipe nối stdout của tiến trình trước với stdin của tiến trình tiếp theo.",
    ),
    Topic(
        "ui-ux-figma", "UI/UX từ wireframe đến prototype", "Thiết kế",
        r"\bfigma\b|\bui\b|\bux\b|\bwirefram",
        ("UI UX design wireframe tutorial Figma", "Figma interactive prototype accessibility tutorial"),
        "Wireframe giúp xác định cấu trúc và thứ tự ưu tiên trước khi đầu tư chi tiết thị giác. "
        "Prototype mô phỏng các luồng tương tác để kiểm thử tác vụ. Đánh giá khả năng đọc, "
        "tương phản, trạng thái focus và khả năng sử dụng bằng bàn phím.",
        "Prototype tương tác hữu ích nhất khi cần kiểm tra điều gì?",
        ("Mức dùng RAM của database", "TTL của cache", "Người dùng có hoàn thành được tác vụ",
         "Phiên bản của trình biên dịch"), 2,
        "Prototype cho phép người dùng thử các bước trong một luồng và phát hiện chỗ vướng.",
    ),
)


@dataclass(frozen=True)
class Video:
    video_id: str
    title: str
    attribution: str
    filename: str
    size: int
    duration: int


class UnsuitableVideo(RuntimeError):
    pass


class LowDiskSpace(RuntimeError):
    pass


def check_disk(directory: Path, additional: int) -> None:
    free = shutil.disk_usage(directory).free
    if free < FREE_RESERVE + additional:
        raise LowDiskSpace(
            f"Còn {free // MIB} MiB tại {directory}. Cần giữ trống {FREE_RESERVE // MIB} MiB "
            f"và thêm {math.ceil(additional / MIB)} MiB để tải hoặc ghép video."
        )


def probe_video(path: Path, max_height: int) -> tuple[int, int]:
    """Return duration in whole seconds and file size verified from the final MP4."""
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= VIDEO_LIMIT:
        raise UnsuitableVideo(f"File video không hợp lệ hoặc quá {VIDEO_LIMIT // MIB} MiB.")
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries",
         "format=format_name,duration:stream=codec_type,codec_name,height",
         "-of", "json", str(path)],
        check=True, capture_output=True, text=True, timeout=30,
    )
    data = json.loads(result.stdout)
    streams = data.get("streams", ())
    picture = [stream for stream in streams if stream.get("codec_type") == "video"]
    has_aac = any(stream.get("codec_type") == "audio" and stream.get("codec_name") == "aac"
                  for stream in streams)
    container = data.get("format", {})
    # H.264 with AAC plays in the browser without requiring a separate decoder.
    if ("mp4" not in container.get("format_name", "").split(",") or len(picture) != 1
            or picture[0].get("codec_name") != "h264" or not has_aac
            or not 0 < picture[0].get("height", 0) <= max_height):
        raise UnsuitableVideo(f"Không phải MP4 H.264/AAC trong giới hạn {max_height}p.")
    try:
        seconds = Decimal(container.get("duration", "0"))
    except (InvalidOperation, TypeError) as exc:
        raise UnsuitableVideo("Không đọc được thời lượng video.") from exc
    if not seconds.is_finite() or seconds < 1:
        raise UnsuitableVideo("Không đọc được thời lượng video.")
    return int(seconds.to_integral_value(rounding=ROUND_HALF_UP)), info.st_size


def validate_source(info: dict, video_id: str) -> None:
    if (info.get("id") != video_id or info.get("license") != CC_BY
            or info.get("availability") not in (None, "public")
            or info.get("live_status") in ("is_live", "is_upcoming", "post_live")
            or not 180 <= (info.get("duration") or 0) <= 4500):
        raise UnsuitableVideo("Cần video công khai 3–75 phút có giấy phép CC BY trên YouTube.")


def fetch_video(ydl_class, options: dict, video_id: str, max_height: int) -> Video:
    watch_url = f"https://www.youtube.com/watch?v={video_id}"
    output_name = f"youtube-{video_id}-{max_height}p.mp4"
    final_path = VIDEO_DIR / output_name
    with ydl_class(options) as browser:
        info = browser.extract_info(watch_url, download=False)
    validate_source(info, video_id)
    title = " ".join((info.get("title") or "").split())[:255]
    creator = " ".join((info.get("channel") or info.get("uploader") or "").split())
    if not title or not creator:
        raise UnsuitableVideo("Thiếu tiêu đề hoặc tên tác giả để ghi công.")

    if not final_path.exists():
        streams = info.get("requested_formats") or [info]
        estimated = sum(
            stream.get("filesize") or stream.get("filesize_approx")
            or int((stream.get("tbr") or 0) * info["duration"] * 1000 / 8)
            or VIDEO_LIMIT
            for stream in streams
        )
        if estimated > VIDEO_LIMIT and all(stream.get("filesize") for stream in streams):
            raise UnsuitableVideo("Dung lượng nguồn vượt giới hạn cho một video.")
        check_disk(VIDEO_DIR, 2 * min(estimated, VIDEO_LIMIT) + MUX_MARGIN)

        with TemporaryDirectory(prefix=".youtube-", dir=VIDEO_DIR) as temp:
            work = Path(temp)

            def guard_download(_status):
                downloaded = sum(file.stat().st_size for file in work.iterdir() if file.is_file())
                if downloaded > VIDEO_LIMIT:
                    raise UnsuitableVideo("Dung lượng tải vượt giới hạn cho một video.")
                check_disk(work, downloaded + MUX_MARGIN)

            def match_source(metadata, *, incomplete=False):
                if not incomplete:
                    validate_source(metadata, video_id)
                return None

            download_options = {
                **options,
                "outtmpl": str(work / "video.%(ext)s"),
                "merge_output_format": "mp4",
                "progress_hooks": [guard_download],
                "match_filter": match_source,
                "concurrent_fragment_downloads": 1,
            }
            with ydl_class(download_options) as downloader:
                downloader.extract_info(watch_url, download=True)
            staged = work / "video.mp4"
            probe_video(staged, max_height)
            staged.chmod(0o640)
            # Atomic publication without overwriting existing media.
            os.link(staged, final_path)

    duration, size = probe_video(final_path, max_height)
    account = pwd.getpwnam("nexalearn")
    group = grp.getgrnam("nexalearn")
    file_stat = final_path.stat()
    if (file_stat.st_uid, file_stat.st_gid) != (account.pw_uid, group.gr_gid):
        raise UnsuitableVideo(f"File {output_name} chưa thuộc nexalearn:nexalearn.")
    credit = (
        f"{title} — {creator}\nNguồn: {watch_url}\n"
        "Giấy phép: Creative Commons Attribution (CC BY), "
        "https://creativecommons.org/licenses/by/4.0/. "
        f"Bản lưu được đóng gói lại thành MP4 ở tối đa {max_height}p."
    )
    return Video(video_id, title, credit, output_name, size, duration)


def collect_videos(ydl_class, download_error, options: dict, topic: Topic, max_height: int):
    collected = []
    seen = set()
    search_options = {
        **options, "extract_flat": "in_playlist", "playlistend": 20, "noplaylist": False,
    }
    fallback = topic.searches[0].split(" tutorial", 1)[0] + " course for beginners"
    for index, query in enumerate((*topic.searches, fallback)):
        # Use YouTube's Creative Commons search filter and verify each video's license.
        search_url = "https://www.youtube.com/results?" + urlencode({
            "search_query": query, "sp": "EgIwAQ%3D%3D",
        })
        with ydl_class(search_options) as search:
            results = search.extract_info(search_url, download=False)
        for entry in results.get("entries", ()):
            video_id = (entry or {}).get("id") or ""
            title = entry.get("title", "") if entry else ""
            if (not VIDEO_ID.fullmatch(video_id) or video_id in seen
                    or not re.search(topic.keyword, title or "", re.IGNORECASE)):
                continue
            seen.add(video_id)
            try:
                video = fetch_video(ydl_class, options, video_id, max_height)
            except (download_error, UnsuitableVideo, FileNotFoundError, subprocess.SubprocessError) as exc:
                print(f"  Bỏ qua {video_id}: {exc}", flush=True)
                continue
            print(f"  {video.title} ({video.duration}s, {video.size / MIB:.1f} MiB)", flush=True)
            collected.append(video)
            if len(collected) == 2:
                return collected
            if index < len(topic.searches):
                break
    return []


def existing_course(db, course_model, topic: Topic, excluded=()):
    from sqlalchemy import func, or_, select

    return db.scalar(select(course_model).where(or_(
        course_model.slug == f"youtube-{topic.slug}",
        func.lower(course_model.title) == topic.title.lower(),
    )).where(course_model.id.not_in(excluded)))


def add_course(db, topic: Topic, videos: list[Video]) -> bool:
    from sqlalchemy import select

    from app.core.security import get_password_hash
    from app.models import (
        Course, CourseModule, Lesson, Quiz, QuizQuestion, User, UserRole, VideoAsset,
    )
    from app.models.course import CourseLevel, LessonType

    if existing_course(db, Course, topic):
        return False
    instructor = db.scalar(select(User).where(User.email == CATALOG_USER))
    if instructor is None:
        instructor = User(
            email=CATALOG_USER, full_name="NexaLearn · Học liệu mở",
            role=UserRole.INSTRUCTOR, is_active=False,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),
        )
        db.add(instructor)
    elif instructor.role != UserRole.INSTRUCTOR or instructor.is_active:
        raise RuntimeError("Email dành cho học liệu mở đã được một tài khoản khác sử dụng.")

    sources = "\n\n".join(video.attribution for video in videos)
    course = Course(
        slug=f"youtube-{topic.slug}", title=topic.title, category=topic.category,
        description=f"{topic.reading}\n\nNguồn video\n{sources}",
        instructor=instructor, level=CourseLevel.BEGINNER, is_published=True,
        thumbnail_url=f"https://i.ytimg.com/vi/{videos[0].video_id}/hqdefault.jpg",
        is_free=topic.price == 0, price=topic.price, original_price=topic.price,
    )
    module = CourseModule(course=course, week_number=1, title=topic.title)
    db.add(course)

    for position, video in enumerate(videos, 1):
        lesson = Lesson(
            module=module, lesson_order=position, title=video.title,
            lesson_type=LessonType.VIDEO, duration_seconds=video.duration,
            content=video.attribution,
        )
        lesson.video_asset = VideoAsset(
            file_path=f"./storage/videos/{video.filename}", file_size_bytes=video.size,
            mime_type="video/mp4", duration_seconds=video.duration,
        )

    Lesson(
        module=module, lesson_order=len(videos) + 1, title="Tóm tắt và thực hành",
        lesson_type=LessonType.READING, duration_seconds=0,
        content=f"{topic.reading}\n\nNguồn video\n{sources}",
    )
    quiz_lesson = Lesson(
        module=module, lesson_order=len(videos) + 2, title="Kiểm tra cuối chương",
        lesson_type=LessonType.QUIZ, duration_seconds=0,
    )
    quiz = Quiz(lesson=quiz_lesson, title=f"Kiểm tra: {topic.title}", passing_score_percent=80)
    QuizQuestion(
        quiz=quiz, question_text=topic.question, options=list(topic.options),
        correct_option_index=topic.correct, explanation=topic.explanation,
    )
    # Explicitly add children after assigning parent-side relationships.
    db.add_all([module, *module.lessons, quiz, *quiz.questions])
    db.flush()
    return True


def youtube_options(height: int) -> dict:
    return {
        "quiet": True, "noprogress": True, "cachedir": False, "noplaylist": True,
        "socket_timeout": 20, "retries": 2, "fragment_retries": 2,
        "format": (
            f"bv[height<={height}][ext=mp4][vcodec^=avc]+ba[ext=m4a][acodec^=mp4a]"
            f"/b[height<={height}][ext=mp4][vcodec^=avc][acodec^=mp4a]"
        ),
    }


def load_database():
    sys.path.insert(0, str(BACKEND))
    from dotenv import load_dotenv

    if not load_dotenv(BACKEND / ".env", override=True):
        raise RuntimeError("Không đọc được cấu hình backend tại /opt/nexalearn/backend/.env.")
    from app.db.session import SessionLocal, engine

    if engine.url.get_backend_name() != "mysql" or engine.url.database != "ai_agent_platform":
        raise RuntimeError("Backend cần trỏ tới database MySQL ai_agent_platform.")
    from sqlalchemy import inspect

    schema = inspect(engine)
    requirements = {
        "courses": {"price", "original_price", "is_free", "is_published"},
        "lessons": {"duration_seconds", "lesson_type", "module_id"},
        "video_assets": {"lesson_id", "file_path", "file_size_bytes", "mime_type", "duration_seconds"},
    }
    for table, required in requirements.items():
        missing = required - {column["name"] for column in schema.get_columns(table)}
        if missing:
            raise RuntimeError(f"MySQL thiếu cột trong {table}: {', '.join(sorted(missing))}.")
    return SessionLocal


def write_course(sessions, topic: Topic, videos: list[Video]) -> bool:
    with sessions.begin() as db:
        return add_course(db, topic, videos)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=len(TOPICS), help="Số chủ đề muốn có, tối đa 10.")
    parser.add_argument("--max-height", type=int, default=720, help="Độ phân giải tối đa, không quá 720p.")
    args = parser.parse_args()
    if not 1 <= args.limit <= len(TOPICS) or not 144 <= args.max_height <= 720:
        parser.error("--limit phải nằm trong 1–10 và --max-height trong 144–720.")
    account = pwd.getpwnam("nexalearn")
    group = grp.getgrnam("nexalearn")
    if (os.geteuid(), os.getegid()) != (account.pw_uid, group.gr_gid):
        parser.error("Chạy script bằng tài khoản dịch vụ nexalearn.")
    for command in ("ffmpeg", "ffprobe"):
        if not shutil.which(command):
            parser.error(f"Thiếu {command}. Cài gói ffmpeg trên VPS.")

    from yt_dlp import YoutubeDL
    from yt_dlp.utils import DownloadError

    SessionLocal = load_database()
    from app.models import Course

    VIDEO_DIR.mkdir(parents=True, exist_ok=True, mode=0o750)
    check_disk(VIDEO_DIR, 0)
    height = args.max_height
    options = youtube_options(height)
    created = 0
    existing = 0
    with (VIDEO_DIR / ".youtube-crawler.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            parser.exit(1, "Một phiên nhập YouTube khác đang chạy.\n")
        for topic in TOPICS[:args.limit]:
            with SessionLocal() as db:
                course = existing_course(db, Course, topic)
            if course:
                existing += 1
                print(f"Đã có: {topic.title}", flush=True)
                continue
            print(f"Đang tìm: {topic.title}", flush=True)
            try:
                videos = collect_videos(YoutubeDL, DownloadError, options, topic, height)
            except DownloadError as exc:
                print(f"  Không truy vấn được YouTube: {exc}", flush=True)
                continue
            except LowDiskSpace as exc:
                print(f"  Dừng tải: {exc}", file=sys.stderr, flush=True)
                break
            if not videos:
                print("  Chưa có đủ hai video phù hợp. Chưa tạo khóa học.", flush=True)
            elif write_course(SessionLocal, topic, videos):
                created += 1
                print(f"  Đã xuất bản: {topic.title}", flush=True)
            else:
                existing += 1

    remaining = args.limit - created - existing
    print(f"Đã thêm {created}, đã có {existing}, còn thiếu {remaining}/{args.limit} khóa.")
    return 1 if remaining else 0


if __name__ == "__main__":
    sys.exit(main())
