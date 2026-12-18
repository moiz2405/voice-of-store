"""Spec-faithful scorer for R5 (the pack does not ship the official one).

    python FULL_CODE/evaluate.py --submission submission/R5_predictions.csv \
                                 --truth data/feedback_labels_train.csv

Mirrors the brief's formulas exactly:

    classification = 0.5*macroF1(issue) + 0.25*weightedF1(severity) + 0.25*F1(actionable)
    lead_weeks_i   = naive_detect_week_i - your_detect_week_i   (clip [-2, 4], never -> -2)
    lead_score     = mean((lead_weeks_i + 2)/6) * min(1, 3/avg_flags_per_week)
    primary_score  = 0.6*classification + 0.4*lead_score

Self-scoring uses *our own* labels for evidence check (d), exactly as the brief says;
the organisers substitute the true labels when they score.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

import numpy as np
import pandas as pd
from sklearn.metrics import f1_score

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from FULL_CODE.utils.core import (
    ALL_TYPES,
    FLAG_COLUMNS,
    PRED_COLUMNS,
    SEVERITIES,
    evidence_status,
    load_pack,
)
from FULL_CODE import classify

MAX_LEAD = 4
MIN_LEAD = -2
FLOOD_CAP = 3.0


def validate(preds: pd.DataFrame, flags: pd.DataFrame, fb: pd.DataFrame) -> list[str]:
    """Check submission schema; returns a list of problem strings (empty = OK)."""
    problems = []
    preds_ok = set(PRED_COLUMNS).issubset(preds.columns)
    if list(preds.columns[:4]) != PRED_COLUMNS:
        problems.append(f"predictions header is {list(preds.columns)}, expected {PRED_COLUMNS}")
    if preds_ok:
        if preds["feedback_id"].duplicated().any():
            problems.append(f"{int(preds['feedback_id'].duplicated().sum())} duplicate feedback_id")
        missing = set(fb["feedback_id"]) - set(preds["feedback_id"])
        if missing:
            problems.append(f"{len(missing)} feedback rows have no prediction")
        bad_type = set(preds["issue_type_id"]) - set(ALL_TYPES)
        if bad_type:
            problems.append(f"invalid issue_type_id: {sorted(bad_type)[:5]}")
        bad_sev = set(preds["severity"]) - set(SEVERITIES)
        if bad_sev:
            problems.append(f"invalid severity: {sorted(bad_sev)}")
        if not set(preds["actionable"].unique()).issubset({0, 1}):
            problems.append("actionable must be 0/1")

    if list(flags.columns) != FLAG_COLUMNS:
        problems.append(f"flags header is {list(flags.columns)}, expected {FLAG_COLUMNS}")
    flags_ok = set(FLAG_COLUMNS).issubset(flags.columns)
    if len(flags) and flags_ok:
        dup = flags.duplicated(subset=["as_of_week_start", "store_id", "issue_type_id"]).sum()
        if dup:
            problems.append(f"{dup} duplicate (week, store, type) flags")
        conf = pd.to_numeric(flags["confidence"], errors="coerce")
        if conf.isna().any() or (conf < 0).any() or (conf > 1).any():
            problems.append("confidence must be a number in [0, 1]")
        not_monday = pd.to_datetime(flags["as_of_week_start"]).dt.dayofweek.ne(0).sum()
        if not_monday:
            problems.append(f"{not_monday} flags do not start on a Monday")
    return problems


def classification_block(preds: pd.DataFrame, truth: pd.DataFrame) -> dict:
    """Score the predictions against the truth labels using the brief's formulas."""
    j = truth.merge(preds, on="feedback_id", how="left", suffixes=("_true", ""))
    j = j[j["issue_type_id"].notna()]
    out = {
        "n_scored": int(len(j)),
        "issue_macro_f1": float(f1_score(j["issue_type_id_true"], j["issue_type_id"], average="macro")),
        "severity_weighted_f1": float(f1_score(j["severity_true"], j["severity"], average="weighted")),
        "actionable_f1": float(f1_score(j["actionable_true"], j["actionable"], average="binary")),
    }
    out["classification"] = (
        0.5 * out["issue_macro_f1"] + 0.25 * out["severity_weighted_f1"] + 0.25 * out["actionable_f1"]
    )
    hi = j[j["actionable"] == 1]
    hi_hi = j[(j["actionable"] == 1) & (j["severity"].isin(["high", "critical"]))]
    out["precision_statement"] = {
        "actionable_claims": int(len(hi)),
        "actionable_precision": float((hi["actionable_true"] == 1).mean()) if len(hi) else None,
        "actionable_high_critical_claims": int(len(hi_hi)),
        "actionable_high_critical_precision": float((hi_hi["actionable_true"] == 1).mean()) if len(hi_hi) else None,
    }
    return out


