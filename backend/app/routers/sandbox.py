"""
Router Code Sandbox & AI Security Code Reviewer:
Thực thi Python cô lập an toàn, đo thời gian thực thi, tính Big-O và hỗ trợ AI Code Review
(autofix, detect_ai, complexity) qua n8n `code_review` -> Claude Sonnet (`tier="reasoning"`),
cùng lưu trữ bài nộp, bảng xếp hạng, nhóm học tập và cuộc thi lập trình trên MySQL.
"""
from datetime import datetime, timezone
import json
import logging
import re
from typing import Any, Dict, List, Literal, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.platform_sync import (
    LearningActivityEvent,
    SandboxContest,
    SandboxContestRegistration,
    SandboxGroupMember,
    SandboxStudyGroup,
    SandboxSubmission,
)
from app.models.user import StudentProfile, User
from app.services.llm_service import LLMService
from app.services.n8n_ai_bridge import trigger_n8n_claude
from app.tools.code_sandbox_tool import CodeSandboxTool

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/sandbox", tags=["Smart Code Sandbox"])


class RunCodeRequest(BaseModel):
    code: str = Field(..., min_length=1)
    language: str = "python"
    test_cases: Optional[List[Dict[str, Any]]] = None
    stdin: Optional[str] = ""
    timeout_seconds: int = Field(default=5, ge=1, le=15)


class SandboxAIAssistRequest(BaseModel):
    code: str = Field(..., min_length=1)
    language: str = "python"
    task: Literal["autofix", "detect_ai", "complexity"] = "autofix"
    problem_title: Optional[str] = None
    error_message: Optional[str] = None


class SandboxSubmitRequest(BaseModel):
    problem_id: str = Field(..., min_length=1, max_length=100)
    problem_title: Optional[str] = None
    code: str = Field(..., min_length=1)
    language: str = "python"
    test_cases: Optional[List[Dict[str, Any]]] = None
    stdin: Optional[str] = ""
    timeout_seconds: int = Field(default=5, ge=1, le=15)


class StudyGroupCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = None
    topic: str = Field(default="Algorithms", max_length=100)
    max_members: int = Field(default=50, ge=2, le=500)
    is_public: bool = True


class ContestCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    slug: Optional[str] = None
    description: Optional[str] = None
    difficulty: str = "INTERMEDIATE"
    status: str = "UPCOMING"
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    prize_tokens: int = Field(default=500, ge=0)
    problems_json: Optional[List[Dict[str, Any]]] = None


def _iso_utc(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat()
    return dt.isoformat()


def _get_or_create_student_profile(db: Session, user_id: int) -> StudentProfile:
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user_id).first()
    if profile is None:
        profile = StudentProfile(
            user_id=user_id,
            learner_id=f"LRN-{user_id:06d}",
            skill_score=0.0,
            learning_streak=0,
        )
        db.add(profile)
        db.flush()
    return profile


def _serialize_submission(sub: SandboxSubmission) -> Dict[str, Any]:
    return {
        "id": sub.id,
        "user_id": sub.user_id,
        "problem_id": sub.problem_id,
        "problem_title": sub.problem_title,
        "language": sub.language,
        "code": sub.code,
        "verdict": sub.verdict,
        "passed_tests": int(sub.passed_tests or 0),
        "total_tests": int(sub.total_tests or 0),
        "runtime_ms": int(sub.runtime_ms or 0),
        "score_awarded": int(sub.score_awarded or 0),
        "output": sub.output,
        "created_at": _iso_utc(sub.created_at),
    }


def _parse_json_object(raw_text: str) -> Optional[Dict[str, Any]]:
    if not raw_text:
        return None
    cleaned = raw_text.strip()
    if "```json" in cleaned:
        cleaned = cleaned.split("```json", 1)[1].split("```", 1)[0].strip()
    elif "```" in cleaned:
        cleaned = cleaned.split("```", 1)[1].split("```", 1)[0].strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                return parsed if isinstance(parsed, dict) else None
            except Exception:
                return None
    return None


