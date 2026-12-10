"""Evidence probe for the emerging-issue detector.

Prints, for the public worked example and for every store-week whose total volume is
an outlier, the weekly counts of the issue themes that move. This is the evidence behind
the detector design in PLAN.md §5.2 and the offline sensitivity targets in §8 (T11).

It is deliberately NOT a label source and NOT used to place flags: it builds hypotheses
about where the general detector must or must not fire.

Usage: python analysis/incident_probe.py [--data DIR]
"""
import argparse
import sys

import numpy as np
import pandas as pd

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
pd.set_option("display.width", 250)
pd.set_option("display.max_colwidth", 200)

ap = argparse.ArgumentParser()
ap.add_argument("--data", default="data")
a = ap.parse_args()
D = a.data

fb = pd.read_csv(f"{D}/feedback.csv", parse_dates=["created_at"])
lb = pd.read_csv(f"{D}/feedback_labels_train.csv")
sm = pd.read_csv(f"{D}/store_master.csv").set_index("store_id")
fb["week"] = fb.created_at.dt.to_period("W-SUN").dt.start_time

# crude theme lexicon: used only to *observe* which weeks move, never as the classifier
THEMES = {
    "IT04": r"abuse|gaali|chillar|change rak|misconduct|harass|cheat",
    "IT06": r"cockroach|pest|worm|insect|keeda|hygiene|chuha|rat ",
    "IT10": r"frzr|freezer|compressor|chiller|cold chain|ice melt|not cooling",
    "IT14": r"out of stock|khaali|khatam|oos|empty shelf|never in stock",
    "IT15": r"rotten|stale|not fresh|wilted|black spot",
    "IT19": r"price tag|shelf price|billed more|old price",
    "IT26": r"app (?:crash|down|stuck)|login|otp|website stuck",
}

print("### Public worked example: IT17 @ ST-D69EG, onset 2026-04-27, naive 2026-05-18")
s = fb[fb.store_id == "ST-D69EG"].copy()
s = s.merge(lb[["feedback_id", "issue_type_id"]], on="feedback_id", how="left")
t = pd.DataFrame({"volume": s.groupby("week").size()})
t["labelled_IT17"] = s[s.issue_type_id == "IT17"].groupby("week").size()
t["insect_lexicon"] = s[s.text.str.contains(THEMES["IT06"], case=False, regex=True, na=False)].groupby("week").size()
t = t.fillna(0).astype(int)
t = t[(t.index >= "2026-04-06") & (t.index <= "2026-06-22")]
print(t.to_string())
print("\n-> volume peaks 2026-05-18; the 2-evidence rule needs >=2 candidate records in the week,")
print("   which this store only reaches from 2026-05-11 (3 candidate records). Onset-week (+3 lead)")
print("   is therefore not reachable for this incident: +1 is the realistic ceiling.")

print("\n### Store-week total-volume outliers (ratio to store median, latest 26 weeks)")
vc = fb.dropna(subset=["store_id"]).groupby(["store_id", "week"]).size().rename("n").reset_index()
vc["med"] = vc.store_id.map(vc.groupby("store_id").n.median())
vc["ratio"] = vc.n / vc.med
top = vc[(vc.ratio >= 1.8) & (vc.n >= 8)].sort_values("ratio", ascending=False)
for _, r in top.iterrows():
    sub = fb[(fb.store_id == r.store_id) & (fb.week == r.week)]
    hits = {k: int(sub.text.str.contains(v, case=False, regex=True, na=False).sum()) for k, v in THEMES.items()}
    hits = {k: v for k, v in hits.items() if v >= 2}
    print(f"{r.store_id} {r.week:%Y-%m-%d} vol={r.n:>3} x{r.ratio:.2f} {sm.loc[r.store_id, 'store_name'][:34]:34s} {hits}")

print("\n### Theme trajectories at the burst stores")
for sid in ["ST-D69EG", "ST-KXEU6", "ST-01XF3", "ST-EVSEI"]:
    s = fb[fb.store_id == sid]
    agg = {"vol": s.groupby("week").size()}
    for k, v in THEMES.items():
        c = s[s.text.str.contains(v, case=False, regex=True, na=False)].groupby("week").size()
        agg[k] = c
    t = pd.DataFrame(agg).fillna(0).astype(int)
    moving = [c for c in t.columns if c != "vol" and t[c].max() >= 3]
    print(f"\n-- {sid} {sm.loc[sid, 'store_name']} ({sm.loc[sid, 'format']}, {sm.loc[sid, 'region']})")
    print(t[["vol"] + moving].T.to_string())

