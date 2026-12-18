"""FastAPI read-only layer over the R5 artefacts.

    uvicorn FULL_CODE.app.api.main:app --reload --port 8000

Everything it serves is a file produced by ``pipeline.py`` / ``brief.py`` / ``evaluate.py``.
It never retrains, never calls the network, and never writes.
"""
from __future__ import annotations

import json
import os
import sys
from typing import Any

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REPO = os.path.dirname(ROOT)
if REPO not in sys.path:
    sys.path.insert(0, REPO)
from FULL_CODE.utils.core import (
    HR_ONLY_TYPES,
    SEVERITIES,
    attribute_stores,
    attach_weeks,
    load_pack,
    redact_shift_details,
)
BRIEFS = os.path.join(ROOT, "artifacts", "briefs.json")
SCORE = os.path.join(REPO, "score.json")
FEEDBACK = os.path.join(REPO, "data", "feedback.csv")
FLAGS = os.path.join(REPO, "submission", "R5_emerging_flags.csv")
PREDICTIONS = os.path.join(REPO, "submission", "R5_predictions.csv")
STORES = os.path.join(REPO, "data", "store_master.csv")

app = FastAPI(
    title="Voice-of-Store API",
    description="Weekly regional briefs, routing and emerging-issue flags for Saffron Retail.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:8000"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


_briefs_cache: dict[str, Any] = {"mtime": None, "data": None}
_feedback_cache: dict[str, Any] = {"mtime": None, "data": None}
_predictions_cache: dict[str, Any] = {"mtime": None, "data": None}
_feedback_list_cache: dict[str, Any] = {"key": None, "data": None}
_stores_cache: dict[str, Any] = {"mtime": None, "data": None}


def briefs() -> dict[str, Any]:
    """Loaded lazily and reloaded whenever the artefact changes on disk."""
    if not os.path.exists(BRIEFS):
        raise HTTPException(
            status_code=503,
            detail="briefs.json is missing. Run: python FULL_CODE/brief.py --feedback data/feedback.csv",
        )
    mtime = os.path.getmtime(BRIEFS)
    if _briefs_cache["mtime"] != mtime:
        try:
            with open(BRIEFS, encoding="utf-8") as fh:
                data = json.load(fh)
        except (json.JSONDecodeError, OSError) as exc:
            raise HTTPException(status_code=503, detail=f"briefs.json could not be read: {exc}") from exc
        _briefs_cache["data"] = data
        _briefs_cache["mtime"] = mtime
    return _briefs_cache["data"]


def feedback() -> pd.DataFrame:
    """The feedback.csv frame, or raises 503 when the file is missing."""
    if not os.path.exists(FEEDBACK):
        raise HTTPException(status_code=503, detail=f"feedback.csv not found at {FEEDBACK}")
    mtime = os.path.getmtime(FEEDBACK)
    if _feedback_cache["mtime"] != mtime:
        try:
            fb = pd.read_csv(FEEDBACK, parse_dates=["created_at"]).set_index("feedback_id", drop=False)
        except (OSError, ValueError, KeyError) as exc:
            raise HTTPException(status_code=503, detail=f"feedback.csv could not be read: {exc}") from exc
        _feedback_cache["data"] = fb
        _feedback_cache["mtime"] = mtime
    return _feedback_cache["data"]


def predictions() -> pd.DataFrame | None:
    """The submission predictions, or None when the file is missing."""
    if not os.path.exists(PREDICTIONS):
        return None
    mtime = os.path.getmtime(PREDICTIONS)
    if _predictions_cache["mtime"] != mtime:
        try:
            preds = pd.read_csv(PREDICTIONS).set_index("feedback_id", drop=False)
        except (OSError, ValueError, KeyError) as exc:
            raise HTTPException(status_code=503, detail=f"R5_predictions.csv could not be read: {exc}") from exc
        _predictions_cache["data"] = preds
        _predictions_cache["mtime"] = mtime
    return _predictions_cache["data"]


def _mtime(path: str) -> float | None:
    """mtime of ``path``, or None if it does not exist."""
    try:
        return os.path.getmtime(path)
    except OSError:
        return None


def store_master() -> pd.DataFrame:
    """The store directory, reloaded whenever ``store_master.csv`` changes."""
    if not os.path.exists(STORES):
        raise HTTPException(
            status_code=503,
            detail="store_master.csv is missing. Restore data/store_master.csv from the pack.",
        )
    mtime = os.path.getmtime(STORES)
    if _stores_cache["mtime"] != mtime:
        try:
            data = pd.read_csv(STORES)
        except (OSError, ValueError) as exc:
            raise HTTPException(
                status_code=503, detail=f"store_master.csv could not be read: {exc}"
            ) from exc
        _stores_cache["data"] = data
        _stores_cache["mtime"] = mtime
    return _stores_cache["data"]


def _store_payload(row: pd.Series) -> dict[str, Any]:
    """Directory fields for one store row, with numeric fields nulled when missing."""
    def number(value: Any) -> int | None:
        return int(value) if pd.notna(value) else None

    opened = row.get("opened_date")
    return {
        "store_id": str(row["store_id"]),
        "store_name": str(row["store_name"]),
        "city": str(row["city"]),
        "state": str(row["state"]),
        "region": str(row["region"]),
        "format": str(row["format"]),
        "size_sqft": number(row.get("size_sqft")),
        "avg_weekly_footfall": number(row.get("avg_weekly_footfall")),
        "opened_date": str(opened) if pd.notna(opened) else None,
    }


def _week_label(start: pd.Timestamp, end: pd.Timestamp) -> str:
    """Human week label, e.g. "13–19 Jul 2026"."""
    a, b = start.date(), end.date()
    if a.month == b.month:
        return f"{a.day}\u2013{b.day} {b:%b %Y}"
    return f"{a.day} {a:%b}\u2013{b.day} {b:%b %Y}"


def feedback_attributed() -> pd.DataFrame:
    """Every feedback row with its calendar week, store attribution and prediction.

    Uses the same ``attach_weeks`` + ``attribute_stores`` helpers as the pipeline,
    so ``store_src`` splits rows exactly like the briefs do:
    ``store_id`` rows had a store id in the CSV; ``locality2city`` rows were
    located from the feedback text instead.
    """
    data_dir = os.path.dirname(FEEDBACK)
    watched = [
        FEEDBACK,
        PREDICTIONS,
        os.path.join(data_dir, "store_master.csv"),
        os.path.join(data_dir, "week_calendar.csv"),
        os.path.join(data_dir, "issue_taxonomy.csv"),
    ]
    key = tuple(_mtime(p) for p in watched)
    if _feedback_list_cache["key"] != key or _feedback_list_cache["data"] is None:
        try:
            pack = load_pack(FEEDBACK)
            fb = attach_weeks(pack["feedback"], pack["weeks"])
            fb = attribute_stores(fb, pack["stores"])
        except (OSError, ValueError, KeyError) as exc:
            raise HTTPException(status_code=503, detail=f"feedback.csv could not be read: {exc}") from exc
        fb["store_name"] = fb["store_att"].map(
            dict(zip(pack["stores"]["store_id"], pack["stores"]["store_name"]))
        )
        preds = predictions()
        if preds is not None:
            fb = fb.merge(
                preds[["feedback_id", "issue_type_id", "severity", "actionable"]].reset_index(drop=True),
                on="feedback_id",
                how="left",
            )
        else:
            fb["issue_type_id"] = None
            fb["severity"] = None
            fb["actionable"] = None
        fb["week_day"] = fb["week_start"].dt.date.astype(str)
        _feedback_list_cache["data"] = fb
        _feedback_list_cache["key"] = key
    return _feedback_list_cache["data"]


def _artefact_present(path: str) -> bool:
    """True if ``path`` exists and is non-empty."""
    try:
        return os.path.isfile(path) and os.path.getsize(path) > 0
    except OSError:
        return False


@app.get("/api/health")
def health() -> dict[str, Any]:
    """Artefact presence; 503 with a ``missing`` list when any is absent."""
    artefacts = {
        "briefs": _artefact_present(BRIEFS),
        "score": _artefact_present(SCORE),
        "feedback": _artefact_present(FEEDBACK),
        "flags": _artefact_present(FLAGS),
        "predictions": _artefact_present(PREDICTIONS),
    }
    ok = all(artefacts.values())
    body: dict[str, Any] = {"ok": ok, "artefacts": artefacts}
    if not ok:
        body["missing"] = [name for name, present in artefacts.items() if not present]
        return JSONResponse(status_code=503, content=body)
    return body


@app.get("/api/meta")
def meta() -> dict[str, Any]:
    """Meta information from briefs.json: counts, weeks, regions, taxonomy,
    escalation rule, limitations, precision statement."""
    payload = briefs()
    return {
        "generated_at": payload.get("generated_at"),
        "counts": payload.get("counts"),
        "weeks": payload.get("weeks"),
        "regions": payload.get("regions"),
        "taxonomy": payload.get("taxonomy"),
        "escalation_rule": payload.get("escalation_rule"),
        "limitations": payload.get("limitations"),
        "precision_statement": payload.get("precision_statement"),
        "n_flags": len(payload.get("flags", [])),
    }


@app.get("/api/regions")
def regions() -> list[str]:
    """Region names from the briefs payload."""
    return briefs().get("regions", [])


@app.get("/api/stores")
def stores() -> dict[str, Any]:
    """The full store directory, used by the store search page."""
    directory = store_master().sort_values(["region", "store_name"], kind="mergesort")
    rows = [_store_payload(row) for _, row in directory.iterrows()]
    return {"count": len(rows), "stores": rows}


@app.get("/api/stores/{store_id}")
def store_detail(store_id: str) -> dict[str, Any]:
    """One store's directory details plus its computed weekly feedback history."""
    directory = store_master()
    matches = directory[directory["store_id"].astype(str) == store_id]
    if matches.empty:
        raise HTTPException(status_code=404, detail=f"unknown store_id {store_id!r}")
    info = _store_payload(matches.iloc[0])

    payload = briefs()
    taxonomy = payload.get("taxonomy", {})
    week_meta = {w.get("week_start"): w for w in payload.get("weeks", [])}
    store_flags: dict[str, list[dict[str, Any]]] = {}
    for flag in payload.get("flags", []):
        if flag.get("store_id") == store_id:
            store_flags.setdefault(flag.get("as_of_week_start"), []).append(flag)

    fb = feedback_attributed()
    rows = fb[(fb["store_att"] == store_id) & fb["issue_type_id"].notna()]

    weeks: dict[str, dict[str, Any]] = {}
    for week_day, group in rows.groupby("week_day", sort=True):
        meta = week_meta.get(week_day, {})
        start = pd.Timestamp(week_day)
        end = (
            pd.Timestamp(meta["week_end"])
            if meta.get("week_end")
            else start + pd.Timedelta(days=6)
        )

        mix = group["severity"].value_counts().to_dict()
        severity_mix = {sev: int(mix.get(sev, 0)) for sev in SEVERITIES}

        issues: list[dict[str, Any]] = []
        for issue_id, cell in group.groupby("issue_type_id", sort=False):
            issue_info = taxonomy.get(str(issue_id), {})
            severities = cell["severity"].dropna()
            worst = max(severities, key=lambda s: SEVERITIES.index(s)) if len(severities) else "low"
            issues.append(
                {
                    "issue_type_id": str(issue_id),
                    "issue_type": issue_info.get("issue_type", str(issue_id)),
                    "owner_function": issue_info.get("owner_function", ""),
                    "count": int(len(cell)),
                    "actionable_count": int((cell["actionable"] == 1).sum()),
                    "severity": str(worst),
                }
            )
        issues.sort(key=lambda item: (-item["count"], item["issue_type_id"]))
        issues = issues[:8]

        quotes: list[dict[str, Any]] = []
        seen_texts: set[str] = set()
        for row in group.sort_values("created_at", ascending=False, kind="mergesort").itertuples():
            text_key = str(row.text_norm)[:60]
            if text_key in seen_texts:
                continue
            seen_texts.add(text_key)
            redacted = str(row.channel) == "staff_shift_note"
            text = redact_shift_details(row.text) if redacted else str(row.text)
            quote_info = taxonomy.get(str(row.issue_type_id), {})
            quotes.append(
                {
                    "feedback_id": row.feedback_id,
                    "channel": str(row.channel),
                    "created_at": row.created_at.isoformat() if pd.notna(row.created_at) else None,
                    "rating": None if pd.isna(row.rating) else int(row.rating),
                    "severity": str(row.severity) if pd.notna(row.severity) else "low",
                    "actionable": int(row.actionable) if pd.notna(row.actionable) else 0,
                    "located_by": "store_id" if row.store_src == "store_id" else "text",
                    "issue_type_id": str(row.issue_type_id),
                    "issue_type": quote_info.get("issue_type", str(row.issue_type_id)),
                    "text": text,
                    "text_redacted": redacted,
                }
            )
            if len(quotes) >= 4:
                break

        emerging: list[dict[str, Any]] = []
        for flag in store_flags.get(week_day, []):
            entry = dict(flag)
            evidence = entry.get("evidence_feedback_ids")
            if isinstance(evidence, str):
                entry["evidence_feedback_ids"] = evidence.split(";") if evidence else []
            flag_info = taxonomy.get(str(entry.get("issue_type_id")), {})
            entry["issue_type"] = flag_info.get("issue_type", entry.get("issue_type_id", ""))
            entry["owner_function"] = flag_info.get("owner_function", "")
            emerging.append(entry)

        weeks[week_day] = {
            "week_index": int(meta.get("week_index", 0)),
            "week_start": week_day,
            "week_end": end.date().isoformat(),
            "week_label": _week_label(start, end),
            "volume": int(len(group)),
            "actionable_count": int((group["actionable"] == 1).sum()),
            "severity_mix": severity_mix,
            "issues": issues,
            "emerging": emerging,
            "quotes": quotes,
        }

    total_volume = int(len(rows))
    total_actionable = int((rows["actionable"] == 1).sum())
    weeks_active = len(weeks)
    return {
        **info,
        "totals": {
            "volume": total_volume,
            "actionable_count": total_actionable,
            "weeks_active": weeks_active,
            "flags": sum(len(items) for items in store_flags.values()),
            "avg_weekly_volume": round(total_volume / weeks_active, 1) if weeks_active else 0.0,
        },
        "weeks": weeks,
    }


@app.get("/api/brief/{region}/latest")
def latest_brief(region: str) -> dict[str, Any]:
    """The latest week brief for ``region``."""
    payload = briefs()
    weeks = payload["briefs"].get(region) or {}
    if not weeks:
        raise HTTPException(status_code=404, detail=f"no briefs for region {region!r}")
    week = max(weeks)
    return {"region": region, "week": week, **weeks[week]}


@app.get("/api/briefs/{region}")
def region_briefs(region: str) -> dict[str, Any]:
    """Every week for one region in a single payload — used to preload the weekly pager."""
    payload = briefs()
    weeks = payload["briefs"].get(region)
    if not weeks:
        raise HTTPException(status_code=404, detail=f"no briefs for region {region!r}")
    return {
        "region": region,
        "weeks": {key: {**body, "region": region, "week": key} for key, body in weeks.items()},
    }


@app.get("/api/brief/{region}")
def brief(region: str, week: str | None = Query(default=None, description="week_start, e.g. 2026-07-13")):
    """One week of the region's brief; ``week`` defaults to the latest."""
    payload = briefs()
    weeks = payload["briefs"].get(region)
    if not weeks:
        raise HTTPException(status_code=404, detail=f"no briefs for region {region!r}")
    week = week or max(weeks)
    if week not in weeks:
        raise HTTPException(status_code=404, detail=f"no brief for region {region!r} in week {week}")
    return {"region": region, "week": week, **weeks[week]}


@app.get("/api/flags")
def flags(week: str | None = Query(default=None), region: str | None = Query(default=None)) -> dict[str, Any]:
    """Flag rows, optionally filtered by week and/or region."""
    payload = briefs()
    known_regions = payload.get("regions", [])
    known_weeks = {w.get("week_start") for w in payload.get("weeks", [])}
    if region is not None and region not in known_regions:
        raise HTTPException(
            status_code=404,
            detail=f"unknown region {region!r}; expected one of {known_regions}",
        )
    if week is not None and week not in known_weeks:
        raise HTTPException(
            status_code=404,
            detail=f"unknown week {week!r}; expected a week_start from /api/meta",
        )
    rows = [dict(r) for r in payload.get("flags", []) if r.get("issue_type_id") not in HR_ONLY_TYPES]
    tax = payload.get("taxonomy", {})
    if week:
        rows = [r for r in rows if r["as_of_week_start"] == week]
    if region:
        # flags carry their region/store metadata; fall back to the briefs for older artefacts
        region_stores = {
            issue["store_id"]
            for wk in payload["briefs"].get(region, {}).values()
            for issue in wk.get("emerging", [])
        }
        rows = [
            r
            for r in rows
            if r.get("region") == region or (r.get("region") is None and r["store_id"] in region_stores)
        ]
    for r in rows:
        info = tax.get(r["issue_type_id"], {})
        r["issue_type"] = info.get("issue_type", r["issue_type_id"])
        r["owner_function"] = info.get("owner_function", "")
        r["evidence_feedback_ids"] = (
            r["evidence_feedback_ids"].split(";")
            if isinstance(r.get("evidence_feedback_ids"), str)
            else r.get("evidence_feedback_ids", [])
        )
    return {"count": len(rows), "flags": rows}


@app.get("/api/feedback")
def feedback_list(
    region: str | None = Query(default=None),
    week: str | None = Query(default=None),
    located_by: str | None = Query(
        default=None,
        description="'store_id' = store id present in the CSV, 'text' = store located from the feedback text",
    ),
) -> dict[str, Any]:
    """List feedback for a region and week, split by how the store was located."""
    payload = briefs()
    known_regions = payload.get("regions", [])
    known_weeks = {w.get("week_start") for w in payload.get("weeks", [])}
    if region is not None and region not in known_regions:
        raise HTTPException(
            status_code=404,
            detail=f"unknown region {region!r}; expected one of {known_regions}",
        )
    if week is not None and week not in known_weeks:
        raise HTTPException(
            status_code=404,
            detail=f"unknown week {week!r}; expected a week_start from /api/meta",
        )
    if located_by is not None and located_by not in {"store_id", "text"}:
        raise HTTPException(status_code=422, detail="located_by must be 'store_id' or 'text'")

    fb = feedback_attributed()
    sub = fb[fb["region"].notna()]
    if region:
        sub = sub[sub["region"] == region]
    if week:
        sub = sub[sub["week_day"] == week]
    if located_by == "store_id":
        sub = sub[sub["store_src"] == "store_id"]
    elif located_by == "text":
        sub = sub[sub["store_src"] == "locality2city"]
    else:
        sub = sub[sub["store_src"].isin(["store_id", "locality2city"])]
    sub = sub[sub["issue_type_id"].notna()].sort_values("created_at", ascending=False, kind="mergesort")

    tax = payload.get("taxonomy", {})
    rows: list[dict[str, Any]] = []
    for row in sub.itertuples(index=False):
        channel = str(row.channel)
        redacted = channel == "staff_shift_note"
        text = redact_shift_details(row.text) if redacted else str(row.text)
        issue_id = str(row.issue_type_id)
        info = tax.get(issue_id, {})
        rows.append(
            {
                "feedback_id": row.feedback_id,
                "channel": channel,
                "created_at": row.created_at.isoformat() if pd.notna(row.created_at) else None,
                "store_id": None if pd.isna(row.store_id) else str(row.store_id),
                "store_name": str(row.store_name) if pd.notna(row.store_name) else "",
                "located_by": "store_id" if row.store_src == "store_id" else "text",
                "region": row.region,
                "week_start": row.week_day,
                "rating": None if pd.isna(row.rating) else int(row.rating),
                "text": text,
                "text_redacted": redacted,
                "issue_type_id": issue_id,
                "issue_type": info.get("issue_type", issue_id),
                "owner_function": info.get("owner_function", ""),
                "severity": str(row.severity) if pd.notna(row.severity) else "low",
                "actionable": int(row.actionable) if pd.notna(row.actionable) else 0,
            }
        )
    return {"count": len(rows), "rows": rows}


@app.get("/api/feedback/{feedback_id}")
def feedback_row(feedback_id: str) -> dict[str, Any]:
    """One source record by feedback_id; staff-note text is redacted."""
    fb = feedback()
    if feedback_id not in fb.index:
        raise HTTPException(status_code=404, detail=f"unknown feedback_id {feedback_id}")
    row = fb.loc[feedback_id]
    if isinstance(row, pd.DataFrame):
        row = row.iloc[0]
    channel = str(row["channel"])
    redacted = channel == "staff_shift_note"
    text = redact_shift_details(row["text"]) if redacted else row["text"]
    out = {
        "feedback_id": row["feedback_id"],
        "channel": channel,
        "created_at": row["created_at"].isoformat(),
        "store_id": None if pd.isna(row["store_id"]) else row["store_id"],
        "rating": None if pd.isna(row["rating"]) else int(row["rating"]),
        "text": text,
        "text_redacted": redacted,
    }
    preds = predictions()
    if preds is not None and feedback_id in preds.index:
        pred = preds.loc[feedback_id]
        if isinstance(pred, pd.DataFrame):
            pred = pred.iloc[0]
        tax = briefs().get("taxonomy", {})
        issue_id = str(pred["issue_type_id"])
        info = tax.get(issue_id, {})
        out.update(
            {
                "issue_type_id": issue_id,
                "issue_type": info.get("issue_type", issue_id),
                "owner_function": info.get("owner_function", ""),
                "severity": str(pred["severity"]),
                "actionable": int(pred["actionable"]),
            }
        )
    return out


@app.get("/api/summary")
def summary() -> dict[str, Any]:
    """The score.json report: primary score, classification, model,
    lead, evidence, schema problems and notes."""
    if not os.path.exists(SCORE):
        raise HTTPException(status_code=503, detail="score.json missing. Run: python FULL_CODE/evaluate.py")
    try:
        with open(SCORE, encoding="utf-8") as fh:
            report = json.load(fh)
    except (json.JSONDecodeError, OSError) as exc:
        raise HTTPException(status_code=503, detail=f"score.json could not be read: {exc}") from exc
    return {
        "primary_score": report.get("primary_score"),
        "classification": report.get("classification_block"),
        "model": report.get("model"),
        "lead": report.get("lead_block"),
        "evidence": report.get("evidence"),
        "schema_problems": report.get("schema_problems", []),
        "notes": report.get("notes", []),
    }

