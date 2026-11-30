"""Feature FastAPI routes for Skill Scout Nexus (M1 migration).

Covers:
- Onboarding & Resume Scanner (`/api/onboard/analyze`, `/api/scanner/*`)
- Resume Hub extras (`/api/resume/github-import`, `/api/resume/advice/*`,
  `/api/resume/versions/*`, `/api/certificates/*`)
- Project Space (`/api/projects/*`)
- Plan Email & 7-Day Roadmap (`/api/plan/*/email`, `/api/roadmap/*`)
- Multi-Topic Quiz, Critic Quiz & Proctor Breach (`/api/quiz/*`, `/api/proctor/breach`)
- Written Interview Skip & Voice Interview (`/api/interview/skip`, `/api/interview/voice/*`)
- Detailed Results & Scorecard (`/api/results/*`)
"""

from __future__ import annotations

import base64
import contextlib
import json
import secrets
import threading
import time
import uuid
from collections import defaultdict
from dataclasses import asdict
from datetime import UTC, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field

from agents.critic_quiz_agent import QuizBatch
from agents.rubric_evaluator_agent import transcribe_audio_with_whisper
from agents.voice_interview_agent import VoiceInterviewQuestion
from core import github_readme as gh
from core import speech_router
from database import crud
from piq import agents, db, formatter, journey, resume_builder, services, study_library
from piq.config import (
    CRITIC_QUIZ_SIZES,
    DEFAULT_MIX,
    DIFFICULTIES,
    INTERVIEW_MAX_TURNS,
    QUIZ_MAX_PER_TOPIC,
    QUIZ_MAX_TOTAL,
    QUIZ_SIZE,
    RESUME_MAX_BYTES,
    RESUME_MAX_EDUCATION,
    RESUME_MAX_EXPERIENCE,
    VOICE_RUBRIC_MAX,
)
from piq.services import InterviewSession, ServiceError
from server_auth import authorize, owner, public, require_student, session_id

router = APIRouter(prefix="/api", tags=["features"])

_STORE_TTL_S = 4 * 3600
_STORE_MAX_ITEMS = 2000
_AUDIO_MAX_BYTES = 25 * 1024 * 1024
_STORE_LOCK = threading.Lock()
_QUIZ_RUNS: dict[str, tuple[float, str, services.QuizRun]] = {}
_CRITIC_BATCHES: dict[str, tuple[float, str, QuizBatch]] = {}


def _prune_store(store: dict[str, tuple[float, str, Any]], now: float) -> None:
    expired = [k for k, (exp, _, _) in store.items() if exp <= now]
    for k in expired:
        del store[k]
    if len(store) >= _STORE_MAX_ITEMS:
        oldest = sorted(store.items(), key=lambda kv: kv[1][0])[: len(store) - _STORE_MAX_ITEMS + 1]
        for k, _ in oldest:
            del store[k]


def _put_run(student_id: str, run: services.QuizRun) -> str:
    token = secrets.token_urlsafe(24)
    now = time.monotonic()
    with _STORE_LOCK:
        _prune_store(_QUIZ_RUNS, now)
        _QUIZ_RUNS[token] = (now + _STORE_TTL_S, student_id, run)
    return token


def _get_run(token: str, student_id: str) -> services.QuizRun:
    now = time.monotonic()
    with _STORE_LOCK:
        entry = _QUIZ_RUNS.get(token)
        if entry is None or entry[0] <= now:
            _QUIZ_RUNS.pop(token, None)
            raise HTTPException(404, "This quiz session has expired. Start a new quiz.")
        if entry[1] != student_id:
            raise HTTPException(403, "That is not your quiz session.")
        return entry[2]


def _drop_run(token: str) -> None:
    with _STORE_LOCK:
        _QUIZ_RUNS.pop(token, None)


def _put_batch(student_id: str, batch: QuizBatch) -> str:
    token = secrets.token_urlsafe(24)
    now = time.monotonic()
    with _STORE_LOCK:
        _prune_store(_CRITIC_BATCHES, now)
        _CRITIC_BATCHES[token] = (now + _STORE_TTL_S, student_id, batch)
    return token


def _get_batch(token: str, student_id: str) -> QuizBatch:
    now = time.monotonic()
    with _STORE_LOCK:
        entry = _CRITIC_BATCHES.get(token)
        if entry is None or entry[0] <= now:
            _CRITIC_BATCHES.pop(token, None)
            raise HTTPException(404, "This skill quiz session has expired. Start a new quiz.")
        if entry[1] != student_id:
            raise HTTPException(403, "That is not your quiz session.")
        return entry[2]


def _drop_batch(token: str) -> None:
    with _STORE_LOCK:
        _CRITIC_BATCHES.pop(token, None)


def _student_profile(candidate_id: str) -> services.StudentProfile:
    profile = services.current_profile(candidate_id)
    if profile is None:
        raise HTTPException(404, "No such candidate, or not onboarded yet.")
    return profile


def _read_upload_bytes(upload: UploadFile, max_bytes: int, label: str = "File") -> bytes:
    data = upload.file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise ServiceError(f"{label} must be {max_bytes // (1024 * 1024)} MB or smaller.")
    return data


def _serialize_cert(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "student_id": row["student_id"],
        "title": row["title"],
        "kind": row["kind"],
        "issuer": row["issuer"],
        "issued_date": row["issued_date"],
        "credential_id": row["credential_id"],
        "skills": row["skills"],
        "file_name": row["file_name"],
        "file_mime": row["file_mime"],
        "has_file": bool(row["file_bytes"]),
        "extracted_text": row["extracted_text"],
        "on_resume": bool(row["on_resume"]),
        "created_at": row["created_at"],
    }


def _serialize_project(row: Any) -> dict[str, Any]:
    out = dict(row)
    out["on_resume"] = bool(out.get("on_resume"))
    return out


def _resume_versions_payload(candidate_id: str) -> list[dict[str, Any]]:
    return [
        {
            "id": v["id"],
            "n": i,
            "domain_id": v["domain_id"],
            "target_role": v["target_role"],
            "resume": v["resume"],
            "ats_score": v["ats_score"],
            "created_at": v["created_at"],
        }
        for i, v in enumerate(db.resume_versions(candidate_id), 1)
    ]


def _serialize_speech(speech: speech_router.Speech) -> dict[str, Any]:
    return {
        "text": speech.text,
        "source": speech.source,
        "mime_type": speech.mime_type,
        "trigger_browser_speech": speech.trigger_browser_speech,
        "audio_base64": (base64.b64encode(speech.audio).decode("ascii") if speech.audio else None),
    }


def _telemetry_student_id(s: journey.Student) -> int:
    if s.org_code and crud.get_organization(s.org_code) is None:
        org_row = db.organization_by_code(s.org_code)
        if org_row is not None:
            journey.record_organization(org_row["id"])
    row = crud.save_student(
        s.username,
        s.name,
        s.stream,
        s.target_role,
        email=s.email,
        department=s.domain,
        org_code=s.org_code,
        main_domain=s.main_domain,
        subdomain=s.subdomain,
        account_status=s.account_status if s.org_code else None,
    )
    return row.id


