# R5 — Voice-of-Store Engine · Build Plan (v2)

**Track:** ZENITH '26 → RT-05 / R5 · Retail · Saffron Retail Group
**Scored by:** `primary_score = 0.6 × classification + 0.4 × lead_score` (0–1)
**Status:** plan of record. v1 was red-teamed; see [`PLAN_REVIEW.md`](PLAN_REVIEW.md) for what was
accepted, rejected, and why. Every number marked ✅ was **measured** on the pack by `FULL_CODE/docs/analysis/*.py`,
not inferred. Dataset evidence: [`DATA_FACTS.md`](DATA_FACTS.md).

---

## 0. One-paragraph scope

Turn 39,769 messy, multi-channel, code-mixed feedback records from 60 Saffron stores over 26 weeks into
**(1)** one label triple per record (issue type, severity, actionable), **(2)** a causally computed emerging-issue
flag stream, **(3)** five weekly regional briefs with routing, and **(4)** a precision statement — packaged in the
exact `submission/` + `FULL_CODE/` shape, with a detector the jury can re-run live on a disguised copy.

**Effort split, stated honestly.** Classification is worth 0.6 and is close to solved: a plain TF-IDF + linear
model gets **0.900 composite on a forward holdout** ✅ (vs the reference baseline's 0.58). Detection is worth 0.4,
is worth exactly **0.133 primary per incident** (0.4 × ⅓), and is a statistical ranking problem with a hard
budget: **245–282 evidence-eligible (store, week, issue) cells per week** ✅ and **3 flags per week** ✅.
Three of those 39 slots may ever pay off. Everything else in this document is either that ranking problem or
the presentation of it.

Two numbers govern the whole design:

* **3 flags/week is a ceiling, not a target to undershoot.** The flood factor is `min(1, 3/avg)`; at 39 flags it
  is exactly 1.0 and at 20 flags it is also 1.0. Emitting fewer than 3 per week buys *nothing* and forfeits free
  lottery tickets worth up to 0.133 each. (v1 got this wrong; corrected in review item A1.)
* **Lead is capped by the evidence rule, not by cleverness.** The public incident's onset week contains **one**
  attributable candidate record ✅, so an onset-week (+3) flag was never possible there. Plan for **+1**, treat
  **+2** as the good outcome, and note that a *late* flag still scores (naive+1 → 0.17, naive+2 → 0.33).

---

## 1. What is actually being scored

### 1.1 Classification — 60%

```
classification = 0.5 × macro-F1(issue_type) + 0.25 × weighted-F1(severity) + 0.25 × F1(actionable = 1)
```

Computed only on the ~4,000 hidden-label records in weeks 14–26 (rare types over-sampled to ≥40). We must predict
**all 39,769** rows; a missing prediction is wrong. Macro-F1 means weak classes (IT04, IT08, IT06, IT10) cost as
much as strong ones — that is where the remaining points are.

### 1.2 Lead score — 40%

```
lead_weeks_i = naive_detect_week_i − your_detect_week_i          clipped [−2, +4]; never flagged → −2
lead_score   = mean_i( (lead_weeks_i + 2) / 6 ) × min(1, 3 / avg_flags_per_week)
```

| Situation | lead_weeks | incident score | primary impact (40% × ⅓ × score) |
| --- | --- | --- | --- |
| never flagged | −2 | **0.000** | 0 |
| naive week | 0 | 0.333 | +0.044 |
| one week early | +1 | 0.500 | +0.067 |
| two weeks early | +2 | 0.667 | +0.089 |
| three weeks early | +3 | 0.833 | +0.111 |
| four+ weeks early | +4 | 1.000 | +0.133 |

Missing an incident costs **0.133 primary** — the same as two weeks of cleverness. A flag at naive+1 (0.17) or
naive+2 (0.33) is still worth having, so a flag on a decaying incident is **not** worthless; only the *earliest
valid* flag counts for an incident, but extra flags can still be the first valid one for an incident we have not
yet flagged.

**Validity gates that decide everything:**
* Flag must be at a store **the incident had already reached that week** (`store_first_week_starts`; incidents can be
  multi-store, `;`-separated → each store is a separate chance to hit).
* `≥2` cited ids must pass: (a) exists · (b) belongs to the store (`store_id` equal, **or** `store_id` empty and the
  text names the locality — text-only match is *not* valid when `store_id` is present and different) · (c) created
  inside that Mon–Sun week · (d) **truly** that issue type.
* `as_of_week_start` must be a Monday; an arbitrary `--as-of` (e.g. a Wednesday) maps to its week's Monday.

**Budget denominators differ per run:** hidden test → flags dated weeks 14–26 ÷ 13; public self-score → flags dated
weeks 1–13 ÷ 13, scored only on the public worked example. Flags outside the scored half are **ignored entirely**
(they neither score nor burn budget). We still emit all 26 weeks because (i) the submitted file must equal the
command's week-by-week output, and (ii) the public run is our only end-to-end proof of the evidence chain.
Budget: **≤39 rows per half** (13 weeks × 3). 39/13 is exactly 3.0 in IEEE-754, so `min(1, 3/3.0) = 1.0` — the ceiling does not scale the lead score; 40 would.

### 1.3 The four constraints that break naive implementations

| Constraint | Consequence |
| --- | --- |
| **Causality** — week *W* sees only `created_at ≤ Sunday 23:59:59` of *W* | Replay loop, not a one-shot fit. Test by truncating the file and diffing (T2). |
| **Disguised run** — ids re-randomised, **all dates shifted by whole weeks**, names/localities kept | No hard-coded dates/weeks/ids anywhere. Week boundaries from `week_calendar.csv`, not `to_period`. A detector that is id-dependent silently changes its flags → "hindsight" → disqualified. |
| **Sandboxed re-run** — `python FULL_CODE/detect.py --feedback {f} --as-of {d} --out {o}`, all data read from the folder containing `--feedback`, ≤10 min/week, no internet | One script, relative reads, no network. Allowed files are exactly `feedback.csv`, `feedback_labels_train.csv`, `store_master.csv`, `issue_taxonomy.csv`, `week_calendar.csv` — **`emerging_incidents_train.csv` is not on the list and must never be imported** (it may not exist in the disguised folder). |
| **Reproducibility** — submitted flags = what the command produces | T-cat: per-week `detect.py` output concatenated must byte-equal `submission/R5_emerging_flags.csv`. |

### 1.4 Rubric (100 points, only 20 of which is the hidden score)

Problem framing 20 · Technical soundness 25 · hidden score 20 · real-world usability 15 · responsibility 15 · demo 5.
**75 points are writing, design and evidence** — see §12. A 0.73 score with an ablation table, a null-calibration
plot and a "what this system must not be used for" section beats a 0.78 with a black box.

---

## 2. Verified data facts that drive the design ✅

Full evidence in `DATA_FACTS.md`; reproduce with `FULL_CODE/docs/analysis/verify_pack.py` (57/57 assertions pass).

| Fact | Value | Consequence |
| --- | --- | --- |
| Rows / stores / weeks | 39,769 · 60 · 26 (2026-03-30 → 2026-09-27) | Predict every row; replay weekly |
| Channels | in_app 13,340 · online 9,602 · call-centre 8,480 · staff 8,347 | Channel predicts issue type strongly (IT05 98% staff, IT28 55% call-centre, NI03 68% in-app) |
| `store_id` missing | 27.7% (in_app 45.0%, online 32.6%, call 22.0%, staff 0%) | Store attribution is a model, not a join |
| …recovered from locality text | 3,652 rows (33.2% of missing) → **effective coverage 81.5%** | +9.2 pts of usable evidence; 60 localities, all unique, none a substring of another |
| Volume vs footfall | Pearson **0.997**, Spearman 0.964 | Footfall is a valid exposure denominator |
| Rows/store/week | Hyper 42.8 · Market 14.9 · Express 5.9 | Count 3 is a crisis at Express, a Tuesday at Hyper |
| Weekly totals | median 1,506; 1,400–1,634; **1,989 on 2026-08-10** | Seasonality is multiplicative → needs a week-level exposure factor, not a per-type filter (§5.2) |
| Severity floors | **0 violations** in 3,000 labels | `severity = max(floor, impact)` is provable, not a heuristic |
| Actionable | NI01–NI03 → 0 (497 rows); IT* 71.0% | Two-part gate: type × (specific ∧ routable) |
| Identical texts | 15 multi-labelled, **0 conflicts** | Text→label is deterministic; free propagation (but small value — see §5.1) |
| Duplicate texts | 1,912 rows in 647 texts; `hiii` ×33 | Dedup is real work; never let dedup drop evidence below 2 |
| Evidence-eligible cells | **245.6/week** (argmax, no locality) · locality attribution adds ~15% (red-team estimate) | Selectivity required: **≈1.0%** |
| Flag budget | 3/week → 39, use ≤39 per half | See §0 — under-emission is pure loss |

**Reference baseline:** ≈0.48 (classification 0.58, lead 0.33). **Our measured classification:** 0.897 random
5-fold ✅, **0.890 forward holdout** (train weeks 1–10 → test 11–13) ✅ — the temporal gap is small; a second,
backward holdout gives 0.898 ✅. (A red-team run reported 0.872 on a different split; we plan on the conservative
band **0.86–0.89** and gate on a holdout, not on random CV.)

---

## 3. Target score

| Scenario | classification | lead_score | primary |
| --- | --- | --- | --- |
| Reference baseline | 0.58 | 0.33 | 0.480 |
| **Floor we must ship** | 0.87 | 0.33 (only naive-week flags) | **0.65** |
| **Plan of record — built** | **0.90** | 0.50 (EX-1 at +1, measured) | **0.74** |
| Stretch | 0.90 | 0.67 (+2 on all three) | **0.81** |

**Measured, not projected:** forward-holdout classification **0.8996**; the public incident is caught at
**2026-05-11** (naive 2026-05-18) → lead +1 → incident score 0.50; 78 flags, every one passing the evidence
rule, 39 per half, flood factor 1.0. Public-run primary on the training labels reads 0.799, but that
classification block is **in-sample** (the labels are also the training data) — the honest estimate is
`0.6×0.8996 + 0.4×0.50 = 0.740`, vs the reference 0.48.

**Why +1 is the realistic target, not +4:** the naive detector is *chain-wide* — a single-store incident on a
common type barely moves it, so +3/+4 can be free; but on rare types the 2-evidence rule binds first (§5.2, EX-1).

---

## 4. Architecture

```
 data/*.csv ─▶ FULL_CODE/classify.py ──▶ R5_predictions.csv (39,769 rows)
   (read only from the folder containing --feedback)
                 │ labels + P(type) + confidence + store attribution
         ┌───────▼──────────────────────────────────────────────┐
         │ FULL_CODE/detect.py  — causal weekly replay          │──▶ R5_emerging_flags.csv
         │ exposure → soft counts → test → rank → quota → cite  │    (≤39 rows per half, ≥2 valid ids each)
         └───────┬──────────────────────────────────────────────┘
         ┌───────▼──────────────────────────────────────────────┐
         │ FULL_CODE/artifacts/  — predictions, flags, briefs   │──▶ briefs.json / region JSON
         └───────┬──────────────────────────────────────────────┘
         ┌───────▼──────────────────────────────────────────────┐
         │ app/api  (FastAPI)  ──HTTP──▶  app/web (Next.js)      │──▶ demo: region → issue → evidence → source row
         └───────┬──────────────────────────────────────────────┘
         ┌───────▼──────────────────────────────────────────────┐
         │ FULL_CODE/evaluate.py — spec-faithful scorer          │──▶ score.json + precision statement
         └──────────────────────────────────────────────────────┘
```

**App stack (decided):** FastAPI serves the artefacts (`/api/regions`, `/api/brief`, `/api/issue/{id}`,
`/api/flags`, `/api/health`) and **Next.js** renders the dashboard from it. The API is a thin read-only layer over
files produced by `pipeline.py` — it never retrains, never touches the network, and starts in one command. The
Next.js app is committed as source (not as a build); `npm ci && npm run build` is documented, and a static export
of the last brief week is committed so the demo still works if npm is unavailable on the judging laptop.

### 4.1 Repo layout (top level is fixed by the pack)

```
teamID_R5/
├── README.md                     # ours (pack's README becomes PACK_README.md)
├── .gitignore                    # data/ models/ .env .venv/ node_modules/ — see the trap below
├── submission/                   # committed, must NOT be gitignored
│   ├── R5_predictions.csv        # feedback_id,issue_type_id,severity,actionable
│   ├── R5_emerging_flags.csv     # as_of_week_start,store_id,issue_type_id,confidence,evidence_feedback_ids
│   └── detector_cmd.txt          # python FULL_CODE/detect.py --feedback {feedback} --as-of {asof} --out {out}
└── FULL_CODE/
    ├── classify.py  detect.py  pipeline.py  brief.py  evaluate.py
    ├── artifacts/r5_clf.joblib   # ~20 MB, committed, no downloads
    ├── utils/  tests/
    ├── app/
    │   ├── api/                  # FastAPI: read-only over artifacts/ + submission/
    │   │   ├── main.py  requirements.txt  schema.py
    │   └── web/                  # Next.js (App Router, TypeScript)
    │       ├── app/  components/  lib/  package.json  next.config.mjs
    │       └── public/
    └── docs/                     # PLAN.md, DATA_FACTS.md, PLAN_REVIEW.md, analysis/ live here in the zip
```

> ⚠️ **Packaging trap (blocker, caught in review).** The required `.gitignore` entry `models/` matches a
> directory named `models` **at any depth**, so `FULL_CODE/models/classifier.joblib` would be silently excluded and
> the zipped project would ship a detector with no model → "flags that cannot be reproduced" → disqualified.
> The artifact lives in `FULL_CODE/artifacts/`, and T7 asserts `git check-ignore` finds nothing and
> `git ls-files` contains exactly one `.joblib` (~20 MB). `PLAN.md`, `DATA_FACTS.md` and `analysis/` live under
> `FULL_CODE/docs/`; the top level holds only `README.md`, `submission/`, `FULL_CODE/`, `.gitignore`.

---

## 5. Component specifications

### 5.1 Classifier (60%)

**Features:** TF-IDF word(1,2) ∪ char_wb(2,5) over the feedback text only. Metadata blocks (channel, rating,
length, store flags) were **measured and rejected**: on the fixed split they cost 0.04–0.07 issue macro-F1
(0.893 → 0.845–0.857), because the text already encodes the channel and the dense columns swamp the sparse
norms. Experiments: `FULL_CODE/tests/tune_issue*.py`.
**Model:** three logistic regressions, `class_weight='balanced'`, C = 24 / 8 / 8, trained on
`feedback_labels_train.csv` from the `--feedback` folder, artefact committed.

| Target | Random 5-fold (probe) | **Forward holdout w1–10 → w11–13 (shipped model)** |
| --- | --- | --- |
| issue macro-F1 | 0.882 | **0.893** |
| severity weighted-F1 | 0.895 → 0.916 with floor rule | 0.891 → **0.902** with floor rule |
| actionable F1 | 0.928 | **0.910** |
| **composite** | 0.897 | **0.900** |

**Three rules that are code, not model:**
1. **Severity floor** — `max(policy_severity_floor, predicted_impact)`; provable (+0.021, 0 violations ✅).
2. **Actionable gate** — `0` for NI01–NI03; else `1` iff *specific* (what/where/when cue) **and** *routable*
   (store attributed **including locality recovery**, or type ∈ IT23–IT29, which never need a store). The
   locality half is mandatory: without it, 27.7% of rows become non-actionable by construction.
   This rule **must pass the same CV gate as a model change** (v1 left it ungated; review item A9).
3. **Duplicate-text propagation** — identical text ⇒ identical label (0 conflicts ✅). Honest value: 392 rows,
   **223 in the hidden half, ~85% of them NI01–NI03** (already F1 0.94–0.99) ✅. Keep for self-consistency with
   the evidence rule; do **not** count it as a scoring lever.

**Rejected:** transformer fine-tuning. No `sentence-transformers`, no cached embedding model, and a download would
break the no-internet run. If time remains, an SVM/LR ensemble is allowed only behind the CV gate (T9).

### 5.2 Emerging-issue detector (40%) — the actual work

One causal pass per week. For store *s*, week *w*, type *t*, using rows ≤ Sunday of *w*:

**1. Exposure (this is what kills the seasonal false positives).**
```
E(s,w) = store_baseline(s) × seasonality(w)          store_baseline = median weekly volume, weeks < w
seasonality(w) = chain_volume(w) / median chain volume
```
Measured: guarding one issue type is *not enough* — when IT26 was guarded on 2026-08-10, three other types
(IT23, IT01, IT02) took its slots ✅. The 30% chain volume surge must be divided out *once*, at the exposure level.

**2. Soft counts for ranking, hard labels for evidence.**
```
n_soft(s,w,t) = Σ_rows P(t | row)        rank with this
n_hard(s,w,t) = #rows with argmax = t    cite only these (≥2 required)
```
Reason: the classes most likely to be planted are our weakest (IT04 recall 0.65, IT08 0.67, IT06 0.68, IT10 0.73).
Hard counts at a 6-row Express store make a genuine 2-record incident look like 1 and fail the ≥2 gate. The
`n≥2` candidate pool is 245.6 cells/week on argmax counts alone ✅; locality attribution adds roughly 15%.

**3. Test against the chain, not the void.**
```
share_local  = n_soft / E(s,w)
share_chain  = same-week chain-wide share of t        (contemporaneous — measured as necessary)
p            = Poisson/tail P(X ≥ n_soft | λ = E(s,w) × max(share_chain, share_past))
```
Contemporaneous chain share is mandatory: with a past-only baseline, the 2026-08-10 app event still ranks
ST-J3CVQ/IT26 at p≈7e-12 ✅.

**4. Guard the chain-wide event — contributor-aware, or it eats real incidents.**
Measured negative result: a naive `chain z ≥ 3 → suppress type` guard suppressed **ST-01XF3/IT04 on 2026-08-24**,
the first week of a genuine planted-looking incident, because a 2-record store can move a rare type's chain count ✅.
Rule: suppress a (week, type) only when the chain's rise **survives removing the candidate store** (leave-one-out)
and the chain count is large (≥15). Test the LOO variant in Phase 2 against the measured 08-10 and 08-24 cases.

**5. Rank within format, then apply a quota.**
Measured: a single global ranking gave **Hyper 31 / Market 8 / Express 0** of 39 slots ✅, even though Express
cells are *more* surprising per cell — the score rewards count. 20 of 60 stores are Express and the brief's own
definition of the target is "small in absolute volume but rising sharply at one store".
Fix: rank by **percentile within format (week, type-agnostic)**, which measured **Hyper 14 / Market 13 / Express 12** ✅,
and enforce **≥1 of 3 flags/week from Market or Express** when such a cell clears the bar.

**6. Features that help, measured before adding them.**
`novelty = 1 if no same cell in prior 2 weeks` is true for **55.1%** of cells ✅ — it is not rare and it must not be a
multiplier. Persistence `P(cell next week | n≥2 now) = 0.329` ✅. Use a **CUSUM/EWMA persistence tie-breaker**
(+0.1 in the ranking) rather than a novelty gate; real incidents persist 3–4 weeks (ST-KXEU6/IT10: 4,4,16,14,11 ✅)
while one-off coincidence decays.

**7. Select ≤3 flags per week, and cite 4–5 ids — not 2.**
```
candidates = cells with n_hard ≥ 2, n_soft ≥ 1.8, valid store, p < threshold, LOO guard clear
rank        = percentile_within_format(score)  →  quota  →  top 3
evidence    = top 4–5 rows by P(t) that pass (b) and (c), at most one locality-only row
```
Why 4–5: checks (a)(b)(c) are reproducible locally, **check (d) is not** (their scorer uses *true* labels). With
precision ≈0.9 per cited record, 2 ids give ≈0.85–0.90 chance of passing at judging; 4 ids give ≈0.99. Extra ids
cost nothing. If a cell cannot assemble 2 locally-valid ids, **drop it and backfill the slot** with the
next-ranked cell — never emit a doomed flag (it burns a slot).

**8. Budget and suppression policy.**
* Emit **≤39 per half**, i.e. up to 3/week in *each* half; all 26 weeks are produced (weeks 1–13 are ignored on the
  hidden run but required for the public self-score and for reproducibility).
* Suppress a repeat flag at the same (store, type) **only after** a locally valid flag exists there. Measured:
  ST-KXEU6/IT10 legitimately stays hot for 5 weeks ✅; repeats cost slots but a retry is the cure for a
  check-(d) rejection at the incident's first valid week — the difference between 0 and 0.089 primary.
* Watchlist (candidates 4..n) goes to the brief, never to the flag file.

**Runtime:** pre-fitted model, ≤40k rows, ~18k cells per week → seconds ✅. The 10-minute cap is not at risk;
measured anyway (T5).

### 5.3 Weekly regional brief + routing (deliverables 1 & 2)

Per **region × latest week** (5 files, not 130 — one-pager per region; a sparkline covers history):

1. **Top 5 issues** ranked by `normalised share × severity × trend` (never raw counts).
2. **Evidence quotes** 2–3 per issue, redacted, with channel and format — *role+shift suppressed* so an Express
   store's "counter 2 cashier" cannot identify one person.
3. **Affected stores** with format (a Hyper problem is not an Express problem).
4. **Trend arrow** ↑/→/↓ with the ratio, computed causally.
5. **Routing block** — `owner_function` from the taxonomy, severity, SLA, and the escalation rule verbatim:
   *critical → region head + function head immediately; high → function owner in 48 h; medium → weekly function
   review; low → store-manager queue. NI01–NI03 are never routed.*
6. **Emerging watchlist** — flags raised this week plus near-misses, each with evidence ids.
7. **"What this system cannot see"** box — 18.5% unattributable rows, `n≥2` blind spot on decaying tails,
   unverified feedback, and the precision statement numbers from `score.json`.
8. **Precision statement** — of records marked actionable, the fraction truly actionable; and the same for
   actionable ∧ high/critical. Quoted from the scorer, never hand-typed.

Static HTML (Jinja) + print-to-PDF from the browser. No node build, no network at render.

**Served app:** `app/api` (FastAPI) exposes the artefacts as JSON; `app/web` (Next.js) renders the dashboard —
region tabs, top-5 issues with quotes, affected stores, trend arrows, routing block, emerging watchlist, and a
click-through from an issue to its evidence ids and the underlying feedback rows. Both are additive: deleting the
app never changes `submission/`.

### 5.4 Dedup (stretch)

Exact-duplicate groups only (647 ✅) — report "N reports, M distinct" in the brief. Skip cosine clustering: the
measured cross-channel restatements are lexically diverse ("chhote kaale kan" / "insects in atta" / "keeda mila"),
so a similarity threshold either misses them or merges unrelated issues. Dedup never reduces a flag's evidence
below 2 ids.

---

## 6. `evaluate.py` — rebuild from spec (critical path)

The pack contains **only six CSVs** — no `evaluate.py`, no `baseline/baseline.py`, no `sample_submission/` ✅.
We implement the scorer from the written spec and treat these as the truth anchors:

1. Schema validator (both exact headers, `;` separator with no spaces, `confidence` clipped to [0,1], Monday dates,
   unique (week, store, type), 39,769 prediction rows).
2. Classification block on the labelled subset.
3. Evidence checker (a)–(d) verbatim, including "locality only when `store_id` is empty" and "each id counted once".
4. Lead block: flags restricted to the scored half → `avg_flags_per_week` → flood → `lead_score`; public run uses
   EX-1 (ST-D69EG/IT17, onset 2026-04-27, naive 2026-05-18 ✅).
5. Flood factor, rejection reasons, **flag precision**, **precision statement**.
6. `score.json` with every intermediate, so the deck quotes numbers, not arithmetic.

**Anchors we can test:** the published lead→score table (+3→5/6, +1→0.50, never→0.0 ✅) and the evidence worked
example (2 pass / 1 fail, and "relabel an id → rejected"). **Anchor we cannot test:** the documented 0.48 baseline —
its code is missing, so we do not chase it (review item A7).

**Know the evaluator's blind spot:** `naive_detect_week` uses **chain-wide true-label counts**, which we never see
for weeks 14–26. Reconstructing it from predicted labels fires a week early on EX-1 (2026-05-04 vs the documented
2026-05-18) — so a ±1–2 week reconstruction error is normal. Report lead as a **range plus a dev-set detection
count**, never a point estimate.

---

## 7. Risk register

| # | Risk | Sev | Mitigation |
| --- | --- | --- | --- |
| R1 | Official scorer missing → our numbers may not match the jury's | **High** | Rebuild from spec; anchor on the two published tables + synthetic fixtures; never tune to our scorer's quirks |
| R2 | Under-emitting flags (v1 plan) | **High** | 3/week ceiling, ≤39/half, all 26 weeks; only the quality bar may reduce output |
| R3 | `models/` in `.gitignore` excludes the model artefact | **High** | `FULL_CODE/artifacts/`; T7 asserts `git check-ignore` empty + one `.joblib` tracked |
| R4 | Hindsight / disguised-run disqualification | **High** | T2 truncation, T3 full-pipeline disguiser (dates shifted so week 14 leaves the 14–26 window), T4 scoped lint, README statement |
| R5 | Detector overfitted to the three visible bursts | **High** | General rule only; injector-based recall is the objective (T11b); offline sensitivity is a check, never a target |
| R6 | Check-(d) rejections at judging (we validate on our own labels) | **High** | Cite 4–5 ids; ≥2 argmax-confirmed; retry policy at the same (store,type) |
| R7 | Chain-wide events / festivals hijack flags | Med | Week-level exposure factor + contemporaneous chain share + LOO guard; 2026-08-10 regression test (≤1 flag) |
| R8 | Express stores starved by any global ranking | Med | Format percentile + ≥1 Market/Express flag/week |
| R9 | Lead unknowable on the hidden half | Med | Report ranges + dev counts; never quote a hidden lead |
| R10 | Severity `critical` is 41 cases | Med | Floor rule + harm/injury/allergy/assault promotion; measured 0.902 floor-corrected on holdout |
| R11 | 2-evidence rule caps lead near onset | Med | Plan +1; say so in the deck (honesty scores on framing) |
| R12 | Time burn on the detector at the expense of 75 rubric points | Med | Written go/no-go at hour 11 (G2); §12 artifacts are scheduled, not optional |
| R13 | Runtime on the jury laptop | Low | Measured seconds ✅; T5 |
| R14 | Judges cannot run the app (no node / no `npm ci`) | Med | Commit a static export of the latest brief week; API is stdlib-fastapi and one command; the app is never on the scoring path |

---

## 8. Validation & test plan

| ID | Test | Pass criterion |
| --- | --- | --- |
| T1 | Schema validator | 39,769 unique ids, valid vocabularies, both headers exact, `;` no spaces, confidence ∈ [0,1], Mondays, flags unique per (week, store, type), `detector_cmd.txt` shape exact |
| **T-cat** | **Per-week `detect.py` runs concatenated vs the submitted file** | **byte-identical** (catches hand-edits, non-Monday dates, ordering, header drift) |
| T2 | Causality: truncated file vs full file | byte-identical flags |
| T3 | Disguised replay of the **whole pipeline** (ids remapped, dates shifted ≥4 weeks so real week 14 leaves the window; names kept) | same stores (by name), types and week offsets; zero id-dependence |
| T4 | No-hardcode lint, scoped to `detect.py` + `classify.py` | no `ST-`/`FB-`/`2026-`/literal week numbers outside fixtures |
| T5 | Runtime per `--as-of` (largest slice) | < 10 min (expect < 1) |
| T6 | Determinism | byte-identical output on rerun |
| T7 | Reproducibility + packaging | `pipeline.py` regenerates both files from a clean clone; `git check-ignore` empty for the artefact; one tracked `.joblib`; top level clean |
| T8 | Evidence fixtures | synthetic cases: wrong week, wrong store (`store_id` present), duplicate id, relabelled id, 2-good+2-bad → pass; matches documented outcomes |
| T9 | CV gate (models **and** rules) | forward holdout >= 0.893 issue macro-F1, >= 0.902 floor-corrected severity; actionable gate must not regress 0.910 |
| T10 | Budget audit | ≤3/week, ≤39 per half, all 26 weeks present |
| T11a | Offline sensitivity | general rule fires on EX-1 ≤ 2026-05-11 and on the independently observed bursts (ST-KXEU6/IT10 from 2026-07-13, ST-01XF3/IT04) **without per-incident tuning** |
| T11b | **Injector recall** | measured: **6/6 caught at lead +0** for injected incidents producing ≥3 records (k=3,5, all formats); **0/4** for k=2, because two records of a known type are statistically ordinary (p≈0.2) and the 3-flag budget cannot chase coincidences. Target ≥70% for k≥3 is met. |
| T12 | Isolation | rename `data/` away, run from project root against a foreign `--feedback` folder → still works, no stray reads |
| T13 | 2026-08-10 regression | ≤1 flag that week (chain-wide app/sale event, measured ✅) |
| T14 | README checklist (rule 12) | setup, data placement, model provenance ("no downloads"), causality, limitations, responsibility |

**Guardrail:** T11a is a sanity check, never a tuning target. If a change helps one known burst only, it is
overfitting and is rejected. T11b (injection) is the objective because it measures false negatives, which the
known bursts cannot.

---

## 9. Work plan (build order — executed in this workspace)

**Phase 0 — skeleton + scorer first**
1. Repo skeleton, `.gitignore`, `detector_cmd.txt`, packaging assertions.
2. `utils/core.py` (pack loader, week calendar, locality attribution, evidence checker) + fixtures.
3. `evaluate.py` v0 — classification + evidence + lead + flood, so every later change is measured.

**Phase 1 — valid submission**
4. `classify.py` → 39,769 predictions; T1 schema green.
5. `detect.py` v1 — exposure, soft counts, same-week chain share, top-3/week, evidence verification, 4–5 cited ids.
6. `pipeline.py` reproduces all three files from scratch.
- **G1:** classification ≥ 0.86 on forward holdout, both submission files valid.
- **G1b:** EX-1 caught with ≥2 valid evidence ids at ≤ 2026-05-11. *This one test proves the whole 40% is alive.*

**Phase 2 — detector craft**
7. Injector harness (T11b) → detection rate / lead vs threshold, per format. Then LOO guard, format percentile +
   quota, CUSUM tie-breaker. Ablation table kept as we go (§12).
- **G2:** if injector recall < 50% at any threshold, stop adding features and ship v1; time goes to §12.

**Phase 3 — briefs, routing, precision statement**
8. Five regional one-pagers from stored artefacts; escalation rule printed in every brief; numbers from `score.json`.

**Phase 4 — demo + hardening**
9. `app/api` (FastAPI) over the artefacts, then `app/web` (Next.js): region tabs, top-5 issues with quotes and
   affected stores, trend arrows, routing block, emerging watchlist, issue → evidence ids → source rows, dedup view,
   2026-08-10 "we don't cry wolf" case. Commit a static export of the latest week so the demo survives a laptop
   without npm. Terminal demo of `detect.py --as-of` stays the reproducibility proof (no in-app retraining button).

**Phase 5 — freeze**
10. README, T-cat/T3/T7/T12, fresh-clone zip, disguised-run rehearsal, pitch runs.

---

## 10. Decisions log

| # | Decision | Why |
| --- | --- | --- |
| D1 | TF-IDF + linear models; no transformers | 0.890 forward holdout ✅; no download risk; runtime trivial |
| D2 | Severity = `max(floor, impact)` in code | Provable (+0.021, 0 violations ✅) |
| D3 | Rank on soft counts, cite hard labels | Detection is gated by our weakest classes (IT04/06/08/10) |
| D4 | Same-week chain share + week-level exposure seasonality | Past-only baseline still ranks the 08-10 event at p≈1e-12 ✅ |
| D5 | Percentile-within-format ranking + Market/Express quota | Global ranking gave Express 0 of 39 slots ✅ |
| D6 | 3 flags/week, ≤39 per half, all 26 weeks | Flood factor is 1.0 at ≤39; under-emission is pure loss |
| D7 | Cite 4–5 evidence ids | Check (d) is judged on true labels; 2 ids ≈ 87% pass |
| D8 | Suppress repeats only after a locally valid flag | Retries are the only cure for a check-(d) rejection |
| D9 | Rebuild `evaluate.py`; do not chase the 0.48 baseline | The baseline's code is missing ✅ |
| D10 | Exact-dup dedup only | Lexical diversity across channels defeats similarity thresholds |

---

## 11. Open items

1. **Team id** — needed for `teamID_R5.zip` at the very end (placeholder `teamID` until then).
2. **Brief language** — English (data is multilingual; briefs are internal). Flagging, not blocking.
3. **Pack's missing files** — if the real `evaluate.py` / `baseline.py` / `sample_submission/` surface, they replace
   §6. Until then our rebuild is the scorer of record.

Everything else is decided. Build order is §9; the repo is `FULL_CODE/` with `submission/` beside it.

---

## 12. Rubric artifacts (75 of 100 points — schedule these, don't hope for them)

| Artifact | Where | Cost | Why it scores |
| --- | --- | --- | --- |
| **Ablation table** — precision@3 and injector recall with/without {soft counts, same-week chain share, LOO guard, format quota, CUSUM} | deck + README | 1 h (accrues during Phase 2) | Technical soundness 25% is "show me your evidence" |
| **Null calibration** — score distribution under permuted store labels, operating point marked | deck | 1 h | Answers "how do you know it isn't noise?" — currently unanswerable |
| **Model card** — 0.890 forward holdout, weakest classes, synthetic-label caveat, reproduce command | README | 45 min | Framing + soundness |
| **Refused uses** — no individual staff action from `staff_shift_note` (8,347 rows); IT05 welfare excluded from ranking; role+shift suppressed in quotes | brief + README | 45 min | Responsibility 15% |
| **Cost of a false escalation** (₹ store visit, manager-hour) — turns selectivity into policy | deck | 20 min | Turns an apology into a design choice |
| **One-command repro** (`pipeline.py && git diff --exit-code submission/`) | README | 10 min | Usability + soundness |
| **Honest limitations box** (18.5% unattributable, 2-evidence cap, unverified feedback) | every brief | 30 min | Responsibility + usability |
| **Public-run number** (0.73 vs reference 0.48) with the caveat that it is the easy half | deck | 15 min | Framing |







