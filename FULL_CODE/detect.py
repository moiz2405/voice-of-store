"""Emerging-issue detector — the causal weekly replay.

Contract (the brief, verbatim shape):

    python FULL_CODE/detect.py --feedback <path>/feedback.csv --as-of YYYY-MM-DD --out <flags.csv>

* uses only rows with ``created_at`` up to that week's Sunday 23:59:59;
* reads every data file from the folder that contains ``--feedback``;
* writes one row per (week, store, issue type) with at least two evidence ids;
* never hard-codes a date, week number, store id or feedback id.

Method (see PLAN.md §5.2):
1. exposure  E(s,w) = store baseline volume x chain-wide seasonality index
2. soft counts n_soft = sum P(type) for ranking; hard argmax counts for evidence
3. Poisson tail against the *same-week* chain share of that type
4. leave-one-out guard so a chain-wide event cannot excuse (or suppress) one store
5. percentile-within-format ranking + a small-store quota
6. top 3 per week, suppressing cells already flagged in the previous two weeks,
   each with 4-5 cited ids that pass the four evidence checks
"""
from __future__ import annotations

import argparse
import os
import sys

import numpy as np
import pandas as pd
from scipy.stats import poisson

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from FULL_CODE import classify
from FULL_CODE.utils.core import (
    FLAG_COLUMNS,
    HR_ONLY_TYPES,
    attach_weeks,
    attribute_stores,
    evidence_status,
    load_pack,
    week_for_date,
)

MAX_FLAGS_PER_WEEK = 3
MIN_HARD_EVIDENCE = 2
MIN_SOFT_COUNT = 1.8
MIN_LOCAL_EXCESS = 1.5
MIN_P = 1e-12
GUARD_Z = 3.0
GUARD_MIN_CHAIN = 15
EVIDENCE_PER_FLAG = 5
COOLDOWN_WEEKS = 2  # do not re-flag a cell that was flagged in the previous N weeks


def _cell_table(fb: pd.DataFrame, proba: pd.DataFrame, it_cols: list[str]) -> pd.DataFrame:
    """One row per (store, week, issue type) with soft and hard counts.

    ``n_soft`` sums each row's predicted type probability weighted by the
    row's confidence; ``n_hard`` counts argmax hits (unweighted).
    """
    cols = ["store_att", "week_start", "type", "n_soft", "n_hard"]
    base = fb[["store_att", "week_start", "issue_type_id"]]
    mask = base["store_att"].notna().to_numpy()
    if not mask.any():
        return pd.DataFrame(columns=cols)

    sub = base.loc[mask]
    n_t = len(it_cols)
    if n_t == 0:
        return pd.DataFrame(columns=cols)
    p = proba.loc[sub.index, it_cols].to_numpy(dtype=np.float64)
    grouped = sub.groupby(["store_att", "week_start"], sort=True)
    codes = grouped.ngroup().to_numpy()
    keys = grouped.size().index
    n_g = len(keys)

    # soft counts sum each row's probability per type, weighted by model confidence;
    # hard counts are argmax hits (unweighted)
    soft = np.zeros((n_g, n_t), dtype=np.float64)
    conf = fb.loc[sub.index, "confidence"].to_numpy(dtype=np.float64)
    np.add.at(soft, codes, p * conf[:, None])
    hard = np.zeros((n_g, n_t), dtype=np.float64)
    type_codes = sub["issue_type_id"].map({t: i for i, t in enumerate(it_cols)}).fillna(-1).astype(np.int64).to_numpy()
    hit = type_codes >= 0
    if hit.any():
        np.add.at(hard, (codes[hit], type_codes[hit]), 1.0)

    store_vals = keys.get_level_values(0).to_numpy()
    week_vals = keys.get_level_values(1).to_numpy()
    return pd.DataFrame(
        {
            "store_att": np.repeat(store_vals, n_t),
            "week_start": np.repeat(week_vals, n_t),
            "type": np.tile(np.asarray(it_cols, dtype=object), n_g),
            "n_soft": soft.ravel(),
            "n_hard": hard.ravel(),
        }
    )