def evidence_block(flags: pd.DataFrame, fb: pd.DataFrame, labels: pd.Series, stores: pd.DataFrame,
                   scored_weeks: set) -> tuple[dict, list[dict]]:
    """Evaluate each flag with ``evidence_status`` (checks a-d).

    Self-scoring uses our own predictions for check (d), as the brief
    specifies; the organisers substitute the true labels.
    Returns the summary dict and the per-flag detail rows.
    """
    details = []
    for flag in flags.to_dict("records"):
        st = evidence_status(flag, fb, labels, stores)
        rec = {
            "as_of_week_start": str(flag["as_of_week_start"])[:10],
            "store_id": flag["store_id"],
            "issue_type_id": flag["issue_type_id"],
            "n_valid": st["n_valid"],
            "valid": st["valid"],
            "reasons": st["reasons"],
        }
        details.append(rec)
    scored = [d for d in details if pd.Timestamp(d["as_of_week_start"]) in scored_weeks]
    return {
        "n_flags": len(details),
        "n_valid": int(sum(d["valid"] for d in details)),
        "flag_precision": float(np.mean([d["valid"] for d in details])) if details else None,
        "n_flags_in_scored_half": len(scored),
        "n_valid_in_scored_half": int(sum(d["valid"] for d in scored)),
    }, details


def lead_block(details: list[dict], incidents: pd.DataFrame,
               scored_weeks: set) -> dict:
    """Score lead weeks against the incident key: for each incident, the
    earliest valid flag week at/after onset and its per-incident score."""
    valid = {(pd.Timestamp(d["as_of_week_start"]), d["store_id"], d["issue_type_id"])
             for d in details if d["valid"]}
    n_scored_weeks = max(len(scored_weeks), 1)
    flags_in_half = sum(1 for d in details if pd.Timestamp(d["as_of_week_start"]) in scored_weeks)
    avg_flags = flags_in_half / n_scored_weeks
    flood = 1.0 if avg_flags <= FLOOD_CAP else FLOOD_CAP / avg_flags

    rows = []
    for inc in incidents.itertuples():
        stores = [s for s in str(inc.store_ids).split(";") if s]
        reaches = {}
        for s, w in zip(stores, str(inc.store_first_week_starts).split(";")):
            reaches[s] = pd.Timestamp(w)
        onset = pd.Timestamp(inc.onset_week_start)
        naive = pd.Timestamp(inc.naive_detect_week_start)
        hits = sorted(
            w for (w, s, t) in valid
            if t == inc.issue_type_id and s in reaches and w >= max(onset, reaches[s])
        )
        detect = hits[0] if hits else None
        lead = (naive - detect).days / 7 if detect is not None else MIN_LEAD
        lead = float(np.clip(lead, MIN_LEAD, MAX_LEAD))
        rows.append({
            "incident_id": inc.incident_id,
            "issue_type_id": inc.issue_type_id,
            "onset_week_start": str(onset.date()),
            "naive_detect_week_start": str(naive.date()),
            "our_detect_week_start": str(detect.date()) if detect is not None else None,
            "lead_weeks": lead,
            "incident_score": (lead + 2) / 6,
        })
    mean_score = float(np.mean([r["incident_score"] for r in rows])) if rows else 0.0
    return {
        "incidents": rows,
        "avg_flags_per_week": avg_flags,
        "flood_factor": flood,
        "lead_score": mean_score * flood,
    }


