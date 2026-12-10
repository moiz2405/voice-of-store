"""Build a disguised copy of the pack, the way the jury does for the live re-run.

    python FULL_CODE/tests/make_disguised.py --data data --out tmp/disguised --shift-weeks 5

* every ``feedback_id`` and ``store_id`` is replaced by a fresh random id (consistently
  across all files),
* every date is shifted by a whole number of weeks (feedback timestamps, the week
  calendar, the incident key),
* store names, cities and localities are left unchanged.

Shift by a value that moves the scored half (weeks 14-26) out of its window, e.g. 5,
so that any hard-coded week logic in the detector becomes visible.
"""
from __future__ import annotations

import argparse
import os
import random
import string

import pandas as pd


def _fresh_id(prefix: str, n: int, rng: random.Random) -> str:
    alphabet = string.ascii_uppercase + string.digits
    return f"{prefix}-" + "".join(rng.choice(alphabet) for _ in range(n))


def make(data_dir: str, out_dir: str, shift_weeks: int = 5, seed: int = 20260330) -> str:
    rng = random.Random(seed)
    os.makedirs(out_dir, exist_ok=True)
    shift = pd.Timedelta(weeks=shift_weeks)

    fb = pd.read_csv(os.path.join(data_dir, "feedback.csv"), parse_dates=["created_at"])
    stores = pd.read_csv(os.path.join(data_dir, "store_master.csv"))
    labels = pd.read_csv(os.path.join(data_dir, "feedback_labels_train.csv"))
    weeks = pd.read_csv(os.path.join(data_dir, "week_calendar.csv"), parse_dates=["week_start", "week_end"])
    tax = pd.read_csv(os.path.join(data_dir, "issue_taxonomy.csv"))

    fb_ids = {fid: _fresh_id("FB", 8, rng) for fid in fb.feedback_id}
    store_ids = {sid: _fresh_id("ST", 5, rng) for sid in stores.store_id}

    fb["feedback_id"] = fb.feedback_id.map(fb_ids)
    fb["store_id"] = fb.store_id.map(lambda s: store_ids.get(s, s) if pd.notna(s) else s)
    fb["created_at"] = fb.created_at + shift

    labels["feedback_id"] = labels.feedback_id.map(fb_ids)
    stores["store_id"] = stores.store_id.map(store_ids)
    weeks["week_start"] = weeks.week_start + shift
    weeks["week_end"] = weeks.week_end + shift

    fb.to_csv(os.path.join(out_dir, "feedback.csv"), index=False)
    labels.to_csv(os.path.join(out_dir, "feedback_labels_train.csv"), index=False)
    stores.to_csv(os.path.join(out_dir, "store_master.csv"), index=False)
    weeks.to_csv(os.path.join(out_dir, "week_calendar.csv"), index=False)
    tax.to_csv(os.path.join(out_dir, "issue_taxonomy.csv"), index=False)

    inc_path = os.path.join(data_dir, "emerging_incidents_train.csv")
    if os.path.exists(inc_path):
        inc = pd.read_csv(inc_path)
        inc["store_ids"] = inc.store_ids.map(
            lambda v: ";".join(store_ids.get(s, s) for s in str(v).split(";"))
        )
        for col in ("store_first_week_starts", "onset_week_start", "naive_detect_week_start", "last_week_start"):
            if col in inc:
                inc[col] = inc[col].map(
                    lambda v: ";".join(
                        (pd.Timestamp(x) + shift).date().isoformat() for x in str(v).split(";")
                    ) if ";" in str(v) else (pd.Timestamp(v) + shift).date().isoformat()
                )
        inc.to_csv(os.path.join(out_dir, "emerging_incidents_train.csv"), index=False)

    return out_dir


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--out", default="tmp/disguised")
    ap.add_argument("--shift-weeks", type=int, default=5)
    ap.add_argument("--seed", type=int, default=20260330)
    args = ap.parse_args()
    path = make(args.data, args.out, args.shift_weeks, args.seed)
    print(f"disguised copy (ids re-randomised, dates shifted {args.shift_weeks} weeks) -> {path}")


if __name__ == "__main__":
    main()
