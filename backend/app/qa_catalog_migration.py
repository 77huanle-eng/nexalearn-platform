"""Preview or update course metadata and restore lost pre-update learner history safely."""

import argparse
from datetime import datetime

from sqlalchemy import func, select

from app.db.session import SessionLocal
from app.models import (
    Course,
    CourseModule,
    Enrollment,
    Lesson,
    Order,
    OrderStatus,
    Quiz,
    QuizQuestion,
    QuizSubmission,
    VideoAsset,
    VideoProgress,
    VideoSubtitle,
)
from app.models.course import LessonType
from app.models.platform_sync import LearningActivityEvent
from app.services.course_service import CourseService


EXCEL_READING = (
    "Chuẩn hóa bảng dữ liệu Excel\n"
    "Mỗi hàng là một quan sát, mỗi cột là một thuộc tính. Dùng tiêu đề duy nhất, "
    "chuẩn hóa ngày và số, kiểm tra giá trị thiếu rồi chuyển vùng dữ liệu thành Excel Table. "
    "Tạo PivotTable để tổng hợp doanh thu theo tháng; đối chiếu tổng với SUMIFS. "
    "Khi bổ sung dữ liệu, làm mới PivotTable và PivotChart trước khi đọc kết quả."
)
EXCEL_QUESTIONS = (
    ("Công cụ nào phù hợp để tổng hợp doanh thu theo tháng và theo khu vực?",
     ["PivotTable", "Page Break", "Find & Replace", "Freeze Panes"], 0,
     "PivotTable cho phép chọn nhiều chiều phân tích và tổng hợp số liệu."),
    ("Hàm nào tính tổng doanh thu của đúng một khu vực và một mặt hàng?",
     ["COUNT", "SUMIFS", "LEFT", "RANK"], 1,
     "SUMIFS tính tổng các dòng thỏa đồng thời các điều kiện."),
    ("PivotChart sẽ phản ánh bộ lọc của nguồn nào?",
     ["Mọi ô trên trang tính", "Chỉ trang in", "PivotTable liên kết", "Thanh công thức"], 2,
     "PivotChart trình bày dữ liệu tổng hợp từ PivotTable liên kết."),
    ("Nên chuẩn bị cột ngày tháng dạng chuỗi thế nào trước khi nhóm theo tháng?",
     ["Bỏ tiêu đề cột", "Gộp ô ngày", "Chỉ tô màu dữ liệu", "Chuyển thành kiểu ngày nhất quán"], 3,
     "Excel cần giá trị ngày thật để nhóm và sắp xếp theo thời gian."),
)


MYSQL_QUESTIONS = (
    ("Clause nào lọc các dòng trước khi GROUP BY?", ["HAVING", "ORDER BY", "WHERE", "LIMIT"], 2,
     "WHERE áp dụng điều kiện cho từng dòng trước bước nhóm."),
    ("Muốn giữ cả khách hàng chưa có đơn, nên nối customers với orders bằng phép nào?",
     ["INNER JOIN", "LEFT JOIN", "CROSS JOIN", "UNION ALL"], 1,
     "LEFT JOIN giữ toàn bộ dòng của bảng bên trái."),
    ("COUNT(discount) xử lý giá trị NULL thế nào?", ["Đếm mọi dòng", "Bỏ qua NULL", "Trả về NULL", "Báo lỗi"], 1,
     "COUNT(cột) chỉ đếm giá trị khác NULL."),
    ("Sau khi GROUP BY customer_id, dùng gì để chỉ lấy nhóm có tổng doanh thu trên một triệu?",
     ["LIMIT 1000000", "WHERE SUM(amount) > 1000000", "ORDER BY amount", "HAVING SUM(amount) > 1000000"], 3,
     "HAVING lọc trên kết quả tổng hợp của từng nhóm."),
    ("Cần lấy 5 đơn mới nhất, dùng mệnh đề nào để thứ tự ổn định khi thời gian bằng nhau?",
     ["ORDER BY created_at DESC, id DESC LIMIT 5", "LIMIT 5", "GROUP BY id LIMIT 5", "ORDER BY created_at ASC LIMIT 5"], 0,
     "Sắp xếp giảm dần theo thời gian và khóa duy nhất trước khi giới hạn kết quả."),
    ("Ràng buộc nào đảm bảo mỗi giá trị trong cột email là duy nhất và có thể dùng làm khóa tìm kiếm?",
     ["DEFAULT", "UNIQUE", "CHECK", "AUTO_INCREMENT"], 1,
     "UNIQUE ngăn hai dòng có cùng giá trị khác NULL trong cột hoặc tổ hợp cột."),
    ("Từ khóa nào loại bỏ các dòng trùng lặp khỏi kết quả SELECT?",
     ["DISTINCT", "GROUP BY ALL", "UNIQUE", "FILTER"], 0,
     "SELECT DISTINCT trả về các giá trị hoặc bộ giá trị khác nhau."),
    ("FOREIGN KEY giữa orders.user_id và users.id dùng để làm gì?",
     ["Tăng dung lượng bảng", "Đảm bảo tham chiếu hợp lệ tới user tồn tại", "Tự động mã hóa dữ liệu", "Thay thế PRIMARY KEY"], 1,
     "Khóa ngoại bảo toàn toàn vẹn tham chiếu giữa bảng con và bảng cha."),
    ("Khi tạo INDEX trên cột created_at, tác dụng chính là gì?",
     ["Giảm kích thước bảng", "Tăng tốc truy vấn lọc/sắp xếp theo created_at", "Ngăn chèn giá trị NULL", "Xóa dữ liệu cũ tự động"], 1,
     "INDEX giúp MySQL tìm kiếm theo điều kiện WHERE và ORDER BY nhanh hơn mà không quét toàn bảng."),
    ("Để cập nhật email cho đúng user có id = 5 mà không ảnh hưởng dòng khác, câu lệnh nào đúng?",
     ["UPDATE users SET email = 'a@b.com'", "UPDATE users SET email = 'a@b.com' WHERE id = 5", "ALTER TABLE users SET email = 'a@b.com'", "MODIFY users WHERE id = 5"], 1,
     "Luôn dùng WHERE với khóa chính để giới hạn đúng dòng cần cập nhật."),
)

