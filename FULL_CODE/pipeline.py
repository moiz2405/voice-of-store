"""End-to-end build of the three submission files.

    python FULL_CODE/pipeline.py --feedback data/feedback.csv --out submission

Reproduces, from a clean clone with the data in place:
    submission/R5_predictions.csv
    submission/R5_emerging_flags.csv   (detect.py replay, week by week)
    submission/detector_cmd.txt
"""
from __future__ import annotations

import argparse
import os
import sys
import time

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from FULL_CODE import classify, detect
from FULL_CODE.utils.core import FLAG_COLUMNS, PRED_COLUMNS, load_pack

DETECTOR_CMD = "python FULL_CODE/detect.py --feedback {feedback} --as-of {asof} --out {out}"


def build(feedback_path: str, out_dir: str = "submission", verbose: bool = True) -> dict:
    """Build the three submission files: predictions, flags (per week via
    ``detect.detect_week``) and the detector command template."""
    t0 = time.time()
    pack = load_pack(feedback_path)
    os.makedirs(out_dir, exist_ok=True)

    if not os.path.exists(classify.ARTIFACT):
        if verbose:
            print("no model artifact found -> training on the public labels")
        classify.train(pack)
    model = classify.load()

    preds = classify.predict(pack, model=model)
    pred_path = os.path.join(out_dir, "R5_predictions.csv")
    preds[PRED_COLUMNS].to_csv(pred_path, index=False)
    if verbose:
        print(f"[{time.time()-t0:6.1f}s] {len(preds)} predictions -> {pred_path}")

    frames = []
    weeks = pack["weeks"].sort_values("week_start")
    for i, wk in enumerate(weeks.itertuples(), 1):
        flags = detect.detect_week(pack, wk.week_start, model=model)
        if len(flags):
            frames.append(flags)
        if verbose:
            print(f"[{time.time()-t0:6.1f}s] week {i:2d}/{len(weeks)} {wk.week_start.date()} "
                  f"-> {len(flags)} flag(s)")
    flags_all = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=FLAG_COLUMNS)
    flag_path = os.path.join(out_dir, "R5_emerging_flags.csv")
    flags_all[FLAG_COLUMNS].to_csv(flag_path, index=False)

    cmd_path = os.path.join(out_dir, "detector_cmd.txt")
    with open(cmd_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(DETECTOR_CMD + "\n")

    if verbose:
        per_week = flags_all.groupby("as_of_week_start").size() if len(flags_all) else pd.Series(dtype=int)
        print(f"\n{len(flags_all)} flags over {len(weeks)} weeks "
              f"(max {per_week.max() if len(per_week) else 0}/week) -> {flag_path}")
        print(f"total {time.time()-t0:.1f}s")
    return {"predictions": pred_path, "flags": flag_path, "detector_cmd": cmd_path,
            "n_flags": len(flags_all)}


def main() -> None:
    """CLI: ``pipeline.py --feedback data/feedback.csv --out submission``."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--feedback", default="data/feedback.csv")
    ap.add_argument("--out", default="submission")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()
    build(args.feedback, args.out, verbose=not args.quiet)


if __name__ == "__main__":
    main()
