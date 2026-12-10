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
get("/api/summary")

print(f"\nAPI smoke: {'PASS' if ok else 'FAIL'}")
print(f"  artefacts: {health.get('artefacts')}")
print(f"  counts: {meta.get('counts')}")
sys.exit(0 if ok else 1)
