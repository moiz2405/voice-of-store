"""Core IO, calendar, store-attribution and evidence helpers for R5.

Everything here is disguise-safe by construction:

* no hard-coded dates, week numbers, store ids or feedback ids;
* week boundaries come from ``week_calendar.csv`` (the jury shifts all dates by
  whole weeks, so arithmetic on Mondays is not trustworthy);
* store attribution uses ``store_master.csv`` names/localities, which the jury
  leaves unchanged, and never treats ``store_id`` as a model feature;
* only the five data files the brief allows are ever read.
"""
from __future__ import annotations

import os
import re

import numpy as np
import pandas as pd

IT_TYPES = [f"IT{i:02d}" for i in range(1, 31)]
NI_TYPES = ["NI01", "NI02", "NI03"]
# Staff welfare is HR-only: never ranked, routed or watchlisted in the generic brief.
HR_ONLY_TYPES = ["IT05"]
# Order / app / payment / refund / loyalty issues never need a store to be routable.
ROUTABLE_TYPES = [f"IT{i:02d}" for i in range(23, 30)]
ALL_TYPES = IT_TYPES + NI_TYPES
SEVERITIES = ["low", "medium", "high", "critical"]
SEV_ORDER = {s: i for i, s in enumerate(SEVERITIES)}

# files the detector is allowed to read from the folder that holds --feedback
ALLOWED_FILES = [
    "feedback.csv",
    "feedback_labels_train.csv",
    "store_master.csv",
    "issue_taxonomy.csv",
    "week_calendar.csv",
]

PRED_COLUMNS = ["feedback_id", "issue_type_id", "severity", "actionable"]
FLAG_COLUMNS = ["as_of_week_start", "store_id", "issue_type_id", "confidence", "evidence_feedback_ids"]

_EMOJI = re.compile(
    "[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F1E6-\U0001F1FF\U00002B00-\U00002BFF\ufe0f]"
)
_WS = re.compile(r"\s+")


def pack_dir(feedback_path: str) -> str:
    """Folder that contains ``feedback.csv`` — the only folder we may read data from."""
    return os.path.dirname(os.path.abspath(feedback_path))


def load_pack(feedback_path: str) -> dict:
    """Load the five allowed files that sit next to ``feedback.csv``."""
    d = pack_dir(feedback_path)
    missing = [f for f in ALLOWED_FILES if not os.path.exists(os.path.join(d, f))]
    if missing:
        raise FileNotFoundError(f"missing data files in {d}: {missing}")
    pack = {
        "dir": d,
        "feedback": pd.read_csv(os.path.join(d, "feedback.csv"), parse_dates=["created_at"]),
        "labels": pd.read_csv(os.path.join(d, "feedback_labels_train.csv")),
        "stores": pd.read_csv(os.path.join(d, "store_master.csv")),
        "taxonomy": pd.read_csv(os.path.join(d, "issue_taxonomy.csv")),
        "weeks": pd.read_csv(
            os.path.join(d, "week_calendar.csv"), parse_dates=["week_start", "week_end"]
        ),
    }
    pack["feedback"]["text"] = pack["feedback"]["text"].fillna("")
    pack["feedback"]["text_norm"] = pack["feedback"]["text"].map(norm_text)
    return pack


def norm_text(s: str) -> str:
    """Lowercase, strip emoji runs, collapse whitespace. Language-agnostic on purpose."""
    s = _EMOJI.sub(" ", str(s).lower())
    s = s.replace("\u00a0", " ")
    return _WS.sub(" ", s).strip()


_SHIFT_AB = re.compile(r"(?i)\bshift\s*[-:#]?\s*(?:[ab12]\s*/\s*[ab12]|[ab]|1|2)\b")
_SHIFT_WORD = re.compile(r"(?i)\b(?:opening|closing)\b")
_COUNTER_NO = re.compile(r"(?i)\b(?:counter|ctr)\s*(?:no\.?\s*)?[-:#]?\s*\d+\b")
_CASHIER = re.compile(r"(?i)\bcashier\b")


