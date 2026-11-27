"""Results: instant, detailed assessment scorecard for the student's quizzes and mock
interviews (both written and hands-free voice), with topic mastery breakdowns,
question-by-question and turn-by-turn reviews, proctoring integrity records, and
no graphs."""

import json
import sqlite3
from collections import defaultdict
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pandas as pd
import streamlit as st

from piq import agents, db, formatter, journey, services, study_library, ui
from piq.config import CRITERION_WEAK_BELOW, DIFFICULTIES, INTERVIEW_TIPS, TIMEZONE
from piq.ui import Stat, page_header, stat_row

CHOICE_LETTERS = ("Option A", "Option B", "Option C", "Option D")


def _fmt_dt(timestamp: object, tz: str = TIMEZONE) -> str:
    """Format a UTC SQLite/ISO timestamp into readable local date and time."""
    if timestamp is None:
        return "—"
    raw = str(timestamp).strip()
    if not raw:
        return "—"
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        local_dt = dt.astimezone(ZoneInfo(tz))
        return f"{local_dt:%d %b %Y, %I:%M %p}"
    except (ValueError, TypeError):
        return raw


def _sort_key_dt(timestamp: object) -> float:
    """Sortable epoch timestamp (newest first when negated)."""
    if timestamp is None:
        return 0.0
    raw = str(timestamp).strip()
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.timestamp()
    except (ValueError, TypeError):
        return 0.0


def _load_quiz_details(student_id: str) -> tuple[list[dict], dict[int, list[dict]]]:
    """Read all quiz runs, parts, standalone skill quizzes, and question rows fresh from SQLite."""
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

    questions_by_attempt: dict[int, list[dict]] = defaultdict(list)
    for q in question_rows:
        questions_by_attempt[int(q["attempt_id"])].append(dict(q))

    parts_by_run: dict[int, list[dict]] = defaultdict(list)
    standalone_attempts: list[dict] = []
    for a in attempt_rows:
        item = dict(a)
        item["questions"] = questions_by_attempt.get(int(a["id"]), [])
        if a["run_id"] is not None:
            parts_by_run[int(a["run_id"])].append(item)
        else:
            standalone_attempts.append(item)

    sessions: list[dict] = []
    for r in run_rows:
        rid = int(r["id"])
        parts = parts_by_run.get(rid, [])
        topics = list(dict.fromkeys(p["topic"] for p in parts))
        difficulties = list(dict.fromkeys(p["difficulty"].capitalize() for p in parts))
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
    return sessions, questions_by_attempt


