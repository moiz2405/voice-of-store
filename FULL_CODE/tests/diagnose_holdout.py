import os, sys
import numpy as np, pandas as pd
from sklearn.metrics import f1_score, classification_report
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from FULL_CODE.utils.core import load_pack
from FULL_CODE import classify

pack = load_pack("data/feedback.csv")
model = classify.load()
fb = classify.prepare(pack)
dl = pack["labels"].merge(fb, on="feedback_id", how="left")
wk = dl["week_index"].astype(float)
print("week quantiles:", wk.quantile([0.5, 0.7, 0.75, 0.8]).to_dict())
X = None
preds = classify.predict(pack, model, fb=fb)
pmap = dict(zip(preds.feedback_id, preds.issue_type_id))
dl["pred"] = dl.feedback_id.map(pmap)
for lo, hi in [(10, 13), (9, 13), (8, 13)]:
    m = wk > lo
    print(f"train w<= {lo} -> test w {lo+1}-13 n={m.sum()}",
          round(f1_score(dl.issue_type_id[m], dl.pred[m], average="macro"), 4),
          round(f1_score(dl.issue_type_id[m], dl.pred[m], average="weighted"), 4))
m = wk > 10
rep = classification_report(dl.issue_type_id[m], dl.pred[m], zero_division=0, output_dict=True)
zeros = {k: (v["support"], round(v["f1-score"], 2)) for k, v in rep.items() if isinstance(v, dict) and v["support"] and v["f1-score"] < 0.6}
print("weak classes on w11-13:", zeros)
print("n test", int(m.sum()), "accuracy", round((dl.issue_type_id[m] == dl.pred[m]).mean(), 4))
