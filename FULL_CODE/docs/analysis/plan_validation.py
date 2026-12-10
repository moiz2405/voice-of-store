"""Validate the two red-team claims that change the plan.

A. Is 0.897 optimistic?  Train weeks 1-10 -> test weeks 11-13 (forward holdout).
B. Does a global p-value ranking starve Express stores, and does a past-only
   chain baseline fail to suppress the 2026-08-10 chain-wide event?

Usage: python analysis/plan_validation.py [--data DIR]
"""
import argparse
import re
import sys

import numpy as np
import pandas as pd
from scipy.stats import poisson
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.pipeline import make_union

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
fb["week"] = fb.created_at.dt.to_period("W-SUN").dt.start_time
fb["txt"] = fb.text.str.lower()
ORDER = {"low": 0, "medium": 1, "high": 2, "critical": 3}


def feats():
    return make_union(
        TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True),
        TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=3, sublinear_tf=True),
    )


j = lb.merge(fb[["feedback_id", "week", "txt"]], on="feedback_id")

print("### A. Chronological holdout vs random CV")
for name, tr_mask, te_mask in [
    ("forward  (train w1-10, test w11-13)", j.week <= "2026-06-07", j.week >= "2026-06-08"),
    ("backward (train w4-13, test w1-3)", j.week >= "2026-04-20", j.week <= "2026-04-19"),
]:
    tr, te = j[tr_mask], j[te_mask]
    v = feats()
    Xtr = v.fit_transform(tr.txt)
    Xte = v.transform(te.txt)
    res = {}
    for target, key in [("issue_type_id", "issue"), ("severity", "sev"), ("actionable", "act")]:
        clf = LogisticRegression(C=8 if key == "issue" else 4, max_iter=1500, class_weight="balanced")
        clf.fit(Xtr, tr[target].astype(str) if key != "act" else tr[target].astype(int))
        pred = clf.predict(Xte)
        y = te[target].astype(str) if key != "act" else te[target].astype(int)
        avg = "binary" if key == "act" else ("macro" if key == "issue" else "weighted")
        res[key] = f1_score(y, pred, average=avg)
        if key == "sev":
            floor = te.issue_type_id.map(dict(zip(tx.issue_type_id, tx.policy_severity_floor)))
            fixed = [p if ORDER[p] >= ORDER[f] else f for p, f in zip(pred, floor)]
            res["sev_floor"] = f1_score(y, fixed, average="weighted")
    comp = 0.5 * res["issue"] + 0.25 * res["sev"] + 0.25 * res["act"]
    comp_f = 0.5 * res["issue"] + 0.25 * res["sev_floor"] + 0.25 * res["act"]
    print(f"{name}: n_test={len(te)}  issue={res['issue']:.4f}  sev={res['sev']:.4f} "
          f"(floor {res['sev_floor']:.4f})  act={res['act']:.4f}  composite={comp:.4f} (floor {comp_f:.4f})")

print("\n### B. Detector ranking experiment (causal, weeks 14-26)")
# model trained only on weeks 1-13 labels (what we would really have)
tr = j[j.week <= "2026-06-07"]
v = feats()
X = v.fit_transform(tr.txt)
clf = LogisticRegression(C=8, max_iter=1500, class_weight="balanced").fit(X, tr.issue_type_id)
classes = clf.classes_
P = clf.predict_proba(v.transform(fb.txt))
fb["argmax"] = classes[P.argmax(1)]
prob = pd.DataFrame(P, columns=classes, index=fb.index)
prob = prob[[c for c in classes if c.startswith("IT")]]  # NI* never flagged

# store attribution: store_id, else locality named in text
loc_map = {}
for r in sm.itertuples():
    loc = re.sub(r"^Saffron (Hyper|Market|Express) ", "", r.store_name)
    loc_map[loc.lower()] = r.store_id
