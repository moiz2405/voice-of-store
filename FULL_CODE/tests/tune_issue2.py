"""Round 2: which metadata block (if any) helps, and at what C."""
import os
import sys

import numpy as np
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from FULL_CODE.utils.core import attach_weeks, load_pack
from FULL_CODE.utils.features import meta_matrix

pack = load_pack("data/feedback.csv")
fb = attach_weeks(pack["feedback"], pack["weeks"])
lab = pack["labels"].merge(fb, on="feedback_id")
tr = (lab.week_index <= 10).to_numpy()
te = ~tr
y_tr, y_te = lab.issue_type_id[tr], lab.issue_type_id[te]

word = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, lowercase=False,
                       max_features=200_000).fit(fb.text_norm)
char = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=3, sublinear_tf=True,
                       lowercase=False, max_features=200_000).fit(fb.text_norm)
base = sparse.hstack([word.transform(lab.text_norm), char.transform(lab.text_norm)], format="csr")

meta = meta_matrix(lab)
scaled = StandardScaler(with_mean=False).fit_transform(meta)
chan = meta_matrix(lab)[:, :4]  # channel one-hot is the first four columns

for name, extra, C in [
    ("no meta       C=8", None, 8),
    ("channel only  C=8", chan, 8),
    ("scaled meta   C=8", scaled, 8),
    ("scaled meta   C=16", scaled, 16),
    ("no meta       C=16", None, 16),
    ("channel only  C=16", chan, 16),
]:
    X = base if extra is None else sparse.hstack([base, extra], format="csr")
    clf = LogisticRegression(C=C, max_iter=1500, class_weight="balanced").fit(X[tr], y_tr)
    p = clf.predict(X[te])
    print(f"{name}: macro-F1 {f1_score(y_te, p, average='macro'):.4f}  acc {(p == y_te).mean():.4f}")
