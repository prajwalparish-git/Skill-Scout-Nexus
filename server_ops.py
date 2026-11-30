"""Operations and Control Center: comprehensive telemetry, user logs, question bank curation,
catalog management, zero-credential feature testing, and database maintenance.
"""

from __future__ import annotations

import csv
import io
import json
import platform
import time
from dataclasses import asdict
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import BaseModel

from core import ai_router, mailer
from database import crud
from piq import db, devices, journey, question_bank, services, study_library, syllabus
from piq.config import DATA_DIR, DIFFICULTIES, settings
from server_auth import require_ops

router = APIRouter(prefix="/api/ops", tags=["ops"], dependencies=[Depends(require_ops)])


def _device(ua: str) -> dict:
    return {"browser": devices.browser(ua), "os": devices.os_name(ua)}


def _sync() -> dict:
    try:
        s = crud.sync_status()
    except Exception as e:
        return {"error": type(e).__name__}
    return {
        "cloud_configured": s.cloud_configured,
        "state": s.state,
        "pending": s.pending,
        "set_aside": s.set_aside,
        "last_synced_at": s.last_synced_at.isoformat() if s.last_synced_at else None,
    }


def _db_stats() -> dict[str, Any]:
    s = settings()
    db_file = Path(s.db_path)
    size_mb = round(db_file.stat().st_size / (1024 * 1024), 2) if db_file.exists() else 0.0
    with db.connection() as conn:
        c = conn.cursor()
        students_cnt = c.execute("SELECT COUNT(*) FROM students").fetchone()[0]
        sessions_cnt = c.execute("SELECT COUNT(*) FROM student_sessions").fetchone()[0]
        quizzes_cnt = c.execute("SELECT COUNT(*) FROM quiz_attempts").fetchone()[0]
        certs_cnt = c.execute("SELECT COUNT(*) FROM student_certificates").fetchone()[0]
        events_cnt = c.execute("SELECT COUNT(*) FROM auth_events").fetchone()[0]
        resumes_cnt = c.execute("SELECT COUNT(*) FROM student_resumes").fetchone()[0]
    return {
        "file_size_mb": size_mb,
        "path": str(db_file),
        "tables": {
            "students": students_cnt,
            "sessions": sessions_cnt,
            "quiz_attempts": quizzes_cnt,
            "certificates": certs_cnt,
            "auth_events": events_cnt,
            "resumes": resumes_cnt,
        },
    }


# --- 1. Overview & Telemetry --------------------------------------------------------------------


@router.get("/overview")
def overview() -> dict:
    s = settings()
    now = time.time()
    students = db.ops_students()
    events = db.auth_events(300)
    since = now - 24 * 3600
    kinds: dict[str, int] = {}
    for e in events:
        if e["at"] >= since:
            kinds[e["kind"]] = kinds.get(e["kind"], 0) + 1
    sessions = db.all_sessions(now)
    db_info = _db_stats()

    return {
        "generated_at": now,
        "totals": {
            "students": len(students),
            "verified": sum(1 for r in students if r["email_verified"]),
            "live_sessions": len(sessions),
            "quiz_attempts": sum(r["quizzes"] or 0 for r in students),
            "events_24h": kinds,
            "bank_questions": question_bank.size(),
            "db_size_mb": db_info["file_size_mb"],
        },
        "students": [
            {
                "id": r["id"],
                "name": r["name"],
                "username": r["username"],
                "email": r["email"],
                "role": r["target_role"],
                "created_at": r["created_at"],
                "status": r["account_status"],
                "verified": bool(r["email_verified"]),
                "organization": r["org_id"] is not None,
                "sessions": r["sessions"],
                "last_sign_in": r["last_sign_in"],
                "quizzes": r["quizzes"],
                "failures": r["failures"] or 0,
                "locked": bool(r["locked_until"] and r["locked_until"] > now),
            }
            for r in students
        ],
        "events": [
            {
                "at": e["at"],
                "kind": e["kind"],
                "who": e["username"] or e["identifier"],
                "ip": e["ip"],
                "location": e["location"],
                "detail": e["detail"],
                **_device(e["user_agent"]),
            }
            for e in events
        ],
        "sessions": [
            {
                "username": r["username"],
                "created_at": r["created_at"],
                "last_seen": r["last_seen"] or None,
                "ip": r["ip"],
                "location": r["location"],
                **_device(r["user_agent"]),
            }
            for r in sessions
        ],
        "ai_usage": [dict(r) for r in db.agent_usage()],
        "providers": [asdict(p) for p in ai_router.status()],
        "db_stats": db_info,
        "system": {
            "mode": "local" if s.local_mode else "online",
            "mock_mode": s.mock_mode,
            "engine": journey.engine_status().line,
            "models": {"large": s.model_large, "small": s.model_small},
            "mail": "SMTP (prajwalparish@gmail.com)"
            if mailer.configured()
            else "local outbox file",
            "app_url": s.app_url,
            "preload_allowed": s.preload,
            "question_bank": question_bank.size(),
            "database": str(s.db_path),
            "sync": _sync(),
            "python": platform.python_version(),
            "platform": platform.platform(terse=True),
        },
    }