@router.get("/health")
def sandbox_health():
    """Trả về trạng thái sẵn sàng thực tế và các ngôn ngữ khả dụng của Code Sandbox."""
    return CodeSandboxTool.get_capabilities()


@router.post("/execute")
def execute_code(
    req: RunCodeRequest,
    current_user: User = Depends(get_current_user)
):
    """Chạy mã nguồn trong subprocess Sandbox cô lập, kiểm tra test cases, phân tích Big O và quét bảo mật."""
    result = CodeSandboxTool.execute_code(
        code=req.code,
        language=req.language,
        test_cases=req.test_cases,
        timeout_seconds=req.timeout_seconds,
        stdin=req.stdin or "",
    )
    if result.get("worker_unavailable"):
        raise HTTPException(
            status_code=503,
            detail=result.get("stderr") or "Trình chạy mã phía máy chủ đang tạm ngừng.",
        )
    return result


@router.post("/ai-assist")
def sandbox_ai_assist(
    req: SandboxAIAssistRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Trợ lý AI Code Review cho Sandbox (`autofix`, `detect_ai`, `complexity`).
    Ưu tiên gọi n8n `code_review`, fallback sang `LLMService(tier="reasoning")` (Claude Sonnet).
    """
    payload = {
        "code": req.code,
        "language": req.language,
        "task": req.task,
        "problem_title": req.problem_title or "",
        "error_message": req.error_message or "",
    }

    parsed_result: Optional[Dict[str, Any]] = None
    finops_telemetry: Optional[Dict[str, Any]] = None
    source = ""

    # 1. Gọi n8n Claude Master Hub (`code_review`)
    n8n_res = trigger_n8n_claude("code_review", payload, user_id=current_user.id, db=db)
    if n8n_res.get("success") and not n8n_res.get("fallback_needed"):
        data = n8n_res.get("data")
        if isinstance(data, dict):
            parsed_result = data
            finops_telemetry = n8n_res.get("finops_telemetry")
            source = "n8n"

    # 2. Fallback sang LLMService(tier="reasoning")
    if parsed_result is None:
        llm = LLMService(tier="reasoning")
        if not llm.is_mock:
            prompt = (
                f"Nhiệm vụ: {req.task}\n"
                f"Ngôn ngữ: {req.language}\n"
                f"Bài toán: {req.problem_title or 'Algorithmic Sandbox Problem'}\n"
                f"Lỗi hiện tại (nếu có): {req.error_message or 'Không có'}\n\n"
                f"Mã nguồn:\n```{req.language}\n{req.code[:12000]}\n```\n\n"
                "Hãy phân tích và trả về DUY NHẤT một JSON object hợp lệ với đủ các khóa:\n"
                "{\n"
                '  "fixed_code": "<Mã nguồn đã sửa hoàn chỉnh hoặc tối ưu hóa (giữ nguyên nếu không có lỗi)>",\n'
                '  "explanation": "<Giải thích chi tiết bằng tiếng Việt về lỗi/độ phức tạp/dấu hiệu AI>",\n'
                '  "ai_probability": <Số nguyên từ 0 đến 100 thể hiện xác suất code do AI sinh>,\n'
                '  "signals": ["<Dấu hiệu phân tích 1>", "<Dấu hiệu phân tích 2>"],\n'
                '  "time_complexity": "<VD: O(N log N)>",\n'
                '  "space_complexity": "<VD: O(N)>"\n'
                "}"
            )
            raw_text, usage = llm.generate_content_with_usage(
                prompt=prompt,
                system_instruction="You are NexaLearn Principal Code Reviewer. Return ONLY valid JSON without prose outside JSON.",
                tier="reasoning",
                db=db,
                max_tokens=3072,
                temperature=0.1,
                user_id=current_user.id,
                feature=f"sandbox_{req.task}",
            )
            finops_telemetry = usage
            parsed = _parse_json_object(raw_text)
            if parsed:
                parsed_result = parsed
                source = "anthropic"

    # 3. Nếu cả n8n và Claude đều không khả dụng hoặc không trả kết quả hợp lệ -> 503
    if parsed_result is None:
        raise HTTPException(
            status_code=503,
            detail="Dịch vụ AI Code Review (n8n và Anthropic Claude) hiện không khả dụng.",
        )

    raw_signals = parsed_result.get("signals")
    signals = [str(s) for s in raw_signals] if isinstance(raw_signals, list) else []

    raw_prob = parsed_result.get("ai_probability")
    try:
        ai_prob = min(100, max(0, int(round(float(raw_prob))))) if raw_prob is not None else 0
    except (TypeError, ValueError):
        ai_prob = 0

    event_hub.publish_admins_sync(
        "ADMIN_TELEMETRY_UPDATED",
        {
            "source": f"sandbox_{req.task}",
            "user_id": current_user.id,
            "provider": source,
            "finops_telemetry": finops_telemetry,
        },
    )

    return {
        "success": True,
        "degraded": False,
        "task": req.task,
        "language": req.language,
        "fixed_code": str(parsed_result.get("fixed_code") or req.code),
        "explanation": str(parsed_result.get("explanation") or "Đã hoàn tất phân tích mã nguồn."),
        "ai_probability": ai_prob,
        "signals": signals,
        "time_complexity": str(parsed_result.get("time_complexity") or ""),
        "space_complexity": str(parsed_result.get("space_complexity") or ""),
        "finops_telemetry": finops_telemetry,
        "source": source,
    }


@router.post("/submit")
def submit_code(
    req: SandboxSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Chấm bài lập trình trong Sandbox, lưu SandboxSubmission, cập nhật skill_score và đẩy sự kiện realtime."""
    exec_res = CodeSandboxTool.execute_code(
        code=req.code,
        language=req.language,
        test_cases=req.test_cases,
        timeout_seconds=req.timeout_seconds,
        stdin=req.stdin or "",
    )
    if exec_res.get("worker_unavailable"):
        raise HTTPException(
            status_code=503,
            detail=exec_res.get("stderr") or "Trình chạy mã phía máy chủ đang tạm ngừng.",
        )

    passed_tests = int(exec_res.get("passed_tests") or 0)
    total_tests = max(1, int(exec_res.get("total_tests") or 1))
    raw_verdict = str(exec_res.get("verdict") or "WA").upper()
    runtime_ms = max(0, int(round(float(exec_res.get("execution_time_ms") or 0))))

    if raw_verdict == "AC":
        verdict = "AC"
        score_awarded = 100
    elif passed_tests > 0:
        verdict = "PARTIAL"
        score_awarded = max(1, int(round((passed_tests / total_tests) * 100)))
    else:
        verdict = raw_verdict
        score_awarded = 0

    problem_id = req.problem_id.strip()
    problem_title = (req.problem_title or problem_id).strip()
    output_text = (exec_res.get("stdout") or exec_res.get("stderr") or exec_res.get("error") or "")[:4000]

    prior_best = (
        db.query(func.max(SandboxSubmission.score_awarded))
        .filter(
            SandboxSubmission.user_id == current_user.id,
            SandboxSubmission.problem_id == problem_id,
        )
        .scalar()
    )
    prior_best_score = int(prior_best or 0)

    submission = SandboxSubmission(
        user_id=current_user.id,
        problem_id=problem_id,
        problem_title=problem_title,
        language=req.language,
        code=req.code,
        verdict=verdict,
        passed_tests=passed_tests,
        total_tests=total_tests,
        runtime_ms=runtime_ms,
        score_awarded=score_awarded,
        output=output_text,
    )
    db.add(submission)
    db.flush()

    db.add(
        LearningActivityEvent(
            user_id=current_user.id,
            event_type="SANDBOX_SUBMIT",
            score=score_awarded,
            metadata_json={
                "submission_id": submission.id,
                "problem_id": problem_id,
                "problem_title": problem_title,
                "language": req.language,
                "verdict": verdict,
                "passed_tests": passed_tests,
                "total_tests": total_tests,
                "runtime_ms": runtime_ms,
            },
        )
    )

    profile = _get_or_create_student_profile(db, current_user.id)
    if score_awarded > 0:
        delta = max(0.5, round(max(score_awarded - prior_best_score, 10) / 20.0, 2))
        profile.skill_score = min(100.0, round(float(profile.skill_score or 0.0) + delta, 2))
        if int(profile.learning_streak or 0) <= 0:
            profile.learning_streak = 1

    db.commit()
    db.refresh(submission)
    db.refresh(profile)

    if verdict == "AC":
        record_and_push_notification(
            db,
            user_id=current_user.id,
            title="Chúc mừng! Bài nộp đạt AC",
            message=f"Bạn đã hoàn thành '{problem_title}' ({passed_tests}/{total_tests} test cases, +{score_awarded} điểm).",
            notif_type="SANDBOX_AC",
            link="/sandbox",
            payload={
                "submission_id": submission.id,
                "problem_id": problem_id,
                "score_awarded": score_awarded,
            },
        )

    event_hub.publish_topic_sync(
        "leaderboard",
        "LEADERBOARD_UPDATED",
        {
            "user_id": current_user.id,
            "submission_id": submission.id,
            "problem_id": problem_id,
            "verdict": verdict,
            "score_awarded": score_awarded,
        },
    )
    event_hub.publish_user_sync(
        current_user.id,
        "PROFILE_UPDATED",
        {
            "user_id": current_user.id,
            "skill_score": float(profile.skill_score or 0.0),
            "learning_streak": int(profile.learning_streak or 0),
            "source": "sandbox_submit",
        },
    )

    return {
        "success": verdict == "AC",
        "submission": _serialize_submission(submission),
        "execution": exec_res,
        "skill_score": float(profile.skill_score or 0.0),
    }


@router.get("/submissions")
def list_my_submissions(
    problem_id: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy lịch sử nộp bài Code Sandbox của học viên hiện tại."""
    query = db.query(SandboxSubmission).filter(SandboxSubmission.user_id == current_user.id)
    if problem_id:
        query = query.filter(SandboxSubmission.problem_id == problem_id.strip())
    rows = (
        query.order_by(SandboxSubmission.created_at.desc(), SandboxSubmission.id.desc())
        .limit(limit)
        .all()
    )
    return [_serialize_submission(r) for r in rows]


@router.get("/leaderboard")
def get_sandbox_leaderboard(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """Bảng xếp hạng tổng hợp thực tế từ SandboxSubmission kết hợp User."""
    per_problem_rows = (
        db.query(
            SandboxSubmission.user_id.label("user_id"),
            SandboxSubmission.problem_id.label("problem_id"),
            func.max(SandboxSubmission.score_awarded).label("best_score"),
            func.max(SandboxSubmission.verdict == "AC").label("is_solved"),
            func.avg(SandboxSubmission.runtime_ms).label("avg_rt"),
            func.count(SandboxSubmission.id).label("sub_count"),
        )
        .group_by(SandboxSubmission.user_id, SandboxSubmission.problem_id)
        .all()
    )

    user_stats: Dict[int, Dict[str, Any]] = {}
    for row in per_problem_rows:
        uid = int(row.user_id)
        entry = user_stats.setdefault(
            uid,
            {"total_score": 0, "solved_count": 0, "rt_sum": 0.0, "submissions_count": 0},
        )
        entry["total_score"] += int(row.best_score or 0)
        if bool(row.is_solved):
            entry["solved_count"] += 1
        cnt = int(row.sub_count or 0)
        entry["rt_sum"] += float(row.avg_rt or 0.0) * cnt
        entry["submissions_count"] += cnt

    if not user_stats:
        return []

    users = db.query(User).filter(User.id.in_(list(user_stats.keys()))).all()
    user_map = {int(u.id): u for u in users}

    leaderboard = []
    for uid, st in user_stats.items():
        u = user_map.get(uid)
        if not u:
            continue
        subs_cnt = max(1, st["submissions_count"])
        leaderboard.append(
            {
                "user_id": uid,
                "name": u.full_name or u.email,
                "total_score": st["total_score"],
                "solved_count": st["solved_count"],
                "avg_runtime_ms": round(st["rt_sum"] / subs_cnt, 2),
                "submissions_count": st["submissions_count"],
            }
        )

    leaderboard.sort(
        key=lambda x: (-x["total_score"], -x["solved_count"], x["avg_runtime_ms"], x["user_id"])
    )
    limited = leaderboard[:limit]
    for idx, item in enumerate(limited, start=1):
        item["rank"] = idx
    return limited


def _serialize_study_group(
    db: Session,
    group: SandboxStudyGroup,
    current_user_id: Optional[int] = None,
) -> Dict[str, Any]:
    member_count = (
        db.query(func.count(SandboxGroupMember.id))
        .filter(SandboxGroupMember.group_id == group.id)
        .scalar()
        or 0
    )
    is_member = False
    if current_user_id is not None:
        is_member = (
            db.query(SandboxGroupMember.id)
            .filter(
                SandboxGroupMember.group_id == group.id,
                SandboxGroupMember.user_id == current_user_id,
            )
            .first()
            is not None
        )
    owner_name = group.owner.full_name if group.owner else ""
    return {
        "id": group.id,
        "name": group.name,
        "description": group.description,
        "topic": group.topic,
        "invite_code": group.invite_code,
        "owner_id": group.owner_id,
        "owner_name": owner_name,
        "max_members": group.max_members,
        "member_count": int(member_count),
        "is_public": bool(group.is_public),
        "is_member": is_member,
        "created_at": _iso_utc(group.created_at),
    }


@router.get("/study-groups")
def list_study_groups(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Danh sách nhóm học tập lập trình Sandbox từ MySQL."""
    groups = db.query(SandboxStudyGroup).order_by(SandboxStudyGroup.created_at.desc()).all()
    uid = current_user.id if current_user else None
    return [_serialize_study_group(db, g, uid) for g in groups]


@router.post("/study-groups", status_code=201)
def create_study_group(
    req: StudyGroupCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tạo nhóm học tập mới và tự động thêm người tạo làm OWNER."""
    group = SandboxStudyGroup(
        name=req.name.strip(),
        description=(req.description or "").strip() or None,
        topic=req.topic.strip() or "Algorithms",
        invite_code=f"GRP-{uuid.uuid4().hex[:8].upper()}",
        owner_id=current_user.id,
        max_members=req.max_members,
        is_public=req.is_public,
    )
    db.add(group)
    db.flush()

    db.add(
        SandboxGroupMember(
            group_id=group.id,
            user_id=current_user.id,
            role="OWNER",
        )
    )
    db.commit()
    db.refresh(group)
    return _serialize_study_group(db, group, current_user.id)


@router.post("/study-groups/{group_id}/toggle-join")
def toggle_join_study_group(
    group_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tham gia hoặc rời nhóm học tập."""
    group = db.query(SandboxStudyGroup).filter(SandboxStudyGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhóm học tập.")

    existing = (
        db.query(SandboxGroupMember)
        .filter(
            SandboxGroupMember.group_id == group_id,
            SandboxGroupMember.user_id == current_user.id,
        )
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
        joined = False
    else:
        current_count = (
            db.query(func.count(SandboxGroupMember.id))
            .filter(SandboxGroupMember.group_id == group_id)
            .scalar()
            or 0
        )
        if int(current_count) >= int(group.max_members or 50):
            raise HTTPException(status_code=409, detail="Nhóm học tập đã đạt số lượng thành viên tối đa.")
        db.add(
            SandboxGroupMember(
                group_id=group_id,
                user_id=current_user.id,
                role="MEMBER",
            )
        )
        db.commit()
        joined = True

    return {
        "success": True,
        "group_id": group_id,
        "joined": joined,
        "group": _serialize_study_group(db, group, current_user.id),
    }


def _serialize_contest(
    db: Session,
    contest: SandboxContest,
    current_user_id: Optional[int] = None,
) -> Dict[str, Any]:
    reg_count = (
        db.query(func.count(SandboxContestRegistration.id))
        .filter(SandboxContestRegistration.contest_id == contest.id)
        .scalar()
        or 0
    )
    is_registered = False
    if current_user_id is not None:
        is_registered = (
            db.query(SandboxContestRegistration.id)
            .filter(
                SandboxContestRegistration.contest_id == contest.id,
                SandboxContestRegistration.user_id == current_user_id,
            )
            .first()
            is not None
        )
    return {
        "id": contest.id,
        "slug": contest.slug,
        "title": contest.title,
        "description": contest.description,
        "difficulty": contest.difficulty,
        "status": contest.status,
        "starts_at": _iso_utc(contest.starts_at),
        "ends_at": _iso_utc(contest.ends_at),
        "prize_tokens": int(contest.prize_tokens or 0),
        "problems_json": contest.problems_json or [],
        "created_by": contest.created_by,
        "participants_count": int(reg_count),
        "is_registered": is_registered,
        "created_at": _iso_utc(contest.created_at),
    }


@router.get("/contests")
def list_contests(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Danh sách cuộc thi lập trình Sandbox từ MySQL."""
    contests = db.query(SandboxContest).order_by(SandboxContest.created_at.desc()).all()
    uid = current_user.id if current_user else None
    return [_serialize_contest(db, c, uid) for c in contests]


@router.post("/contests", status_code=201)
def create_contest(
    req: ContestCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tạo cuộc thi lập trình mới."""
    base_slug = re.sub(r"[^a-z0-9]+", "-", req.title.lower()).strip("-")[:60] or "contest"
    slug = (req.slug or "").strip() or f"{base_slug}-{uuid.uuid4().hex[:6]}"
    if db.query(SandboxContest).filter(SandboxContest.slug == slug).first():
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"

    contest = SandboxContest(
        slug=slug,
        title=req.title.strip(),
        description=(req.description or "").strip() or None,
        difficulty=req.difficulty.strip().upper(),
        status=req.status.strip().upper(),
        starts_at=req.starts_at,
        ends_at=req.ends_at,
        prize_tokens=req.prize_tokens,
        problems_json=req.problems_json or [],
        created_by=current_user.id,
    )
    db.add(contest)
    db.commit()
    db.refresh(contest)
    return _serialize_contest(db, contest, current_user.id)


@router.post("/contests/{contest_id}/register")
def register_contest(
    contest_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Đăng ký tham gia cuộc thi Sandbox."""
    contest = db.query(SandboxContest).filter(SandboxContest.id == contest_id).first()
    if not contest:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc thi.")

    existing = (
        db.query(SandboxContestRegistration)
        .filter(
            SandboxContestRegistration.contest_id == contest_id,
            SandboxContestRegistration.user_id == current_user.id,
        )
        .first()
    )
    if existing is None:
        reg = SandboxContestRegistration(
            contest_id=contest_id,
            user_id=current_user.id,
            score=0,
        )
        db.add(reg)
        db.commit()
        record_and_push_notification(
            db,
            user_id=current_user.id,
            title="Đăng ký cuộc thi thành công",
            message=f"Bạn đã đăng ký tham gia cuộc thi '{contest.title}'.",
            notif_type="CONTEST_REGISTERED",
            link="/sandbox",
            payload={"contest_id": contest.id, "slug": contest.slug},
        )

    return {
        "success": True,
        "contest_id": contest.id,
        "registered": True,
        "contest": _serialize_contest(db, contest, current_user.id),
    }
