"""Issue type / severity / actionable classifier for R5.

Chosen by measurement on a fixed forward holdout (weeks 1-10 -> 11-13), see
``FULL_CODE/tests/tune_issue*.py``:

* features: TF-IDF word(1,2) + char_wb(2,5) over the feedback text only. Metadata
  (channel, rating, length, store flags) measurably *hurt* macro-F1 (0.845 vs 0.890),
  because the text already encodes the channel and the raw metadata columns swamp the
  sparse norms. They are therefore not used.
* C = 24 issue, 8 severity, 8 actionable.
* severity is post-processed with the taxonomy's policy floor, exactly as the labels
  were produced, and harm cues promote high -> critical inside the risky types.
* actionable is 1 iff the record is a real issue (IT01-IT30), specific (the model's
  learned specificity score), and routable (store known via store_id/locality, or an
  order/app/payment/refund/loyalty type IT23-IT29).

    python FULL_CODE/classify.py --feedback data/feedback.csv --train
    python FULL_CODE/classify.py --feedback data/feedback.csv --out submission/R5_predictions.csv
"""
from __future__ import annotations

import argparse
import os
import sys
import warnings

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from FULL_CODE.utils.core import (
    NI_TYPES,
    PRED_COLUMNS,
    ROUTABLE_TYPES,
    SEV_ORDER,
    attribute_stores,
    attach_weeks,
    load_pack,
)
from FULL_CODE.utils.features import RISK_CUES, fit_features, transform_features

HERE = os.path.dirname(os.path.abspath(__file__))
ARTIFACT = os.path.join(HERE, "artifacts", "r5_clf.joblib")
ACTIONABLE_THRESHOLD = 0.5
CRITICAL_TYPES = ["IT04", "IT06", "IT08", "IT10", "IT16", "IT17", "IT18"]
C_ISSUE, C_SEVERITY, C_ACTIONABLE = 24, 8, 8


def prepare(pack: dict) -> pd.DataFrame:
    """Attach calendar weeks and store attribution to every feedback row."""
    fb = attach_weeks(pack["feedback"], pack["weeks"])
    return attribute_stores(fb, pack["stores"])


def apply_floor(severity: str, issue_type: str, taxonomy: pd.DataFrame) -> str:
    """severity = max(policy floor, impact) -- the label rule, in code.

    Not called: ``resolve`` implements the same floor inline via
    ``taxonomy.policy_severity_floor``.
    """
    row = taxonomy.loc[taxonomy.issue_type_id == issue_type, "policy_severity_floor"]
    floor = row.iloc[0] if len(row) else "low"
    return severity if SEV_ORDER[severity] >= SEV_ORDER[floor] else floor


def resolve(issue, sev_impact, act_prob, df, taxonomy, threshold=ACTIONABLE_THRESHOLD):
    """Apply the code-enforced label rules.

    ``act_prob`` is the learned specificity score: it separates concrete
    what/where/when reports from generic rants.  The other two actionable
    conditions are deterministic gates applied here:

    * real issue: IT01-IT30 only; NI01-NI03 (praise/chatter/spam) are always 0;
    * routable: a store is known (store_id or locality named in the text) or
      the issue is IT23-IT29 (order/app/payment/refund/loyalty, no store needed).
    """
    issue = np.asarray(issue)
    sev_impact = np.asarray(sev_impact)
    floor_map = dict(zip(taxonomy.issue_type_id, taxonomy.policy_severity_floor))
    floors = np.array([floor_map.get(i, "low") for i in issue], dtype=object)
    floor_idx = np.array([SEV_ORDER[f] for f in floors])
    sev_idx = np.array([SEV_ORDER[s] for s in sev_impact])
    sev = np.where(sev_idx >= floor_idx, sev_impact, floors)
    act = act_prob >= threshold
    real = ~np.isin(issue, NI_TYPES)
    if "store_att" in df.columns:
        store_known = df["store_att"].notna().to_numpy()
    else:
        store_known = df["store_id"].notna().to_numpy()
    routable = store_known | np.isin(issue, ROUTABLE_TYPES)
    act = (act & real & routable).astype(int)
    cue = df["text_norm"].str.contains(RISK_CUES, na=False).to_numpy()
    sev = np.where(cue & (sev == "high") & np.isin(issue, CRITICAL_TYPES), "critical", sev)
    return sev, act


