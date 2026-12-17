"""FastAPI read-only layer over the R5 artefacts.

    uvicorn FULL_CODE.app.api.main:app --reload --port 8000

Everything it serves is a file produced by ``pipeline.py`` / ``brief.py`` / ``evaluate.py``.
It never retrains, never calls the network, and never writes.
"""
from __future__ import annotations

import json
import os
from typing import Any

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REPO = os.path.dirname(ROOT)
BRIEFS = os.path.join(ROOT, "artifacts", "briefs.json")
SCORE = os.path.join(REPO, "score.json")
FEEDBACK = os.path.join(REPO, "data", "feedback.csv")
FLAGS = os.path.join(REPO, "submission", "R5_emerging_flags.csv")
PREDICTIONS = os.path.join(REPO, "submission", "R5_predictions.csv")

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


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "artefacts": {
            "briefs": os.path.exists(BRIEFS),
            "score": os.path.exists(SCORE),
            "feedback": os.path.exists(FEEDBACK),
            "flags": os.path.exists(FLAGS),
            "predictions": os.path.exists(PREDICTIONS),
        },
    }


@app.get("/api/meta")
def meta() -> dict[str, Any]:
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
    return briefs().get("regions", [])


@app.get("/api/brief/{region}/latest")
def latest_brief(region: str) -> dict[str, Any]:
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
    payload = briefs()
    rows = [dict(r) for r in payload.get("flags", [])]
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


@app.get("/api/feedback/{feedback_id}")
def feedback_row(feedback_id: str) -> dict[str, Any]:
    fb = feedback()
    if feedback_id not in fb.index:
        raise HTTPException(status_code=404, detail=f"unknown feedback_id {feedback_id}")
    row = fb.loc[feedback_id]
    if isinstance(row, pd.DataFrame):
        row = row.iloc[0]
    out = {
        "feedback_id": row["feedback_id"],
        "channel": row["channel"],
        "created_at": row["created_at"].isoformat(),
        "store_id": None if pd.isna(row["store_id"]) else row["store_id"],
        "rating": None if pd.isna(row["rating"]) else int(row["rating"]),
        "text": row["text"],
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

