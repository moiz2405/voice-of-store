"""Smoke test for the FastAPI layer (no server needed, uses TestClient).

    python FULL_CODE/tests/api_smoke.py
"""
from __future__ import annotations

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)

from fastapi.testclient import TestClient

from FULL_CODE.app.api.main import app
from FULL_CODE.utils.core import HR_ONLY_TYPES, redact_shift_details
import FULL_CODE.app.api.main as api_main

client = TestClient(app)
ok = True


def get(path):
    global ok
    r = client.get(path)
    body = r.json() if r.headers.get("content-type", "").startswith("application/json") else r.text
    print(f"{r.status_code} {path}")
    if r.status_code != 200:
        ok = False
        print("   ", str(body)[:300])
    return body


def expect_status(path, want):
    global ok
    r = client.get(path)
    body = r.json()
    print(f"{r.status_code} {path} (expected {want})")
    if r.status_code != want:
        ok = False
        print("   ", str(body)[:300])
    return body


health = get("/api/health")
meta = get("/api/meta")
regions = get("/api/regions")

if regions:
    region = regions[0]
    brief = get(f"/api/brief/{region}")
    get(f"/api/brief/{region}/latest")
    if brief.get("top_issues"):
        issue = brief["top_issues"][0]
        print(f"    top issue: {issue['issue_type_id']} {issue['issue_type']} ({issue['owner_function']})")
        if issue["quotes"]:
            row = get(f"/api/feedback/{issue['quotes'][0]['feedback_id']}")
            assert row.get("feedback_id")
    if brief.get("emerging"):
        e = brief["emerging"][0]
        print(f"    emerging: {e['issue_type_id']} @ {e['store_name']} ({e['confidence']:.2f})")
        for fid in e["evidence_feedback_ids"]:
            r = client.get(f"/api/feedback/{fid}")
            if r.status_code != 200:
                ok = False
                print(f"    404 for evidence id {fid}")

get("/api/flags")
flags_body = get("/api/flags")
if any(f.get("issue_type_id") in HR_ONLY_TYPES for f in flags_body.get("flags", [])):
    ok = False
    print("    HR-only IT05 leaked into /api/flags")
if regions:
    expect_status(f"/api/flags?region={regions[0]}", 200)
    expect_status(f"/api/flags?week={meta['weeks'][0]['week_start']}", 200)
    expect_status("/api/flags?region=__not_a_region__", 404)
    expect_status("/api/flags?week=1999-01-04", 404)

# Feedback list endpoint splits rows by how the store was located.
if regions and meta.get("weeks"):
    region0 = regions[0]
    week0 = meta["weeks"][0]["week_start"]
    mapped = get(f"/api/feedback?region={region0}&week={week0}&located_by=store_id")
    if any(r.get("located_by") != "store_id" or r.get("store_id") is None for r in mapped.get("rows", [])):
        ok = False
        print("    /api/feedback?located_by=store_id returned a row without a CSV store id")
    located = get(f"/api/feedback?region={region0}&week={week0}&located_by=text")
    if any(
        r.get("located_by") != "text" or r.get("store_id") is not None or not r.get("store_name")
        for r in located.get("rows", [])
    ):
        ok = False
        print("    /api/feedback?located_by=text returned a row with a CSV store id or no store name")
    combined = get(f"/api/feedback?region={region0}&week={week0}")
    if combined.get("count") != mapped.get("count", 0) + located.get("count", 0):
        ok = False
        print("    /api/feedback count without located_by is not the store_id + text split")
    expect_status("/api/feedback?region=__not_a_region__", 404)
    expect_status("/api/feedback?week=1999-01-04", 404)
    expect_status("/api/feedback?located_by=bogus", 422)

# Store directory + per-store detail pages.
stores_body = get("/api/stores")
store_rows = stores_body.get("stores", [])
if stores_body.get("count") != len(store_rows) or len(store_rows) != meta["counts"]["stores"]:
    ok = False
    print("    /api/stores count does not match meta.counts.stores")
