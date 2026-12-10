"""Reproduce every structural fact quoted in PLAN.md / DATA_FACTS.md.

Usage:  python analysis/verify_pack.py [--data DIR]
Exit code 0 = all asserted facts hold.
"""
import argparse
import re
import sys

import numpy as np
import pandas as pd

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ap = argparse.ArgumentParser()
ap.add_argument("--data", default="data")
a = ap.parse_args()
D = a.data

fb = pd.read_csv(f"{D}/feedback.csv", parse_dates=["created_at"])
lb = pd.read_csv(f"{D}/feedback_labels_train.csv")
tx = pd.read_csv(f"{D}/issue_taxonomy.csv")
sm = pd.read_csv(f"{D}/store_master.csv")
wc = pd.read_csv(f"{D}/week_calendar.csv", parse_dates=["week_start", "week_end"])
em = pd.read_csv(f"{D}/emerging_incidents_train.csv")

checks = []


def check(name, got, want, tol=0):
    ok = (abs(got - want) <= tol) if isinstance(want, (int, float)) else (got == want)
    checks.append((name, got, want, ok))
    print(f"{'PASS' if ok else 'FAIL'}  {name}: {got!r} (expected {want!r})")


print("\n## 1. Shape and integrity")
check("feedback rows", len(fb), 39769)
check("unique feedback_id", fb.feedback_id.nunique(), 39769)
check("stores", sm.store_id.nunique(), 60)
check("weeks", wc.week_index.nunique(), 26)
check("date min", str(fb.created_at.min().date()), "2026-03-30")
check("date max", str(fb.created_at.max().date()), "2026-09-27")
check("label rows", len(lb), 3000)
check("all label ids in feedback", bool(lb.feedback_id.isin(fb.feedback_id).all()), True)
check("taxonomy rows", len(tx), 33)
check("emerging train rows", len(em), 1)
check("column set", set(fb.columns), {"feedback_id", "channel", "created_at", "store_id", "rating", "text"})

print("\n## 2. Channel / missingness")
ch = fb.channel.value_counts()
for k, v in {"in_app": 13340, "online_review": 9602, "call_centre_ticket": 8480, "staff_shift_note": 8347}.items():
    check(f"channel {k}", int(ch[k]), v)
check("store_id missing rows", int(fb.store_id.isna().sum()), 10999)
for c, want in {"in_app": 0.4496, "online_review": 0.3265, "call_centre_ticket": 0.2200, "staff_shift_note": 0.0}.items():
    got = fb.loc[fb.channel == c, "store_id"].isna().mean()
    check(f"store_id missing share {c}", round(float(got), 4), want, 0.001)
check("rating missing rows", int(fb.rating.isna().sum()), 17212)
check("rating missing share online_review", round(float(fb.loc[fb.channel == "online_review", "rating"].isna().mean()), 4), 0.04, 0.02)
check("text len median", int(fb.text.str.len().median()), 87)

print("\n## 3. Locality attribution")
loc = sm.store_name.str.replace(r"^Saffron (Hyper|Market|Express) ", "", regex=True)
check("localities unique", loc.nunique(), 60)
sub = [(x, y) for x in loc for y in loc if x != y and x.lower() in y.lower()]
check("no locality is substring of another", len(sub), 0)
miss = fb[fb.store_id.isna()]
pat = "|".join(re.escape(x) for x in loc)
named = miss.text.str.contains(pat, case=False, regex=True, na=False)
check("missing-store rows naming a locality", int(named.sum()), 3652)
check("locality recovery rate", round(float(named.mean()), 4), 0.3321, 0.002)
cov = 1 - (fb.store_id.isna().mean() * (1 - named.mean()))
print(f"      effective store coverage = {cov:.3f}")