def redact_shift_details(text: str) -> str:
    """Mask role/shift/counter detail in staff_shift_note text before display.

    Deliberately conservative: it hides the shift label, counter number and the
    cashier role, so a small store's note cannot point at one person. Other
    channels are shown verbatim.
    """
    s = _SHIFT_AB.sub("[shift redacted]", str(text))
    s = _SHIFT_WORD.sub("[shift redacted]", s)
    s = _COUNTER_NO.sub("[counter redacted]", s)
    return _CASHIER.sub("[role redacted]", s)


def attach_weeks(fb: pd.DataFrame, weeks: pd.DataFrame) -> pd.DataFrame:
    """Map every row to its calendar week via ``week_start`` (survives date shifting)."""
    w = weeks.sort_values("week_start").reset_index(drop=True)
    left = fb.sort_values("created_at").copy()
    left["_row"] = np.arange(len(left))
    merged = pd.merge_asof(
        left,
        w[["week_index", "week_start", "week_end", "labelled_period"]],
        left_on="created_at",
        right_on="week_start",
        direction="backward",
    )
    # rows after the last Sunday belong to no calendar week (week_end is a date, not a timestamp)
    outside = merged["week_end"].isna() | (merged["created_at"] >= merged["week_end"] + pd.Timedelta(days=1))
    merged.loc[outside, ["week_index", "week_start", "week_end", "labelled_period"]] = np.nan
    merged = merged.sort_values("_row").drop(columns="_row")
    merged["week_index"] = merged["week_index"].astype("Int64")
    return merged.reset_index(drop=True)


def week_for_date(weeks: pd.DataFrame, as_of) -> pd.Series:
    """The single calendar row whose Mon–Sun window contains ``as_of``."""
    as_of = pd.Timestamp(as_of).normalize()
    hit = weeks[(weeks.week_start <= as_of) & (weeks.week_end >= as_of)]
    if hit.empty:
        raise ValueError(f"{as_of.date()} is not inside any week in week_calendar.csv")
    return hit.iloc[0]


def locality_of(stores: pd.DataFrame) -> pd.Series:
    """'Saffron Market Kankarbagh' -> 'Kankarbagh' (the part the evidence rule matches)."""
    return stores["store_name"].str.replace(r"^Saffron (?:Hyper|Market|Express)\s+", "", regex=True)


def _city_locality(stores: pd.DataFrame) -> pd.Series:
    """Fall back to city name for stores lacking a dedicated locality token.

    e.g. 'Saffron Market Gariahat' city='Gariahat' -> 'Gariahat' is added as
    an additional locality token so that feedback text mentioning the city
    can match even without the Saffron Market/Hyper/Express prefix.
    """
    return stores["city"].fillna("").astype(str)


def locality_map(stores: pd.DataFrame) -> dict[str, str]:
    """Map each store locality (lowercased) to its store_id."""
    loc = locality_of(stores)
    return {str(k).lower(): v for k, v in zip(loc, stores["store_id"])}


def locality_regex(stores: pd.DataFrame) -> re.Pattern:
    """One regex over all localities; longest first so substrings cannot shadow."""
    keys = sorted(locality_map(stores), key=len, reverse=True)
    return re.compile("|".join(re.escape(k) for k in keys))