def _exposure(fb: pd.DataFrame, week_vol: pd.DataFrame, target_week, formats: dict) -> pd.Series:
    """Expected weekly volume E(s,w) for the stores active in ``target_week``.

    E(s,w) = median weekly volume of s before w (falling back to the
    format median), scaled by a chain-wide seasonality index, with a
    floor of 1.
    """
    prior = week_vol[week_vol["week_start"] < target_week]
    chain = prior.groupby("week_start")["n"].sum()
    chain_now = float((fb["week_start"] == target_week).sum())
    season = chain_now / float(chain.median()) if len(chain) >= 3 and chain.median() > 0 else 1.0
    season = float(np.clip(season, 0.5, 2.5))

    store_base = prior.groupby("store_att")["n"].median()
    fmt_base = (
        prior.assign(fmt=prior["store_att"].map(formats))
        .groupby(["fmt", "week_start"])["n"].sum()
        .groupby("fmt").median()
    )
    stores_now = fb.loc[fb["week_start"] == target_week, "store_att"].dropna().unique()
    out = {}
    for s in stores_now:
        b = store_base.get(s, np.nan)
        if not np.isfinite(b) or b < 1:
            b = float(fmt_base.get(formats.get(s), 10.0))
        out[s] = max(float(b) * season, 1.0)
    return pd.Series(out)


def _score_week(cells: pd.DataFrame, week_vol: pd.DataFrame, fb: pd.DataFrame,
                w_start, formats: dict) -> pd.DataFrame:
    """Ranked candidate cells for one week: Poisson tail against exposure × chain share.

    A cell is a candidate when it has at least ``MIN_HARD_EVIDENCE`` hard
    hits, ``MIN_SOFT_COUNT`` soft count and a local excess of at least
    ``MIN_LOCAL_EXCESS``. The leave-one-out chain guard then drops cells
    whose type looks chain-wide once the store is removed.
    """
    this = cells[cells["week_start"] == w_start]
    if this.empty:
        return this

    exposure = _exposure(fb, week_vol, w_start, formats)
    week_rows = max(int((fb["week_start"] == w_start).sum()), 1)
    chain_soft = this.groupby("type")["n_soft"].sum() / week_rows

    this = this.merge(week_vol[week_vol["week_start"] == w_start], on=["store_att", "week_start"], how="left")
    this["N"] = this["n"].fillna(0.0)
    this["E"] = this["store_att"].map(exposure).fillna(1.0)
    this["share_chain"] = this["type"].map(chain_soft).fillna(0.0).clip(lower=1e-4)
    this["share_local"] = this["n_soft"] / this["N"].clip(lower=1.0)
    this["excess"] = this["share_local"] / this["share_chain"]

    # Empirical Bayes dispersion adjustment: if variance > mean (overdispersion),
    # increase effective lambda to conservatize the Poisson tail; if variance < mean,
    # decrease lambda for more sensitivity. Clip to avoid extreme adjustments.
    n_soft_vals = this["n_soft"].to_numpy()
    if n_soft_vals.size > 1 and n_soft_vals.mean() > 0:
        variance = n_soft_vals.var()
        mean = n_soft_vals.mean()
        dispersion = variance / mean
        # Clamp dispersion to [0.5, 2.0] to avoid over/under-correction on small samples
        dispersion = float(np.clip(dispersion, 0.5, 2.0))
    else:
        dispersion = 1.0
    lam_adj = (this["E"] * this["share_chain"] * dispersion).clip(lower=0.05)
    this["p"] = np.clip(poisson.sf(this["n_soft"].to_numpy() - 1, lam_adj.to_numpy()), MIN_P, None)

    cand = this[
        (this["n_hard"] >= MIN_HARD_EVIDENCE)
        & (this["n_soft"] >= MIN_SOFT_COUNT)
        & (this["excess"] >= MIN_LOCAL_EXCESS)
    ].copy()
    if cand.empty:
        return cand

    # leave-one-out chain guard: only a rise that survives removing this store is chain-wide
    chain_hard = cells.groupby(["week_start", "type"])["n_hard"].sum().unstack(fill_value=0.0).sort_index()
    guarded: set[str] = set()
    for row in cand.itertuples():
        if row.type not in chain_hard.columns:
            continue
        series = chain_hard[row.type]
        hist = series[series.index < w_start].tail(8)
        if len(hist) < 3 or w_start not in series.index:
            continue
        loo_now = float(series.loc[w_start] - row.n_hard)
        mu = float(hist.mean())
        sd = float(max(hist.std(ddof=0), np.sqrt(max(mu, 1.0)), 1.0))
        if loo_now >= GUARD_MIN_CHAIN and (loo_now - mu) / sd >= GUARD_Z:
            guarded.add(row.type)
    if guarded:
        cand = cand[~cand["type"].isin(guarded)]
    if cand.empty:
        return cand

    cand["fmt"] = cand["store_att"].map(formats)
    cand["score"] = -np.log10(cand["p"]) * np.log1p(cand["n_soft"])
    cand["pct"] = cand.groupby("fmt")["score"].rank(pct=True)
    cand["rank_key"] = cand["pct"] + 0.02 * cand["score"].rank(pct=True)
    return cand.sort_values(["rank_key", "score", "n_soft"], ascending=False)


