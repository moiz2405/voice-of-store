import argparse
import os
import sys
import time

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_union
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import f1_score, classification_report

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
ap = argparse.ArgumentParser()
ap.add_argument("--data", default="data")
D = ap.parse_args().data
fb = pd.read_csv(os.path.join(D, "feedback.csv"), parse_dates=["created_at"])
lb = pd.read_csv(os.path.join(D, "feedback_labels_train.csv"))
tx = pd.read_csv(os.path.join(D, "issue_taxonomy.csv"))

j = lb.merge(fb, on='feedback_id')
j['txt'] = j.text.str.lower()
print('n', len(j))

from sklearn.base import clone
vec = make_union(
    TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, max_features=200000),
    TfidfVectorizer(analyzer='char_wb', ngram_range=(2, 5), min_df=3, sublinear_tf=True, max_features=200000),
)
skf = StratifiedKFold(5, shuffle=True, random_state=0)

def cv(y, clf, name):
    oof = np.empty(len(y), dtype=object)
    for tr, te in skf.split(j, y):
        v = clone(vec); Xtr = v.fit_transform(j.txt.iloc[tr]); Xte = v.transform(j.txt.iloc[te])
        c = clone(clf); c.fit(Xtr, y.iloc[tr])
        oof[te] = c.predict(Xte)
    if name == 'act':
        oof = oof.astype(int)
    if name == 'sev':
        print(name, 'weighted-F1', round(f1_score(y, oof, average='weighted'), 4))
    else:
        print(name, 'macro-F1', round(f1_score(y, oof, average='binary' if name == 'act' else 'macro'), 4),
              'acc', round((oof == y).mean(), 4))
    return oof

t0 = time.time()
it = cv(j.issue_type_id, LogisticRegression(C=8, max_iter=2000, class_weight='balanced'), 'issue')
sev = cv(j.severity, LogisticRegression(C=4, max_iter=2000, class_weight='balanced'), 'sev')
act = cv(j.actionable.astype(int), LogisticRegression(C=4, max_iter=2000, class_weight='balanced'), 'act')
print('elapsed', round(time.time() - t0, 1))
print('\nissue report:\n', classification_report(j.issue_type_id, it, zero_division=0)[:2500])

# combined estimate with the scoring formula
print('\n=== composite estimate (train, 5-fold OOF) ===')
mi = f1_score(j.issue_type_id, it, average='macro')
ms = f1_score(j.severity, sev, average='weighted')
ma = f1_score(j.actionable.astype(int), act)
print('macroF1(issue)', round(mi, 4), 'wF1(sev)', round(ms, 4), 'F1(act)', round(ma, 4))
print('classification =', round(.5 * mi + .25 * ms + .25 * ma, 4))

# severity floor analysis
ordr = {'low': 0, 'medium': 1, 'high': 2, 'critical': 3}
pred_floor = j.issue_type_id.map(dict(zip(tx.issue_type_id, tx.policy_severity_floor)))
sev_floor = np.where(np.array([ordr[s] for s in pred_floor]) > np.array([ordr[s] for s in sev]),
                     pred_floor, sev)
print('floor-corrected wF1(sev)', round(f1_score(j.severity, sev_floor, average='weighted'), 4))

# text-based detection of test-half bursts using the classifier's own predictions
v = clone(vec); Xall = v.fit_transform(j.txt)
c = LogisticRegression(C=8, max_iter=2000, class_weight='balanced').fit(Xall, j.issue_type_id)
fb['p'] = c.predict(v.transform(fb.text.str.lower()))
fb['week'] = fb.created_at.dt.to_period('W-SUN').apply(lambda p: p.start_time)
sub = fb[fb.week >= '2026-06-29']
g = sub.groupby(['store_id', 'week', 'p']).size().rename('n').reset_index().dropna(subset=['store_id'])
base = sub.groupby(['store_id', 'p']).size().div(13).rename('per_wk')
g = g.join(base, on=['store_id', 'p'])
g['lift'] = g.n / g.per_wk.clip(lower=0.5)
print('\n=== top predicted (store,week,type) cells in test half by lift (n>=2) ===')
print(g[g.n >= 2].sort_values('lift', ascending=False).head(25).to_string())


