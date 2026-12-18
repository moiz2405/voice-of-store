"""Weekly one-page brief per region + routing, emitted as one JSON artefact.

    python FULL_CODE/brief.py --feedback data/feedback.csv --out FULL_CODE/artifacts/briefs.json

The JSON is what the FastAPI layer serves and what the Next.js dashboard renders; the
same numbers drive the printable one-pagers. Everything here is retrospective (briefs
describe a finished week) — causality only binds ``detect.py``.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from FULL_CODE import classify
from FULL_CODE.utils.core import (
    FLAG_COLUMNS,
    HR_ONLY_TYPES,
    PRED_COLUMNS,
    SEVERITIES,
    attribute_stores,
    attach_weeks,
    load_pack,
    redact_shift_details,
)

TOP_ISSUES = 5
QUOTES = 4
SEV_WEIGHT = {"low": 1.0, "medium": 2.0, "high": 3.0, "critical": 4.0}

ESCALATION_RULE = (
    "critical -> region head + owning function head immediately (same day); "
    "high -> owning function owner within 48 hours; "
    "medium -> weekly function review; "
    "low -> store manager queue; "
    "NI01-NI03 (praise, general comment, spam) are never routed."
)

LIMITATIONS = [
    "18.5% of feedback rows name no store and no locality, so they can never become flag evidence.",
    "A flag needs at least two records from the same store, week and issue type; a fast-decaying incident can be missed.",
    "Feedback is unverified: one angry review is not proof of a systemic problem.",
    "All data is synthetic; nothing here is a judgement about a named person.",
]


def _quotes(df: pd.DataFrame, store_meta: pd.DataFrame, k: int = QUOTES) -> list[dict]:
    """Up to ``k`` evidence quotes from ``df``, best-confidence first.

    Duplicates (same first 60 chars of text_norm) are skipped. Staff-note
    quotes are redacted via ``redact_shift_details``.
    """
    picked = []
    seen = set()
    for row in df.sort_values("confidence", ascending=False, kind="mergesort").itertuples():
        key = row.text_norm[:60]
        if key in seen:
            continue
        seen.add(key)
        raw = " ".join(str(row.text).split())
        text = redact_shift_details(raw) if row.channel == "staff_shift_note" else raw
        picked.append(
            {
                "feedback_id": row.feedback_id,
                "channel": row.channel,
                "store_id": row.store_att,
                "store_name": store_meta.store_name.get(row.store_att, ""),
                "issue_type_id": row.issue_type_id,
                "severity": row.severity,
                "actionable": int(row.actionable) if pd.notna(row.actionable) else 0,
                "text": text[:220] + ("..." if len(text) > 220 else ""),
            }
        )
        if len(picked) >= k:
            break
    return picked


def _flag_rows(flags: pd.DataFrame, metrics: dict[tuple[str, str, str], dict]) -> list[dict]:
    """Flag CSV rows as JSON with store/region and causal context metrics attached."""
    if not len(flags):
        return []
    flags = flags[~flags["issue_type_id"].isin(HR_ONLY_TYPES)]
    if not len(flags):
        return []
    rows = flags.assign(
        as_of_week_start=flags["as_of_week_start"].dt.date.astype(str)
    ).to_dict("records")
    for row in rows:
        key = (str(row["as_of_week_start"]), str(row["store_id"]), str(row["issue_type_id"]))
        row.update(metrics.get(key, {}))
    return rows


def build(feedback_path: str, out_path: str, predictions_path: str | None = None,
          flags_path: str | None = None, score_path: str = "score.json") -> dict:
    """Build the regional weekly briefs JSON payload.

    Reads predictions and flags from ``submission/`` if present (otherwise
    computes predictions on the fly), merges them with attributed feedback,
    and writes the payload to ``out_path``.
    """
    pack = load_pack(feedback_path)
    fb = attribute_stores(attach_weeks(pack["feedback"], pack["weeks"]), pack["stores"])

    predictions_path = predictions_path or os.path.join("submission", "R5_predictions.csv")
    if os.path.exists(predictions_path):
        preds = pd.read_csv(predictions_path)
    else:  # convenient for a single-file demo run
        preds = classify.predict(pack)[PRED_COLUMNS]
    fb = fb.merge(preds, on="feedback_id", how="left", suffixes=("", "_pred"))
    fb["confidence"] = fb.get("confidence", 1.0)
    fb = fb[fb["region"].notna()]

    flags_path = flags_path or os.path.join("submission", "R5_emerging_flags.csv")
    flags = pd.read_csv(flags_path) if os.path.exists(flags_path) else pd.DataFrame(columns=FLAG_COLUMNS)
    if len(flags):
        flags["as_of_week_start"] = pd.to_datetime(flags["as_of_week_start"])

    taxonomy = pack["taxonomy"].set_index("issue_type_id")
    store_meta = pack["stores"].set_index("store_id")
    regions = sorted(fb["region"].unique())

    # region-week totals give the normalisation denominator
    region_vol = fb.groupby(["region", "week_start"]).size().rename("volume")
    weeks = pack["weeks"].sort_values("week_start")
    week_starts = list(weeks.week_start)
    # per (region, week, type) counts, used for the sparklines
    hist = fb.groupby(["region", "week_start", "issue_type_id"]).size()
    owner_of = dict(zip(taxonomy.index, taxonomy.owner_function))

    def series(region: str, itype: str, upto: int, span: int = 12) -> list[int]:
        """Trailing ``span`` weekly counts for (region, type) up to week ``upto``."""
        lo = max(0, upto - span + 1)
        return [int(hist.get((region, week_starts[i], itype), 0)) for i in range(lo, upto + 1)]

    def volume_series(region: str, upto: int, span: int = 12) -> list[int]:
        """Trailing ``span`` weekly report volumes for ``region`` up to week ``upto``."""
        lo = max(0, upto - span + 1)
        return [int(region_vol.get((region, week_starts[i]), 0)) for i in range(lo, upto + 1)]

    def label(wk) -> str:
        """Human week label, e.g. "13–19 Jul 2026"."""
        a, b = wk.week_start.date(), wk.week_end.date()
        if a.month == b.month:
            return f"{a.day}\u2013{b.day} {b:%b %Y}"
        return f"{a.day} {a:%b}\u2013{b.day} {b:%b %Y}"

    briefs: dict[str, dict[str, dict]] = {r: {} for r in regions}
    flag_metrics: dict[tuple[str, str, str], dict] = {}
    for wk in weeks.itertuples():
        week_fb = fb[fb["week_start"] == wk.week_start]
        week_total_n = int(len(week_fb))
        chain_counts = week_fb.groupby("issue_type_id").size()
        prior_2w = fb[(fb["week_index"] >= wk.week_index - 2) & (fb["week_index"] < wk.week_index)]
        prior_counts = prior_2w.groupby(["store_att", "issue_type_id"]).size()
        prev_week = fb[fb["week_index"] == wk.week_index - 1]
        idx = int(wk.week_index) - 1
        for region in regions:
            cur = week_fb[week_fb["region"] == region]
            if cur.empty:
                continue
            prev = prev_week[prev_week["region"] == region]
            vol = len(cur)
            actionable_total = int((cur["actionable"] == 1).sum())
            cnt = cur.groupby("issue_type_id").size()
            cnt_prev = prev.groupby("issue_type_id").size()
            sev = cur.groupby("issue_type_id")["severity"].agg(
                lambda s: max(s, key=lambda x: SEVERITIES.index(x)) if len(s) else "low"
            )
            rows = []
            for itype, n in cnt.items():
                if itype.startswith("NI") or itype in HR_ONLY_TYPES:
                    continue
                n_prev = int(cnt_prev.get(itype, 0))
                share = n / vol
                share_prev = n_prev / len(prev) if len(prev) else 0.0
                trend_ratio = (share / share_prev) if share_prev > 0 else (2.0 if n >= 2 else 1.0)
                severity = sev.get(itype, "low")
                score = share * 1000 * SEV_WEIGHT.get(severity, 1.0) * (1 + np.log1p(max(trend_ratio, 0.1)))
                cell = cur[cur["issue_type_id"] == itype]
                actionable_count = int((cell["actionable"] == 1).sum())
                by_store = cell.groupby("store_att").size().sort_values(ascending=False, kind="mergesort")
                mix = cell["severity"].value_counts().to_dict()
                rows.append(
                    {
                        "issue_type_id": itype,
                        "issue_type": taxonomy.issue_type.get(itype, itype),
                        "owner_function": taxonomy.owner_function.get(itype, ""),
                        "severity": severity,
                        "policy_floor": taxonomy.policy_severity_floor.get(itype, "low"),
                        "count": int(n),
                        "actionable_count": actionable_count,
                        "actionable_rate": round(float(actionable_count / n), 4) if n else 0.0,
                        "distinct_texts": int(cell["text_norm"].nunique()),
                        "share": round(float(share), 4),
                        "count_prev_week": n_prev,
                        "trend_ratio": round(float(trend_ratio), 2),
                        "trend": "up" if trend_ratio > 1.15 else ("down" if trend_ratio < 0.87 else "flat"),
                        "score": round(float(score), 2),
                        "severity_mix": {s: int(mix.get(s, 0)) for s in SEVERITIES},
                        "history": series(region, itype, idx),
                        "affected_stores": [
                            {
                                "store_id": sid,
                                "store_name": store_meta.store_name.get(sid, ""),
                                "format": store_meta["format"].get(sid, ""),
                                "count": int(c),
                            }
                            for sid, c in by_store.head(3).items()
                            if isinstance(sid, str)
                        ],
                        "quotes": _quotes(cell, store_meta),
                    }
                )
            rows.sort(key=lambda r: r["score"], reverse=True)
            top = rows[:TOP_ISSUES]

            routing: dict[str, int] = {}
            actionable_cur = cur[
                (cur["actionable"] == 1)
                & (~cur["issue_type_id"].str.startswith("NI"))
                & (~cur["issue_type_id"].isin(HR_ONLY_TYPES))
            ]
            for itype, n in actionable_cur.groupby("issue_type_id").size().items():
                owner = owner_of.get(itype, "Unassigned")
                routing[owner] = routing.get(owner, 0) + int(n)
            routing_rows = sorted(
                ({"owner_function": k, "count": v} for k, v in routing.items()),
                key=lambda r: r["count"], reverse=True,
            )
            week_mix = cur["severity"].value_counts().to_dict()

            wk_str = wk.week_start.date().isoformat()
            wk_flags = flags[flags["as_of_week_start"] == wk.week_start] if len(flags) else flags
            if len(wk_flags):
                wk_flags = wk_flags.assign(region=wk_flags["store_id"].map(store_meta.region))
                wk_flags = wk_flags[wk_flags["region"] == region]
            emerging = []
            for r in (wk_flags.itertuples() if len(wk_flags) else []):
                if r.issue_type_id in HR_ONLY_TYPES:
                    continue
                ids = str(r.evidence_feedback_ids).split(";")
                store_cur = cur[cur["store_att"] == r.store_id]
                store_week_volume = int(len(store_cur))
                issue_count = int((store_cur["issue_type_id"] == r.issue_type_id).sum())
                local_share = issue_count / store_week_volume if store_week_volume else 0.0
                chain_count = int(chain_counts.get(r.issue_type_id, 0))
                chain_share = chain_count / week_total_n if week_total_n else 0.0
                lift = local_share / chain_share if chain_share > 0 else 0.0
                prior_2w_count = int(prior_counts.get((r.store_id, r.issue_type_id), 0))
                store_name = store_meta.store_name.get(r.store_id, "")
                store_format = store_meta["format"].get(r.store_id, "")
                metrics = {
                    "evidence_count": len(ids),
                    "issue_count": issue_count,
                    "store_week_volume": store_week_volume,
                    "local_share": round(local_share, 4),
                    "chain_share": round(chain_share, 4),
                    "lift": round(lift, 2),
                    "prior_2w_count": prior_2w_count,
                }
                flag_metrics[(wk_str, r.store_id, r.issue_type_id)] = {
                    **metrics,
                    "region": region,
                    "week_index": int(wk.week_index),
                    "store_name": store_name,
                    "store_format": store_format,
                    "issue_type": taxonomy.issue_type.get(r.issue_type_id, r.issue_type_id),
                    "owner_function": taxonomy.owner_function.get(r.issue_type_id, ""),
                }
                emerging.append(
                    {
                        "store_id": r.store_id,
                        "store_name": store_name,
                        "store_format": store_format,
                        "issue_type_id": r.issue_type_id,
                        "issue_type": taxonomy.issue_type.get(r.issue_type_id, r.issue_type_id),
                        "owner_function": taxonomy.owner_function.get(r.issue_type_id, ""),
                        "confidence": float(r.confidence),
                        "evidence_feedback_ids": ids,
                        **metrics,
                    }
                )
            hr_only = {}
            for t in HR_ONLY_TYPES:
                hr_cell = cur[cur["issue_type_id"] == t]
                hr_only[t] = {
                    "issue_type": taxonomy.issue_type.get(t, t),
                    "owner_function": taxonomy.owner_function.get(t, ""),
                    "count": int(len(hr_cell)),
                    "actionable_count": int((hr_cell["actionable"] == 1).sum()),
                }

            briefs[region][wk_str] = {
                "week_index": int(wk.week_index),
                "week_start": wk_str,
                "week_end": wk.week_end.date().isoformat(),
                "week_label": label(wk),
                "volume": int(vol),
                "volume_prev": int(len(prev)),
                "actionable_count": actionable_total,
                "actionable_share": round(float(actionable_total / vol), 4) if vol else 0.0,
                "volume_history": volume_series(region, idx),
                "severity_mix": {s: int(week_mix.get(s, 0)) for s in SEVERITIES},
                "routing": routing_rows,
                "top_issues": top,
                "emerging": emerging,
                "hr_only": hr_only,
            }

    precision = None
    if os.path.exists(score_path):
        try:
            with open(score_path, encoding="utf-8") as fh:
                precision = json.load(fh).get("classification_block", {}).get("precision_statement")
        except (json.JSONDecodeError, OSError):
            precision = None

    public_flags = flags[~flags["issue_type_id"].isin(HR_ONLY_TYPES)] if len(flags) else flags
    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "counts": {
            "feedback": int(len(fb)),
            "feedback_total": int(len(pack["feedback"])),
            "stores": int(len(pack["stores"])),
            "weeks": int(len(weeks)),
            "flags": int(len(public_flags)),
        },
        "weeks": [
            {
                "week_index": int(w.week_index),
                "week_start": w.week_start.date().isoformat(),
                "week_end": w.week_end.date().isoformat(),
                "labelled_period": w.labelled_period,
            }
            for w in weeks.itertuples()
        ],
        "regions": regions,
        "taxonomy": {
            k: {
                "issue_type": v.issue_type,
                "owner_function": v.owner_function,
                "policy_severity_floor": v.policy_severity_floor,
            }
            for k, v in taxonomy.iterrows()
        },
        "escalation_rule": ESCALATION_RULE,
        "limitations": LIMITATIONS,
        "precision_statement": precision,
        "flags": _flag_rows(public_flags, flag_metrics),
        "briefs": briefs,
        "sources": {"feedback": feedback_path, "predictions": predictions_path, "flags": flags_path},
    }
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, default=str)
    print(f"briefs for {len(regions)} regions x {len(weeks)} weeks -> {out_path} "
          f"({os.path.getsize(out_path)/1e6:.1f} MB)")
    return payload


def main() -> None:
    """CLI: ``brief.py --feedback data/feedback.csv`` (writes FULL_CODE/artifacts/briefs.json)."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--feedback", default="data/feedback.csv")
    ap.add_argument("--out", default="FULL_CODE/artifacts/briefs.json")
    ap.add_argument("--predictions", default=None)
    ap.add_argument("--flags", default=None)
    ap.add_argument("--score", default="score.json")
    args = ap.parse_args()
    build(args.feedback, args.out, args.predictions, args.flags, args.score)


if __name__ == "__main__":
    main()