def main() -> None:
    """CLI: ``evaluate.py --submission submission/R5_predictions.csv --truth data/feedback_labels_train.csv``."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--submission", default="submission/R5_predictions.csv")
    ap.add_argument("--truth", default="data/feedback_labels_train.csv")
    ap.add_argument("--flags", default=None)
    ap.add_argument("--feedback", default=None)
    ap.add_argument("--incidents", default=None,
                    help="incident key; defaults to emerging_incidents_train.csv beside the feedback")
    ap.add_argument("--out", default="score.json")
    args = ap.parse_args()

    flags_path = args.flags or os.path.join(os.path.dirname(args.submission), "R5_emerging_flags.csv")
    feedback_path = args.feedback or os.path.join(os.path.dirname(os.path.abspath(args.truth)), "feedback.csv")
    pack = load_pack(feedback_path)
    preds = pd.read_csv(args.submission)
    flags_raw = pd.read_csv(flags_path, dtype={"as_of_week_start": str, "store_id": str})
    truth = pd.read_csv(args.truth)

    problems = validate(preds, flags_raw, pack["feedback"])
    report: dict = {"schema_problems": problems}
    preds_ok = set(PRED_COLUMNS).issubset(preds.columns)
    flags_ok = len(flags_raw) == 0 or set(FLAG_COLUMNS).issubset(flags_raw.columns)
    flags = (
        flags_raw[FLAG_COLUMNS].copy()
        if len(flags_raw) and set(FLAG_COLUMNS).issubset(flags_raw.columns)
        else pd.DataFrame(columns=FLAG_COLUMNS)
    )

    if preds_ok:
        report["classification_block"] = classification_block(preds, truth)
    else:
        missing_cols = [c for c in PRED_COLUMNS if c not in preds.columns]
        report["classification_block"] = {"error": f"predictions missing required columns: {missing_cols}"}

    # The public labels are also the training data, so the block above is not a held-out
    # estimate. Surface the honest number from the artifact's temporal holdout.
    try:
        artifact = classify.load()
        report["model"] = {
            "n_train": artifact.get("n_train"),
            "holdout_metrics": artifact.get("holdout_metrics"),
            "note": "holdout is weeks 1-10 -> 11-13 inside the public labels; "
                    "the classification block above is in-sample and will look better",
        }
    except FileNotFoundError:
        report["model"] = {"note": "no model artifact found"}

    # scored half = the weeks the truth labels cover
    labelled_ids = set(truth["feedback_id"])
    weeks_of_truth = set(
        pack["feedback"].loc[pack["feedback"]["feedback_id"].isin(labelled_ids), "created_at"]
        .dt.to_period("W-SUN").dt.start_time
    )
    if preds_ok and flags_ok:
        ev, details = evidence_block(flags, pack["feedback"], pd.Series(
            preds["issue_type_id"].to_numpy(), index=preds["feedback_id"].to_numpy()), pack["stores"], weeks_of_truth)
        report["evidence"] = ev
        report["flag_details"] = details

        inc_path = args.incidents or os.path.join(pack["dir"], "emerging_incidents_train.csv")
        if os.path.exists(inc_path):
            incidents = pd.read_csv(inc_path)
            report["lead_block"] = lead_block(details, incidents, weeks_of_truth)
        else:
            report["lead_block"] = {"note": "no incident key available; lead score cannot be computed"}
    else:
        reason = []
        if not preds_ok:
            reason.append("predictions missing required columns")
        if not flags_ok:
            reason.append("flags missing required columns")
        report["evidence"] = {"error": "; ".join(reason)}
        report["flag_details"] = []
        report["lead_block"] = {"error": "; ".join(reason)}

    cls = report["classification_block"].get("classification")
    lead = report["lead_block"].get("lead_score")
    report["primary_score"] = (
        float(0.6 * cls + 0.4 * (lead if lead is not None else 0.0)) if cls is not None else None
    )
    report["notes"] = [
        "evidence check (d) uses our own predictions, as the brief specifies for self-scoring",
        "lead uses the incident key shipped with the pack; hidden-half lead is unknowable locally",
    ]

    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2, default=str)

    if cls is not None:
        print(f"classification      {cls:.4f}")
        print(f"lead_score          {(lead if lead is not None else 0.0):.4f}")
        print(f"PRIMARY SCORE       {report['primary_score']:.4f}")
    else:
        print("classification      n/a (schema problems)")
        print("PRIMARY SCORE       n/a")
    for p in problems:
        print("  SCHEMA:", p)
    print(f"report -> {args.out}")
    if problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
