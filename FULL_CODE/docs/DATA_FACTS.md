# DATA_FACTS — what the R5 pack actually contains

Everything below was **measured** on `R5-datasets.zip` (extracted to `data/`), not taken from the
brief. It is the evidence base for `PLAN.md`. Reproduce with:

```powershell
python FULL_CODE/docs/analysis/verify_pack.py              # 57 assertions, all pass
python FULL_CODE/docs/analysis/model_probe.py              # random-5-fold CV numbers (~40 s)
python FULL_CODE/docs/analysis/incident_probe.py           # incident + burst evidence
python FULL_CODE/docs/analysis/plan_validation.py          # holdout + detector-ranking experiments (~2 min)
```

**Pack contents (important):** the zip holds **only six CSVs** — `feedback.csv`, `feedback_labels_train.csv`,
`issue_taxonomy.csv`, `store_master.csv`, `week_calendar.csv`, `emerging_incidents_train.csv`.
There is **no `evaluate.py`, no `baseline/baseline.py`, no `sample_submission/`**, although the problem statement
instructs us to run them in the "Hour Zero quick start". We must rebuild the scorer from the written spec
(`PLAN.md` §6, risk R1).

---

## 1. Feedback stream

| Property | Measured |
| --- | --- |
| Rows | 39,769 · unique `feedback_id` 39,769 · no exact duplicate rows |
| Date range | 2026-03-30 08:24 → 2026-09-27 23:53 (exactly 26 Mon–Sun weeks) |
| Channels | `in_app` 13,340 · `online_review` 9,602 · `call_centre_ticket` 8,480 · `staff_shift_note` 8,347 |
| `store_id` missing | 10,999 (27.7%): in_app 45.0%, online_review 32.6%, call-centre 22.0%, staff 0.0% |
| `rating` missing | 17,212 (43.3%): always for staff notes and call-centre; 4.0% of online reviews |
| Text length | median 87 chars; means: in_app 67, staff 65, online 144, call-centre 348 |
| Weekly volume | median 1,506; range 1,400–1,634; spikes 1,989 (2026-08-10) and 1,667 (2026-09-14) |
| Text variety | English, Hinglish, transliterated Tamil, transliterated Marathi, all Latin script |

**Channel shape differs enough that `channel` is a first-class feature** (row-normalised share of each issue type):

| Signal | Example |
| --- | --- |
| Staff notes dominate | IT05 staff welfare 98%, IT02 understaffing 72%, IT09 roof leak 63% |
| Call-centre dominates | IT28 refunds 55%, IT27 payments 50%, IT23 delivery 42% |
| Reviews dominate | IT01 queues 40%, IT12 carry-bag 47%, IT03 rude staff 46% |
| In-app dominates | NI03 spam 68%, IT29 loyalty 46%, IT22 assortment 41% |
| Impossible in a channel | IT05 never in in_app/call-centre; NI03 never in staff/call-centre |

**Store attribution.** Online/app/call rows often lack `store_id`, but **3,652 of the 10,999 missing rows (33.2%)**
name a locality in the text. The 60 localities are unique, and **none is a substring of another**, so an exact
case-insensitive match is safe. Effective store coverage: **81.5%** of all rows.

## 2. Store master

* 60 stores, 5 regions (North/West/South/East/Central), 3 formats: Hyper 14, Market 26, Express 20.
* Volume is essentially a function of footfall: **Pearson 0.997**, **Spearman 0.964**.
* Rows per store per week: **Hyper ≈ 42.8** (29.7–51.5), **Market ≈ 14.9** (11.8–19.2), **Express ≈ 5.9** (4.1–7.0).
  → A count of 3 is a crisis at an Express store and a Tuesday at a Hyper. Raw counts must never be compared
  across formats.

## 3. Labels (public sample, weeks 1–13)

| Property | Measured |
| --- | --- |
| Rows | 3,000, all ids present in `feedback.csv`, 209–281 per week, weeks 1–13 only |
| Channels | in_app 906 · online_review 738 · staff_shift_note 689 · call_centre 667 |
| Classes | 33; smallest IT04 37, largest NI02 214 (rare types deliberately over-sampled) |
| Severity | low 1,696 · medium 743 · high 520 · critical **41** |
| Actionable | 1 → 1,776 (59.2%); NI01–NI03 → **0** actionable, all 497 of them |
| Actionable rate, IT* | 71.0% |
| Policy floor violations | **0** — `severity = max(floor, impact)` holds exactly |
| Identical texts | 15 texts labelled more than once, **0 with conflicting type** |
| `store_id` missing | 24.8% of labelled rows |

Severity floors observed in the labels (min severity ever seen per type): IT04/IT06/IT08/IT16/IT17/IT18 → `high`;
IT27 → `medium`; everything else reaches `low`. Critical cases exist for IT04 (4), IT06 (6), IT08 (2), IT10 (7),
IT16 (9), IT17 (4), IT18 (9).