# --- 1. Onboarding & Resume Scanner -------------------------------------------------------------


@router.post("/onboard/analyze")
def onboard_analyze(
    request: Request,
    file: UploadFile | None = File(None),
    sample: str | None = Form(None),
    target_role: str | None = Form(None),
    candidate_id: str | None = Form(None),
    consent: bool = Form(False),
    benchmark: bool = Form(False),
) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, candidate_id)
    row = services.student_row(sid)
    if row is None:
        raise HTTPException(404, "Student account not found.")
    role = (target_role or "").strip() or row["target_role"]
    if benchmark:
        profile = services.benchmark_profile(sid)
    elif file is not None and (file.filename or "").strip():
        if not consent:
            raise ServiceError(
                "Tick the consent box to analyse your own resume (a sample needs no consent)."
            )
        data = _read_upload_bytes(file, RESUME_MAX_BYTES, "Resume file")
        if not data:
            raise ServiceError("The uploaded resume file is empty.")
        text = services.read_resume(file.filename or "resume.txt", data)
        _, profile = services.onboard(sid, role, text)
    elif sample and sample.strip() and sample.strip() != "—":
        text = services.load_sample(sample.strip())
        _, profile = services.onboard(sid, role, text)
    else:
        raise ServiceError("Upload a resume, pick a sample, or choose benchmark start.")

    journey.record_student(sid)
    journey.preload_next_steps(sid)
    return {"student": public(sid), "profile": profile.model_dump()}


@router.get("/scanner/latest/{candidate_id}", dependencies=[Depends(owner)])
def scanner_latest(candidate_id: str) -> dict[str, Any]:
    saved = journey.saved_scan(candidate_id)
    profile = services.current_profile(candidate_id)
    gaps, origin = journey.latest_gaps(candidate_id)
    return {
        "scan": asdict(saved) if saved else None,
        "profile": profile.model_dump() if profile else None,
        "gaps": gaps,
        "gaps_source": origin,
        "samples": list(journey.sample_names()),
    }


@router.post("/scanner/scan")
def scanner_scan(
    request: Request,
    file: UploadFile | None = File(None),
    sample: str | None = Form(None),
    target_role: str | None = Form(None),
    candidate_id: str | None = Form(None),
    consent: bool = Form(True),
) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, candidate_id)
    me = journey.student(sid)
    role = (target_role or "").strip() or me.target_role
    if file is not None and (file.filename or "").strip():
        if not consent:
            raise ServiceError(
                "Tick the consent box to scan your own resume (a sample needs no consent)."
            )
        filename = file.filename or "resume.txt"
        data = _read_upload_bytes(file, RESUME_MAX_BYTES, "Resume file")
        if not data:
            raise ServiceError("The uploaded resume file is empty.")
    elif sample and sample.strip() and sample.strip() != "—":
        filename = sample.strip()
        data = journey.read_sample(filename)
    else:
        raise ServiceError("Upload a resume or pick a sample first.")

    scan = journey.scan_resume(sid, filename, data, role)
    journey.preload_next_steps(sid)
    profile = services.current_profile(sid)
    return {
        "analysis": scan.analysis.model_dump(),
        "saved": scan.saved,
        "profile": profile.model_dump() if profile else None,
        "student": public(sid),
    }


# --- 2. Resume Hub Extras & Certificates --------------------------------------------------------


class GitHubImportRequest(BaseModel):
    url: str = Field(max_length=500)
    candidate_id: str | None = None
    save_to_projects: bool = True


@router.post("/resume/github-import")
def resume_github_import(body: GitHubImportRequest, request: Request) -> dict[str, Any]:
    authorize(request, body.candidate_id)
    sid = body.candidate_id or session_id(request)
    if not gh.parse_github_url(body.url):
        raise ServiceError(
            "That doesn't look like a GitHub repository URL. "
            "Use the format https://github.com/owner/repo."
        )
    readme = gh.fetch_readme(body.url)
    if readme is None:
        raise ServiceError(
            "Could not fetch the README. Make sure the repository is public and has a "
            "README.md at the root."
        )
    role_kws: list[str] | None = None
    if sid:
        row = services.student_row(sid)
        if row is not None:
            info = resume_builder.get_role_info(row["target_role"])
            role_kws = info.get("ats_keywords", []) if info else None

    intel = gh.extract_github_intelligence(readme, role_kws)
    saved_project_id: int | None = None
    if sid and body.save_to_projects and not intel.is_empty:
        profile = services.current_profile(sid)
        if services.has_project_space(profile):
            summary_lines = (
                [intel.one_line_pitch, *intel.star_bullets]
                if intel.one_line_pitch
                else list(intel.star_bullets)
            )
            summary_txt = "\n".join(summary_lines)[:3900]
            tech_txt = ", ".join(intel.tech_stack)[:580]
            proj_name = (intel.project_title or "GitHub Project")[:80]
            existing = next(
                (p for p in db.projects(sid) if p["name"].lower() == proj_name.lower()), None
            )
            saved_project_id = services.save_project(
                sid,
                project_id=existing["id"] if existing else None,
                name=proj_name,
                repo_url=body.url.strip()[:300],
                tech=tech_txt,
                status="Done",
                summary=summary_txt,
                readme=readme[:24000],
                on_resume=True,
            )
            services.sync_project_to_profile_and_resume(
                sid,
                name=proj_name,
                tech=tech_txt,
                summary=summary_txt,
                on_resume=True,
            )
    return {
        **intel.as_dict,
        "readme": readme[:24000],
        "saved_project_id": saved_project_id,
    }


@router.get("/resume/advice/{candidate_id}", dependencies=[Depends(owner)])
def resume_advice(candidate_id: str) -> dict[str, Any]:
    profile = _student_profile(candidate_id)
    adv = services.resume_advice(candidate_id, profile)
    today = formatter.local_today()
    return {
        "last_saved": adv.last_saved.isoformat() if adv.last_saved else None,
        "review_on": adv.review_on.isoformat() if adv.review_on else None,
        "due": adv.due(today),
        "quizzes_since": adv.quizzes_since,
        "plan_days_since": adv.plan_days_since,
        "mastered": [asdict(m) for m in adv.mastered],
        "missing_keywords": adv.missing_keywords,
        "projects_to_add": adv.projects_to_add,
    }