PYTHON_QUESTIONS = (
    ("Trong Python, kiểu dữ liệu nào là bất biến (immutable) sau khi khởi tạo?",
     ["tuple", "list", "dict", "set"], 0,
     "tuple không thể thêm, xóa hoặc sửa phần tử sau khi khởi tạo, khác với list, dict và set."),
    ("Kết quả của biểu thức len(set([1, 2, 2, 3, 3, 3])) trong Python là bao nhiêu?",
     ["3", "6", "2", "Lỗi TypeError"], 0,
     "set loại bỏ các phần tử trùng lặp nên chỉ còn {1, 2, 3} với độ dài là 3."),
    ("Khi dùng with open('data.txt', 'r', encoding='utf-8') as f, lợi ích chính là gì?",
     ["Tự động đóng file kể cả khi xảy ra ngoại lệ", "Tăng tốc CPU gấp đôi", "Tự động chuyển file sang JSON", "Bỏ qua lỗi không tìm thấy file"], 0,
     "Context manager with đảm bảo __exit__ được gọi để giải phóng tài nguyên file an toàn."),
    ("Biểu thức [x * x for x in range(4) if x % 2 == 0] trả về giá trị nào?",
     ["[0, 4]", "[0, 1, 4, 9]", "[4, 16]", "[2, 4]"], 0,
     "range(4) gồm 0, 1, 2, 3; các số chẵn là 0 và 2 nên bình phương tương ứng là [0, 4]."),
    ("Sự khác nhau giữa phép so sánh == và is trong Python là gì?",
     ["== so sánh giá trị, is so sánh danh tính đối tượng trong bộ nhớ", "== chỉ dùng cho số, is chỉ dùng cho chuỗi", "Hai toán tử hoàn toàn giống nhau", "is so sánh kiểu dữ liệu còn == so sánh độ dài"], 0,
     "== gọi __eq__ để so sánh giá trị, còn is kiểm tra hai biến có trỏ tới cùng một object hay không."),
    ("Nên dùng phương thức nào để đọc khóa 'timeout' từ dict cfg mà không lỗi nếu khóa chưa tồn tại?",
     ["cfg.get('timeout', 30)", "cfg['timeout']", "cfg.pop('timeout')", "cfg.keys('timeout')"], 0,
     "dict.get(key, default) trả về giá trị mặc định thay vì ném KeyError."),
    ("Trong hàm Python, tham số mặc định def add_item(x, items=None): được khuyên dùng thay cho items=[] vì sao?",
     ["Tránh dùng chung một list đột biến qua nhiều lần gọi hàm", "items=None chạy nhanh hơn 10 lần", "Python cấm dùng [] làm giá trị mặc định", "Để items tự chuyển thành tuple"], 0,
     "Giá trị mặc định chỉ được đánh giá một lần khi định nghĩa hàm, nên list mặc định sẽ bị chia sẻ giữa các lần gọi."),
    ("Khối try ... except ValueError: ... finally: thực thi khối finally khi nào?",
     ["Luôn chạy dù có hay không có ngoại lệ xảy ra", "Chỉ chạy khi có ValueError", "Chỉ chạy khi không có lỗi nào", "Chỉ chạy khi gọi raise"], 0,
     "finally luôn được thực thi để dọn dẹp tài nguyên trước khi rời khối try/except."),
    ("Trong hàm def calc(*args, **kwargs):, args và kwargs lần lượt có kiểu gì?",
     ["tuple và dict", "list và tuple", "dict và list", "set và dict"], 0,
     "*args gom các đối số vị trí thành tuple, còn **kwargs gom đối số từ khóa thành dict."),
    ("Lệnh nào trong Python dùng để tạo môi trường ảo (virtual environment) chuẩn tích hợp sẵn?",
     ["python -m venv .venv", "python -m pip install global", "python --sandbox init", "pip freeze > .venv"], 0,
     "Mô-đun venv đi kèm thư viện chuẩn Python tạo môi trường cô lập cho từng dự án."),
)


