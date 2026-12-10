"""Model-selection experiment for the issue classifier (T9 gate).

Fixes the split: train weeks 1-10, test weeks 11-13. Prints macro-F1 per variant so
the choice is measured, not asserted. Run: python FULL_CODE/tests/tune_issue.py
"""
import os
import sys

import numpy as np
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from FULL_CODE.utils.core import attach_weeks, load_pack
from FULL_CODE.utils.features import fit_features, meta_matrix, transform_features


def word_vec(min_df=2, max_features=200_000):
    return TfidfVectorizer(ngram_range=(1, 2), min_df=min_df, sublinear_tf=True,
                           lowercase=False, max_features=max_features)


def char_vec(min_df=3, max_features=200_000):
    return TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=min_df,
                           sublinear_tf=True, lowercase=False, max_features=max_features)


pack = load_pack("data/feedback.csv")
fb = attach_weeks(pack["feedback"], pack["weeks"])
lab = pack["labels"].merge(fb, on="feedback_id")
tr = (lab.week_index <= 10).to_numpy()
te = ~tr
y_tr, y_te = lab.issue_type_id[tr], lab.issue_type_id[te]

word_all = word_vec().fit(fb.text_norm)
char_all = char_vec().fit(fb.text_norm)
meta_all = meta_matrix(fb)
meta_lab = meta_matrix(lab)

variants = {
    "word            C=8": (sparse.hstack([word_all.transform(lab.text_norm)], format="csr"), 8),
    "word+meta       C=8": (sparse.hstack([word_all.transform(lab.text_norm), meta_lab], format="csr"), 8),
    "word+char       C=8": (sparse.hstack([word_all.transform(lab.text_norm),
                                           char_all.transform(lab.text_norm)], format="csr"), 8),
    "word+char+meta  C=8": (sparse.hstack([word_all.transform(lab.text_norm),
                                           char_all.transform(lab.text_norm), meta_lab], format="csr"), 8),
    "word+char+meta  C=2": (sparse.hstack([word_all.transform(lab.text_norm),
                                           char_all.transform(lab.text_norm), meta_lab], format="csr"), 2),
    "word+char+meta  C=4": (sparse.hstack([word_all.transform(lab.text_norm),
                                           char_all.transform(lab.text_norm), meta_lab], format="csr"), 4),
}
for name, (X, C) in variants.items():
    clf = LogisticRegression(C=C, max_iter=1500, class_weight="balanced").fit(X[tr], y_tr)
    p = clf.predict(X[te])
    print(f"{name}: macro-F1 {f1_score(y_te, p, average='macro'):.4f}  acc {(p == y_te).mean():.4f}")

# does fitting the vectoriser on the labelled rows only beat fitting it on all text?
vw = word_vec().fit(lab.text_norm[tr])
vc = char_vec().fit(lab.text_norm[tr])
Xtr = sparse.hstack([vw.transform(lab.text_norm[tr]), vc.transform(lab.text_norm[tr]), meta_lab[tr]], format="csr")
Xte = sparse.hstack([vw.transform(lab.text_norm[te]), vc.transform(lab.text_norm[te]), meta_lab[te]], format="csr")
clf = LogisticRegression(C=8, max_iter=1500, class_weight="balanced").fit(Xtr, y_tr)
print(f"train-only vocab C=8: macro-F1 {f1_score(y_te, clf.predict(Xte), average='macro'):.4f}")