class ResumeSaveInput(BaseModel):
    full_name: str = Field("", max_length=120)
    email: str = Field("", max_length=254)
    phone: str = Field("", max_length=40)
    location: str = Field("", max_length=120)
    linkedin_url: str = Field("", max_length=300)
    github_url: str = Field("", max_length=300)
    role_name: str = Field(max_length=120)
    domain_id: str | None = Field(default=None, max_length=40)
    skills: list[str] = Field(default_factory=list, max_length=60)
    extra_skills: str = Field("", max_length=1000)
    education: list[dict] = Field(default_factory=list, max_length=RESUME_MAX_EDUCATION)
    experience: list[dict] = Field(default_factory=list, max_length=RESUME_MAX_EXPERIENCE)
    experience_level: str = Field("Fresher / Entry Level", max_length=80)
    degree: str = Field("", max_length=120)
    institution: str = Field("", max_length=200)
    grad_year: str = Field("", max_length=20)
    gpa: str = Field("", max_length=40)
    project_title: str = Field("", max_length=200)
    project_tech: str = Field("", max_length=300)
    project_desc: str = Field("", max_length=3000)
    extra_projects: list[dict] | None = None
    certifications: list[str] = Field(default_factory=list, max_length=30)


@router.get("/resume/versions/{candidate_id}", dependencies=[Depends(owner)])
def list_resume_versions(candidate_id: str) -> list[dict[str, Any]]:
    return _resume_versions_payload(candidate_id)


@router.post("/resume/versions/{candidate_id}", dependencies=[Depends(owner)])
def save_resume_version(candidate_id: str, body: ResumeSaveInput) -> dict[str, Any]:
    if resume_builder.get_role_info(body.role_name) is None:
        raise ServiceError(f"Unknown role {body.role_name!r}.")
    dom = services.domain_of_role(body.role_name)
    domain_id = (body.domain_id or "").strip() or dom.id
    extra = [s.strip() for s in body.extra_skills.split(",") if s.strip()]
    selected_skills = list(dict.fromkeys([*body.skills, *extra]))
    certs = list(dict.fromkeys([*body.certifications, *services.resume_certificates(candidate_id)]))
    res = resume_builder.build_ats_resume_data(
        full_name=body.full_name,
        email=body.email,
        phone=body.phone,
        location=body.location,
        linkedin_url=body.linkedin_url,
        github_url=body.github_url,
        role_name=body.role_name,
        selected_skills=selected_skills,
        experience_level=body.experience_level,
        degree=body.degree,
        institution=body.institution,
        grad_year=body.grad_year,
        gpa=body.gpa,
        custom_project_title=body.project_title,
        custom_project_tech=body.project_tech,
        custom_project_desc=body.project_desc,
        certifications=certs,
        extra_projects=body.extra_projects,
        education=body.education if body.education else None,
        experience=body.experience,
        today=formatter.local_today(),
    )
    services.check_resume_dates(res)
    _, version_no = services.save_resume(candidate_id, domain_id, res)
    ats = resume_builder.evaluate_ats_compatibility(res, body.role_name)
    return {
        "version": version_no,
        "ats": asdict(ats),
        "versions": _resume_versions_payload(candidate_id),
        "student": public(candidate_id),
    }


@router.get("/resume/versions/{candidate_id}/{version_id}/pdf", dependencies=[Depends(owner)])
def resume_version_pdf(candidate_id: str, version_id: int) -> Response:
    versions = db.resume_versions(candidate_id)
    found = next((v for v in versions if v["id"] == version_id), None)
    if found is None:
        raise HTTPException(404, "Resume version not found.")
    pdf = resume_builder.generate_ats_pdf(found["resume"])
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="resume_v{version_id}.pdf"'},
    )


class ResumeDiffRequest(BaseModel):
    old_version_id: int
    new_version_id: int


@router.post("/resume/versions/{candidate_id}/diff", dependencies=[Depends(owner)])
def resume_version_diff(candidate_id: str, body: ResumeDiffRequest) -> dict[str, Any]:
    versions = db.resume_versions(candidate_id)
    old_v = next((v for v in versions if v["id"] == body.old_version_id), None)
    new_v = next((v for v in versions if v["id"] == body.new_version_id), None)
    if old_v is None or new_v is None:
        raise HTTPException(404, "One or both resume versions were not found.")
    diff = resume_builder.diff_resumes(
        old_v["resume"],
        new_v["resume"],
        old_v["ats_score"],
        new_v["ats_score"],
    )
    return {**asdict(diff), "empty": diff.empty}


@router.get("/certificates/{candidate_id}", dependencies=[Depends(owner)])
def list_certificates(candidate_id: str) -> list[dict[str, Any]]:
    return [_serialize_cert(c) for c in services.list_certificates(candidate_id)]


@router.post("/certificates/{candidate_id}", dependencies=[Depends(owner)])
def create_certificate(
    candidate_id: str,
    title: str = Form(...),
    kind: str = Form(...),
    issuer: str = Form(""),
    issued_date: str = Form(""),
    credential_id: str = Form(""),
    skills: str = Form(""),
    on_resume: bool = Form(True),
    file: UploadFile | None = File(None),
) -> dict[str, Any]:
    if file is not None and (file.filename or "").strip():
        file_bytes = _read_upload_bytes(file, RESUME_MAX_BYTES, "Certificate file")
        file_name = file.filename or ""
        file_mime = file.content_type or "application/octet-stream"
    else:
        file_bytes, file_name, file_mime = b"", "", ""

    cid = services.save_certificate(
        candidate_id,
        title=title,
        kind=kind,
        issuer=issuer,
        issued_date=issued_date,
        credential_id=credential_id,
        skills=skills,
        file_name=file_name,
        file_mime=file_mime,
        file_bytes=file_bytes,
        on_resume=on_resume,
    )
    row = next((c for c in services.list_certificates(candidate_id) if c["id"] == cid), None)
    if row is None:
        raise HTTPException(500, "Certificate saved but could not be reloaded.")
    return _serialize_cert(row)


class CertificatePatch(BaseModel):
    on_resume: bool


@router.patch("/certificates/{candidate_id}/{cert_id}", dependencies=[Depends(owner)])
def update_certificate(candidate_id: str, cert_id: int, body: CertificatePatch) -> dict[str, Any]:
    existing = next(
        (c for c in services.list_certificates(candidate_id) if c["id"] == cert_id), None
    )
    if existing is None:
        raise HTTPException(404, "Certificate not found.")
    services.toggle_certificate_resume(candidate_id, cert_id, body.on_resume)
    updated = next(
        (c for c in services.list_certificates(candidate_id) if c["id"] == cert_id), None
    )
    return _serialize_cert(updated or existing)


@router.delete("/certificates/{candidate_id}/{cert_id}", dependencies=[Depends(owner)])
def delete_certificate(candidate_id: str, cert_id: int) -> dict[str, bool]:
    existing = next(
        (c for c in services.list_certificates(candidate_id) if c["id"] == cert_id), None
    )
    if existing is None:
        raise HTTPException(404, "Certificate not found.")
    services.remove_certificate(candidate_id, cert_id)
    return {"ok": True}