def _pick(cand: pd.DataFrame, excluded: set[tuple[str, str]]) -> list[pd.Series]:
    """Take the best candidates up to MAX_FLAGS_PER_WEEK, skipping cells in
    ``excluded`` (cooldown), and backfill with a non-Hyper cell when the
    picked set is all Hyper stores."""
    picked: list[pd.Series] = []
    for _, row in cand.iterrows():
        if len(picked) >= MAX_FLAGS_PER_WEEK:
            break
        if (row["store_att"], row["type"]) in excluded:
            continue
        picked.append(row)
    if picked and all(r["fmt"] == "Saffron Hyper" for r in picked):
        alt = cand[(cand["fmt"] != "Saffron Hyper") & (cand["pct"] >= 0.5)]
        alt = alt[[(s, t) not in excluded for s, t in zip(alt["store_att"], alt["type"])]]
        if len(alt):
            if len(picked) >= MAX_FLAGS_PER_WEEK:
                picked[-1] = alt.iloc[0]
            else:
                picked.append(alt.iloc[0])
    return picked


def detect_week(pack: dict, as_of, model: dict | None = None) -> pd.DataFrame:
    """Flags for the single calendar week that contains ``as_of``."""
    model = model or classify.load()
    week = week_for_date(pack["weeks"], as_of)
    w_start, w_end = week["week_start"], week["week_end"]
    cutoff = w_end + pd.Timedelta(days=1)  # exclusive: Sunday 23:59:59

    fb = attach_weeks(pack["feedback"], pack["weeks"])
    fb = attribute_stores(fb, pack["stores"])
    fb = fb[fb["created_at"] < cutoff].reset_index(drop=True)

    preds = classify.predict(pack, model, fb=fb)
    proba = preds.attrs["proba"]
    fb = fb.assign(
        issue_type_id=preds["issue_type_id"].to_numpy(),
        confidence=preds["confidence"].to_numpy(),
    )
    it_cols = [c for c in proba.columns if c.startswith("IT") and c not in HR_ONLY_TYPES]

    week_vol = fb.groupby(["store_att", "week_start"], dropna=True).size().rename("n").reset_index()
    formats = dict(zip(pack["stores"].store_id, pack["stores"]["format"]))
    cells = _cell_table(fb, proba, it_cols)
    if cells.empty:
        return pd.DataFrame(columns=FLAG_COLUMNS)

    # causal cooldown: cells already picked in the previous weeks are not re-flagged
    prior_weeks = pack["weeks"][pack["weeks"].week_index < week["week_index"]].sort_values("week_start")
    excluded: set[tuple[str, str]] = set()
    cooldown_cells: set[tuple[str, str]] = set()
    for pw in prior_weeks.tail(COOLDOWN_WEEKS).itertuples():
        prev = _score_week(cells, week_vol, fb, pw.week_start, formats)
        if prev is not None and len(prev):
            these = set(zip(prev.head(MAX_FLAGS_PER_WEEK)["store_att"], prev.head(MAX_FLAGS_PER_WEEK)["type"]))
            excluded |= these
            cooldown_cells |= these

    cand = _score_week(cells, week_vol, fb, w_start, formats)
    if cand is None or cand.empty:
        return pd.DataFrame(columns=FLAG_COLUMNS)
    picked = _pick(cand, excluded)
    if not picked:
        return pd.DataFrame(columns=FLAG_COLUMNS)

    labels = pd.Series(preds["issue_type_id"].to_numpy(), index=preds["feedback_id"].to_numpy())
    flags = []
    for row in picked:
        # Prioritize rows where store was matched via store_id (more reliable than locality)
        store_priority = fb.loc[
            (fb["store_att"] == row["store_att"])
            & (fb["week_start"] == w_start)
            & (fb["issue_type_id"] == row["type"])
        , "store_src"]
        # Sort so store_id-sourced rows appear before locality-sourced rows
        fb_sub = fb[
            (fb["store_att"] == row["store_att"])
            & (fb["week_start"] == w_start)
            & (fb["issue_type_id"] == row["type"])
        ].copy()
        fb_sub["_store_priority"] = fb_sub["store_src"].map(
            {"store_id": 0, "locality": 1, "": 2}
        )
        fb_sub = fb_sub.sort_values("_store_priority").drop(columns="_store_priority")
        ids = fb_sub["feedback_id"].head(EVIDENCE_PER_FLAG).tolist()
        if len(ids) < MIN_HARD_EVIDENCE:
            continue
        flag = {
            "as_of_week_start": w_start.date().isoformat(),
            "store_id": row["store_att"],
            "issue_type_id": row["type"],
            "confidence": round(float(np.clip(0.9 * min(1.0, -np.log10(row["p"]) / 12.0) + 0.1 * row["pct"],
                                              0.01, 0.99)), 3),
            "evidence_feedback_ids": ";".join(ids),
        }
        # final self-check: the flag must pass (a)-(d) under our own predictions
        if not evidence_status(flag, fb, labels, pack["stores"], w_start, w_start + pd.Timedelta(days=7))["valid"]:
            continue
        flags.append(flag)

    out = pd.DataFrame(flags, columns=FLAG_COLUMNS)
    out.attrs["candidates"] = int(len(cand))
    out.attrs["excluded"] = len(excluded)
    out.attrs["cooldown_cells"] = len(cooldown_cells)
    out.attrs["week"] = (w_start.date().isoformat(), w_end.date().isoformat())
    return out


def main() -> None:
    """CLI: ``detect.py --feedback <path>/feedback.csv --as-of YYYY-MM-DD --out <flags.csv>``."""
    ap = argparse.ArgumentParser(description="Emit emerging-issue flags for one calendar week.")
    ap.add_argument("--feedback", required=True, help="path to feedback.csv (data files sit beside it)")
    ap.add_argument("--as-of", required=True, dest="as_of", help="any date inside the target week")
    ap.add_argument("--out", required=True, help="flags csv to write")
    args = ap.parse_args()

    pack = load_pack(args.feedback)
    flags = detect_week(pack, args.as_of)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)) or ".", exist_ok=True)
    flags.to_csv(args.out, index=False)
    print(f"{len(flags)} flag(s) for week {flags.attrs.get('week')} -> {args.out}")


if __name__ == "__main__":
    main()