# --- 2. User Inspector & Logs -------------------------------------------------------------------


@router.get("/user/{identifier}/details")
def user_details(identifier: str) -> dict:
    """Detailed audit logs for a single user: devices, events, quizzes, interviews, certificates."""
    with db.connection() as conn:
        c = conn.cursor()
        student = c.execute(
            """SELECT id, name, username, email, target_role, created_at, email_verified,
                      account_status, org_name, org_id
               FROM students
               WHERE username = ? OR email = ? OR id = ?""",
            (identifier, identifier, identifier),
        ).fetchone()

        if student is None:
            raise HTTPException(404, f"Student {identifier!r} not found.")

        sid = student["id"]
        uname = student["username"]

        # Sessions & Devices
        sessions = [
            {
                "id": r["id"],
                "ip": r["ip"],
                "location": r["location"],
                "created_at": r["created_at"],
                "last_seen": r["last_seen"],
                **_device(r["user_agent"]),
            }
            for r in c.execute(
                "SELECT * FROM student_sessions WHERE student_id = ? ORDER BY created_at DESC",
                (sid,),
            ).fetchall()
        ]

        # Auth events
        events = [
            {
                "at": r["at"],
                "kind": r["kind"],
                "ip": r["ip"],
                "location": r["location"],
                "detail": r["detail"],
                **_device(r["user_agent"]),
            }
            for r in c.execute(
                "SELECT * FROM auth_events WHERE student_id = ? OR username = ? "
                "ORDER BY at DESC LIMIT 100",
                (sid, uname),
            ).fetchall()
        ]

        # Quizzes
        quizzes = [
            {
                "id": r["id"],
                "attempted_at": r["attempted_at"],
                "stream": r["stream"],
                "domain": r["domain"],
                "score": r["score"],
                "total_questions": r["total_questions"],
                "percentage": round(100.0 * r["score"] / r["total_questions"], 1)
                if r["total_questions"]
                else 0,
                "notes": r["critique_notes"],
            }
            for r in c.execute(
                "SELECT * FROM quiz_attempts WHERE student_id = ? "
                "ORDER BY attempted_at DESC LIMIT 50",
                (sid,),
            ).fetchall()
        ]

        # Certificates
        certs = [
            {
                "id": r["id"],
                "title": r["title"],
                "kind": r["kind"],
                "issuer": r["issuer"],
                "issued_date": r["issued_date"],
                "credential_id": r["credential_id"],
                "skills": r["skills"],
                "file_name": r["file_name"],
                "on_resume": bool(r["on_resume"]),
                "created_at": r["created_at"],
            }
            for r in c.execute(
                "SELECT * FROM student_certificates WHERE student_id = ? ORDER BY id DESC",
                (sid,),
            ).fetchall()
        ]

        # Resumes
        resumes = [
            {
                "id": r["id"],
                "created_at": r["created_at"],
                "target_role": r["target_role"],
                "skills": r["skills"],
            }
            for r in c.execute(
                "SELECT id, created_at, target_role, skills FROM student_resumes "
                "WHERE student_id = ? ORDER BY id DESC LIMIT 10",
                (sid,),
            ).fetchall()
        ]

    return {
        "student": dict(student),
        "sessions": sessions,
        "events": events,
        "quizzes": quizzes,
        "certificates": certs,
        "resumes": resumes,
    }