@router.get("/certificates/{candidate_id}/{cert_id}/file", dependencies=[Depends(owner)])
def download_certificate_file(candidate_id: str, cert_id: int) -> Response:
    cert = next((c for c in services.list_certificates(candidate_id) if c["id"] == cert_id), None)
    if cert is None or not cert["file_bytes"]:
        raise HTTPException(404, "Certificate file not found.")
    fname = str(cert["file_name"] or f"certificate-{cert_id}").replace('"', "")
    mime = cert["file_mime"] or "application/octet-stream"
    return Response(
        bytes(cert["file_bytes"]),
        media_type=mime,
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


# --- 3. Project Space ---------------------------------------------------------------------------


class ProjectCreate(BaseModel):
    name: str = Field(max_length=80)
    summary: str = Field(default="", max_length=4000)
    tech: str = Field(default="", max_length=600)
    repo_url: str = Field(default="", max_length=300)
    status: str = Field(default="In progress", max_length=40)
    readme: str = Field(default="", max_length=25000)
    on_resume: bool = True


class ProjectPatch(BaseModel):
    name: str | None = Field(default=None, max_length=80)
    summary: str | None = Field(default=None, max_length=4000)
    tech: str | None = Field(default=None, max_length=600)
    repo_url: str | None = Field(default=None, max_length=300)
    status: str | None = Field(default=None, max_length=40)
    readme: str | None = Field(default=None, max_length=25000)
    on_resume: bool | None = None


class ProjectUpdateNote(BaseModel):
    note: str = Field(max_length=300)


@router.get("/projects/{candidate_id}", dependencies=[Depends(owner)])
def get_projects(candidate_id: str) -> dict[str, Any]:
    profile = services.current_profile(candidate_id)
    space = services.project_space(candidate_id)
    return {
        "has_project_space": services.has_project_space(profile),
        "projects": [_serialize_project(p) for p in space.projects],
        "updates": [dict(u) for u in space.updates],
        "activity": {d.isoformat(): n for d, n in space.activity.items()},
    }


@router.post("/projects/{candidate_id}", dependencies=[Depends(owner)])
def create_project(candidate_id: str, body: ProjectCreate) -> dict[str, Any]:
    profile = _student_profile(candidate_id)
    if not services.has_project_space(profile):
        raise ServiceError("Project space is only enabled for computing domains.")
    pid = services.save_project(
        candidate_id,
        name=body.name,
        summary=body.summary,
        tech=body.tech,
        repo_url=body.repo_url,
        status=body.status,
        readme=body.readme,
        on_resume=body.on_resume,
    )
    services.sync_project_to_profile_and_resume(
        candidate_id,
        name=body.name,
        tech=body.tech,
        summary=body.summary,
        on_resume=body.on_resume,
    )
    row = next((p for p in db.projects(candidate_id) if p["id"] == pid), None)
    if row is None:
        raise HTTPException(500, "Project saved but could not be reloaded.")
    return _serialize_project(row)


@router.patch("/projects/{candidate_id}/{project_id}", dependencies=[Depends(owner)])
def update_project(candidate_id: str, project_id: int, body: ProjectPatch) -> dict[str, Any]:
    existing = next((p for p in db.projects(candidate_id) if p["id"] == project_id), None)
    if existing is None:
        raise HTTPException(404, "Project not found.")
    name = body.name if body.name is not None else existing["name"]
    summary = body.summary if body.summary is not None else existing["summary"]
    tech = body.tech if body.tech is not None else existing["tech"]
    repo_url = body.repo_url if body.repo_url is not None else existing["repo_url"]
    status = body.status if body.status is not None else existing["status"]
    readme = body.readme if body.readme is not None else existing["readme"]
    on_resume = body.on_resume if body.on_resume is not None else bool(existing["on_resume"])

    services.save_project(
        candidate_id,
        project_id=project_id,
        name=name,
        summary=summary,
        tech=tech,
        repo_url=repo_url,
        status=status,
        readme=readme,
        on_resume=on_resume,
    )
    services.sync_project_to_profile_and_resume(
        candidate_id,
        name=name,
        tech=tech,
        summary=summary,
        on_resume=on_resume,
    )
    updated = next((p for p in db.projects(candidate_id) if p["id"] == project_id), None)
    return _serialize_project(updated or existing)


@router.delete("/projects/{candidate_id}/{project_id}", dependencies=[Depends(owner)])
def remove_project(candidate_id: str, project_id: int) -> dict[str, bool]:
    existing = next((p for p in db.projects(candidate_id) if p["id"] == project_id), None)
    if existing is None:
        raise HTTPException(404, "Project not found.")
    services.delete_project(candidate_id, project_id)
    return {"ok": True}


@router.post("/projects/{candidate_id}/{project_id}/updates", dependencies=[Depends(owner)])
def log_project_update(
    candidate_id: str, project_id: int, body: ProjectUpdateNote
) -> dict[str, Any]:
    services.log_project_update(candidate_id, project_id, body.note)
    updates = [dict(u) for u in db.project_updates(candidate_id) if u["project_id"] == project_id]
    return {"ok": True, "updates": updates}


# --- 4. Plan Email & 7-Day Roadmap --------------------------------------------------------------


class PlanEmailRequest(BaseModel):
    week_no: int | None = None


@router.post("/plan/{candidate_id}/email", dependencies=[Depends(owner)])
def email_plan(candidate_id: str, body: PlanEmailRequest | None = None) -> dict[str, Any]:
    ov = services.plan_overview(candidate_id, _student_profile(candidate_id))
    if not ov.plans:
        raise ServiceError("There is no study plan yet. Generate one first.")
    if body and body.week_no is not None:
        target = next((p for p in ov.plans if p.week_no == body.week_no), None)
        if target is None:
            raise HTTPException(404, f"Week {body.week_no} plan not found.")
    else:
        target = ov.plans[-1]
    channel = services.email_weekly_plan(candidate_id, target)
    if channel is None:
        raise ServiceError("No email address on file for this account.")
    return {"sent": True, "channel": channel, "week_no": target.week_no}


@router.get("/roadmap/{candidate_id}", dependencies=[Depends(owner)])
def get_roadmap(candidate_id: str) -> dict[str, Any]:
    me = journey.student(candidate_id)
    rms = journey.roadmaps(candidate_id)
    gaps, gaps_source = journey.latest_gaps(candidate_id)
    role_skills = journey.role_skills(me.target_role)
    local_weeks = [p.week_no for p in db.list_plans(candidate_id)]
    next_week = max([*(r.week for r in rms), *local_weeks], default=0) + 1
    return {
        "roadmaps": [
            {"week": r.week, "plan": r.plan.model_dump(), "done": sorted(r.done)} for r in rms
        ],
        "gaps": gaps,
        "gaps_source": gaps_source,
        "role_skills": role_skills,
        "next_week": next_week,
    }


class RoadmapGenerateRequest(BaseModel):
    skills: list[str] = Field(default_factory=list)


class RoadmapTasksRequest(BaseModel):
    week: int = Field(ge=1)
    done: list[str] = Field(default_factory=list)


@router.post("/roadmap/{candidate_id}/generate", dependencies=[Depends(owner)])
def generate_roadmap(candidate_id: str, body: RoadmapGenerateRequest) -> dict[str, Any]:
    rm, saved = journey.build_roadmap(candidate_id, body.skills)
    return {
        "week": rm.week,
        "plan": rm.plan.model_dump(),
        "done": sorted(rm.done),
        "saved": saved,
    }


@router.post("/roadmap/{candidate_id}/tasks", dependencies=[Depends(owner)])
def update_roadmap_tasks(candidate_id: str, body: RoadmapTasksRequest) -> dict[str, Any]:
    ok = journey.set_tasks_done(candidate_id, body.week, set(body.done))
    if not ok:
        raise HTTPException(404, f"No roadmap found for week {body.week}.")
    return {"ok": True, "week": body.week, "done": sorted(set(body.done))}


# --- 5. Multi-Topic Quiz, Critic Quiz & Proctor Breach ------------------------------------------


@router.get("/quiz/setup/{candidate_id}", dependencies=[Depends(owner)])
def get_quiz_setup(candidate_id: str) -> dict[str, Any]:
    profile = _student_profile(candidate_id)
    setup = services.quiz_setup(candidate_id, profile)
    return {
        "topics": setup.topics,
        "weakness": setup.weakness,
        "last": {t: {"score_pct": v[0], "difficulty": v[1]} for t, v in setup.last.items()},
        "others": setup.others,
        "focus": setup.focus,
        "suggested": {t: setup.suggested(t) for t in setup.topics},
        "critic_skills": journey.quiz_skills(candidate_id),
        "limits": {
            "max_per_topic": QUIZ_MAX_PER_TOPIC,
            "max_total": QUIZ_MAX_TOTAL,
            "default_size": QUIZ_SIZE,
            "critic_sizes": list(CRITIC_QUIZ_SIZES),
            "difficulties": list(DIFFICULTIES),
            "default_mix": DEFAULT_MIX,
        },
    }


class QuizRunStartRequest(BaseModel):
    candidate_id: str | None = None
    counts: dict[str, int]
    mix: dict[str, int] | None = None
    low: int | None = None
    high: int | None = None


class QuizRunSubmitRequest(BaseModel):
    candidate_id: str | None = None
    run_token: str = Field(max_length=200)
    answers: list[int | None]
    proctor_flags: list[str] = Field(default_factory=list)


@router.post("/quiz/run/start")
def start_quiz_run(body: QuizRunStartRequest, request: Request) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, body.candidate_id)
    profile = _student_profile(sid)
    domain = services.domain_of_role(profile.target_role)
    mix = (
        body.mix
        if body.mix is not None
        else services.mix_from_handles(
            20 if body.low is None else body.low,
            80 if body.high is None else body.high,
        )
    )
    spec = services.quiz_spec(body.counts, mix, domain.topics)
    run = services.start_quiz_run(sid, spec)
    run_token = _put_run(sid, run)
    return {
        "run_token": run_token,
        "total": run.total,
        "parts": [
            {
                "topic": p.topic,
                "difficulty": p.difficulty,
                "questions": [
                    {
                        "text": q.text,
                        "options": list(q.options),
                        "bloom_level": q.bloom_level,
                    }
                    for q in p.questions
                ],
            }
            for p in run.parts
        ],
    }


