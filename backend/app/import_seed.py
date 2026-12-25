"""Import the NexaLearn seed without overwriting existing MySQL records."""

import argparse
from contextlib import closing
import json
from pathlib import Path
import re
import secrets
import sqlite3


# The order follows the foreign keys in backend/sql/seed_data.sql.
TABLES = {
    "roles": (("name",), {}),
    "users": (("email",), {}),
    "courses": (("slug",), {"instructor_id": "users"}),
    "course_modules": (("course_id", "week_number", "title"), {"course_id": "courses"}),
    "lessons": (("module_id", "lesson_order", "title"), {"module_id": "course_modules"}),
    "video_assets": (("lesson_id",), {"lesson_id": "lessons"}),
    "video_subtitles": (
        ("video_asset_id", "language_code", "vtt_file_path"),
        {"video_asset_id": "video_assets"},
    ),
    "quizzes": (("lesson_id", "title"), {"lesson_id": "lessons"}),
    "quiz_questions": (
        ("quiz_id", "question_text", "correct_option_index"),
        {"quiz_id": "quizzes"},
    ),
    "system_configs": (("config_key",), {}),
}

INSERT = re.compile(
    r"^INSERT IGNORE INTO `(?P<table>\w+)` \((?P<columns>[`\w, ]+)\) VALUES"
    r"(?P<rows>.*?);[ \t]*$",
    re.MULTILINE | re.DOTALL,
)


def read_seed(path: Path) -> dict[str, list[dict]]:
    source = path.read_text(encoding="utf-8-sig")
    data = {}
    with closing(sqlite3.connect(":memory:")) as scratch:
        scratch.row_factory = sqlite3.Row
        for statement in INSERT.finditer(source):
            table = statement["table"]
            if table not in TABLES or table in data:
                raise ValueError(f"Bảng seed không hợp lệ: {table}")
            columns = statement["columns"]
            scratch.execute(f"CREATE TABLE `{table}` ({columns})")
            scratch.execute(f"INSERT INTO `{table}` ({columns}) VALUES {statement['rows']}")
            data[table] = [dict(row) for row in scratch.execute(f"SELECT * FROM `{table}`")]
    if data.keys() != TABLES.keys():
        raise ValueError(f"Thiếu bảng trong file seed: {', '.join(TABLES.keys() - data.keys())}")
    for question in data["quiz_questions"]:
        question["options"] = json.loads(question["options"])
    return data


def import_seed(data: dict[str, list[dict]]) -> dict[str, int]:
    from sqlalchemy import select

    from app.core.security import get_password_hash
    from app.db.session import SessionLocal
    from app.models import Base

    inserted = {}
    id_map = {}
    with SessionLocal.begin() as db:
        for table, (identity, parents) in TABLES.items():
            model_table = Base.metadata.tables[table]
            id_map[table] = {}
            inserted[table] = 0
            for row in data[table]:
                values = dict(row)
                seed_id = values.pop("id", None)
                for column, parent in parents.items():
                    values[column] = id_map[parent][values[column]]
                match = select(model_table.c.id).where(
                    *(model_table.c[key] == values[key] for key in identity)
                )
                target_id = db.execute(match).scalar_one_or_none()
                if target_id is None:
                    if table == "users":
                        values["is_active"] = False
                        values["hashed_password"] = get_password_hash(secrets.token_urlsafe(32))
                    result = db.execute(model_table.insert().values(**values))
                    target_id = result.inserted_primary_key[0]
                    inserted[table] += 1
                if seed_id is not None:
                    id_map[table][seed_id] = target_id
    return inserted


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("seed", type=Path)
    parser.add_argument("--check", action="store_true", help="Lê file seed mà không kết nối MySQL.")
    args = parser.parse_args()
    data = read_seed(args.seed)
    if args.check:
        for table, rows in data.items():
            print(f"{table}: {len(rows)} dòng nguồn")
    else:
        for table, count in import_seed(data).items():
            print(f"{table}: đã thêm {count}/{len(data[table])} dòng seed")

    backend = args.seed.resolve().parent.parent
    paths = [row["file_path"] for row in data["video_assets"]]
    paths.extend(row["vtt_file_path"] for row in data["video_subtitles"])
    for path in paths:
        if not (backend / path).is_file():
            print(f"Thiếu file được tham chiếu: {path}")


if __name__ == "__main__":
    main()