# --- 3. Question Bank Management (.CSV Upload & Single Add) -------------------------------------

CSV_PATH = DATA_DIR / "questions" / "mcq_bank.csv"
CSV_COLUMNS = [
    "stream",
    "domain",
    "role",
    "topic",
    "difficulty",
    "question",
    "option_a",
    "option_b",
    "option_c",
    "option_d",
    "correct_option",
    "explanation",
    "bloom_level",
]


class QuestionAdd(BaseModel):
    stream: str = "Engineering"
    domain: str = "Computer Science & IT"
    role: str = "Backend Developer"
    topic: str
    difficulty: str = "medium"
    question: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    correct_option: str
    explanation: str = ""
    bloom_level: str = "understand"


@router.get("/questions/csv-template")
def download_csv_template() -> Response:
    """Downloadable CSV template for importing questions."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(CSV_COLUMNS)
    writer.writerow(
        [
            "Engineering",
            "Computer Science & IT",
            "Backend Developer",
            "Python",
            "medium",
            "What is the time complexity of searching in a Python dictionary on average?",
            "O(1)",
            "O(n)",
            "O(log n)",
            "O(n^2)",
            "A",
            "Python dictionaries use hash tables, giving average O(1) key lookups.",
            "understand",
        ]
    )
    writer.writerow(
        [
            "Law & Legal Services",
            "Law & Legal Services",
            "Legal Advisor",
            "Constitutional Law",
            "easy",
            "Which article of the Indian Constitution guarantees the Right to Equality?",
            "Article 14",
            "Article 19",
            "Article 21",
            "Article 32",
            "A",
            "Article 14 guarantees equality before law and equal protection of laws.",
            "remember",
        ]
    )
    content = output.getvalue()
    return Response(
        content=content,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="mcq_bank_template.csv"'},
    )


@router.post("/questions/add")
def add_single_question(body: QuestionAdd) -> dict:
    """Add a single verified question to the persistent question bank."""
    diff = body.difficulty.strip().lower()
    if diff not in DIFFICULTIES:
        raise HTTPException(400, f"Difficulty must be one of {DIFFICULTIES}")
    correct = body.correct_option.strip().upper()
    if correct not in ("A", "B", "C", "D"):
        raise HTTPException(400, "Correct option must be A, B, C, or D")

    CSV_PATH.parent.mkdir(parents=True, exist_ok=True)
    file_exists = CSV_PATH.exists()

    with CSV_PATH.open("a", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        if not file_exists:
            writer.writerow(CSV_COLUMNS)
        writer.writerow(
            [
                body.stream.strip(),
                body.domain.strip(),
                body.role.strip(),
                body.topic.strip(),
                diff,
                body.question.strip(),
                body.option_a.strip(),
                body.option_b.strip(),
                body.option_c.strip(),
                body.option_d.strip(),
                correct,
                body.explanation.strip(),
                body.bloom_level.strip(),
            ]
        )

    # Invalidate cache so questions take effect immediately
    question_bank._questions.cache_clear()
    question_bank._by_id.cache_clear()
    question_bank.topic_map.cache_clear()

    return {"ok": True, "message": "Question added to bank", "new_total": question_bank.size()}


@router.post("/questions/upload-csv")
async def upload_csv_questions(file: UploadFile = File(...)) -> dict:
    """Upload a batch of questions via CSV."""
    if not file.filename.endswith(".csv"):
        raise HTTPException(400, "Only .csv files are supported.")

    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")

    reader = csv.DictReader(io.StringIO(text))
    valid_rows = []
    skipped = 0

    for _idx, r in enumerate(reader, 1):
        q = (r.get("question") or "").strip()
        oa = (r.get("option_a") or "").strip()
        ob = (r.get("option_b") or "").strip()
        oc = (r.get("option_c") or "").strip()
        od = (r.get("option_d") or "").strip()
        correct = (r.get("correct_option") or "").strip().upper()
        topic = (r.get("topic") or "").strip()
        diff = (r.get("difficulty") or "medium").strip().lower()

        if not (q and oa and ob and oc and od and topic and correct in ("A", "B", "C", "D")):
            skipped += 1
            continue

        valid_rows.append(
            [
                (r.get("stream") or "Engineering").strip(),
                (r.get("domain") or "Computer Science & IT").strip(),
                (r.get("role") or "Developer").strip(),
                topic,
                diff if diff in DIFFICULTIES else "medium",
                q,
                oa,
                ob,
                oc,
                od,
                correct,
                (r.get("explanation") or "From question bank import.").strip(),
                (r.get("bloom_level") or "understand").strip(),
            ]
        )

    if not valid_rows:
        raise HTTPException(400, "No valid question rows found in the CSV.")

    CSV_PATH.parent.mkdir(parents=True, exist_ok=True)
    file_exists = CSV_PATH.exists()

    with CSV_PATH.open("a", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        if not file_exists:
            writer.writerow(CSV_COLUMNS)
        writer.writerows(valid_rows)

    question_bank._questions.cache_clear()
    question_bank._by_id.cache_clear()
    question_bank.topic_map.cache_clear()

    return {
        "ok": True,
        "added_count": len(valid_rows),
        "skipped_count": skipped,
        "new_bank_size": question_bank.size(),
    }


# --- 4. GitHub Repositories Manager -------------------------------------------------------------

STUDY_LIB_PATH = DATA_DIR / "study_library.json"


class RepoAdd(BaseModel):
    repo: str
    url: str = ""
    category: str = "system-design"
    level: str = "Intermediate"
    hours: int = 20
    why: str = ""
    domains: list[str] = ["cs"]
    topics: list[str] = ["System Design"]
    skills: list[str] = ["App Architecture"]


@router.post("/repos")
def add_github_repo(body: RepoAdd) -> dict:
    """Add a new GitHub repository to the curated study library."""
    data = json.loads(STUDY_LIB_PATH.read_text(encoding="utf-8"))
    repo_name = body.repo.replace("https://github.com/", "").strip("/")
    url = body.url or f"https://github.com/{repo_name}"
    repo_id = repo_name.replace("/", "--").lower()

    # Check if duplicate
    existing = next(
        (r for r in data["repos"] if r["id"] == repo_id or r["repo"] == repo_name), None
    )
    if existing:
        existing.update(
            {
                "url": url,
                "category": body.category,
                "level": body.level,
                "hours": body.hours,
                "why": body.why,
                "domains": body.domains,
                "topics": body.topics,
                "skills": body.skills,
            }
        )
    else:
        data["repos"].append(
            {
                "id": repo_id,
                "repo": repo_name,
                "url": url,
                "category": body.category,
                "level": body.level,
                "hours": body.hours,
                "why": body.why,
                "domains": body.domains,
                "topics": body.topics,
                "skills": body.skills,
            }
        )

    STUDY_LIB_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")
    study_library.library.cache_clear()

    return {"ok": True, "repo": repo_name, "total_repos": len(data["repos"])}


# --- 5. Career Domains & Job Roles --------------------------------------------------------------

CAREER_CATALOG_PATH = DATA_DIR / "career_catalog.json"
ROLE_SKILLS_PATH = DATA_DIR / "role_skills.json"


class DomainAdd(BaseModel):
    id: str
    name: str
    stream: str = "Engineering"
    icon: str = "work"
    description: str = ""
    topics: list[str] = ["Core Concepts", "Aptitude"]


class RoleAdd(BaseModel):
    domain_id: str
    name: str
    description: str = ""
    recommended_degree: str = "Bachelor's Degree"
    ats_keywords: list[str] = []
    required_skills: list[str] = []


@router.post("/catalog/domain")
def add_domain(body: DomainAdd) -> dict:
    """Add a new main career domain."""
    cat = json.loads(CAREER_CATALOG_PATH.read_text(encoding="utf-8"))
    did = body.id.strip().lower()
    if any(d["id"] == did for d in cat["domains"]):
        raise HTTPException(400, f"Domain ID {did!r} already exists.")

    cat["domains"].append(
        {
            "id": did,
            "name": body.name.strip(),
            "stream": body.stream.strip(),
            "icon": body.icon.strip(),
            "description": body.description.strip(),
            "core_topics": 1,
            "topics": body.topics or ["Core Concepts", "Aptitude"],
            "roles": [],
        }
    )
    CAREER_CATALOG_PATH.write_text(json.dumps(cat, indent=2), encoding="utf-8")
    syllabus.catalog.cache_clear()
    syllabus.domains.cache_clear()

    return {"ok": True, "domain": body.name, "total_domains": len(cat["domains"])}


@router.post("/catalog/role")
def add_job_role(body: RoleAdd) -> dict:
    """Add a new job role to a career domain."""
    cat = json.loads(CAREER_CATALOG_PATH.read_text(encoding="utf-8"))
    target_dom = next((d for d in cat["domains"] if d["id"] == body.domain_id), None)
    if not target_dom:
        raise HTTPException(404, f"Domain {body.domain_id} not found.")

    role_name = body.name.strip()
    if role_name not in target_dom.get("roles", []):
        target_dom.setdefault("roles", []).append(role_name)
    CAREER_CATALOG_PATH.write_text(json.dumps(cat, indent=2), encoding="utf-8")

    # Add to role_skills.json
    rskills = json.loads(ROLE_SKILLS_PATH.read_text(encoding="utf-8"))
    skill_map = {s: target_dom["topics"][0] for s in body.required_skills}
    rskills.setdefault("roles", {})[role_name] = skill_map
    ROLE_SKILLS_PATH.write_text(json.dumps(rskills, indent=2), encoding="utf-8")

    syllabus.catalog.cache_clear()
    syllabus.domains.cache_clear()
    syllabus.role_skills.cache_clear()

    return {"ok": True, "role": role_name, "domain": target_dom["name"]}


# --- 6. Zero-Credentials Testing Playground -----------------------------------------------------


class TestQuizRequest(BaseModel):
    topic: str = "Aptitude"
    difficulty: str = "medium"
    count: int = 5


class TestProctorRequest(BaseModel):
    faces_detected: int = 1
    face_confidence: float = 0.95
    tab_switches: int = 0
    background_speech: bool = False


@router.post("/test/quiz")
def test_quiz_generator(body: TestQuizRequest) -> dict:
    """Test generating/drawing questions without any user session or credentials."""
    try:
        qset = services.instant_quiz(body.topic, body.difficulty, body.count, student_id=None)
        return {
            "ok": True,
            "topic": qset.topic,
            "difficulty": qset.difficulty,
            "questions": [
                {
                    "text": q.text,
                    "options": q.options,
                    "correct_index": q.correct_index,
                    "explanation": q.explanation,
                }
                for q in qset.questions
            ],
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


@router.post("/test/proctor")
def test_proctor_simulation(body: TestProctorRequest) -> dict:
    """Simulate proctoring telemetry audit checks."""
    breaches = []
    if body.faces_detected == 0:
        breaches.append("NO_FACE_DETECTED")
    elif body.faces_detected > 1:
        breaches.append("MULTIPLE_FACES_DETECTED")
    if body.tab_switches > 0:
        breaches.append(f"TAB_SWITCHES_{body.tab_switches}")
    if body.background_speech:
        breaches.append("EXTERNAL_SPEECH_DETECTED")

    is_breached = len(breaches) > 0
    return {
        "ok": True,
        "breached": is_breached,
        "flags": breaches,
        "integrity_rating": "PASS" if not is_breached else "SUSPICIOUS",
    }


@router.post("/test/ai")
def test_ai_connection() -> dict:
    """Test live AI providers and measure latency & token connectivity."""
    t0 = time.monotonic()
    result = {"status": "ok", "latency_ms": 0, "providers": []}
    try:
        for p in ai_router.status():
            result["providers"].append(asdict(p))
        result["latency_ms"] = round((time.monotonic() - t0) * 1000, 2)
    except Exception as e:
        result["status"] = f"Error: {e}"
    return result


# --- 7. Database Maintenance --------------------------------------------------------------------


@router.post("/db/vacuum")
def db_vacuum() -> dict:
    """Run SQLite VACUUM and PRAGMA integrity_check."""
    with db.connection() as conn:
        conn.execute("VACUUM")
        integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
    return {"ok": True, "integrity": integrity, "stats": _db_stats()}
