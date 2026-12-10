"""Text features and lexicon cues shared by the classifier, detector and briefs.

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

import pandas as pd
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer

# internal jargon the staff channel uses (see "Know your data")
JARGON = {
    "frzr": r"\bfrzr\b|freezer|chiller|cold chain",
    "grn": r"\bgrn\b|goods receipt",
    "oos": r"\boos\b|out of stock|khaali|khatam",
    "fefo": r"\bfefo\b|near expir|expiry",
    "amc": r"\bamc\b|compressor",
    "fnv": r"f&v|fruit|veg|produce",
    "ot": r"\bot\b|overtime",
    "dc": r"\bdc\b|dispatch",
    "hk": r"\bhk\b|housekeeping",
    "sm": r"\bsm note\b|\bsm\b",
}

# "critical = actual harm or imminent danger" (annotation guideline)
RISK_CUES = re.compile(
    r"allerg|reaction|hospital|doctor|injur|hurt|bleed|burn|food poison|ill\b|vomit|"
    r"abuse|gaali|harass|assault|hit me|threat|cheat|police"
)
# "specific = has what/where/when details" -- used by the briefs to explain routing
SPECIFIC_CUES = re.compile(
    r"aisle|counter|shelf|section|department|bill|invoice|order|ticket|"
    r"today|yesterday|kal|parson|morning|evening|night|\d{1,2}\s*(?:am|pm|baje)|"
    r"rs\.?\s*\d|\d+\s*(?:min|minutes|hrs|hours|days|din)|"
    r"saffron (?:hyper|market|express)"
)


def build_vectorizer() -> TfidfVectorizer:
    return TfidfVectorizer(
        ngram_range=(1, 2),
        min_df=2,
        sublinear_tf=True,
        lowercase=False,
        max_features=200_000,
    )


def build_char_vectorizer() -> TfidfVectorizer:
    return TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(2, 5),
        min_df=3,
        sublinear_tf=True,
        lowercase=False,
        max_features=200_000,
    )


def fit_features(texts: pd.Series) -> dict:
    return {"word": build_vectorizer().fit(texts), "char": build_char_vectorizer().fit(texts)}


def transform_features(feats: dict, df: pd.DataFrame) -> sparse.csr_matrix:
    text = df["text_norm"]
    return sparse.hstack([feats["word"].transform(text), feats["char"].transform(text)], format="csr")