def _fit(X, y, C):
    """Fit one balanced logistic regression; ``C`` is the inverse of the regularization strength."""
    return LogisticRegression(C=C, max_iter=2000, class_weight="balanced").fit(X, y)


def train(pack: dict, verbose: bool = True) -> dict:
    """Train the three classifiers on all labelled rows and save the artifact.

    A forward holdout (weeks 1-10 -> 11-13) is evaluated inside ``train`` when
    enough rows exist, and its metrics are stored in the artifact.
    """
    fb = prepare(pack)
    df = pack["labels"].merge(fb, on="feedback_id", how="left", validate="one_to_one")
    if df["text_norm"].isna().any():
        raise ValueError("labels reference feedback_ids missing from feedback.csv")
    feats = fit_features(fb["text_norm"])
    X = transform_features(feats, df)

    # ---- forward holdout gate ------------------------------------------------
    tr = (df["week_index"] <= 10).to_numpy()
    te = ~tr
    metrics = {}
    if tr.sum() > 100 and te.sum() > 100:
        sub = X[te]
        clf_i = _fit(X[tr], df["issue_type_id"][tr], C_ISSUE)
        issue_p = clf_i.predict(sub)
        sev_i = _fit(X[tr], df["severity"][tr], C_SEVERITY).predict(sub)
        act_p = _fit(X[tr], df["actionable"][tr].astype(int), C_ACTIONABLE).predict_proba(sub)[:, 1]
        sev_p, act_g = resolve(issue_p, sev_i, act_p, df[te], pack["taxonomy"])
        y_i, y_s, y_a = df["issue_type_id"][te], df["severity"][te], df["actionable"][te].astype(int)
        metrics = {
            "n_train": int(tr.sum()),
            "n_test": int(te.sum()),
            "issue_macro_f1": float(f1_score(y_i, issue_p, average="macro")),
            "severity_weighted_f1": float(f1_score(y_s, sev_i, average="weighted")),
            "severity_floor_weighted_f1": float(f1_score(y_s, sev_p, average="weighted")),
            "actionable_f1": float(f1_score(y_a, act_g, average="binary")),
        }
        metrics["composite"] = (
            0.5 * metrics["issue_macro_f1"]
            + 0.25 * metrics["severity_floor_weighted_f1"]
            + 0.25 * metrics["actionable_f1"]
        )

    # ---- final model on all public labels ------------------------------------
    models = {
        "clf_issue": _fit(X, df["issue_type_id"], C_ISSUE),
        "clf_sev": _fit(X, df["severity"], C_SEVERITY),
        "clf_act": _fit(X, df["actionable"].astype(int), C_ACTIONABLE),
    }
    artifact = {
        "version": 3,
        "features": feats,
        **models,
        "classes": models["clf_issue"].classes_.tolist(),
        "threshold": ACTIONABLE_THRESHOLD,
        "holdout_metrics": metrics,
        "n_train": int(len(df)),
        "sklearn_version": sklearn.__version__,
    }
    os.makedirs(os.path.dirname(ARTIFACT), exist_ok=True)
    joblib.dump(artifact, ARTIFACT, compress=3)
    if verbose:
        print(f"model -> {ARTIFACT} ({os.path.getsize(ARTIFACT)/1e6:.1f} MB)")
        if metrics:
            print(
                f"forward holdout (n={metrics['n_test']}): "
                f"issue {metrics['issue_macro_f1']:.4f} | severity {metrics['severity_floor_weighted_f1']:.4f} | "
                f"actionable {metrics['actionable_f1']:.4f} | composite {metrics['composite']:.4f}"
            )
    return artifact


_MODEL_CACHE: dict[str, tuple[tuple[int, int], dict]] = {}
# Per-text raw classifier outputs: text_norm -> (issue proba, severity, act proba).
# Predictions are row-independent, so a cache hit is always identical to re-running
# transform + predict on that text; the detector still slices by cutoff before calling.
_ROW_CACHE: dict[int, tuple[dict, dict[str, tuple[np.ndarray, str, float]]]] = {}


