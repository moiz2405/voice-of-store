"""Why do k=2 injections fail? Instrument one case end to end."""
import os
import random
import shutil
import sys
import tempfile

import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.insert(0, ROOT)

from FULL_CODE import classify, detect
from FULL_CODE.utils.core import attach_weeks, attribute_stores, load_pack, week_for_date

pack = load_pack("data/feedback.csv")
labels = pack["labels"]
fb = pack["feedback"]

store_id, week_str, itype, k = "ST-D69EG", "2026-07-06", "IT18", 2
pool = labels[labels.issue_type_id == itype].merge(fb[["feedback_id", "text"]], on="feedback_id")["text"].tolist()
rng = random.Random(3)
week = week_for_date(pack["weeks"], week_str)

with tempfile.TemporaryDirectory() as tmp:
    for name in ("feedback.csv", "feedback_labels_train.csv", "store_master.csv",
                 "issue_taxonomy.csv", "week_calendar.csv"):
        shutil.copy(os.path.join(pack["dir"], name), os.path.join(tmp, name))
    rows = [{
        "feedback_id": f"FB-INJX{i}", "channel": rng.choice(["online_review", "in_app"]),
        "created_at": week.week_start + pd.Timedelta(days=i, hours=12),
        "store_id": store_id, "rating": None, "text": rng.choice(pool),
    } for i in range(k)]
    pd.concat([fb, pd.DataFrame(rows)], ignore_index=True).to_csv(os.path.join(tmp, "feedback.csv"), index=False)

    p = load_pack(os.path.join(tmp, "feedback.csv"))
    f = attribute_stores(attach_weeks(p["feedback"], p["weeks"]), p["stores"])
    f = f[f["created_at"] < week.week_end + pd.Timedelta(days=1)].reset_index(drop=True)
    model = classify.load()
    preds = classify.predict(p, model, fb=f)
    proba = preds.attrs["proba"]
    f = f.assign(issue_type_id=preds["issue_type_id"].to_numpy(), confidence=preds["confidence"].to_numpy())
    it = [c for c in proba.columns if c.startswith("IT")]
    cells = detect._cell_table(f, proba, it)
    wv = f.groupby(["store_att", "week_start"]).size().rename("n").reset_index()
    scored = detect._score_week(cells, wv, f, week.week_start, dict(zip(p["stores"].store_id, p["stores"]["format"])))

    print("injected rows and their predictions:")
    print(f[f.feedback_id.str.startswith("FB-INJX")][["feedback_id", "issue_type_id", "confidence", "text"]].to_string(index=False))
    cell = cells[(cells.store_att == store_id) & (cells.week_start == week.week_start) & (cells.type == itype)]
    print("\ncell counts:\n", cell.to_string(index=False))
    row = scored[(scored.store_att == store_id) & (scored.type == itype)] if len(scored) else scored
    print("\nscored row:\n", row[["store_att", "type", "n_soft", "n_hard", "excess", "p", "pct", "score"]].to_string(index=False) if len(row) else "  not a candidate")
    print("\nthresholds: MIN_SOFT %.2f MIN_HARD %d" % (detect.MIN_SOFT_COUNT, detect.MIN_HARD_EVIDENCE))
    print("\ntop 5 candidates that week:")
    if len(scored):
        print(scored.head(5)[["store_att", "type", "n_soft", "n_hard", "excess", "p", "pct"]].to_string(index=False))