@router.post("/quiz/run/submit")
def submit_quiz_run(body: QuizRunSubmitRequest, request: Request) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, body.candidate_id)
    run = _get_run(body.run_token, sid)
    result = services.submit_quiz_run(sid, run, body.answers)
    _drop_run(body.run_token)

    if body.proctor_flags:
        try:
            me = journey.student(sid)
            tid = _telemetry_student_id(me)
            flags = list(dict.fromkeys([*(f for f in body.proctor_flags if f), "PROCTOR_BREACH"]))
            crud.save_quiz_attempt(
                student_id=tid,
                stream=me.stream,
                domain=me.domain,
                score=result.correct,
                total_questions=max(1, result.total),
                critique_notes=(
                    "[TEST TERMINATED: Force-submitted due to 3 strikes / PROCTOR_BREACH]"
                ),
                proctor_flags=flags,
            )
        except Exception:
            pass

    review = [
        {
            "n": i,
            "topic": p.topic,
            "difficulty": p.difficulty,
            "text": q.text,
            "options": list(q.options),
            "bloom_level": q.bloom_level,
            "chosen": chosen,
            "correct_index": q.correct_index,
            "is_correct": chosen == q.correct_index,
            "explanation": q.explanation,
        }
        for i, ((p, q), chosen) in enumerate(zip(run.questions, result.chosen, strict=True), 1)
    ]
    return {
        "run_id": result.run_id,
        "score_pct": result.score_pct,
        "correct": result.correct,
        "wrong": result.wrong,
        "skipped": result.skipped,
        "total": result.total,
        "next_difficulty": result.next_difficulty,
        "breakdown": {
            by: [
                {
                    "label": o.label,
                    "correct": o.correct,
                    "wrong": o.wrong,
                    "skipped": o.skipped,
                    "total": o.total,
                    "pct": o.pct,
                }
                for o in result.breakdown(by)
            ]
            for by in ("topic", "difficulty", "bloom")
        },
        "grid": [
            {
                "topic": topic,
                "difficulty": diff,
                "label": o.label,
                "correct": o.correct,
                "wrong": o.wrong,
                "skipped": o.skipped,
                "total": o.total,
                "pct": o.pct,
            }
            for (topic, diff), o in result.grid().items()
        ],
        "mistakes": [
            {
                "n": m.n,
                "topic": m.topic,
                "difficulty": m.difficulty,
                "text": m.question.text,
                "options": list(m.question.options),
                "chosen": m.chosen,
                "correct_index": m.question.correct_index,
                "explanation": m.question.explanation,
            }
            for m in result.mistakes()
        ],
        "review": review,
    }


class CriticQuizStartRequest(BaseModel):
    candidate_id: str | None = None
    skill: str = Field(max_length=120)
    difficulty: str = Field(default="medium", max_length=20)
    count: int = 5


class CriticQuizGradeRequest(BaseModel):
    candidate_id: str | None = None
    batch_token: str = Field(max_length=200)
    answers: list[int | None]
    proctor_flags: list[str] = Field(default_factory=list)


@router.post("/quiz/critic/start")
def start_critic_quiz(body: CriticQuizStartRequest, request: Request) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, body.candidate_id)
    batch = journey.critic_quiz(sid, body.skill, body.difficulty, body.count)
    journey.preload_next_quiz(sid, batch)
    batch_token = _put_batch(sid, batch)
    return {
        "batch_token": batch_token,
        "topic_or_skill": batch.topic_or_skill,
        "target_role": batch.target_role,
        "difficulty": batch.difficulty,
        "source": batch.source,
        "attempts": batch.attempts,
        "critic_notes": list(batch.critic_notes),
        "questions": [
            {
                "text": q.text,
                "options": list(q.options),
                "bloom_level": q.bloom_level,
                "difficulty": q.difficulty,
                "skill_tag": q.skill_tag,
            }
            for q in batch.questions
        ],
    }