pat = re.compile("|".join(re.escape(k) for k in sorted(loc_map, key=len, reverse=True)))
fb["store_att"] = fb.store_id
need = fb.store_att.isna()
found = fb.loc[need, "txt"].map(lambda s: loc_map.get(m.group(0)) if (m := pat.search(s)) else None)
fb.loc[need, "store_att"] = found
fmt = sm.set_index("store_id").format
fb["format"] = fb.store_att.map(fmt)
print(f"store attributed rows: {fb.store_att.notna().sum()} / {len(fb)} ({fb.store_att.notna().mean():.1%})")

soft = prob.sum(0)  # placeholder to keep columns aligned
data = fb[fb.store_att.notna()].copy()
data["_row"] = np.arange(len(data))
Pm = prob.loc[data.index]
data["n_soft_total"] = np.nan
long = []
for c in prob.columns:
    tmp = data[["store_att", "week", "format", "argmax"]].copy()
    tmp["type"] = c
    tmp["p_t"] = Pm[c].values
    long.append(tmp)
cell = pd.concat(long)
cell = cell[cell.p_t > 0.02]
g = cell.groupby(["store_att", "week", "format", "type"]).agg(
    n_soft=("p_t", "sum"), n_hard=("argmax", lambda s: None)).reset_index()
hard = cell[cell.argmax == cell.type].groupby(["store_att", "week", "format", "type"]).size().rename("n_hard")
g = g.drop(columns="n_hard").join(hard, on=["store_att", "week", "format", "type"]).fillna({"n_hard": 0})
vol = data.groupby(["store_att", "week"]).size().rename("N").reset_index()
g = g.merge(vol, on=["store_att", "week"])
g = g[(g.n_hard >= 2) & (g.n_soft >= 1.8)]

weeks = sorted(w for w in fb.week.unique() if w >= pd.Timestamp("2026-06-29"))
def score_cells(g, chain_mode):
    out = []
    for w in weeks:
        cur = g[g.week == w]
        if cur.empty:
            continue
        hist = cell[(cell.week < w)]
        base = hist.groupby(["format", "type"]).p_t.sum()
        for r in cur.itertuples():
            denom = hist[hist.format == r.format].shape[0] * 1.0 + 1.0
            b = (base.get((r.format, r.type), 0.0) + 0.5) / denom
            lam = max(r.N * max(b, 1e-4), 0.05)
            p = poisson.sf(r.n_soft - 1, lam)
            if chain_mode == "past":
                chain = cell[(cell.week < w) & (cell.type == r.type)].p_t.sum() / max(hist.shape[0], 1)
            else:
                this_wk = cell[cell.week == w]
                chain = this_wk[this_wk.type == r.type].p_t.sum() / max(this_wk.shape[0], 1)
            ratio = (r.n_soft / r.N) / max(chain, 1e-4)
            out.append(dict(week=w, store=r.store_att, type=r.type, fmt=r.format, N=r.N,
                            n_soft=r.n_soft, n_hard=r.n_hard, p=p,
                            score=-np.log10(max(p, 1e-300)) * np.log1p(r.n_soft),
                            excess=ratio))
        # contemporaneous control: drop cells whose local share is not above the chain share
    df = pd.DataFrame(out)
    if chain_mode == "same_week":
        df = df[df.excess >= 1.5]
    return df

for mode in ["past", "same_week"]:
    d = score_cells(g, mode)
    picks = d.sort_values("score", ascending=False).groupby("week").head(3)
    print(f"\n-- chain_mode={mode}: {len(picks)} flags over {len(weeks)} weeks, "
          f"{picks.groupby('week').size().mean():.2f}/week")
    print("   format mix of picks:\n" + picks.fmt.value_counts().to_string())
    aug = picks[picks.week == "2026-08-10"]
    print(f"   flags on 2026-08-10: {len(aug)} -> {aug[['store', 'type', 'n_hard', 'excess']].to_dict('records')}")

# per-format percentile ranking (the proposed fix)
d = score_cells(g, "same_week")
d["pct"] = d.groupby(["week", "fmt"]).score.rank(pct=True)
picks2 = d.sort_values("pct", ascending=False).groupby("week").head(3)
print(f"\n-- percentile-within-format ranking: {len(picks2)} flags, format mix:\n"
      + picks2.fmt.value_counts().to_string())