print("\n## 4. Label distributions")
check("NI actionable=1 rows", int(lb[lb.issue_type_id.str.startswith("NI")].actionable.sum()), 0)
check("min class size", int(lb.issue_type_id.value_counts().min()), 37)
check("max class size", int(lb.issue_type_id.value_counts().max()), 214)
check("severity low", int((lb.severity == "low").sum()), 1696)
check("severity critical", int((lb.severity == "critical").sum()), 41)
check("actionable 1", int((lb.actionable == 1).sum()), 1776)
ordr = {"low": 0, "medium": 1, "high": 2, "critical": 3}
mm = lb.merge(tx[["issue_type_id", "policy_severity_floor"]], on="issue_type_id")
viol = (mm.severity.map(ordr) < mm.policy_severity_floor.map(ordr)).sum()
check("severity floor violations", int(viol), 0)
g = lb.merge(fb[["feedback_id", "text"]], on="feedback_id")
d = g.groupby("text").issue_type_id.agg(n_types="nunique", n="count")
check("texts labelled >1 time", int((d.n > 1).sum()), 15)
check("texts with conflicting type", int((d.n_types > 1).sum()), 0)
check("labels store_id missing share", round(float(lb.merge(fb[["feedback_id", "store_id"]], on="feedback_id").store_id.isna().mean()), 4), 0.2483, 0.002)
prop = fb.text.isin(d.reset_index().text)
check("rows share a text with train labels", int(prop.sum()), 3392)

print("\n## 5. Volume structure")
fb["week"] = fb.created_at.dt.to_period("W-SUN").dt.start_time
cnt = fb.dropna(subset=["store_id"]).groupby("store_id").size().rename("n")
v = sm.set_index("store_id").join(cnt).fillna({"n": 0})
check("pearson footfall vs volume", round(float(v.avg_weekly_footfall.corr(v.n)), 3), 0.997, 0.002)
check("spearman footfall vs volume", round(float(v.avg_weekly_footfall.corr(v.n, method="spearman")), 3), 0.964, 0.002)
for fmt, want in {"Saffron Hyper": 42.8, "Saffron Market": 14.9, "Saffron Express": 5.9}.items():
    got = v[v.format == fmt].n.mean() / 26
    check(f"rows per store-week {fmt}", round(float(got), 1), want, 0.15)
wk = fb.groupby("week").size()
check("weekly volume median", int(wk.median()), 1506)
check("2026-08-10 volume", int(wk[pd.Timestamp("2026-08-10")]), 1989)
check("2026-08-10 in_app rows", int(((fb.week == "2026-08-10") & (fb.channel == "in_app")).sum()), 734)

print("\n## 6. Duplicate texts")
dup = fb.text.duplicated(keep=False)
check("rows in duplicate-text groups", int(dup.sum()), 1912)
check("redundant copies (beyond first)", int(fb.text.duplicated().sum()), 1265)
check("distinct duplicated texts", int(fb.loc[dup, "text"].nunique()), 647)
check("most repeated text count", int(fb.text.value_counts().iloc[0]), 33)

print("\n## 7. Public worked example")
r = em.iloc[0]
check("incident type", r.issue_type_id, "IT17")
check("incident store", r.store_ids, "ST-D69EG")
check("onset week", str(r.onset_week_start), "2026-04-27")
check("naive detect week", str(r.naive_detect_week_start), "2026-05-18")
check("store name", sm.set_index("store_id").loc["ST-D69EG", "store_name"], "Saffron Market Kankarbagh")
s = fb[fb.store_id == "ST-D69EG"].groupby("week").size()
check("store volume week 2026-05-18", int(s[pd.Timestamp("2026-05-18")]), 43)
check("store volume median", float(s.median()), 16.0)

print("\n## Summary")
bad = [c for c in checks if not c[3]]
print(f"{len(checks) - len(bad)}/{len(checks)} assertions pass")
for n, g, w, _ in bad:
    print(f"  FAILED {n}: got {g!r}, expected {w!r}")
sys.exit(1 if bad else 0)