def _seed_quiz_questions(db, *, slug: str, label: str, questions: tuple, apply: bool, changes: list[str]) -> None:
    quizzes = db.scalars(select(Quiz).join(Lesson).join(CourseModule).join(Course)
                         .where(Course.slug == slug).with_for_update()).all()
    for quiz in quizzes:
        if db.scalar(select(QuizSubmission.id).where(QuizSubmission.quiz_id == quiz.id).limit(1)):
            continue
        existing = set(db.scalars(select(QuizQuestion.question_text).where(QuizQuestion.quiz_id == quiz.id)))
        missing = [item for item in questions if item[0] not in existing]
        if missing:
            changes.append(f"Quiz {label} #{quiz.id}: bổ sung {len(missing)} câu, giữ nguyên đề hiện có.")
        if apply:
            for text, options, correct, explanation in missing:
                db.add(QuizQuestion(quiz_id=quiz.id, question_text=text, options=options,
                                    correct_option_index=correct, explanation=explanation))
            db.flush()


MYSQL_SUBTITLE_FILES = (
    ("HYD8KjPB9F8", "en", "./app/data/subtitles/mysql_HYD8KjPB9F8.en.vtt"),
    ("HYD8KjPB9F8", "vi", "./app/data/subtitles/mysql_HYD8KjPB9F8.vi.vtt"),
    ("zgYqUP_PhQo", "en", "./app/data/subtitles/mysql_zgYqUP_PhQo.en.vtt"),
    ("zgYqUP_PhQo", "vi", "./app/data/subtitles/mysql_zgYqUP_PhQo.vi.vtt"),
)


def _seed_mysql_subtitles(db, *, apply: bool, changes: list[str]) -> None:
    from pathlib import Path
    import re
    base_dir = Path(__file__).resolve().parent.parent
    assets = db.scalars(select(VideoAsset).where(
        VideoAsset.file_path.contains("HYD8KjPB9F8") | VideoAsset.file_path.contains("zgYqUP_PhQo")
    )).all()
    for asset in assets:
        for vid_code, lang, rel_vtt in MYSQL_SUBTITLE_FILES:
            if vid_code not in (asset.file_path or ""):
                continue
            full_path = base_dir / rel_vtt.lstrip("./")
            if not full_path.is_file():
                continue
            existing = db.scalar(select(VideoSubtitle).where(
                VideoSubtitle.video_asset_id == asset.id, VideoSubtitle.language_code == lang,
            ))
            if existing is not None:
                continue
            changes.append(f"Video #{asset.id}: bổ sung phụ đề chuẩn WebVTT ({lang}).")
            if apply:
                raw_vtt = full_path.read_text(encoding="utf-8")
                plain_lines = [
                    ln.strip() for ln in raw_vtt.splitlines()
                    if ln.strip() and ln.strip() != "WEBVTT" and "-->" not in ln and not re.match(r"^\d+$", ln.strip())
                ]
                db.add(VideoSubtitle(
                    video_asset_id=asset.id,
                    language_code=lang,
                    vtt_file_path=rel_vtt,
                    full_transcript=" ".join(plain_lines),
                ))
    if apply:
        db.flush()


