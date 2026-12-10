"""Round 3: pick C per target on the forward split (text-only features, as chosen)."""
import os
import sys

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from scipy import sparse

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from FULL_CODE.utils.core import SEV_ORDER, attach_weeks, load_pack

pack = load_pack("data/feedback.csv")
fb = attach_weeks(pack["feedback"], pack["weeks"])
lab = pack["labels"].merge(fb, on="feedback_id")
tr = (lab.week_index <= 10).to_numpy()
te = ~tr

word = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, lowercase=False,
                       max_features=200_000).fit(fb.text_norm)
char = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=3, sublinear_tf=True,
                       lowercase=False, max_features=200_000).fit(fb.text_norm)
X = sparse.hstack([word.transform(lab.text_norm), char.transform(lab.text_norm)], format="csr")

floor = dict(zip(pack["taxonomy"].issue_type_id, pack["taxonomy"].policy_severity_floor))


def report(target, Cs, avg, label):
    for C in Cs:
        clf = LogisticRegression(C=C, max_iter=2000, class_weight="balanced").fit(X[tr], lab[target][tr])
        p = clf.predict(X[te])
        if avg == "binary":
            p = p.astype(int)
            sc = f1_score(lab[target][te].astype(int), p, average="binary")
        else:
            sc = f1_score(lab[target][te], p, average=avg)
        print(f"{label} C={C}: {sc:.4f}")


report("issue_type_id", [8, 16, 24, 32], "macro", "issue macro")
report("severity", [2, 4, 8], "weighted", "severity weighted")
report("actionable", [2, 4, 8], "binary", "actionable")