if len({s["store_id"] for s in store_rows}) != len(store_rows):
    ok = False
    print("    /api/stores contains duplicate store ids")
if any(not s.get("store_id") or not s.get("store_name") or s.get("region") not in regions for s in store_rows):
    ok = False
    print("    /api/stores returned an incomplete store row or an unknown region")

for sample in [store_rows[0], store_rows[len(store_rows) // 2], store_rows[-1]]:
    detail = get(f"/api/stores/{sample['store_id']}")
    for key in ("store_name", "city", "state", "region", "format"):
        if detail.get(key) != sample.get(key):
            ok = False
            print(f"    /api/stores/{sample['store_id']} {key} differs from the directory row")
    totals = detail.get("totals", {})
    weeks = detail.get("weeks", {})
    if totals.get("volume") != sum(w.get("volume", 0) for w in weeks.values()):
        ok = False
        print("    store totals.volume is not the sum of its weekly volumes")
    if totals.get("actionable_count") != sum(w.get("actionable_count", 0) for w in weeks.values()):
        ok = False
        print("    store totals.actionable_count is not the sum of its weekly actionable counts")
    if totals.get("weeks_active") != len(weeks):
        ok = False
        print("    store totals.weeks_active does not match the weekly breakdown")
    if totals.get("flags") != sum(len(w.get("emerging", [])) for w in weeks.values()):
        ok = False
        print("    store totals.flags is not the sum of its weekly emerging flags")
    for week_key, week in weeks.items():
        if week.get("week_start") != week_key:
            ok = False
            print(f"    store week key {week_key} does not match week_start {week.get('week_start')}")
        if week.get("volume") != sum(week.get("severity_mix", {}).values()):
            ok = False
            print(f"    store week {week_key} volume is not its severity mix sum")
        if any(i.get("count", 0) > week.get("volume", 0) for i in week.get("issues", [])):
            ok = False
            print(f"    store week {week_key} lists an issue count above the week's volume")
        quote = (week.get("quotes") or [None])[0]
        if quote:
            qrow = client.get(f"/api/feedback/{quote['feedback_id']}")
            if qrow.status_code != 200 or qrow.json().get("feedback_id") != quote["feedback_id"]:
                ok = False
                print(f"    store quote {quote['feedback_id']} does not resolve via /api/feedback")
expect_status("/api/stores/__not_a_store__", 404)

# Health must fail closed when an artefact is missing.
saved_briefs = api_main.BRIEFS
try:
    api_main.BRIEFS = os.path.join(ROOT, "__missing_briefs_for_health_test__.json")
    health_missing = expect_status("/api/health", 503)
    if health_missing.get("ok") is not False or "briefs" not in health_missing.get("missing", []):
        ok = False
        print("    /api/health did not report the missing briefs artefact")
finally:
    api_main.BRIEFS = saved_briefs

# Staff notes must be redacted through the API as well as in brief quotes.
fb = api_main.feedback()
staff = fb[fb["channel"] == "staff_shift_note"]
redacted_id = None
redacted_expected = None
for fid, row in staff.head(2000).iterrows():
    masked = redact_shift_details(row["text"])
    if masked != row["text"]:
        redacted_id = fid
        redacted_expected = masked
        break
if redacted_id is not None:
    row_body = get(f"/api/feedback/{redacted_id}")
    if not row_body.get("text_redacted") or row_body.get("text") != redacted_expected:
        ok = False
        print("    /api/feedback did not redact the staff note")
elif len(staff):
    ok = False
    print("    no redactable staff note found in the first 2000 rows")
get("/api/summary")

print(f"\nAPI smoke: {'PASS' if ok else 'FAIL'}")
print(f"  artefacts: {health.get('artefacts')}")
print(f"  counts: {meta.get('counts')}")
sys.exit(0 if ok else 1)