@router.post("/quiz/critic/grade")
def grade_critic_quiz(body: CriticQuizGradeRequest, request: Request) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, body.candidate_id)
    batch = _get_batch(body.batch_token, sid)
    grade = journey.grade_quiz(sid, batch, body.answers, proctor_flags=body.proctor_flags)
    _drop_batch(body.batch_token)
    review = [
        {
            "n": i,
            "text": q.text,
            "options": list(q.options),
            "chosen": chosen,
            "correct_index": q.correct_index,
            "is_correct": ok,
            "explanation": q.explanation,
        }
        for i, (q, chosen, ok) in enumerate(
            zip(batch.questions, body.answers, grade.correct, strict=True), 1
        )
    ]
    return {
        "score": grade.score,
        "total": grade.total,
        "percent": grade.percent,
        "skipped": sum(a is None for a in body.answers),
        "correct": list(grade.correct),
        "saved": grade.saved,
        "review": review,
    }


class ProctorBreachRequest(BaseModel):
    candidate_id: str | None = None
    assessment_type: Literal["quiz", "critic_quiz", "voice"] = "quiz"
    flags: list[str] = Field(default_factory=list)
    score: int = 0
    total: int = 1


@router.post("/proctor/breach")
def record_proctor_breach(body: ProctorBreachRequest, request: Request) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, body.candidate_id)
    s = journey.student(sid)
    tid = _telemetry_student_id(s)
    flags = list(dict.fromkeys([*(f for f in body.flags if f), "PROCTOR_BREACH"]))
    if body.assessment_type in ("quiz", "critic_quiz"):
        total_q = max(1, body.total)
        safe_score = max(0, min(body.score, total_q))
        crud.save_quiz_attempt(
            student_id=tid,
            stream=s.stream,
            domain=s.domain,
            score=safe_score,
            total_questions=total_q,
            critique_notes="[TEST TERMINATED: Force-submitted due to 3 strikes / PROCTOR_BREACH]",
            proctor_flags=flags,
        )
    else:
        crud.save_voice_session(
            student_id=tid,
            role=s.target_role,
            audio_transcript="[TEST TERMINATED: Force-submitted due to PROCTOR_BREACH]",
            rubric_score=0,
            verbal_clarity_score=0.0,
            relevance_score=0.0,
            feedback=(
                "Assessment terminated prematurely due to repeated proctoring violations "
                "(PROCTOR_BREACH)."
            ),
            proctor_flags=flags,
        )
    return {"ok": True, "flags": flags}


# --- 6. Written Interview Skip & Hands-Free Voice Interview -------------------------------------


class InterviewSkipRequest(BaseModel):
    candidate_id: str
    session: dict[str, Any]


@router.post("/interview/skip")
def interview_skip(body: InterviewSkipRequest, request: Request) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, body.candidate_id)
    _student_profile(sid)
    session = InterviewSession.model_validate(body.session)
    if session.current is not None:
        session = services.answer_question(sid, session, "[Skipped to next question]")
    if not session.done:
        session = services.continue_interview(sid, session)
    out: dict[str, Any] = {"session": session.model_dump(), "average": session.average}
    if session.done and session.history:
        out["summary"] = asdict(services.interview_summary(session))
    return out


class VoiceInterviewStartRequest(BaseModel):
    candidate_id: str | None = None
    category: Literal["technical", "behavioral", "situational"] = "situational"
    use_viva: bool = False
    viva_questions: list[str] = Field(default_factory=list)


class VoiceInterviewTurnRequest(BaseModel):
    candidate_id: str | None = None
    convo: dict[str, Any]
    answer: str = ""
    skip: bool = False
    proctor_flags: list[str] = Field(default_factory=list)


@router.post("/interview/voice/start")
def voice_interview_start(body: VoiceInterviewStartRequest, request: Request) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, body.candidate_id)
    me = journey.student(sid)
    stream = journey.voice_stream(me.stream)
    remaining_viva = [q.strip() for q in body.viva_questions if q.strip()] if body.use_viva else []
    first_custom = remaining_viva.pop(0) if remaining_viva else None
    vq = journey.voice_question(sid, stream, body.category, custom_question=first_custom)
    journey.preload_next_voice(sid, stream, body.category)
    return {
        "session_id": uuid.uuid4().hex,
        "stream": stream,
        "category": body.category,
        "use_viva": body.use_viva,
        "remaining_viva": remaining_viva,
        "history": [],
        "current_question": vq.question.model_dump(exclude={"audio_base64"}),
        "speech": _serialize_speech(vq.speech),
        "turn_idx": 1,
        "max_turns": INTERVIEW_MAX_TURNS,
        "done": False,
    }


def _next_voice_vq(
    sid: str, convo: dict[str, Any], asked: list[str]
) -> tuple[journey.VoiceQuestion, list[str]]:
    remaining_viva = list(convo.get("remaining_viva") or [])
    stream = str(convo.get("stream") or "Engineering")
    category = convo.get("category") or "situational"
    if remaining_viva:
        custom_q = remaining_viva.pop(0)
        return (
            journey.voice_question(sid, stream, category, custom_question=custom_q),
            remaining_viva,
        )
    profile = services.current_profile(sid)
    if profile is not None:
        try:
            history = list(convo.get("history") or [])
            qa = [{"question": h["question"], "answer": h["answer"]} for h in history]
            tracks = services.interview_tracks(profile)
            track_focus = next(
                (t.focus for t in tracks if t.focus),
                f"Conversational {category} voice interview",
            )
            turn = agents.next_question(
                profile,
                str(category).capitalize(),
                qa,
                [
                    {"question": q, "answer": ""}
                    for q in asked
                    if q not in {h["question"] for h in history}
                ],
                sid,
                focus=f"{track_focus} ({category})",
            )
            q_obj = VoiceInterviewQuestion(
                category=category,
                stream=stream,
                role=profile.target_role,
                question_text=turn.question,
                intent=turn.intent,
                scenario_context=(
                    "Conversational Follow-Up" if turn.is_followup else "Domain Deep Dive"
                ),
            )
            speech = speech_router.synthesize(q_obj.question_text)
            return journey.VoiceQuestion(q_obj, speech), remaining_viva
        except Exception:
            pass
    return (
        journey.voice_question(sid, stream, category, exclude_questions=asked),
        remaining_viva,
    )