**Implication:** severity is **not** an independent modelling problem. Predict type + impact, then apply
`max(floor, impact)`. Measured: weighted-F1 0.895 → **0.916** with the floor rule, for free.

## 4. Classifier ceiling (measured, 5-fold CV on the 3,000 labels)

TF-IDF word 1–2-gram ∪ char_wb 2–5-gram → logistic regression, `class_weight='balanced'`:

| Target | Metric | Random 5-fold | Forward holdout (w1–10 → w11–13) |
| --- | --- | --- | --- |
| issue type | macro-F1 | **0.882** (acc 0.899) | **0.893** |
| severity | weighted-F1 | 0.895 (**0.916** floor rule) | 0.891 (**0.902**) |
| actionable | F1 | **0.928** | **0.910** |
| **classification** | 0.5/0.25/0.25 | **0.897** (**0.902** floor) | **0.900** |

Backward holdout (train w4–13 → w1–3): issue 0.880, severity 0.892 (0.911), actionable 0.920, composite 0.893.
Weakest classes (where the macro-F1 is lost): IT04 0.72, IT08 0.77, IT02 0.78, IT06 0.79, IT10 0.79, IT18 0.82.
Strongest: NI03 0.99, IT05/IT20/IT23 0.95.

Two measured corrections to the v1 plan:
* **Metadata features hurt.** Adding channel/rating/length/store flags to the text features cost 0.04–0.07 issue
  macro-F1 (0.893 → 0.845–0.857). The text already encodes the channel; the dense columns swamp sparse norms.
  The shipped model is text-only (`FULL_CODE/tests/tune_issue*.py`).
* **Temporal optimism is small.** Chronological holdouts land within 0.004 of random CV, so the plan quotes 0.90
  with a band of 0.87–0.90.

## 5. Emerging-issue signal

### 5.1 The public worked example (given, not hidden)

`EX-1` · **IT17** contamination · **ST-D69EG** (Saffron Market Kankarbagh, Patna, East) · onset **2026-04-27** ·
naive detection **2026-05-18** · last feedback **2026-06-08**.

Store-week evidence:

| Week | Volume | Labelled IT17 | Insect/contamination lexicon hits |
| --- | --- | --- | --- |
| 2026-04-20 | 16 | 0 | 0 |
| 2026-04-27 (onset) | 11 | 0 | **1** |
| 2026-05-04 | 18 | 1 | 1 |
| 2026-05-11 | 22 | 1 | 2 |
| 2026-05-18 | **43** | 4 | **17** |
| 2026-05-25 | 30 | 2 | 5 |
| 2026-06-01 | 18 | 4 | 2 |

**Three design-relevant conclusions.**
1. The planted incident manifests as a **volume surge plus a theme surge** (43 vs median 16; 17 lexicon hits vs 0–2).
2. The **2-evidence rule caps achievable lead**: the onset week contains at most 1 attributable candidate record, so
   an onset-week flag (+3) is arithmetically impossible here. Earliest defensible valid flag = 2026-05-11 → **+1**.
   Plan for +1 everywhere, celebrate +2.
