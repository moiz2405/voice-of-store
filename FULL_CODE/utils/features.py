"""Text features and risk cues used by the classifier.

Only the feedback *text* is vectorised. Measured on the forward holdout (weeks 1-10 → 11-13),
adding metadata blocks (channel, rating, length, store flags) **lowered** issue macro-F1 from
0.893 to 0.845-0.857, because the text already encodes the channel (transcripts start with
"Agent:", staff notes carry their own jargon) and the dense columns swamp the sparse norms.
See ``FULL_CODE/tests/tune_issue*.py``.

No store id, feedback id or date is ever a feature: the jury's disguised copy re-randomises
ids and shifts dates.
"""
from __future__ import annotations

import re

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer

CHANNELS = ["in_app", "online_review", "call_centre_ticket", "staff_shift_note"]

# "critical = actual harm or imminent danger" (annotation guideline)
RISK_CUES = re.compile(
    r"allerg|reaction|hospital|doctor|injur|hurt|bleed|burn|food poison|ill\b|vomit|"
    r"abuse|gaali|harass|assault|hit me|threat|cheat|police"
)


def build_vectorizer() -> TfidfVectorizer:
    """TF-IDF over word (1,2) n-grams of the ``text_norm`` values.

    min_df=2 drops rare tokens, sublinear_tf scales by term frequency.
    """
    return TfidfVectorizer(
        ngram_range=(1, 2),
        min_df=2,
        sublinear_tf=True,
        lowercase=False,
        max_features=200_000,
    )


def build_char_vectorizer() -> TfidfVectorizer:
    """TF-IDF over character (2,5) n-grams (``char_wb``) of the text_norm values."""
    return TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(2, 5),
        min_df=3,
        sublinear_tf=True,
        lowercase=False,
        max_features=200_000,
    )


def fit_features(texts: pd.Series) -> dict:
    """Fit both vectorizers on the given texts and return them in a dict."""
    return {"word": build_vectorizer().fit(texts), "char": build_char_vectorizer().fit(texts)}


def transform_features(feats: dict, df: pd.DataFrame) -> sparse.csr_matrix:
    """Apply the fitted vectorizers to ``df``'s text_norm values and hstack
    the word and char blocks into one sparse CSR matrix."""
    text = df["text_norm"]
    return sparse.hstack([feats["word"].transform(text), feats["char"].transform(text)], format="csr")


def meta_matrix(df: pd.DataFrame) -> sparse.csr_matrix:
    """Experiment-only metadata block used by tune_issue*.py (not used in production)."""
    channel = np.stack([(df["channel"] == c).to_numpy() for c in CHANNELS], axis=1)
    rating = df["rating"].fillna(0).to_numpy(dtype=float)[:, None] / 5.0
    length = np.log1p(df["text"].fillna("").str.len().to_numpy(dtype=float))[:, None]
    store_known = df["store_id"].notna().to_numpy(dtype=float)[:, None]
    return sparse.csr_matrix(np.hstack([channel, rating, length, store_known]))