def migrate(db, *, apply: bool) -> list[str]:
    changes = []
    _seed_quiz_questions(db, slug="youtube-mysql-truy-van", label="MySQL", questions=MYSQL_QUESTIONS, apply=apply, changes=changes)
    _seed_quiz_questions(db, slug="youtube-python-thuc-hanh", label="Python", questions=PYTHON_QUESTIONS, apply=apply, changes=changes)
    _seed_mysql_subtitles(db, apply=apply, changes=changes)
    courses = db.scalars(select(Course).where(
        func.lower(Course.title).contains("excel") | (
            func.lower(Course.title).contains("react") & func.lower(Course.title).contains("fastapi")
        )
    )).all()
    for course in courses:
        excel = "excel" in course.title.lower()
        category = "Phân tích dữ liệu" if excel else "Phát triển web"
        if course.category != category:
            changes.append(f"#{course.id} {course.title}: danh mục → {category}")
            if apply:
                course.category = category
        if not excel:
            continue

        lesson = db.scalar(select(Lesson).join(CourseModule).where(
            CourseModule.course_id == course.id, CourseModule.week_number == 1, Lesson.lesson_order == 2,
        ).order_by(Lesson.id))
        if lesson and ("ai agent" in f"{lesson.title} {lesson.content or ''}".lower()
                       or "langgraph" in f"{lesson.title} {lesson.content or ''}".lower()):
            asset = db.scalar(select(VideoAsset.id).where(VideoAsset.lesson_id == lesson.id))
            if asset:
                changes.append(f"Bài #{lesson.id}: cần xác nhận video thay thế trước khi sửa nội dung.")
            elif lesson.lesson_type != LessonType.QUIZ:
                changes.append(f"Bài #{lesson.id}: chuyển sang tài liệu chuẩn hóa bảng Excel.")
                if apply:
                    lesson.title = "Chuẩn hóa dữ liệu và phân tích trong Excel"
                    lesson.content = EXCEL_READING
                    lesson.lesson_type = LessonType.READING
        quizzes = db.scalars(select(Quiz).join(Lesson).join(CourseModule).where(
            CourseModule.course_id == course.id,
        )).all()
        for quiz in quizzes:
            if db.scalar(select(QuizSubmission.id).where(QuizSubmission.quiz_id == quiz.id).limit(1)):
                changes.append(f"Quiz #{quiz.id}: giữ nguyên đề đã có lượt thi.")
                continue
            existing = set(db.scalars(select(QuizQuestion.question_text).where(QuizQuestion.quiz_id == quiz.id)))
            missing = [item for item in EXCEL_QUESTIONS if item[0] not in existing]
            if missing:
                changes.append(f"Quiz #{quiz.id}: bổ sung {len(missing)} câu hỏi Excel, giữ nguyên câu hiện có.")
            if apply:
                for text, options, correct, explanation in missing:
                    db.add(QuizQuestion(quiz_id=quiz.id, question_text=text, options=options,
                                        correct_option_index=correct, explanation=explanation))

    changes.extend(restore_migrated_learner_history(db, apply=apply))
    return changes


def _find_target_course(db, keywords: tuple[str, ...], preferred_slugs: tuple[str, ...] = ()):
    for slug in preferred_slugs:
        found = db.scalar(select(Course).where(Course.slug == slug))
        if found is not None:
            return found
    for course in db.scalars(select(Course).order_by(Course.id.asc())).all():
        hay = f"{course.slug or ''} {course.title or ''}".lower()
        if all(kw in hay for kw in keywords):
            return course
    return None