3. Naive **raw counts** would have fired at 2026-05-18 (the naive detector's own week) — a normalised share signal
   with a low-volume guard is what buys lead time, not a bigger threshold.

### 5.2 Store-week total-volume outliers across all 26 weeks

Top of the list (ratio to that store's own median volume):

| Store | Week | Volume | ×median | Dominant theme |
| --- | --- | --- | --- | --- |
| ST-01XF3 Dharampeth (Market, West) | 2026-08-31 | 40 | 2.86 | staff misconduct / "counter 2 cashier", abuse |
| ST-EVSEI Vashi (Express, West) | 2026-09-07 | 14 | 2.80 | oil seepage behind shelf, slow billing, hygiene |
| ST-KXEU6 RS Puram (Market, South) | 2026-07-27 | 49 | 2.72 | refrigeration / cold-chain (16 hits) |
| ST-D69EG Kankarbagh (Market, East) | 2026-05-18 | 43 | 2.69 | the public IT17 incident |
| ST-01XF3 Dharampeth | 2026-08-24 | 37 | 2.64 | same misconduct theme, building |
| ST-KXEU6 RS Puram | 2026-08-03 | 37 | 2.06 | same refrigeration theme (14 hits) |
| ST-QUO09 Adyar (Market, South) | 2026-08-10 | 26 | 2.17 | app/payment — **chain-wide**, not local |

Theme trajectories:

* **ST-KXEU6 / refrigeration (IT10):** 1,0,0,0,1,0,0,0,0,0,0,0,1,2,2,**4,4,16,14,11**,2,2,0,0,0,0 —
  ramp → peak → decay, volume 19,19,**49,37,31**. Textbook planted incident, and it starts **before** the
  chain-wide 2026-08-10 event, so the detector must not blame the festival.
* **ST-01XF3 / staff misconduct (IT04):** absolute counts tiny (1, 2, 2) but the theme is **new at that store** and
  the store's volume doubles. This is exactly the brief's "small in absolute volume but rising sharply at one store".
* **ST-EVSEI Vashi:** volume 14 vs median 5 at 2026-09-07, no single high-count theme — consistent with a
  multi-theme incident or an ordinary noisy week. **Unresolved, and deliberately left unresolved**: it is evidence
  that a volume-only detector cannot explain the stream.
* **2026-08-10 chain-wide event:** 1,989 rows, in_app 734, "app" in 421 texts, IT26 spikes at **many** stores
  simultaneously (ST-J3CVQ 19 hits, ST-5DTIW 6, ST-001JY 6, ST-FG0F3 4, ST-VQDPW 4, …). Any detector that ranks
  local counts without a chain-wide control will spend its entire flag budget here.

> **Guardrail:** these bursts are used **only** to prove the general detector fires/doesn't fire, never to place or
> tune a flag. Per-incident tuning is hindsight and is disqualifying.

### 5.3 The flag-budget problem, quantified

| Quantity | Value |
| --- | --- |
| (store, week, issue) cells in the stream | 17,557 |
| cells with **n ≥ 2** (i.e. evidence-eligible) | **6,385** → **245.6 per week** |
| …of which mean classifier confidence ≥ 0.8 | 77.8 per week |
| flags the flood penalty tolerates | 3/week → **39 over the 13 scored weeks** |
| required selectivity | **≈ 1.0–1.2%** of evidence-eligible cells |

This is the single most important number in the project: the detection task is not "find candidate cells", it is
"rank ~245 candidates and emit up to 3".

Measured ranking behaviour (see `FULL_CODE/docs/analysis/plan_validation.py`): a single global score gave
**Hyper 31 / Market 8 / Express 0** of 39 slots; percentile-within-format gave **14 / 13 / 12**. And on
2026-08-10 the chain-wide app event still took all 3 slots under both a past-only and a same-week chain baseline,
and handed them to three *other* issue types once IT26 was suppressed — i.e. the week-level volume surge, not the
issue type, is the thing to normalise away.

## 6. Duplicates and text reuse

* 647 distinct texts occur more than once, covering 1,912 rows (1,265 redundant copies); most repeated: `hiii` ×33.
* 3,392 rows (8.5%) share a text with the training labels; 392 of those are unlabelled → free label propagation.
* Cross-channel restatement is real: the same incident appears as chatty in-app lines, long call transcripts, and
  terse staff notes within a few days (e.g. "chhote kaale kan" / "insects in atta" / "keeda mila" for EX-1).

## 7. Facts that constrain the implementation (not opinions)

1. Every row must be predicted: 39,769 output rows, all ids, no duplicates.
2. Week boundaries must come from `week_calendar.csv`, because the jury's disguised copy shifts all dates by whole
   weeks and re-randomises ids; store names and localities are preserved.
3. `store_id`-less rows can only ever be evidence via locality names in the text (check (b)).
4. Our own labels decide evidence validity when *we* self-score; the **true** labels decide at judging time.
5. Chain-wide events, festivals and seasonality produce spikes that are not store problems (2026-08-10 measured).
6. ~18.5% of rows can never be used as evidence — the detector must work with 4/5 of the stream.



## 8. Detector sensitivity on injected incidents (measured)

`python FULL_CODE/tests/inject_incidents.py --data data --n 12 --k 2,3,5` plants incidents into a temporary
copy of the pack (sampling real texts of the chosen type, new ids, same store-week) and asks one question:
did the detector flag that cell, and how early?

| Injected size | IT-type incidents caught | Lead |
| --- | --- | --- |
| k = 3 records | 1/1 | caught at the onset week (+0) |
| k = 5 records | 5/5 | caught at the onset week (+0) |
| k = 2 records | 0/4 | never ranked in the top 3 |

Diagnosis (`FULL_CODE/docs/analysis/k2_diagnosis.py`): a k=2 cell **is** evidence-eligible (n_hard 2, local
excess 12.6×) but its Poisson tail is p ≈ 0.21 — two reports of a common type are statistically ordinary, so it
sits below genuine anomalies in a 3-slot week. The detector therefore buys **precision at the top of the budget**
rather than chasing coincidences; a 2-record incident would need a much larger flag budget to be worth chasing.

Two of the twelve injections were on NI01/NI02 (praise / general comment), which are never routed by design and
are excluded from the counts above.

With 3 flags/week the budget is 39 over the scored half. At the measured ranking, incidents of ≥3 records are
caught on their first week; the remaining slots go to weaker (real but small) surges.