print("   flags on 2026-08-10:", len(picks2[picks2.week == "2026-08-10"]))

print("\n### D. Chain-wide guard: suppress a type entirely in weeks where the whole chain moved")
chain = cell.groupby(["week", "type"]).p_t.sum().unstack(fill_value=0)
z = (chain - chain.rolling(8, min_periods=3).mean().shift(1)) / \
    np.maximum.reduce([chain.rolling(8, min_periods=3).std().shift(1).values,
                       np.sqrt(chain.rolling(8, min_periods=3).mean().shift(1).values),
                       np.ones_like(chain.values)])
z = pd.DataFrame(z, index=chain.index, columns=chain.columns)
zt = z.stack().rename("z").reset_index()
zt = zt[zt.week >= "2026-06-29"].sort_values("z", ascending=False)
print("highest chain-wide z in weeks 14-26:\n" + zt.head(6).to_string(index=False))

guard = {(r.week, r.type) for r in zt.itertuples() if r.z >= 3}
print(f"guarded (week,type) pairs: {len(guard)}")
chain_hard = cell[cell.argmax == cell.type].groupby(["week", "type"]).size().unstack(fill_value=0)
guard2 = {(r.week, r.type) for r in zt.itertuples()
          if r.z >= 3 and chain_hard.reindex(columns=[r.type], fill_value=0).loc[r.week, r.type] >= 15}
print(f"guarded with absolute-volume floor (>=15 chain records): {len(guard2)} "
      f"-> {sorted((str(w)[:10], t) for w, t in guard2)}")
d3 = score_cells(g, "same_week")
d3["guarded"] = [(w, t) in guard2 for w, t in zip(d3.week, d3.type)]
after = d3[~d3.guarded].sort_values(["week", "score"], ascending=[True, False])
picks, seen = [], set()
for w, grp in after.groupby("week"):
    k = 0
    for r in grp.itertuples():
        if (r.store, r.type) in seen:
            continue
        picks.append({c: getattr(r, c) for c in ["week", "store", "type", "fmt", "score"]})
        seen.add((r.store, r.type))
        k += 1
        if k == 3:
            break
picks3 = pd.DataFrame(picks)
print(f"picks after guard+dedupe: {len(picks3)} flags ({len(picks3)/13:.2f}/week), format mix:\n"
      + picks3.fmt.value_counts().to_string())
print("flags on 2026-08-10 after guard:", len(picks3[picks3.week == "2026-08-10"]),
      picks3[picks3.week == "2026-08-10"][["store", "type"]].values.tolist())

for label, sid, typ in [("KXEU6/IT10", "ST-KXEU6", "IT10"), ("01XF3/IT04", "ST-01XF3", "IT04"),
                        ("D69EG/IT17", "ST-D69EG", "IT17"), ("EVSEI/IT06", "ST-EVSEI", "IT06")]:
    hit = picks3[(picks3.store == sid) & (picks3.type == typ)]
    print(f"  {label}: picked {len(hit)}x " + (f"first={hit.week.min():%Y-%m-%d}" if len(hit) else "(never)"))

print("\n### C. Novelty / persistence base rates (weeks 14-26 cells, n>=2)")
c2 = g[g.week >= "2026-06-29"]
idx = set(zip(c2.store_att, c2.week, c2.type))
novel = sum(1 for s, w, t in zip(c2.store_att, c2.week, c2.type)
            if (s, w - pd.Timedelta(days=7), t) not in idx and (s, w - pd.Timedelta(days=14), t) not in idx)
print(f"cells n>=2: {len(c2)}, novel (no same cell in prior 2 weeks): {novel} ({novel/len(c2):.1%})")
persist = np.mean([(s, w + pd.Timedelta(days=7), t) in idx for s, w, t in zip(c2.store_att, c2.week, c2.type)])
print(f"P(cell present next week | n>=2 this week) = {persist:.3f}")
