"""Validation suite (T1-T13 of PLAN.md §8).

    python FULL_CODE/tests/run_tests.py                # fast checks (~2 min)
    python FULL_CODE/tests/run_tests.py --full         # + full detector replay (T-cat)

Exit code 0 = every check passed.
"""
from __future__ import annotations

import argparse
import os
import re
import shutil
import sys
import tempfile
import time

import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)

from FULL_CODE import classify, detect, evaluate
from FULL_CODE.utils.core import (
    FLAG_COLUMNS,
    ROUTABLE_TYPES,
    attribute_stores,
    attach_weeks,
    evidence_status,
    load_pack,
    week_for_date,
)

RESULTS: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    RESULTS.append((name, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  -- {detail}" if detail and not ok else ""))


def _submission_paths(sub_dir: str):
    return (
        os.path.join(sub_dir, "R5_predictions.csv"),
        os.path.join(sub_dir, "R5_emerging_flags.csv"),
        os.path.join(sub_dir, "detector_cmd.txt"),
    )


def t1_schema(pack, sub_dir):
    preds_p, flags_p, cmd_p = _submission_paths(sub_dir)
    ok_files = all(os.path.exists(p) for p in (preds_p, flags_p, cmd_p))
    check("T1a submission files exist", ok_files)
    if not ok_files:
        return
    preds = pd.read_csv(preds_p)
    flags = pd.read_csv(flags_p, dtype={"as_of_week_start": str, "store_id": str})
    flags = flags[FLAG_COLUMNS] if len(flags) else pd.DataFrame(columns=FLAG_COLUMNS)
    problems = evaluate.validate(preds, flags, pack["feedback"])
    check("T1b schema valid", not problems, "; ".join(problems))

    with open(cmd_p, encoding="utf-8") as fh:
        cmd = fh.read().strip()
    shape = re.fullmatch(
        r"python FULL_CODE/\S+\.py --feedback \{feedback\} --as-of \{asof\} --out \{out\}", cmd
    )
    check("T1c detector_cmd shape", shape is not None, cmd)
    return preds, flags


def t10_budget(flags: pd.DataFrame, weeks: pd.DataFrame) -> None:
    if flags.empty:
        check("T10 budget (no flags)", True)
        return
    per_week = flags.groupby("as_of_week_start").size()
    half = weeks[weeks.labelled_period == "train"].week_start.dt.date.astype(str).tolist()
    first = int(flags[flags.as_of_week_start.isin(half)].shape[0])
    second = int(len(flags) - first)
    check("T10a max 3 flags/week", int(per_week.max()) <= 3, f"max {per_week.max()}")
    # 39 = 13 weeks x 3. 39/13 is exactly 3.0 in IEEE-754, so min(1, 3/3.0) = 1.0:
    # the flood factor is not scaled at the ceiling. 40 would be scaled.
    check("T10b <=39 flags per half", first <= 39 and second <= 39, f"halves {first}/{second}")


def t8_evidence(pack):
    """Synthetic fixtures built from real rows: a-d must be enforced exactly."""
    fb = attach_weeks(pack["feedback"], pack["weeks"])
    labels = pd.read_csv(os.path.join(pack["dir"], "feedback_labels_train.csv"))
    lab = pd.Series(labels.issue_type_id.to_numpy(), index=labels.feedback_id.to_numpy())
    stores = pack["stores"]

    # a store-week-type cell with >=3 labelled rows inside the same Mon-Sun week
    j = labels.merge(fb[["feedback_id", "store_id", "created_at", "text_norm", "week_start", "week_end"]],
                     on="feedback_id")
    j = j[j.store_id.notna()]
    cell = j.groupby(["store_id", "issue_type_id", "week_start"]).filter(lambda g: len(g) >= 3)
    if cell.empty:
        check("T8 evidence fixtures", False, "no eligible cell found")
        return
    row = cell.iloc[0]
    week = type("W", (), {"week_start": row.week_start, "week_end": row.week_end})
    same = cell[(cell.store_id == row.store_id) & (cell.issue_type_id == row.issue_type_id)
                & (cell.week_start == row.week_start)]
    base_ids = same.feedback_id.head(3).tolist()

    good = {
        "as_of_week_start": week.week_start.date().isoformat(),
        "store_id": row.store_id,
        "issue_type_id": row.issue_type_id,
        "evidence_feedback_ids": ";".join(base_ids[:2]),
    }
    check("T8a two valid ids pass", evidence_status(good, fb, lab, stores)["valid"])

    one_week = dict(good, evidence_feedback_ids=base_ids[0])
    check("T8b single id is rejected", not evidence_status(one_week, fb, lab, stores)["valid"])

    dup = dict(good, evidence_feedback_ids=f"{base_ids[0]};{base_ids[0]}")
    check("T8c duplicated id counts once", not evidence_status(dup, fb, lab, stores)["valid"])

    relabel = lab.copy()
    relabel[base_ids[0]] = "NI03" if row.issue_type_id != "NI03" else "NI01"
    check("T8d relabelled id breaks the flag", not evidence_status(good, fb, relabel, stores)["valid"])

    wrong_store = dict(good, store_id=stores.store_id.iloc[-1] if stores.store_id.iloc[-1] != row.store_id
                       else stores.store_id.iloc[0])
    check("T8e wrong store is rejected", not evidence_status(wrong_store, fb, lab, stores)["valid"])

    other_week = fb[fb.created_at >= week.week_end + pd.Timedelta(days=1)].feedback_id.head(1).tolist()
    if other_week and lab.get(other_week[0]) == row.issue_type_id:
        mixed = dict(good, evidence_feedback_ids=";".join(base_ids[:2] + other_week))
        check("T8f next-week evidence is rejected", not evidence_status(mixed, fb, lab, stores)["valid"])
    else:
        check("T8f next-week evidence is rejected (skipped: no same-type row next week)", True)


def _trimmed_pack(pack, week, tmp: str) -> str:
    """Copy the pack to a temp folder with feedback truncated at the week's Sunday."""
    cutoff = week.week_end + pd.Timedelta(days=1)
    for name in ("feedback.csv", "feedback_labels_train.csv", "store_master.csv",
                 "issue_taxonomy.csv", "week_calendar.csv"):
        src = os.path.join(pack["dir"], name)
        if name == "feedback.csv":
            fb = pd.read_csv(src, parse_dates=["created_at"])
            fb[fb.created_at < cutoff].to_csv(os.path.join(tmp, name), index=False)
        else:
            shutil.copy(src, os.path.join(tmp, name))
    return os.path.join(tmp, "feedback.csv")


def t2_causality(pack):
    week = week_for_date(pack["weeks"], "2026-08-17")
    full = detect.detect_week(pack, week.week_start)
    with tempfile.TemporaryDirectory() as tmp:
        trimmed = load_pack(_trimmed_pack(pack, week, tmp))
        trunc = detect.detect_week(trimmed, week.week_start)
    same = full.equals(trunc)
    check("T2 causality: truncated file gives identical flags", same,
          f"{len(full)} vs {len(trunc)} flags")


def t6_determinism(pack):
    week = week_for_date(pack["weeks"], "2026-07-13")
    a = detect.detect_week(pack, week.week_start)
    b = detect.detect_week(pack, week.week_start)
    check("T6 determinism: identical output on rerun", a.equals(b))


def t13_chain_event(pack):
    """2026-08-10 is a chain-wide app/promo surge (measured: 1,989 rows, in_app 734).

    The detector must not spend its week on that type at many stores at once.
    """
    week = week_for_date(pack["weeks"], "2026-08-10")
    flags = detect.detect_week(pack, week.week_start)
    chain_type = int((flags["issue_type_id"] == "IT26").sum()) if len(flags) else 0
    check("T13 chain-wide event does not flood the week with IT26", chain_type <= 1,
          f"{chain_type} IT26 flag(s) of {len(flags)}")


def t4_no_hardcode():
    banned = re.compile(r"\b(ST-[A-Z0-9]{5}|FB-[A-Z0-9]{8}|202[5-9]-\d{2}-\d{2})\b")
    for name in ("detect.py", "classify.py"):
        path = os.path.join(ROOT, "FULL_CODE", name)
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        hits = banned.findall(text)
        check(f"T4 no hard-coded ids/dates in {name}", not hits, str(hits[:5]))


def t_cat(pack, sub_dir, full: bool):
    _, flags_p, _ = _submission_paths(sub_dir)
    if not os.path.exists(flags_p):
        check("T-cat detector reproduces submitted flags", False, "no submitted flags")
        return
    submitted = pd.read_csv(flags_p, dtype={"as_of_week_start": str, "store_id": str})
    weeks = pack["weeks"].sort_values("week_start")
    chosen = weeks if full else weeks.tail(3)
    produced = []
    for wk in chosen.itertuples():
        flags = detect.detect_week(pack, wk.week_start)
        produced.append(flags)
    produced = pd.concat(produced, ignore_index=True) if produced else pd.DataFrame(columns=FLAG_COLUMNS)
    truth = submitted[submitted.as_of_week_start.isin(chosen.week_start.dt.date.astype(str))]
    same = produced.reset_index(drop=True).equals(truth.reset_index(drop=True))
    check(f"T-cat detector output == submitted flags ({len(chosen)} weeks)", same,
          f"{len(produced)} produced vs {len(truth)} submitted")


def t5_runtime(pack):
    week = week_for_date(pack["weeks"], "2026-09-21")
    t0 = time.time()
    detect.detect_week(pack, week.week_start)
    secs = time.time() - t0
    check("T5 one week under 10 minutes", secs < 600, f"{secs:.1f}s")


def t_actionable(pack, sub_dir):
    """Actionable = 1 iff real issue, specific, and routable (code-enforced gates)."""
    df = pd.DataFrame(
        {
            "store_att": [None, "ST-ANY", None, "ST-ANY"],
            "text_norm": ["order issue"] * 4,
        }
    )
    issue = np.array(["IT15", "IT15", "IT24", "NI01"])
    _, act = classify.resolve(issue, np.array(["low"] * 4), np.ones(4), df, pack["taxonomy"])
    expected = [0, 1, 1, 0]
    check(
        "T-actionable code gates: real / routable / store-or-order-type",
        act.tolist() == expected,
        f"got {act.tolist()}, expected {expected}",
    )

    preds_p, _, _ = _submission_paths(sub_dir)
    if not os.path.exists(preds_p):
        check("T-actionable submission respects gates", False, "predictions missing")
        return
    preds = pd.read_csv(preds_p)
    fb = attribute_stores(attach_weeks(pack["feedback"], pack["weeks"]), pack["stores"])
    j = preds.merge(fb[["feedback_id", "store_att"]], on="feedback_id", how="left")
    on = j[j["actionable"] == 1]
    bad_ni = on["issue_type_id"].str.startswith("NI")
    routable = on["store_att"].notna() | on["issue_type_id"].isin(ROUTABLE_TYPES)
    check(
        "T-actionable submission: no NI or non-routable actionable=1",
        not bad_ni.any() and bool(routable.all()),
        f"{int(bad_ni.sum())} NI, {int((~routable).sum())} non-routable",
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/feedback.csv")
    ap.add_argument("--submission", default="submission")
    ap.add_argument("--full", action="store_true", help="run the full 26-week T-cat replay")
    args = ap.parse_args()

    pack = load_pack(args.data)
    res = t1_schema(pack, args.submission)
    t10_budget(res[1] if res else pd.DataFrame(columns=FLAG_COLUMNS), pack["weeks"])
    t8_evidence(pack)
    t4_no_hardcode()
    t2_causality(pack)
    t6_determinism(pack)
    t13_chain_event(pack)
    t5_runtime(pack)
    t_actionable(pack, args.submission)
    t_cat(pack, args.submission, args.full)

    failed = [r for r in RESULTS if not r[1]]
    print(f"\n{len(RESULTS)-len(failed)}/{len(RESULTS)} checks passed")
    if failed:
        for name, _, detail in failed:
            print(f"  FAILED {name}: {detail}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