@router.post("/interview/voice/turn")
def voice_interview_turn(body: VoiceInterviewTurnRequest, request: Request) -> dict[str, Any]:
    sid = require_student(request)
    authorize(request, body.candidate_id)
    convo = dict(body.convo)
    if convo.get("done"):
        return convo

    raw_q = convo.get("current_question")
    if not raw_q:
        raise ServiceError("No active voice interview question.")
    q_obj = VoiceInterviewQuestion.model_validate(raw_q)

    breached = "PROCTOR_BREACH" in body.proctor_flags
    ans = body.answer.strip()
    if not ans:
        if breached:
            ans = "[Force-submitted due to 3 proctoring strikes / PROCTOR_BREACH]"
        elif body.skip:
            ans = "[Moved to next question]"

    res = journey.assess_answer(
        sid,
        q_obj,
        ans,
        proctor_flags=body.proctor_flags,
        session_id=str(convo.get("session_id") or uuid.uuid4().hex),
    )
    eval_payload = res.evaluation.model_dump()
    history = list(convo.get("history") or [])
    history.append(
        {
            "question": q_obj.question_text,
            "category": q_obj.category,
            "answer": ans,
            "evaluation": eval_payload,
            "saved": res.saved,
        }
    )
    convo["history"] = history
    max_turns = int(convo.get("max_turns") or INTERVIEW_MAX_TURNS)

    if breached or len(history) >= max_turns:
        convo["done"] = True
        convo["current_question"] = None
        convo["speech"] = None
    else:
        asked = list(dict.fromkeys([*(h["question"] for h in history), q_obj.question_text]))
        next_vq, remaining_viva = _next_voice_vq(sid, convo, asked)
        convo["remaining_viva"] = remaining_viva
        convo["current_question"] = next_vq.question.model_dump(exclude={"audio_base64"})
        convo["speech"] = _serialize_speech(next_vq.speech)
        convo["turn_idx"] = len(history) + 1
        convo["done"] = False

    return {**convo, "latest_evaluation": eval_payload, "saved": res.saved}


@router.post("/interview/voice/transcribe")
def voice_interview_transcribe(
    request: Request,
    audio: UploadFile = File(...),
    candidate_id: str | None = Form(None),
) -> dict[str, str]:
    require_student(request)
    authorize(request, candidate_id)
    data = _read_upload_bytes(audio, _AUDIO_MAX_BYTES, "Audio recording")
    text = transcribe_audio_with_whisper(data, filename=audio.filename or "response.webm")
    return {"text": text}


# --- 7. Detailed Results & Scorecard ------------------------------------------------------------