def _load_interview_sessions(student_id: str) -> list[dict]:
    """Read all mock interview turns grouped by session_id (newest session first)."""
    with db.tx() as c:
        rows = c.execute(
            """SELECT id, session_id, interview_type, question, answer, scores_json,
                      overall, created_at
               FROM interview_turns
               WHERE student_id = ?
               ORDER BY created_at ASC, id ASC""",
            (student_id,),
        ).fetchall()

    grouped: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        item = dict(row)
        try:
            item["scores"] = json.loads(item["scores_json"] or "{}")
        except (ValueError, TypeError):
            item["scores"] = {}
        grouped[str(row["session_id"])].append(item)

    sessions: list[dict] = []
    for session_id, turns in grouped.items():
        itype = str(turns[0]["interview_type"])
        mode = "Voice Mock Interview" if itype.lower().startswith("voice") else "Written Mock Interview"
        started_at = turns[0]["created_at"]
        ended_at = turns[-1]["created_at"]
        avg_overall = round(sum(float(t["overall"]) for t in turns) / len(turns), 2)

        criterion_totals: dict[str, list[float]] = defaultdict(list)
        for t in turns:
            for k, v in t["scores"].items():
                try:
                    criterion_totals[str(k)].append(float(v))
                except (ValueError, TypeError):
                    pass
        criterion_avgs = {
            k: round(sum(vals) / len(vals), 2) for k, vals in criterion_totals.items() if vals
        }
        strongest = max(criterion_avgs, key=criterion_avgs.get) if criterion_avgs else None
        weakest = min(criterion_avgs, key=criterion_avgs.get) if criterion_avgs else None
        sessions.append(
            {
                "session_id": session_id,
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


def _load_telemetry(username: str) -> tuple[list, list]:
    """Safely read proctor flags, critic notes, and voice feedback from telemetry CRUD."""
    try:
        hist = journey.student_history(username)
        if hist is None:
            return [], []
        q_attempts = sorted(
            getattr(hist, "quiz_attempts", []) or [],
            key=lambda x: getattr(x, "id", 0),
            reverse=True,
        )
        v_sessions = sorted(
            getattr(hist, "interviews", []) or [],
            key=lambda x: getattr(x, "id", 0),
            reverse=True,
        )
        return q_attempts, v_sessions
    except Exception:
        return [], []


def _build_report_markdown(
    profile,
    domain,
    dash: services.Dashboard,
    quiz_sessions: list[dict],
    interview_sessions: list[dict],
) -> str:
    """Create a downloadable plain-Markdown report of every quiz & mock interview result."""
    correct, answered = dash.answered
    acc_pct = f"{(100.0 * correct / answered):.1f}%" if answered else "0.0%"
    avg_int = (
        f"{sum(s['avg_overall'] for s in interview_sessions) / len(interview_sessions):.2f}/5"
        if interview_sessions
        else "—"
    )
    lines = [
        f"# Skill Scout Nexus — Detailed Assessment Results ({profile.name})",
        "",
        f"- **Target role:** {profile.target_role} ({domain.name})",
        f"- **Generated:** {datetime.now(ZoneInfo(TIMEZONE)):%d %b %Y, %I:%M %p %Z}",
        f"- **Quizzes taken:** {dash.quizzes_taken}",
        f"- **Questions answered:** {correct}/{answered} ({acc_pct})",
        f"- **Mock interview sessions:** {len(interview_sessions)} (avg {avg_int})",
        "",
        "## Topic Mastery Summary",
        "",
        "| Topic | Accuracy / Latest | Weakness | Trend |",
        "| --- | --- | --- | --- |",
    ]
    for m in dash.mastery:
        latest = f"{m.scores[-1]:.0f}%" if m.scores else "Not quizzed"
        lines.append(f"| {m.topic} | {latest} | {m.weakness:.0%} | {m.trend} |")

    lines += ["", "## Quiz Results", ""]
    if not quiz_sessions:
        lines.append("No quizzes completed yet.")
    for idx, qz in enumerate(quiz_sessions, 1):
        lines.append(
            f"### {idx}. {qz['kind']} — {', '.join(qz['topics'])} ({_fmt_dt(qz['attempted_at'])})"
        )
        lines.append(
            f"- Score: **{qz['score_pct']:.1f}%** ({qz['correct']}/{qz['total']} correct, "
            f"{qz['wrong']} wrong, {qz['blank']} blank)"
        )
        for part in qz["parts"]:
            lines.append(
                f"  - **{part['topic']}** ({part['difficulty']}): "
                f"{part['correct']}/{part['total']} ({float(part['score_pct']):.1f}%)"
            )
            for qn, q in enumerate(part["questions"], 1):
                c_idx = int(q["correct_index"])
                ch_idx = q["chosen_index"]
                if ch_idx is None:
                    verdict = f"Blank (Correct: {CHOICE_LETTERS[c_idx]})"
                elif int(ch_idx) == c_idx:
                    verdict = f"Correct ({CHOICE_LETTERS[c_idx]})"
                else:
                    verdict = f"Wrong (Chose {CHOICE_LETTERS[int(ch_idx)]}, Correct {CHOICE_LETTERS[c_idx]})"
                lines.append(f"    - Q{qn}: {q['text']} — *{verdict}*")
        lines.append("")

    lines += ["## Mock Interview Results", ""]
    if not interview_sessions:
        lines.append("No mock interviews completed yet.")
    for idx, sess in enumerate(interview_sessions, 1):
        lines.append(
            f"### {idx}. {sess['mode']} ({sess['interview_type']}) — {_fmt_dt(sess['started_at'])}"
        )
        lines.append(
            f"- Overall Average: **{sess['avg_overall']:.2f}/5** ({sess['avg_out_of_15']:.1f}/15) "
            f"across {sess['turn_count']} turn(s)"
        )
        if sess["criterion_avgs"]:
            crit_str = " · ".join(f"{k.title()} {v:.1f}/5" for k, v in sess["criterion_avgs"].items())
            lines.append(f"- Criteria Averages: {crit_str}")
        for t_idx, t in enumerate(sess["turns"], 1):
            lines.append(f"  - **Q{t_idx}:** {t['question']}")
            lines.append(f"    - **Answer:** {t['answer']}")
            sc = " · ".join(f"{k.title()} {v}/5" for k, v in t["scores"].items())
            lines.append(f"    - **Score:** {float(t['overall']):.1f}/5 ({sc})")
        lines.append("")

    return "\n".join(lines)


def _choice_label(index: int | None) -> str:
    if index is None:
        return "Left blank"
    idx = int(index)
    return CHOICE_LETTERS[idx] if 0 <= idx < len(CHOICE_LETTERS) else f"Option {idx + 1}"


# --- Page Entry -------------------------------------------------------------------------

student = ui.current_student()
if student is None:
    page_header(
        "Results & Performance Report",
        "Sign in to see instant, detailed results from every quiz and mock interview.",
    )
    st.info(
        "No active student session. Sign in from the sidebar or start onboarding on Home & Dashboard.",
        icon=":material/info:",
    )
    if st.button("Go to Home & Dashboard", type="primary", icon=":material/home:"):
        st.switch_page("views/home.py")
    st.stop()

sid = student["id"]
profile = services.current_profile(sid)
if profile is None:
    page_header(
        f"Results for {formatter.md_escape(student['name'])}",
        "Detailed quiz and mock interview results appear here as soon as your profile is ready.",
    )
    ui.no_profile_card("results_start")
    st.stop()

domain = services.domain_of_role(profile.target_role)

try:
    overview = services.home(sid, profile)
    dash = services.dashboard(sid, profile)
    quiz_sessions, _ = _load_quiz_details(sid)
    interview_sessions = _load_interview_sessions(sid)
except (services.ServiceError, sqlite3.Error) as exc:
    page_header("Results & Performance Report", "Detailed quiz and mock interview scorecard.")
    st.error(f"Could not load results: {formatter.md_escape(str(exc))}", icon=":material/error:")
    if st.button("Retry", icon=":material/refresh:"):
        st.rerun()
    st.stop()

tel_quizzes, tel_voice = _load_telemetry(student["username"])

page_header(
    "Results & Performance Report",
    f"Instant, detailed quiz and mock interview results for {formatter.md_escape(profile.name)} · "
    f"{formatter.md_escape(profile.target_role)} ({formatter.md_escape(domain.name)}).",
)

with st.container(horizontal=True, vertical_alignment="center"):
    if st.button("Refresh results", icon=":material/refresh:", key="results_refresh_btn"):
        st.rerun()
    today = formatter.local_today()
    st.download_button(
        "Download full results report (.md)",
        data=_build_report_markdown(profile, domain, dash, quiz_sessions, interview_sessions),
        file_name=f"skill-scout-results-{today:%Y%m%d}.md",
        mime="text/markdown",
        icon=":material/download:",
        key="results_download_report",
    )

# --- Top KPI Strip (Zero Graphs) --------------------------------------------------------
correct_q, total_q = dash.answered
accuracy_delta = f"{correct_q}/{total_q} right ({100 * correct_q / total_q:.0f}%)" if total_q else "No answers yet"
voice_count = sum(1 for s in interview_sessions if s["mode"] == "Voice Mock Interview")
written_count = len(interview_sessions) - voice_count
if interview_sessions:
    avg_int_score = sum(s["avg_overall"] for s in interview_sessions) / len(interview_sessions)
    avg_int_str = f"{avg_int_score:.2f} / 5"
    avg_int_sub = f"~{avg_int_score * 3:.1f} / 15 rubric"
else:
    avg_int_str = "—"
    avg_int_sub = "No sessions yet"

stat_row(
    [
        Stat("Quizzes completed", str(dash.quizzes_taken)),
        Stat(
            "Overall quiz accuracy",
            f"{100 * correct_q / total_q:.1f}%" if total_q else "—",
            accuracy_delta,
            delta_color="off",
            delta_arrow="off",
        ),
        Stat(
            "Mock interviews",
            str(len(interview_sessions)),
            f"{voice_count} voice · {written_count} written" if interview_sessions else "Not attempted",
            delta_color="off",
            delta_arrow="off",
        ),
        Stat(
            "Avg interview score",
            avg_int_str,
            avg_int_sub,
            delta_color="off",
            delta_arrow="off",
        ),
        Stat(
            "Study streak",
            formatter.days(overview.streak.current),
            f"Best: {formatter.days(overview.streak.longest)}",
            delta_color="off",
            delta_arrow="off",
        ),
    ]
)

# Quick status note right when no assessments have been submitted yet
if not quiz_sessions and not interview_sessions:
    st.info(
        "You have not submitted a quiz or mock interview yet. Complete any quiz in **Quiz Arena** "
        "or a written/voice session in **Mock Interviews**, and your detailed breakdown will appear here immediately.",
        icon=":material/fact_check:",
    )
    with st.container(horizontal=True):
        if st.button("Open Quiz Arena", type="primary", icon=":material/quiz:", key="res_go_quiz"):
            st.switch_page("views/quiz.py")
        if st.button("Open Mock Interviews", icon=":material/mic:", key="res_go_int"):
            st.switch_page("views/interview.py")

tab_names = [
    ":material/analytics: Overview & Topic Mastery",
    f":material/quiz: Quiz Results ({len(quiz_sessions)})",
    f":material/record_voice_over: Mock Interview Results ({len(interview_sessions)})",
    ":material/verified_user: Proctoring & Critic Log",
]
eval_summary = services.evaluation_summary()
if eval_summary is not None:
    tab_names.append(":material/compare: System Benchmark")

tabs = st.tabs(tab_names)

# === Tab 1: Overview & Topic Mastery (Tables & Text Only) ==============================
with tabs[0]:
    st.subheader("Role readiness & skill coverage", anchor=False)
    total_skills = len(profile.matched_skills) + len(profile.missing_skills)
    c1, c2, c3 = st.columns(3, gap="medium")
    with c1, st.container(border=True):
        st.markdown("**Matched skills**")
        st.markdown(f"**{len(profile.matched_skills)}** of **{total_skills}** target skills on resume")
        if profile.matched_skills:
            st.caption(", ".join(profile.matched_skills))
    with c2, st.container(border=True):
        st.markdown("**Skill gaps to improve**")
        st.markdown(f"**{len(profile.missing_skills)}** missing / weak skill area(s)")
        if profile.missing_skills:
            st.caption(", ".join(profile.missing_skills))
        else:
            st.caption("All core role skills covered on your resume.")
    with c3, st.container(border=True):
        st.markdown("**Plan progress**")
        if dash.plans_done:
            latest_plan, done_days = dash.plans_done[-1]
            st.markdown(f"Week {latest_plan.week_no}: **{len(done_days)} / 7** days completed")
            st.caption(f"Total minutes planned: {sum(d.duration_min for d in latest_plan.days)} min")
        else:
            st.markdown("No study plan generated yet")
            st.caption("Visit Study Plan & Roadmap to build your 7-day plan.")

    st.divider()
    st.subheader("Topic mastery & next recommended step", anchor=False)
    acc_by_topic: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for row in dash.accuracy:
        acc_by_topic[row["topic"]][0] += int(row["correct"])
        acc_by_topic[row["topic"]][1] += int(row["total"])

    last_diff_by_topic: dict[str, tuple[float, str]] = {}
    for row in dash.quiz_history:
        last_diff_by_topic[row["topic"]] = (float(row["score_pct"]), str(row["difficulty"]))

    focus_set = set(dash.syllabus.focus) if dash.syllabus else set()
    mastery_rows = []
    for m in dash.mastery:
        t_correct, t_total = acc_by_topic.get(m.topic, [0, 0])
        last_info = last_diff_by_topic.get(m.topic)
        next_diff = (
            agents.suggest_difficulty(last_info[0], last_info[1])
            if last_info is not None
            else "medium"
        )
        books = study_library.books_for(domain.id, m.topic)
        book_text = (
            ", ".join(
                f"{b.get('title', '')} ({b.get('author', '')})"
                if isinstance(b, dict)
                else f"{getattr(b, 'title', '')} ({getattr(b, 'author', '')})"
                for b in books[:2]
            )
            if books
            else "—"
        )
        mastery_rows.append(
            {
                "Topic": m.topic,
                "Track": "Core for Role" if m.topic in focus_set else "Domain Topic",
                "Attempts": len(m.scores),
                "Questions": t_total,
                "Correct": t_correct,
                "Cumulative Accuracy (%)": round(100 * t_correct / t_total, 1) if t_total else 0.0,
                "Latest Score (%)": round(m.scores[-1], 1) if m.scores else None,
                "Weakness (%)": round(m.weakness * 100, 1),
                "Trend": m.trend.capitalize(),
                "Next Suggested Level": next_diff.capitalize(),
                "Recommended Books": book_text,
            }
        )
    if mastery_rows:
        st.dataframe(pd.DataFrame(mastery_rows), hide_index=True, width="stretch")
    else:
        st.caption("No topic mastery records yet.")

    st.subheader("Accuracy by difficulty level", anchor=False)
    diff_totals: dict[str, list[int]] = {d: [0, 0] for d in DIFFICULTIES}
    for row in dash.accuracy:
        lvl = str(row["difficulty"]).lower()
        if lvl in diff_totals:
            diff_totals[lvl][0] += int(row["correct"])
            diff_totals[lvl][1] += int(row["total"])
    diff_rows = []
    for lvl in DIFFICULTIES:
        c_cnt, t_cnt = diff_totals[lvl]
        diff_rows.append(
            {
                "Difficulty": lvl.capitalize(),
                "Questions Answered": t_cnt,
                "Correct": c_cnt,
                "Incorrect / Blank": max(0, t_cnt - c_cnt),
                "Accuracy (%)": round(100 * c_cnt / t_cnt, 1) if t_cnt else 0.0,
            }
        )
    st.dataframe(pd.DataFrame(diff_rows), hide_index=True, width="stretch")


# === Tab 2: Detailed Quiz Results =======================================================
with tabs[1]:
    if not quiz_sessions:
        st.info(
            "No quizzes recorded yet. Take a Multi-Topic Adaptive Quiz or Quick Skill Critic Quiz "
            "in **Quiz Arena** to see instant scores and question-by-question reviews here.",
            icon=":material/quiz:",
        )
    else:
        all_topics = sorted({t for qz in quiz_sessions for t in qz["topics"]})
        f_col1, f_col2 = st.columns([2, 2], gap="medium")
        with f_col1:
            topic_filter = st.selectbox(
                "Filter by topic",
                ["All topics", *all_topics],
                key="res_quiz_topic_filter",
            )
        with f_col2:
            mode_filter = st.selectbox(
                "Filter by quiz mode",
                ["All modes", "Multi-Topic Quiz", "Skill Critic Quiz"],
                key="res_quiz_mode_filter",
            )

        filtered_quizzes = [
            qz
            for qz in quiz_sessions
            if (topic_filter == "All topics" or topic_filter in qz["topics"])
            and (mode_filter == "All modes" or qz["kind"] == mode_filter)
        ]

        summary_rows = [
            {
                "Date & Time": _fmt_dt(qz["attempted_at"]),
                "Mode": qz["kind"],
                "Topics": ", ".join(qz["topics"]),
                "Levels": ", ".join(qz["difficulties"]),
                "Questions": qz["total"],
                "Correct": qz["correct"],
                "Wrong": qz["wrong"],
                "Blank": qz["blank"],
                "Score (%)": round(qz["score_pct"], 1),
            }
            for qz in filtered_quizzes
        ]
        st.dataframe(pd.DataFrame(summary_rows), hide_index=True, width="stretch")

        st.divider()
        st.subheader("Detailed question-by-question breakdown", anchor=False)
        for idx, qz in enumerate(filtered_quizzes, 1):
            label = (
                f"{qz['kind']} · {', '.join(qz['topics'])} · "
                f"{qz['correct']}/{qz['total']} ({qz['score_pct']:.0f}%) · {_fmt_dt(qz['attempted_at'])}"
            )
            with st.expander(label, expanded=(idx == 1)):
                m1, m2, m3, m4 = st.columns(4)
                m1.metric("Score", f"{qz['score_pct']:.1f}%")
                m2.metric("Correct", f"{qz['correct']} / {qz['total']}")
                m3.metric("Wrong", str(qz["wrong"]))
                m4.metric("Left blank", str(qz["blank"]))

                for p_idx, part in enumerate(qz["parts"], 1):
                    next_lvl = agents.suggest_difficulty(
                        float(part["score_pct"]), str(part["difficulty"])
                    )
                    st.markdown(
                        f"**Part {p_idx}: {formatter.md_escape(part['topic'])}** "
                        f"(`{part['difficulty']}`) — **{part['correct']}/{part['total']}** "
                        f"({float(part['score_pct']):.1f}%) · Next suggested level: **{next_lvl}**"
                    )
                    qs = part.get("questions", [])
                    if not qs:
                        st.caption("No individual question records stored for this attempt.")
                    else:
                        q_table = []
                        for qn, q in enumerate(qs, 1):
                            c_idx = int(q["correct_index"])
                            ch_idx = q["chosen_index"]
                            if ch_idx is None:
                                status = "⬜ Blank"
                            elif int(ch_idx) == c_idx:
                                status = "✅ Correct"
                            else:
                                status = "❌ Wrong"
                            q_table.append(
                                {
                                    "#": f"Q{qn}",
                                    "Question": q["text"],
                                    "Status": status,
                                    "Your Choice": _choice_label(ch_idx),
                                    "Correct Choice": _choice_label(c_idx),
                                }
                            )
                        st.dataframe(pd.DataFrame(q_table), hide_index=True, width="stretch")


# === Tab 3: Detailed Mock Interview Results =============================================
with tabs[2]:
    if not interview_sessions and not tel_voice:
        st.info(
            "No mock interviews recorded yet. Complete a Written or Hands-Free Voice interview "
            "in **Mock Interviews** to inspect turn-by-turn scores, transcripts, and rubric feedback here.",
            icon=":material/record_voice_over:",
        )
    else:
        if interview_sessions:
            im_filter = st.radio(
                "Interview format",
                ["All sessions", "Voice Mock Interview", "Written Mock Interview"],
                horizontal=True,
                key="res_interview_mode_filter",
            )
            filtered_sessions = [
                s
                for s in interview_sessions
                if im_filter == "All sessions" or s["mode"] == im_filter
            ]
            session_rows = [
                {
                    "Started": _fmt_dt(s["started_at"]),
                    "Mode": s["mode"],
                    "Track / Focus": s["interview_type"],
                    "Questions": s["turn_count"],
                    "Avg Score (/5)": s["avg_overall"],
                    "Rubric Equiv (/15)": s["avg_out_of_15"],
                    "Strongest": s["strongest"].title() if s["strongest"] else "—",
                    "Weakest": s["weakest"].title() if s["weakest"] else "—",
                }
                for s in filtered_sessions
            ]
            st.dataframe(pd.DataFrame(session_rows), hide_index=True, width="stretch")

            st.divider()
            st.subheader("Session transcripts & criterion-by-criterion evaluation", anchor=False)
            for s_idx, sess in enumerate(filtered_sessions, 1):
                header = (
                    f"{sess['mode']} · {sess['interview_type']} · "
                    f"Avg {sess['avg_overall']:.2f}/5 ({sess['turn_count']} questions) · "
                    f"{_fmt_dt(sess['started_at'])}"
                )
                with st.expander(header, expanded=(s_idx == 1)):
                    k1, k2, k3, k4 = st.columns(4)
                    k1.metric("Overall Average", f"{sess['avg_overall']:.2f} / 5")
                    k2.metric("Rubric Equivalent", f"{sess['avg_out_of_15']:.1f} / 15")
                    k3.metric(
                        "Strongest Area",
                        sess["strongest"].title() if sess["strongest"] else "—",
                    )
                    k4.metric(
                        "Weakest Area",
                        sess["weakest"].title() if sess["weakest"] else "—",
                    )

                    if sess["criterion_avgs"]:
                        st.markdown("**Criterion averages:**")
                        crit_rows = [
                            {
                                "Criterion": k.title(),
                                "Average (/5)": v,
                                "Status": "Needs Focus" if v < CRITERION_WEAK_BELOW else "On Track",
                            }
                            for k, v in sess["criterion_avgs"].items()
                        ]
                        st.dataframe(pd.DataFrame(crit_rows), hide_index=True, width="stretch")
                        weak_tips = {
                            k: INTERVIEW_TIPS[k]
                            for k, v in sess["criterion_avgs"].items()
                            if v < CRITERION_WEAK_BELOW and k in INTERVIEW_TIPS
                        }
                        if weak_tips:
                            st.markdown("**Targeted improvement plan:**")
                            st.markdown(formatter.tips_md(weak_tips))

                    st.markdown("**Turn-by-turn breakdown:**")
                    for t_idx, turn in enumerate(sess["turns"], 1):
                        with st.container(border=True):
                            st.markdown(
                                f"**Q{t_idx}.** {formatter.md_escape(turn['question'])}  \n"
                                f":gray[{_fmt_dt(turn['created_at'])} · Overall: **{float(turn['overall']):.1f}/5**]"
                            )
                            st.markdown(
                                f"**Your Answer:**  \n{formatter.md_escape(turn['answer'])}"
                            )
                            if turn["scores"]:
                                sc_parts = " · ".join(
                                    f"{k.title()}: **{v}/5**" for k, v in turn["scores"].items()
                                )
                                st.markdown(f"**Rubric Breakdown:** {sc_parts}")

        if tel_voice:
            st.divider()
            st.subheader("Voice Interview Rubric & Proctor Records", anchor=False)
            voice_rows = [
                {
                    "Timestamp": _fmt_dt(v.timestamp),
                    "Role": v.role,
                    "Rubric Score (/15)": v.rubric_score,
                    "Relevance (/5)": round(float(v.relevance_score), 1),
                    "Verbal Clarity (/5)": round(float(v.verbal_clarity_score), 1),
                    "Integrity": "Clean" if not v.proctor_flags else f"Flagged ({len(v.proctor_flags)})",
                    "Flags": ", ".join(v.proctor_flags) if v.proctor_flags else "None",
                }
                for v in tel_voice
            ]
            st.dataframe(pd.DataFrame(voice_rows), hide_index=True, width="stretch")
            for v_idx, v in enumerate(tel_voice[:10], 1):
                flag_tag = "Clean" if not v.proctor_flags else f"Flags: {', '.join(v.proctor_flags)}"
                with st.expander(
                    f"Voice Record #{v_idx} · {v.rubric_score}/15 · {flag_tag} · {_fmt_dt(v.timestamp)}"
                ):
                    st.markdown(f"**Transcript:**  \n{formatter.md_escape(v.audio_transcript)}")
                    st.markdown(f"**Evaluator Feedback:**  \n{formatter.md_escape(v.feedback)}")


# === Tab 4: Proctoring & Critic Log =====================================================
with tabs[3]:
    st.subheader("Proctoring & assessment integrity log", anchor=False)
    audit_rows = []
    for q in tel_quizzes:
        pct = round(100 * q.score / q.total_questions, 1) if q.total_questions else 0.0
        audit_rows.append(
            {
                "Timestamp": _fmt_dt(q.timestamp),
                "Assessment": "Quiz",
                "Domain / Role": f"{q.stream} / {q.domain}",
                "Score": f"{q.score}/{q.total_questions} ({pct}%)",
                "Proctor Status": "Clean" if not q.proctor_flags else "Flagged / Terminated",
                "Flags": ", ".join(q.proctor_flags) if q.proctor_flags else "None",
                "Notes": q.critique_notes or "—",
            }
        )
    for v in tel_voice:
        audit_rows.append(
            {
                "Timestamp": _fmt_dt(v.timestamp),
                "Assessment": "Voice Interview",
                "Domain / Role": v.role,
                "Score": f"{v.rubric_score}/15",
                "Proctor Status": "Clean" if not v.proctor_flags else "Flagged",
                "Flags": ", ".join(v.proctor_flags) if v.proctor_flags else "None",
                "Notes": v.feedback,
            }
        )
    if audit_rows:
        st.dataframe(pd.DataFrame(audit_rows), hide_index=True, width="stretch")
    else:
        st.caption(
            "No proctor violations or critic-logged telemetry entries yet. Flagged sessions and "
            "critic-verified runs appear here automatically."
        )

    st.divider()
    st.subheader("AI Agent & Critic telemetry", anchor=False)
    if dash.agent_stats:
        st.dataframe(formatter.agent_table(dash.agent_stats), hide_index=True, width="stretch")
    else:
        st.caption("No AI agent telemetry recorded yet.")
    if dash.rejections:
        st.markdown("**Recent critic rejections (rewritten before reaching you):**")
        st.dataframe(formatter.rejections_table(dash.rejections), hide_index=True, width="stretch")


# === Optional Tab 5: Benchmark Comparison (only if summary.json exists) =================
if eval_summary is not None:
    with tabs[4]:
        if eval_summary.get("mode") == "mock":
            st.warning(
                "These benchmark results come from MOCK_MODE: a smoke test, not real measurements.",
                icon=":material/science:",
            )
        st.caption(formatter.results_caption(eval_summary))
        card = services.evaluation_scorecard(eval_summary)
        c_left, c_right = st.columns(2, gap="large")
        with c_left:
            st.metric("PlacementIQ", formatter.score_text(card.overall("placementiq")))
        with c_right:
            st.metric("Baseline", formatter.score_text(card.overall("baseline")))
        st.dataframe(formatter.scorecard_table(card), hide_index=True, width="stretch")