def attribute_stores(fb: pd.DataFrame, stores: pd.DataFrame) -> pd.DataFrame:
    """Add ``store_att`` and ``store_src`` ('store_id' | 'locality' | '').

    Check (b) of the evidence rule allows a locality match **only** when
    ``store_id`` is empty, so that is the only case we fill here.
    A secondary fallback matches city names from ``store_master.csv`` when
    the primary ``Saffron [Market/Hyper/Express] [locality]`` regex fails.
    """
    out = fb.copy()
    out["store_att"] = out["store_id"]
    out["store_src"] = np.where(out["store_id"].notna(), "store_id", "")
    missing = out["store_att"].isna()
    if missing.any():
        pat = locality_regex(stores)
        loc = locality_map(stores)
        city_loc = _city_locality(stores)  # new: city-level fallback

        def _find(text: str):
            m = pat.search(str(text).lower())
            if m:
                return loc.get(m.group(0))
            # fallback: try matching city name
            ct = str(text).lower()
            for city in city_loc:
                if city and city.lower() in ct:
                    # use the store_id of the first match city
                    matches = stores[stores.city == city]
                    if len(matches):
                        return matches.iloc[0]["store_id"]
            return None

        found = out.loc[missing, "text_norm"].map(_find)
        out.loc[missing, "store_att"] = found
        out.loc[missing & found.notna(), "store_src"] = "locality2city"
    fmt_map = dict(zip(stores.store_id, stores["format"]))
    region_map = dict(zip(stores.store_id, stores["region"]))
    out["format"] = out["store_att"].map(fmt_map)
    out["region"] = out["store_att"].map(region_map)
    return out


def names_locality(text_norm: str, store_id: str, stores: pd.DataFrame) -> bool:
    """True if the text names the locality of ``store_id`` (used for check (b))."""
    loc = locality_of(stores)
    try:
        target = str(loc[stores.store_id == store_id].iloc[0]).lower()
    except IndexError:
        return False
    return target in str(text_norm).lower()


def evidence_status(
    flag: dict,
    fb: pd.DataFrame,
    labels: pd.Series,
    stores: pd.DataFrame,
    window_start=None,
    window_end=None,
) -> dict:
    """Evaluate one flag against checks (a)–(d) of the brief.

    Parameters
    ----------
    flag : dict with as_of_week_start, store_id, issue_type_id, evidence_feedback_ids
    fb : the full feedback frame (needs feedback_id, store_id, created_at, text_norm)
    labels : Series feedback_id -> issue_type_id used for check (d). Self-scoring uses
        our own predictions; the organisers substitute the true labels.
    window_start, window_end : the Mon–Sun window; derived from as_of if omitted.
    """
    as_of = pd.Timestamp(flag["as_of_week_start"]).normalize()
    if window_start is None:
        window_start = as_of
    if window_end is None:
        window_end = as_of + pd.Timedelta(days=7)

    idx = fb.set_index("feedback_id", drop=False)
    cited = [c for c in str(flag.get("evidence_feedback_ids", "")).split(";") if c]
    seen, rows = set(), []
    for fid in cited:
        if fid in seen:  # "each cited id is counted once"
            continue
        seen.add(fid)
        rec = {"feedback_id": fid, "a_exists": False, "b_store": False, "c_week": False, "d_label": False}
        if fid in idx.index:
            r = idx.loc[fid]
            if isinstance(r, pd.DataFrame):  # duplicated id in data; impossible by contract
                r = r.iloc[0]
            rec["a_exists"] = True
            rec["b_store"] = (r["store_id"] == flag["store_id"]) or (
                pd.isna(r["store_id"]) and names_locality(r["text_norm"], flag["store_id"], stores)
            )
            rec["c_week"] = bool(window_start <= r["created_at"] < window_end)
            lab = labels.get(fid)
            rec["d_label"] = bool(lab == flag["issue_type_id"])
        rec["valid"] = all(rec[k] for k in ("a_exists", "b_store", "c_week", "d_label"))
        rows.append(rec)

    n_valid = sum(r["valid"] for r in rows)
    reasons = []
    for key, text in [
        ("a_exists", "id not in feedback.csv"),
        ("b_store", "not the flagged store"),
        ("c_week", "outside the flag week"),
        ("d_label", "labelled as another issue type"),
    ]:
        bad = [r["feedback_id"] for r in rows if not r[key]]
        if bad:
            reasons.append(f"{text}: {';'.join(bad)}")
    if n_valid < 2:
        reasons.insert(0, f"only {n_valid} cited id(s) pass all four checks (need 2)")
    return {"n_valid": n_valid, "rows": rows, "reasons": reasons, "valid": n_valid >= 2}
