"""T11b: measure detector sensitivity on *injected* incidents.

The three hidden incidents are unknowable, and checking that the rule fires on the bursts
we already found is circular. So we plant our own: take a real store-week, add k records of
a given issue type (sampled from that type's own texts elsewhere in the chain), and ask a
single question — did the detector flag that cell, and how early?

    python FULL_CODE/tests/inject_incidents.py --data data --n 12 --k 2,3,5

Injection is done in a temporary copy of the pack; the real data is never modified.
"""
from __future__ import annotations

import argparse
import os
import random
import shutil
import sys
import tempfile
import time

import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)

from FULL_CODE import detect
from FULL_CODE.utils.core import FLAG_COLUMNS, load_pack


def _copy_pack(src_dir: str, dst: str) -> None:
    for name in ("feedback.csv", "feedback_labels_train.csv", "store_master.csv",
                 "issue_taxonomy.csv", "week_calendar.csv", "emerging_incidents_train.csv"):
        p = os.path.join(src_dir, name)
        if os.path.exists(p):
            shutil.copy(p, os.path.join(dst, name))


def _inject(fb: pd.DataFrame, store_id: str, issue_type: str, week, k: int,
            pool: list[str], rng: random.Random, tag: str) -> pd.DataFrame:
    rows = []
    for i in range(k):
        rows.append(
            {
                "feedback_id": f"FB-INJ{tag}{i:02d}",
                "channel": rng.choice(["online_review", "in_app", "call_centre_ticket", "staff_shift_note"]),
                "created_at": week.week_start + pd.Timedelta(days=rng.randint(0, 6),
                                                             hours=rng.randint(9, 21)),
                "store_id": store_id,
                "rating": np.nan,
                "text": rng.choice(pool),
            }
        )
    return pd.concat([fb, pd.DataFrame(rows)], ignore_index=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--n", type=int, default=12, help="how many injections")
    ap.add_argument("--k", default="2,3,5", help="comma-separated evidence counts")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--horizon", type=int, default=3, help="weeks after onset to allow detection")
    args = ap.parse_args()

    rng = random.Random(args.seed)
    ks = [int(x) for x in args.k.split(",")]
    pack = load_pack(os.path.join(args.data, "feedback.csv"))
    labels = pack["labels"]
    fb = pack["feedback"]

    # candidate (store, week) targets in the scored half, weighted to mid-size stores
    stores = pack["stores"]
    weeks = pack["weeks"][pack["weeks"].labelled_period == "test"].sort_values("week_start")
    targets = []
    for _ in range(args.n):
        store = stores.sample(1, random_state=rng.randint(0, 10_000)).iloc[0]
        week = weeks.iloc[rng.randrange(len(weeks) - args.horizon)]
        itype = labels.issue_type_id.sample(1, random_state=rng.randint(0, 10_000)).iloc[0]
        k = rng.choice(ks)
        targets.append((store.store_id, week, itype, k))

    results = []
    t0 = time.time()
    for i, (store_id, week, itype, k) in enumerate(targets, 1):
        pool = labels[labels.issue_type_id == itype].merge(
            fb[["feedback_id", "text"]], on="feedback_id")["text"].tolist()
        if not pool:
            continue
        with tempfile.TemporaryDirectory() as tmp:
            _copy_pack(pack["dir"], tmp)
            injected = _inject(fb, store_id, itype, week, k, pool, rng, f"{i:02d}")
            injected.to_csv(os.path.join(tmp, "feedback.csv"), index=False)
            p = load_pack(os.path.join(tmp, "feedback.csv"))
            got = None
            for h in range(args.horizon + 1):
                wk = weeks[weeks.week_index == week.week_index + h]
                if wk.empty:
                    break
                flags = detect.detect_week(p, wk.week_start.iloc[0])
                hit = flags[(flags["store_id"] == store_id) & (flags["issue_type_id"] == itype)] \
                    if len(flags) else pd.DataFrame(columns=FLAG_COLUMNS)
                if len(hit):
                    got = h
                    break
        results.append({"store": store_id, "week": str(week.week_start.date()), "type": itype,
                        "k": k, "lead_weeks": got})
        print(f"[{i:2d}/{len(targets)}] {store_id} {week.week_start.date()} {itype} k={k} "
              f"-> {'caught at +' + str(got) if got is not None else 'missed'}  ({time.time()-t0:.0f}s)")

    df = pd.DataFrame(results)
    if df.empty:
        print("no injections ran")
        return
    caught = df["lead_weeks"].notna()
    print(f"\ndetection rate {caught.mean():.2%} ({caught.sum()}/{len(df)})")
    print(f"median lead weeks among caught: {df.loc[caught, 'lead_weeks'].median():.1f}")
    print("\nby k:\n" + df.groupby("k")["lead_weeks"].apply(lambda s: f"{s.notna().mean():.0%}").to_string())
    print("\nmisses:\n" + df[~caught].to_string(index=False))
    out = os.path.join(ROOT, "FULL_CODE", "artifacts", "injector_results.csv")
    df.to_csv(out, index=False)
    print(f"\nresults -> {out}")


if __name__ == "__main__":
    main()