def _sort_key_dt(timestamp: object) -> float:
    if timestamp is None:
        return 0.0
    try:
        dt = datetime.fromisoformat(str(timestamp).strip().replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.timestamp()
    except (ValueError, TypeError):
        return 0.0


def _load_quiz_details(student_id: str) -> list[dict[str, Any]]:
    with db.tx() as c:
        run_rows = c.execute(
            """SELECT id, total, correct, score_pct, attempted_at
               FROM quiz_runs
               WHERE student_id = ?
               ORDER BY attempted_at DESC, id DESC""",
            (student_id,),
        ).fetchall()
        attempt_rows = c.execute(
            """SELECT a.id, a.topic, a.difficulty, a.total, a.correct, a.score_pct,
                      a.attempted_at, p.run_id
               FROM quiz_attempts a
               LEFT JOIN quiz_run_parts p ON p.attempt_id = a.id
               WHERE a.student_id = ?
               ORDER BY a.attempted_at DESC, a.id DESC""",
            (student_id,),
        ).fetchall()
        question_rows = c.execute(
            """SELECT qq.attempt_id, qq.text, qq.correct_index, qq.chosen_index
               FROM quiz_questions qq
               JOIN quiz_attempts qa ON qa.id = qq.attempt_id
               WHERE qa.student_id = ?
               ORDER BY qq.attempt_id DESC, qq.id ASC""",
            (student_id,),
        ).fetchall()

    questions_by_attempt: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for q in question_rows:
        questions_by_attempt[int(q["attempt_id"])].append(dict(q))

    parts_by_run: dict[int, list[dict[str, Any]]] = defaultdict(list)
    standalone_attempts: list[dict[str, Any]] = []
    for a in attempt_rows:
        item = dict(a)
        item["questions"] = questions_by_attempt.get(int(a["id"]), [])
        item["next_suggested_level"] = agents.suggest_difficulty(
            float(a["score_pct"]), str(a["difficulty"])
        )
        if a["run_id"] is not None:
            parts_by_run[int(a["run_id"])].append(item)
        else:
            standalone_attempts.append(item)

    sessions: list[dict[str, Any]] = []
    for r in run_rows:
        rid = int(r["id"])
        parts = parts_by_run.get(rid, [])
        topics = list(dict.fromkeys(p["topic"] for p in parts))
        difficulties = list(dict.fromkeys(str(p["difficulty"]).capitalize() for p in parts))
        all_questions = [q for p in parts for q in p["questions"]]
        blank_count = sum(1 for q in all_questions if q["chosen_index"] is None)
        wrong_count = int(r["total"]) - int(r["correct"]) - blank_count
        sessions.append(
            {
                "kind": "Multi-Topic Quiz",
                "run_id": rid,
                "attempted_at": r["attempted_at"],
                "topics": topics,
                "difficulties": difficulties,
                "total": int(r["total"]),
                "correct": int(r["correct"]),
                "wrong": max(0, wrong_count),
                "blank": blank_count,
                "score_pct": float(r["score_pct"]),
                "parts": parts,
            }
        )

    for a in standalone_attempts:
        qs = a["questions"]
        blank_count = sum(1 for q in qs if q["chosen_index"] is None)
        wrong_count = int(a["total"]) - int(a["correct"]) - blank_count
        sessions.append(
            {
                "kind": "Skill Critic Quiz",
                "run_id": None,
                "attempted_at": a["attempted_at"],
                "topics": [a["topic"]],
                "difficulties": [str(a["difficulty"]).capitalize()],
                "total": int(a["total"]),
                "correct": int(a["correct"]),
                "wrong": max(0, wrong_count),
                "blank": blank_count,
                "score_pct": float(a["score_pct"]),
                "parts": [a],
            }
        )

    sessions.sort(key=lambda s: _sort_key_dt(s["attempted_at"]), reverse=True)
    return sessions


def _load_interview_sessions(student_id: str) -> list[dict[str, Any]]:
    with db.tx() as c:
        rows = c.execute(
            """SELECT id, session_id, interview_type, question, answer, scores_json,
                      overall, created_at
               FROM interview_turns
               WHERE student_id = ?
               ORDER BY created_at ASC, id ASC""",
            (student_id,),
        ).fetchall()

    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        item = dict(row)
        try:
            item["scores"] = json.loads(item["scores_json"] or "{}")
        except (ValueError, TypeError):
            item["scores"] = {}
        grouped[str(row["session_id"])].append(item)

    sessions: list[dict[str, Any]] = []
    for session_id_val, turns in grouped.items():
        itype = str(turns[0]["interview_type"])
        mode = (
            "Voice Mock Interview"
            if itype.lower().startswith("voice")
            else "Written Mock Interview"
        )
        started_at = turns[0]["created_at"]
        ended_at = turns[-1]["created_at"]
        avg_overall = round(sum(float(t["overall"]) for t in turns) / len(turns), 2)

        criterion_totals: dict[str, list[float]] = defaultdict(list)
        for t in turns:
            for k, v in t["scores"].items():
                with contextlib.suppress(ValueError, TypeError):
                    criterion_totals[str(k)].append(float(v))
        criterion_avgs = {
            k: round(sum(vals) / len(vals), 2) for k, vals in criterion_totals.items() if vals
        }
        strongest = max(criterion_avgs, key=lambda k: criterion_avgs[k]) if criterion_avgs else None
        weakest = min(criterion_avgs, key=lambda k: criterion_avgs[k]) if criterion_avgs else None
        sessions.append(
            {
                "session_id": session_id_val,
                "mode": mode,
                "interview_type": itype,
                "started_at": started_at,
                "ended_at": ended_at,
                "turn_count": len(turns),
                "avg_overall": avg_overall,
                "avg_out_of_15": round(avg_overall * 3.0, 1),
                "criterion_avgs": criterion_avgs,
                "strongest": strongest,
                "weakest": weakest,
                "turns": turns,
            }
        )

    sessions.sort(key=lambda s: _sort_key_dt(s["ended_at"]), reverse=True)
    return sessions


@router.get("/results/{candidate_id}", dependencies=[Depends(owner)])
def get_results(candidate_id: str) -> dict[str, Any]:
    profile = _student_profile(candidate_id)
    domain = services.domain_of_role(profile.target_role)
    overview = services.home(candidate_id, profile)
    dash = services.dashboard(candidate_id, profile)
    quiz_sessions = _load_quiz_details(candidate_id)
    interview_sessions = _load_interview_sessions(candidate_id)

    row = services.student_row(candidate_id)
    tel_quizzes: list[dict[str, Any]] = []
    tel_voice: list[dict[str, Any]] = []
    if row is not None:
        try:
            hist = journey.student_history(row["username"])
            if hist is not None:
                for q in sorted(
                    getattr(hist, "quiz_attempts", []) or [],
                    key=lambda x: getattr(x, "id", 0),
                    reverse=True,
                ):
                    tel_quizzes.append(
                        {
                            "id": q.id,
                            "timestamp": q.timestamp.isoformat(),
                            "stream": q.stream,
                            "domain": q.domain,
                            "score": q.score,
                            "total_questions": q.total_questions,
                            "critique_notes": q.critique_notes,
                            "proctor_flags": list(q.proctor_flags or []),
                        }
                    )
                for v in sorted(
                    getattr(hist, "interviews", []) or [],
                    key=lambda x: getattr(x, "id", 0),
                    reverse=True,
                ):
                    tel_voice.append(
                        {
                            "id": v.id,
                            "timestamp": v.timestamp.isoformat(),
                            "role": v.role,
                            "rubric_score": v.rubric_score,
                            "rubric_max": VOICE_RUBRIC_MAX,
                            "verbal_clarity_score": v.verbal_clarity_score,
                            "relevance_score": v.relevance_score,
                            "proctor_flags": list(v.proctor_flags or []),
                            "audio_transcript": v.audio_transcript,
                            "feedback": v.feedback,
                        }
                    )
        except Exception:
            pass

    acc_by_topic: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for acc_row in dash.accuracy:
        acc_by_topic[acc_row["topic"]][0] += int(acc_row["correct"])
        acc_by_topic[acc_row["topic"]][1] += int(acc_row["total"])

    last_diff_by_topic: dict[str, tuple[float, str]] = {}
    for qh_row in dash.quiz_history:
        last_diff_by_topic[qh_row["topic"]] = (
            float(qh_row["score_pct"]),
            str(qh_row["difficulty"]),
        )

    focus_set = set(dash.syllabus.focus) if dash.syllabus else set()
    mastery_table = []
    for m in dash.mastery:
        t_correct, t_total = acc_by_topic.get(m.topic, [0, 0])
        last_info = last_diff_by_topic.get(m.topic)
        next_diff = (
            agents.suggest_difficulty(last_info[0], last_info[1])
            if last_info is not None
            else "medium"
        )
        books = study_library.books_for(domain.id, m.topic) or []
        mastery_table.append(
            {
                "topic": m.topic,
                "track": "Core for Role" if m.topic in focus_set else "Domain Topic",
                "attempts": len(m.scores),
                "questions": t_total,
                "correct": t_correct,
                "accuracy_pct": round(100 * t_correct / t_total, 1) if t_total else 0.0,
                "latest_score": round(m.scores[-1], 1) if m.scores else None,
                "weakness_pct": round(m.weakness * 100, 1),
                "trend": m.trend,
                "next_difficulty": next_diff,
                "recommended_books": [b if isinstance(b, dict) else asdict(b) for b in books[:2]],
            }
        )

    diff_totals: dict[str, list[int]] = {d: [0, 0] for d in DIFFICULTIES}
    for acc_row in dash.accuracy:
        lvl = str(acc_row["difficulty"]).lower()
        if lvl in diff_totals:
            diff_totals[lvl][0] += int(acc_row["correct"])
            diff_totals[lvl][1] += int(acc_row["total"])
    difficulty_breakdown = [
        {
            "difficulty": lvl,
            "questions": diff_totals[lvl][1],
            "correct": diff_totals[lvl][0],
            "wrong_or_blank": max(0, diff_totals[lvl][1] - diff_totals[lvl][0]),
            "accuracy_pct": (
                round(100 * diff_totals[lvl][0] / diff_totals[lvl][1], 1)
                if diff_totals[lvl][1]
                else 0.0
            ),
        }
        for lvl in DIFFICULTIES
    ]

    latest_plan_summary = None
    if dash.plans_done:
        latest_plan, done_days = dash.plans_done[-1]
        latest_plan_summary = {
            "week_no": latest_plan.week_no,
            "days_done": len(done_days),
            "total_minutes": sum(d.duration_min for d in latest_plan.days),
        }

    eval_summary = services.evaluation_summary()
    benchmark = None
    if eval_summary is not None:
        card = services.evaluation_scorecard(eval_summary)
        benchmark = {
            "summary": eval_summary,
            "caption": formatter.results_caption(eval_summary),
            "overall": (
                {
                    "placementiq": card.overall("placementiq"),
                    "baseline": card.overall("baseline"),
                }
                if card
                else None
            ),
            "parameters": [asdict(p) for p in card.parameters] if card else [],
        }

    correct_q, total_q = dash.answered
    return {
        "profile": profile.model_dump(),
        "domain": {"id": domain.id, "name": domain.name, "topics": list(domain.topics)},
        "overview": {
            "quizzes_taken": dash.quizzes_taken,
            "answered": {"correct": correct_q, "total": total_q},
            "streak": {
                "current": overview.streak.current,
                "longest": overview.streak.longest,
                "days": {d.isoformat(): n for d, n in overview.streak.days.items()},
            },
            "plan": latest_plan_summary,
        },
        "quiz_sessions": quiz_sessions,
        "interview_sessions": interview_sessions,
        "telemetry_quizzes": tel_quizzes,
        "telemetry_voice": tel_voice,
        "mastery_table": mastery_table,
        "difficulty_breakdown": difficulty_breakdown,
        "agent_stats": [dict(r) for r in dash.agent_stats],
        "recent_rejections": [dict(r) for r in dash.rejections],
        "benchmark": benchmark,
    }
