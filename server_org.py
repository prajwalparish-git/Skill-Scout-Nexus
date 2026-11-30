"""Organization admin authentication and 4-tab portal routes for Next.js.

Every portal route derives `org.id` exclusively from the `ssn_org_session` HttpOnly cookie
via `Depends(require_org_admin)` — never from client-supplied query or body parameters.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from dataclasses import asdict
from datetime import UTC, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, Response, UploadFile
from pydantic import BaseModel, Field

from piq import cohort, db, journey, org_insights, orgs
from piq.config import ACCOUNT_STATUSES, CSV_MAX_BYTES, SESSION_TTL_S
from piq.schemas import Organization
from piq.services import ServiceError
from server_auth import ORG_COOKIE, STEP_TTL_S, _b64, _cookie, _key, _unb64, throttle

router = APIRouter(prefix="/api/org", tags=["org"])


# --- sealed step tokens & session dependency ----------------------------------------------------


def org_seal(p: orgs.AdminPending) -> str:
    body = json.dumps(
        {
            "o": p.org_id,
            "t": p.sent_to,
            "b": p.outbox,
            "p": p.purpose,
            "e": int(time.time()) + STEP_TTL_S,
        },
        separators=(",", ":"),
    ).encode()
    sig = hmac.new(_key(), b"org|" + body, hashlib.sha256).digest()
    return f"{_b64(body)}.{_b64(sig)}"


def org_unseal(token: str, purpose: str) -> orgs.AdminPending:
    expired = HTTPException(400, "That step has expired. Start again.")
    try:
        body_b64, sig_b64 = token.split(".")
        body = _unb64(body_b64)
        good = hmac.compare_digest(
            _unb64(sig_b64), hmac.new(_key(), b"org|" + body, hashlib.sha256).digest()
        )
        data = json.loads(body)
    except (ValueError, TypeError):
        raise expired from None
    if not good or data.get("e", 0) < time.time() or data.get("p") != purpose:
        raise expired
    return orgs.AdminPending(
        org_id=data["o"],
        sent_to=data["t"],
        outbox=bool(data["b"]),
        purpose=data["p"],
    )


def _org_step(p: orgs.AdminPending) -> dict[str, Any]:
    return {
        "step": org_seal(p),
        "sent_to": p.sent_to,
        "outbox": p.outbox,
        "purpose": p.purpose,
    }


def org_public(org: Organization) -> dict[str, Any]:
    return {
        "id": org.id,
        "org_code": org.org_code,
        "name": org.name,
        "org_type": org.org_type,
        "admin_name": org.admin_name,
        "admin_email": org.admin_email,
    }


def require_org_admin(request: Request) -> Organization:
    token = request.cookies.get(ORG_COOKIE)
    org_id = orgs.session_admin(token)
    if org_id is None:
        raise HTTPException(401, "Sign in with Organization admin access to continue.")
    try:
        return orgs.organization(org_id)
    except ServiceError:
        raise HTTPException(401, "Sign in with Organization admin access to continue.") from None


def _start_org_session(request: Request, response: Response, org_id: int) -> dict[str, Any]:
    token = orgs.create_session(org_id)
    _cookie(request, response, ORG_COOKIE, token, SESSION_TTL_S)
    org = orgs.organization(org_id)
    return {"admin": org_public(org), "org": org.model_dump()}


# --- serialization helpers ----------------------------------------------------------------------


def _id_map(org_id: int) -> dict[str, str]:
    return {r["username"]: r["id"] for r in db.org_students(org_id)}


def _serialize_student_row(
    r: cohort.StudentRow,
    cut: org_insights.Cutoffs,
    id_by_user: dict[str, str],
    now: datetime,
) -> dict[str, Any]:
    mom = org_insights.calculate_learner_momentum(r, cut, now)
    return {
        "id": id_by_user.get(r.username, ""),
        "username": r.username,
        "name": r.name,
        "email": r.email,
        "stream": r.stream,
        "department": r.department,
        "main_domain": r.main_domain or r.stream,
        "subdomain": r.subdomain,
        "target_role": r.target_role,
        "account_status": r.account_status,
        "resume_match": r.resume_match,
        "missing_skills": list(r.missing_skills),
        "quizzes": r.quizzes,
        "quiz_average": r.quiz_average,
        "voice_sessions": r.voice_sessions,
        "rubric_average": r.rubric_average,
        "rubric_best": r.rubric_best,
        "proctor_flags": r.proctor_flags,
        "plans": r.plans,
        "tasks_done": r.tasks_done,
        "last_active": r.last_active.isoformat() if r.last_active else None,
        "readiness": r.readiness,
        "band": r.band,
        "tier": org_insights.tier(r, cut),
        "momentum": {
            "stage": mom.stage,
            "badge": mom.badge,
            "icon": mom.icon,
            "reason": mom.reason,
            "pending_tasks": list(mom.pending_tasks),
        },
    }


def _provision_payload(org: Organization, result: Any) -> dict[str, Any]:
    return {
        "created": [asdict(c) for c in result.created],
        "skipped": [asdict(s) for s in result.skipped],
        "emails_queued": result.emails_queued,
        "channel": orgs.mail_channel(org),
        "telemetry_saved": result.telemetry_saved,
        "credentials_csv": (
            orgs.credentials_csv(result.created).decode("utf-8-sig") if result.created else ""
        ),
    }


def _split_list(values: list[str]) -> list[str]:
    out: list[str] = []
    for v in values:
        for part in v.split(","):
            p = part.strip()
            if p:
                out.append(p)
    return out


# --- request schemas ----------------------------------------------------------------------------


class OrgLogin(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class OrgSignUp(BaseModel):
    org_code: str = Field(max_length=40)
    name: str = Field(max_length=200)
    org_type: str = Field(max_length=60)
    official_domain: str = Field(default="", max_length=120)
    location: str = Field(default="", max_length=120)
    academic_batch: str = Field(default="", max_length=40)
    admin_name: str = Field(max_length=120)
    admin_email: str = Field(max_length=254)
    password: str = Field(max_length=200)
    confirm: str = Field(max_length=200)
    contact_phone: str = Field(default="", max_length=40)


class OrgStep(BaseModel):
    step: str = Field(max_length=2000)


class OrgCode(OrgStep):
    code: str = Field(max_length=32)


class OrgRecover(BaseModel):
    email: str = Field(max_length=254)


class OrgRecoverFinish(OrgCode):
    password: str = Field(max_length=200)
    confirm: str = Field(max_length=200)


class QuickAddStudent(BaseModel):
    name: str = Field(max_length=200)
    email: str = Field(max_length=254)
    main_domain: str = Field(max_length=80)
    subdomain: str = Field(max_length=120)
    target_role: str = Field(default="", max_length=120)
    batch_year: str = Field(default="", max_length=40)


class StudentAction(BaseModel):
    action: Literal["reset_credentials", "set_status", "reassign", "nudge"]
    status: str | None = Field(default=None, max_length=30)
    main_domain: str | None = Field(default=None, max_length=80)
    subdomain: str | None = Field(default=None, max_length=120)
    target_role: str | None = Field(default=None, max_length=120)


class OrgSettingsUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=120)
    academic_batch: str | None = Field(default=None, max_length=40)
    contact_phone: str | None = Field(default=None, max_length=40)
    official_domain: str | None = Field(default=None, max_length=120)
    org_type: str | None = Field(default=None, max_length=60)
    quiz_cutoff_pct: int | None = Field(default=None, ge=0, le=100)
    voice_cutoff_score: int | None = Field(default=None, ge=0, le=15)


class DriveFilterRequest(BaseModel):
    main_domains: list[str] = Field(default_factory=list)
    subdomains: list[str] = Field(default_factory=list)
    min_quiz: float = Field(default=0.0, ge=0.0, le=100.0)
    min_voice: float = Field(default=0.0, ge=0.0, le=15.0)
    format: Literal["json", "csv"] = "json"


# --- 8 org auth routes --------------------------------------------------------------------------


@router.get("/auth/me")
def org_auth_me(request: Request) -> dict[str, Any]:
    token = request.cookies.get(ORG_COOKIE)
    org_id = orgs.session_admin(token)
    if org_id is None:
        return {"admin": None, "org": None}
    try:
        org = orgs.organization(org_id)
    except ServiceError:
        return {"admin": None, "org": None}
    return {"admin": org_public(org), "org": org.model_dump()}


@router.post("/auth/login", dependencies=[Depends(throttle)])
def org_login(body: OrgLogin, request: Request, response: Response) -> dict[str, Any]:
    res = orgs.admin_sign_in(body.email, body.password)
    if res.org_id is not None:
        return _start_org_session(request, response, res.org_id)
    if res.pending is not None:
        return _org_step(res.pending)
    raise ServiceError(orgs.WRONG_ADMIN)


@router.post("/auth/signup", dependencies=[Depends(throttle)])
def org_signup(body: OrgSignUp) -> dict[str, Any]:
    pending = orgs.create_organization(
        org_code=body.org_code,
        name=body.name,
        org_type=body.org_type,
        official_domain=body.official_domain,
        location=body.location,
        academic_batch=body.academic_batch,
        admin_name=body.admin_name,
        admin_email=body.admin_email,
        password=body.password,
        confirm=body.confirm,
        contact_phone=body.contact_phone,
    )
    return _org_step(pending)


@router.post("/auth/code", dependencies=[Depends(throttle)])
def org_verify_code(body: OrgCode, request: Request, response: Response) -> dict[str, Any]:
    org_id = orgs.verify_admin(org_unseal(body.step, "verify"), body.code)
    return _start_org_session(request, response, org_id)


@router.post("/auth/resend", dependencies=[Depends(throttle)])
def org_resend(body: OrgStep, purpose: str = "verify") -> dict[str, Any]:
    if purpose not in ("verify", "recover"):
        raise ServiceError("Unknown step.")
    return _org_step(orgs.resend_admin_code(org_unseal(body.step, purpose)))


@router.post("/auth/recover", dependencies=[Depends(throttle)])
def org_recover(body: OrgRecover) -> dict[str, Any]:
    return _org_step(orgs.start_admin_recovery(body.email))


@router.post("/auth/recover/finish", dependencies=[Depends(throttle)])
def org_recover_finish(
    body: OrgRecoverFinish, request: Request, response: Response
) -> dict[str, Any]:
    org_id = orgs.finish_admin_recovery(
        org_unseal(body.step, "recover"),
        body.code,
        body.password,
        body.confirm,
    )
    return _start_org_session(request, response, org_id)


@router.post("/auth/logout")
def org_logout(request: Request, response: Response) -> dict[str, bool]:
    orgs.end_session(request.cookies.get(ORG_COOKIE))
    response.delete_cookie(ORG_COOKIE, path="/")
    return {"ok": True}


# --- 12 org portal routes -----------------------------------------------------------------------


@router.get("/overview")
def org_overview(
    group_by: Literal["main_domain", "subdomain"] = "main_domain",
    org: Organization = Depends(require_org_admin),
) -> dict[str, Any]:
    view = orgs.overview(org.id)
    cut = orgs.cutoffs(org)
    now = datetime.now(UTC)
    rows = view.rows
    id_map = _id_map(org.id)

    k = org_insights.kpis(rows, cut, now)
    stages = org_insights.funnel(rows, cut)
    mix = org_insights.tier_mix(rows, cut)
    m_mix = org_insights.momentum_mix(rows, cut, now)

    perf_domain = org_insights.performance(rows, "main_domain")
    perf_sub = org_insights.performance(rows, "subdomain")
    active_perf = perf_sub if group_by == "subdomain" else perf_domain

    gaps_domain = org_insights.gap_matrix(rows, "main_domain")
    gaps_sub = org_insights.gap_matrix(rows, "subdomain")
    active_gaps = gaps_sub if group_by == "subdomain" else gaps_domain
    overall_gaps = cohort.skill_gaps(rows)
    scanned = sum(r.resume_match is not None for r in rows)

    snap = view.snapshot
    trend = cohort.weekly_quiz_trend(snap) if snap else []
    breakdown = cohort.rubric_breakdown(snap) if snap else {}
    quiz_avgs = [r.quiz_average for r in rows if r.quiz_average is not None]
    voice_avgs = [r.rubric_average for r in rows if r.rubric_average is not None]

    streams = orgs.streams()
    roles_by_stream = {s: orgs.roles_for_stream(s) for s in streams}
    health = journey.service_status()

    return {
        "org": org.model_dump(),
        "is_demo": orgs.is_demo(org),
        "error": view.error,
        "kpis": asdict(k),
        "funnel": [asdict(s) for s in stages],
        "funnel_takeaway": org_insights.funnel_takeaway(stages),
        "tier_mix": [{"tier": t, "count": c} for t, c in mix],
        "momentum_mix": [{"stage": s, "count": c} for s, c in m_mix],
        "performance": [
            {"group": g, "students": cnt, "avg_readiness": score, "detail": detail}
            for g, cnt, score, detail in active_perf
        ],
        "performance_takeaway": org_insights.performance_takeaway(active_perf),
        "performance_by_domain": [
            {"group": g, "students": cnt, "avg_readiness": score, "detail": detail}
            for g, cnt, score, detail in perf_domain
        ],
        "performance_by_subdomain": [
            {"group": g, "students": cnt, "avg_readiness": score, "detail": detail}
            for g, cnt, score, detail in perf_sub
        ],
        "gap_matrix": [
            {"skill": sk, "group": grp, "missing": miss, "scanned": total}
            for sk, grp, miss, total in active_gaps
        ],
        "gap_matrix_by_domain": [
            {"skill": sk, "group": grp, "missing": miss, "scanned": total}
            for sk, grp, miss, total in gaps_domain
        ],
        "gap_matrix_by_subdomain": [
            {"skill": sk, "group": grp, "missing": miss, "scanned": total}
            for sk, grp, miss, total in gaps_sub
        ],
        "gaps_takeaway": cohort.gaps_takeaway(overall_gaps, scanned),
        "quiz_averages": quiz_avgs,
        "voice_averages": voice_avgs,
        "weekly_quiz_trend": [
            {"week": w.strftime("%d %b"), "iso": w.isoformat(), "avg": avg, "count": n}
            for w, avg, n in trend
        ],
        "rubric_breakdown": breakdown,
        "top_performers": [
            _serialize_student_row(r, cut, id_map, now) for r in org_insights.top_performers(rows)
        ],
        "needs_attention": [
            {"student": _serialize_student_row(r, cut, id_map, now), "reason": reason}
            for r, reason in org_insights.needs_attention(rows, cut, now)
        ],
        "streams": streams,
        "roles_by_stream": roles_by_stream,
        "service_status": {
            "active_ai": health.active_ai,
            "voice": health.voice,
            "voice_detail": health.voice_detail,
            "telemetry": health.telemetry,
            "ai": [asdict(p) for p in health.ai],
        },
    }


@router.get("/template-csv")
def org_template_csv(_: Organization = Depends(require_org_admin)) -> Response:
    return Response(
        orgs.template_csv(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="org_students_template.csv"'},
    )


@router.post("/provision/preview")
def org_provision_preview(
    file: UploadFile = File(...),
    org: Organization = Depends(require_org_admin),
) -> dict[str, Any]:
    data = file.file.read(CSV_MAX_BYTES + 1)
    preview = orgs.preview_csv(org.id, data)
    return {
        "columns": list(preview.columns),
        "counts": {
            "total": len(preview.rows),
            "ready": preview.count("Ready"),
            "duplicate": preview.count("Duplicate"),
            "invalid_email": preview.count("Invalid Email"),
        },
        "rows": [asdict(r) for r in preview.rows],
    }


@router.post("/provision/commit")
def org_provision_commit(
    file: UploadFile = File(...),
    org: Organization = Depends(require_org_admin),
) -> dict[str, Any]:
    data = file.file.read(CSV_MAX_BYTES + 1)
    result = orgs.provision_csv(org.id, data)
    return _provision_payload(org, result)


@router.post("/students/quick-add")
def org_quick_add(
    body: QuickAddStudent,
    org: Organization = Depends(require_org_admin),
) -> dict[str, Any]:
    result = orgs.quick_add(
        org.id,
        name=body.name,
        email=body.email,
        main_domain=body.main_domain,
        subdomain=body.subdomain,
        target_role=body.target_role,
        batch_year=body.batch_year,
    )
    return _provision_payload(org, result)


@router.get("/students")
def org_students_list(
    query: str = "",
    main_domains: list[str] = Query(default=[]),
    subdomains: list[str] = Query(default=[]),
    statuses: list[str] = Query(default=[]),
    tiers: list[str] = Query(default=[]),
    format: Literal["json", "csv"] = "json",
    org: Organization = Depends(require_org_admin),
) -> Any:
    view = orgs.overview(org.id)
    cut = orgs.cutoffs(org)
    now = datetime.now(UTC)
    shown = org_insights.filter_rows(
        view.rows,
        cut,
        query=query,
        main_domains=_split_list(main_domains),
        subdomains=_split_list(subdomains),
        statuses=_split_list(statuses),
        tiers=_split_list(tiers),
    )
    if format == "csv":
        return Response(
            org_insights.progress_report_csv(shown, cut),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": (
                    f'attachment; filename="progress-report-{now:%Y-%m-%d}.csv"'
                )
            },
        )
    id_map = _id_map(org.id)
    return {
        "total": len(view.rows),
        "filtered": len(shown),
        "error": view.error,
        "students": [_serialize_student_row(r, cut, id_map, now) for r in shown],
        "facets": {
            "main_domains": sorted({r.main_domain or r.stream for r in view.rows}),
            "subdomains": sorted({r.subdomain for r in view.rows if r.subdomain}),
            "statuses": list(ACCOUNT_STATUSES),
            "tiers": list(org_insights.TIERS),
        },
    }


@router.get("/students/{student_id}")
def org_student_detail(
    student_id: str,
    org: Organization = Depends(require_org_admin),
) -> dict[str, Any]:
    cand = orgs.candidate(org.id, student_id)
    cut = orgs.cutoffs(org)
    now = datetime.now(UTC)
    row = cand.row
    d = cand.detail
    mom = org_insights.calculate_learner_momentum(row, cut, now)
    steps = org_insights.journey_steps(row, cut)
    return {
        "account": cand.account,
        "error": cand.error,
        "row": _serialize_student_row(row, cut, {row.username: cand.account["id"]}, now),
        "tier": org_insights.tier(row, cut),
        "momentum": {
            "stage": mom.stage,
            "badge": mom.badge,
            "icon": mom.icon,
            "reason": mom.reason,
            "pending_tasks": list(mom.pending_tasks),
        },
        "steps": [asdict(s) for s in steps],
        "detail": {
            "matched": list(d.matched),
            "missing": list(d.missing),
            "match_percent": d.match_percent,
            "plan_percent": d.plan_percent,
            "plans": [
                {"week": p.week, "done": p.done, "total": p.total, "percent": p.percent}
                for p in d.plans
            ],
            "quizzes": [
                {
                    "when": q.when.isoformat(),
                    "skill": q.skill,
                    "difficulty": q.difficulty,
                    "score": q.score,
                    "total": q.total,
                    "percent": q.percent,
                    "notes": q.notes,
                }
                for q in d.quizzes
            ],
            "topics": [asdict(t) for t in d.topics],
            "voices": [
                {
                    "when": v.when.isoformat(),
                    "role": v.role,
                    "rubric": v.rubric,
                    "content": v.content,
                    "clarity": v.clarity,
                    "confidence": v.confidence,
                    "flags": list(v.flags),
                    "transcript": v.transcript,
                    "feedback": v.feedback,
                }
                for v in d.voices
            ],
        },
    }


@router.post("/students/{student_id}/actions")
def org_student_action(
    student_id: str,
    body: StudentAction,
    org: Organization = Depends(require_org_admin),
) -> dict[str, Any]:
    if body.action == "reset_credentials":
        cred = orgs.reset_credentials(org.id, student_id)
        return {
            "action": "reset_credentials",
            "credential": asdict(cred),
            "credentials_csv": orgs.credentials_csv([cred]).decode("utf-8-sig"),
            "channel": orgs.mail_channel(org),
        }
    if body.action == "set_status":
        status = orgs.set_status(org.id, student_id, body.status or "")
        return {"action": "set_status", "status": status}
    if body.action == "reassign":
        mapped = orgs.reassign(
            org.id,
            student_id,
            body.main_domain or "",
            body.subdomain or "",
            body.target_role or "",
        )
        return {"action": "reassign", "mapped": asdict(mapped)}
    if body.action == "nudge":
        cand = orgs.candidate(org.id, student_id)
        orgs.send_student_nudge(org.id, cand.account["username"])
        return {"action": "nudge", "sent": True, "username": cand.account["username"]}
    raise ServiceError(f"Unknown action {body.action!r}.")


@router.get("/students/{student_id}/report.pdf")
def org_student_report_pdf(
    student_id: str,
    org: Organization = Depends(require_org_admin),
) -> Response:
    cand = orgs.candidate(org.id, student_id)
    pdf = orgs.student_report_pdf(org, cand)
    username = str(cand.account["username"]).replace('"', "")
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="progress-{username}.pdf"'},
    )


@router.patch("/settings")
def org_update_settings(
    body: OrgSettingsUpdate,
    org: Organization = Depends(require_org_admin),
) -> dict[str, Any]:
    changes = {k: v for k, v in body.model_dump().items() if v is not None}
    updated = orgs.update_organization(org.id, **changes)
    return {"org": updated.model_dump(), "admin": org_public(updated)}


@router.post("/drive")
def org_drive(
    body: DriveFilterRequest,
    org: Organization = Depends(require_org_admin),
) -> Any:
    view = orgs.overview(org.id)
    criteria = org_insights.DriveFilter(
        main_domains=tuple(body.main_domains),
        subdomains=tuple(body.subdomains),
        min_quiz=float(body.min_quiz),
        min_voice=float(body.min_voice),
    )
    d = orgs.drive(org.id, criteria, view)
    now = datetime.now(UTC)
    if body.format == "csv":
        return Response(
            d.csv,
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": (
                    f'attachment; filename="placement-shortlist-{now:%Y-%m-%d}.csv"'
                )
            },
        )
    cut = orgs.cutoffs(org)
    id_map = _id_map(org.id)
    return {
        "total_students": len(view.rows),
        "shortlisted_count": len(d.shortlisted),
        "shortlisted": [_serialize_student_row(r, cut, id_map, now) for r in d.shortlisted],
    }


@router.post("/drive/pdf")
def org_drive_pdf(
    body: DriveFilterRequest,
    org: Organization = Depends(require_org_admin),
) -> Response:
    criteria = org_insights.DriveFilter(
        main_domains=tuple(body.main_domains),
        subdomains=tuple(body.subdomains),
        min_quiz=float(body.min_quiz),
        min_voice=float(body.min_voice),
    )
    d = orgs.drive(org.id, criteria)
    now = datetime.now(UTC)
    return Response(
        d.pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="executive-summary-{now:%Y-%m-%d}.pdf"'
        },
    )