def restore_migrated_learner_history(db, *, apply: bool) -> list[str]:
    """Khôi phục ghi danh/tiến độ bị mất khi khóa học cũ bị thay ID, không ghi đè dữ liệu mới."""
    changes: list[str] = []
    existing_course_ids = set(db.scalars(select(Course.id)).all())

    excel_course = _find_target_course(db, ("excel",), ("youtube-excel-python-phan-tich",))
    langgraph_course = _find_target_course(db, ("langgraph",), ("youtube-langgraph-thuc-chien",))

    events = db.scalars(
        select(LearningActivityEvent).order_by(LearningActivityEvent.created_at.asc(), LearningActivityEvent.id.asc())
    ).all()
    for ev in events:
        if ev.course_id is None or ev.course_id in existing_course_ids:
            continue
        meta = ev.metadata_json if isinstance(ev.metadata_json, dict) else {}
        lesson_title = str(meta.get("lesson_title") or "").lower()
        course_title = str(meta.get("course_title") or "").lower()
        target_course = None
        if "excel" in lesson_title or "excel" in course_title:
            target_course = excel_course
        elif "langgraph" in lesson_title or "langgraph" in course_title or "ai agent" in course_title:
            target_course = langgraph_course
        if target_course is None:
            continue

        existing_enroll = db.scalar(
            select(Enrollment).where(Enrollment.user_id == ev.user_id, Enrollment.course_id == target_course.id)
        )
        if existing_enroll is None:
            changes.append(
                f"Khôi phục ghi danh user #{ev.user_id} từ khóa cũ #{ev.course_id} → #{target_course.id} ({target_course.title})."
            )
            if apply:
                db.add(
                    Enrollment(
                        user_id=ev.user_id,
                        course_id=target_course.id,
                        status="ACTIVE",
                        progress_percent=0.0,
                        enrolled_at=ev.created_at or datetime.utcnow(),
                    )
                )
                db.flush()

        if ev.event_type == "LESSON_COMPLETE":
            first_lesson = db.scalar(
                select(Lesson)
                .join(CourseModule, Lesson.module_id == CourseModule.id)
                .where(CourseModule.course_id == target_course.id, Lesson.lesson_type != LessonType.QUIZ)
                .order_by(CourseModule.week_number.asc(), Lesson.lesson_order.asc(), Lesson.id.asc())
            )
            if first_lesson is not None:
                existing_prog = db.scalar(
                    select(VideoProgress).where(
                        VideoProgress.user_id == ev.user_id,
                        VideoProgress.lesson_id == first_lesson.id,
                    )
                )
                if existing_prog is None:
                    changes.append(
                        f"Khôi phục tiến độ bài #{first_lesson.id} ({first_lesson.title}) cho user #{ev.user_id}."
                    )
                    if apply:
                        dur = int(first_lesson.duration_seconds or meta.get("position_seconds") or 0)
                        db.add(
                            VideoProgress(
                                user_id=ev.user_id,
                                lesson_id=first_lesson.id,
                                last_position_seconds=dur,
                                verified_watch_seconds=dur,
                                is_completed=True,
                                updated_at=ev.created_at or datetime.utcnow(),
                            )
                        )
                        db.flush()
                        progress_info = CourseService.calculate_course_progress(db, ev.user_id, target_course.id)
                        enr = db.scalar(
                            select(Enrollment).where(
                                Enrollment.user_id == ev.user_id,
                                Enrollment.course_id == target_course.id,
                            )
                        )
                        if enr is not None:
                            enr.progress_percent = float(progress_info["progress_percent"])
                            if progress_info["is_completed"]:
                                enr.status = "COMPLETED"

    paid_orders = db.scalars(select(Order).where(Order.status == OrderStatus.PAID)).all()
    for order in paid_orders:
        raw_cid = str(order.course_id or "").strip()
        if not raw_cid.isdigit():
            continue
        old_cid = int(raw_cid)
        if old_cid in existing_course_ids:
            continue
        title_lower = str(order.course_title or "").lower()
        target_course = None
        if "langgraph" in title_lower or "ai agent" in title_lower:
            target_course = langgraph_course
        elif "excel" in title_lower:
            target_course = excel_course
        if target_course is None:
            continue
        existing_enroll = db.scalar(
            select(Enrollment).where(Enrollment.user_id == order.user_id, Enrollment.course_id == target_course.id)
        )
        if existing_enroll is None:
            changes.append(
                f"Khôi phục ghi danh đơn đã thanh toán {order.order_code} (user #{order.user_id}) → #{target_course.id}."
            )
            if apply:
                db.add(
                    Enrollment(
                        user_id=order.user_id,
                        course_id=target_course.id,
                        status="ACTIVE",
                        progress_percent=0.0,
                        enrolled_at=order.paid_at or order.created_at or datetime.utcnow(),
                    )
                )
                db.flush()
    return changes


def unpublish_empty_stub_courses(db, *, apply: bool) -> list[str]:
    changes: list[str] = []
    courses = db.scalars(select(Course).where(Course.is_published.is_(True))).all()
    for course in courses:
        lesson_count = db.scalar(
            select(func.count(Lesson.id))
            .join(CourseModule, Lesson.module_id == CourseModule.id)
            .where(CourseModule.course_id == course.id)
        ) or 0
        enroll_count = db.scalar(
            select(func.count(Enrollment.id)).where(Enrollment.course_id == course.id)
        ) or 0
        if lesson_count == 0 and enroll_count == 0:
            changes.append(f"Ẩn khóa rỗng chưa có bài học #{course.id} ({course.title}) khỏi danh mục.")
            if apply:
                course.is_published = False
    return changes


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Commit approved course edits.")
    args = parser.parse_args()
    with SessionLocal.begin() as db:
        rows = migrate(db, apply=args.apply)
    print("Đã áp dụng" if args.apply else "Xem trước, không ghi dữ liệu")
    for line in rows:
        print(line)


if __name__ == "__main__":
    main()
