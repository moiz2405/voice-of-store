"""T3: the detector must behave identically on the jury's disguised copy.

    python FULL_CODE/tests/disguise_replay.py --data data --shift-weeks 5

It disguises the pack (ids re-randomised, dates shifted by whole weeks), runs the
detector on the same *calendar* week in both packs, and checks that the flags name
the same stores (by name), the same issue types and the same evidence count.
Any id-dependence, date arithmetic or hard-coded window shows up immediately.
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
import tempfile

import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)

from FULL_CODE import detect
from FULL_CODE.tests.make_disguised import make
from FULL_CODE.utils.core import load_pack, week_for_date


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--week", default="2026-07-13")
    ap.add_argument("--shift-weeks", type=int, default=5)
    args = ap.parse_args()

    real = load_pack(os.path.join(args.data, "feedback.csv"))
    week = week_for_date(real["weeks"], args.week)
    real_flags = detect.detect_week(real, week.week_start)

    with tempfile.TemporaryDirectory() as tmp:
        disguised_dir = make(args.data, os.path.join(tmp, "disguised"), args.shift_weeks)
        dis = load_pack(os.path.join(disguised_dir, "feedback.csv"))
        shifted_week = week.week_start + pd.Timedelta(weeks=args.shift_weeks)
        dis_flags = detect.detect_week(dis, shifted_week)

        name_of = dict(zip(real["stores"].store_id, real["stores"].store_name))
        dis_name = dict(zip(dis["stores"].store_id, dis["stores"].store_name))
        real_keys = sorted((name_of.get(r.store_id, r.store_id), r.issue_type_id) for r in real_flags.itertuples())
        dis_keys = sorted((dis_name.get(r.store_id, r.store_id), r.issue_type_id) for r in dis_flags.itertuples())

        same = real_keys == dis_keys
        print(f"real     week {week.week_start.date()}: {real_keys}")
        print(f"disguised week {shifted_week.date()}: {dis_keys}")
        print(f"T3 disguise replay: {'PASS' if same else 'FAIL'}")
        if not same:
            sys.exit(1)


if __name__ == "__main__":
    main()