def load(path: str = ARTIFACT) -> dict:
    """Load the model artifact (with a small mtime-keyed cache)."""
    if not os.path.exists(path):
        raise FileNotFoundError(
            f"model artifact missing: {path}\n"
            f"fix: python FULL_CODE/classify.py --feedback data/feedback.csv --train"
        )
    st = os.stat(path)
    stamp = (st.st_mtime_ns, st.st_size)
    hit = _MODEL_CACHE.get(path)
    if hit is not None and hit[0] == stamp:
        return hit[1]
    model = joblib.load(path)
    trained_with = model.get("sklearn_version")
    if trained_with and trained_with != sklearn.__version__:
        warnings.warn(
            f"model artifact was trained with scikit-learn {trained_with}, "
            f"running with {sklearn.__version__}; retrain with classify.py --train if predictions drift",
            RuntimeWarning,
        )
    if hit is not None:
        _ROW_CACHE.pop(id(hit[1]), None)
    _MODEL_CACHE[path] = (stamp, model)
    return model


def _row_cache(model: dict) -> dict[str, tuple[np.ndarray, str, float]]:
    entry = _ROW_CACHE.get(id(model))
    if entry is None or entry[0] is not model:
        entry = (model, {})
        _ROW_CACHE[id(model)] = entry
    return entry[1]


def predict(pack: dict, model: dict | None = None, fb: pd.DataFrame | None = None) -> pd.DataFrame:
    """Label every row. The issue-type probability matrix is returned in ``.attrs['proba']``.

    Raw per-text outputs are memoised by ``text_norm`` for the loaded model, so
    repeated detector calls only transform/predict text they have not seen before.
    Store attribution and the routability gate still run on the current frame.
    """
    model = model or load()
    fb = prepare(pack) if fb is None else fb
    classes = np.asarray(model["classes"])
    n = len(fb)
    if n == 0:
        out = pd.DataFrame(
            {c: pd.Series(dtype=object) for c in
             ["feedback_id", "issue_type_id", "severity", "actionable", "confidence"]},
            index=fb.index,
        )
        out.attrs["proba"] = pd.DataFrame(np.empty((0, len(classes))), columns=classes, index=fb.index)
        return out

    cache = _row_cache(model)
    texts = fb["text_norm"].fillna("").astype(str).to_numpy()
    uniq, inv = np.unique(texts, return_inverse=True)
    uniq_list = uniq.tolist()
    missing = [t for t in uniq_list if t not in cache]
    if missing:
        Xm = transform_features(model["features"], pd.DataFrame({"text_norm": missing}))
        pm = model["clf_issue"].predict_proba(Xm).astype(np.float32, copy=False)
        sm = model["clf_sev"].predict(Xm)
        am = model["clf_act"].predict_proba(Xm)[:, 1].astype(np.float64, copy=False)
        for i, text in enumerate(missing):
            cache[text] = (pm[i].copy(), str(sm[i]), float(am[i]))

    proba_u = np.stack([cache[t][0] for t in uniq_list])
    sev_u = np.array([cache[t][1] for t in uniq_list], dtype=object)
    act_u = np.array([cache[t][2] for t in uniq_list], dtype=np.float64)
    proba = proba_u[inv]
    sev_i = sev_u[inv]
    act_p = act_u[inv]
    issue = classes[proba.argmax(1)]
    sev, act = resolve(issue, sev_i, act_p, fb, pack["taxonomy"], model.get("threshold", ACTIONABLE_THRESHOLD))

    out = pd.DataFrame(
        {
            "feedback_id": fb["feedback_id"].to_numpy(),
            "issue_type_id": issue,
            "severity": sev,
            "actionable": act,
            "confidence": proba.max(1),
        },
        index=fb.index,
    )
    out.attrs["proba"] = pd.DataFrame(proba, columns=classes, index=fb.index)
    return out


def main() -> None:
    """CLI: ``classify.py --feedback data/feedback.csv [--train] [--out FILE]``."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--feedback", default="data/feedback.csv")
    ap.add_argument("--out")
    ap.add_argument("--train", action="store_true")
    args = ap.parse_args()
    pack = load_pack(args.feedback)
    if args.train or not os.path.exists(ARTIFACT):
        train(pack)
    if args.out:
        preds = predict(pack)
        os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
        preds[PRED_COLUMNS].to_csv(args.out, index=False)
        print(f"wrote {len(preds)} predictions -> {args.out}")


if __name__ == "__main__":
    main()
