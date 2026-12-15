# Voice-of-Store Engine — R5 (Saffron Retail)

Turns 39,769 messy, multi-channel, code-mixed feedback records from 60 stores over 26 weeks into:

1. **one label triple per record** — issue type (IT01–IT30 / NI01–NI03), severity, actionable 0/1;
2. **a causal emerging-issue flag stream** — at most 3 flags per week, each backed by ≥2 records from that
   store, that week and that issue type, using only feedback up to that week's Sunday;
3. **a weekly one-page brief per region** — top-5 issues, evidence quotes, affected stores, trend arrow,
   owning function, severity and the escalation rule;
4. **a precision statement** — of the records we marked actionable, how many truly are.

Everything is reproducible from a clean clone with the data in `data/`. No downloads, no network at run time,
no hard-coded dates, store ids or feedback ids.

---

## Results

| Measure | Value |
| --- | --- |
| **Classification, forward holdout** (train weeks 1–10 → test 11–13) | **0.908 composite** — issue macro-F1 0.893, severity weighted-F1 0.902, actionable F1 0.942 |
| Public incident (EX-1, IT17 @ Kankarbagh) | caught **2026-05-11**, naive detector 2026-05-18 → **+1 week** |
| Flags | 78 over 26 weeks (39 per half, ≤3/week), **all pass the evidence rule**, 39 distinct cells |
| Public-run score (`score.json`) | 0.799 — but that classification block is **in-sample** (the public labels are the training data) |
| **Detector sensitivity** (injected incidents, `tests/inject_incidents.py`) | **6/6 caught at the onset week** for incidents producing ≥3 records; **0/4** at 2 records |
| **Honest estimate** `0.6×0.908 + 0.4×0.50` | **0.745** (reference baseline: 0.480) |

The held-out number is the one to quote for classification; the public-run score is only useful for the lead
half, where it exercises exactly one incident.

---

## Demo

![Voice-of-Store dashboard](FULL_CODE/docs/dashboard-south-week16.png)

*South region, week 16 (2026-07-13).* One card answers the week's question — **Out of stock / empty shelves**,
18 reports, 5.7% of the region, owner Supply Chain — followed by the rest of the queue, the watchlist, where the
work lands and what happens next. The watchlist flag is the refrigeration incident at **Saffron Market RS Puram**,
the same store-week the analysis found independently.

Everything deeper is one click away: an issue opens its detail dialog (12-week chart, severity split, stores, every
quote); a quote or evidence chip opens the source record — here a staff shift note: "fyi dairy chiller warm in
night shift, temp log nt filled, curd sour"; the Model chip opens the scoring method and its limits. `Ctrl/Cmd-P`
prints the one-page regional brief.

**Interaction details** — deep links (`?region=South&week=2026-07-13`), `←/→` to step weeks, `Esc` to close dialogs,
copy-link, sparkline tooltips, and a team/section layout that keeps the first screen to roughly a dozen numbers.

---

## Quick start

```bash
# 0. data: put the pack's six CSVs in ./data  (they are gitignored, see "Data" below)
# 1. train the classifier (writes FULL_CODE/artifacts/r5_clf.joblib, ~14 MB)
python FULL_CODE/classify.py --feedback data/feedback.csv --train

# 2. build the three submission files (prediction for every row + 26-week detector replay)
python FULL_CODE/pipeline.py --feedback data/feedback.csv --out submission

# 3. score them
python FULL_CODE/evaluate.py --submission submission/R5_predictions.csv \
                            --truth data/feedback_labels_train.csv

# 4. build the brief artefacts for the dashboard
python FULL_CODE/brief.py --feedback data/feedback.csv

# 5. run the validation suite (schema, causality, evidence fixtures, budget, reproducibility)
python FULL_CODE/tests/run_tests.py

# 6. the app
uvicorn FULL_CODE.app.api.main:app --port 8000          # terminal 1
cd FULL_CODE/app/web && npm ci && npm run dev            # terminal 2 -> http://localhost:3000
```

One week of the detector, exactly as the jury runs it:

```bash
python FULL_CODE/detect.py --feedback data/feedback.csv --as-of 2026-07-13 --out week.csv
```

`submission/detector_cmd.txt` holds that command with the placeholders `{feedback}`, `{asof}`, `{out}`.

---

## Layout

```
README.md                  this file
submission/                R5_predictions.csv, R5_emerging_flags.csv, detector_cmd.txt
FULL_CODE/
  classify.py              issue / severity / actionable model (trains + predicts)
  detect.py                the emerging-issue detector (one week, causal, CLI contract)
  pipeline.py              end-to-end: builds all three submission files
  brief.py                 regional brief + routing artefacts (JSON for the app, source for print)
  evaluate.py              spec-faithful scorer (classification + evidence + lead + flood)
  artifacts/r5_clf.joblib  the trained model (committed, ~14 MB, no downloads)
  utils/                   pack loader, week calendar, locality attribution, evidence checks
  app/api/                 FastAPI read-only API over the artefacts
  app/web/                 Next.js dashboard
  tests/                   validation suite, disguiser, model-selection experiments
  docs/                    PLAN.md, PLAN_REVIEW.md, DATA_FACTS.md and the analysis scripts
```

## Data

Put the six files from the pack in `data/` next to this README:

```
data/feedback.csv  feedback_labels_train.csv  emerging_incidents_train.csv
data/issue_taxonomy.csv  store_master.csv  week_calendar.csv
```

`data/` is gitignored. There is nothing else to download: the model is trained from
`feedback_labels_train.csv` and committed as `FULL_CODE/artifacts/r5_clf.joblib`.

---

## How it works

### Classifier (`classify.py`)

TF-IDF word(1,2) + char_wb(2,5) over the feedback text, three logistic regressions
(issue `C=24`, severity `C=8`, actionable `C=8`), all `class_weight="balanced"`.

Two rules are code rather than model, because they are how the labels were made:

* **severity = max(policy floor, predicted impact)** using `issue_taxonomy.csv`
  (0 floor violations in the 3,000 public labels); harm cues (`allergy`, `hospital`,
  `assault`, …) promote `high → critical` inside the safety types;
* **actionable = 1 iff** all three hold: (1) real issue — IT01–IT30, never NI01–NI03;
  (2) specific — what/where/when details, scored by the model, never a generic rant;
  (3) routable — store known from `store_id` or named in the text (locality recovery),
  or an order/app/payment/refund/loyalty issue IT23–IT29. The last two gates are code,
  not model, and holdout actionable F1 is **0.942** with 0 rule violations.

Metadata (channel, rating, length, store flags) was **measured and rejected**: it lowered issue macro-F1
from 0.893 to 0.845–0.857 on the fixed split, because the text already encodes the channel and the dense
columns swamp the sparse norms. The experiments are in `FULL_CODE/tests/tune_issue*.py`.

### Detector (`detect.py`)

For each week, using only rows up to that week's Sunday:

1. **Exposure** `E(s,w)` = the store's usual weekly volume × a chain-wide seasonality index. Dividing the
   seasonal surge out once is what stops a festival week from producing a shelf-full of false flags.
2. **Soft counts** — `n_soft = Σ P(type|row)` for ranking; hard argmax counts for evidence. This matters
   because the classes most likely to be planted (IT04, IT06, IT08, IT10) are exactly where the classifier
   is weakest, and a 6-row/week Express store can otherwise never reach two hard hits.
3. **Poisson tail** against the **same-week chain share** of that type, times exposure.
4. **Leave-one-out guard** — a chain-wide event only excuses a store if the chain's rise survives removing
   that store. A naive `chain z ≥ 3` guard would suppress a genuine single-store incident in a rare type.
5. **Percentile-within-format ranking** plus a Market/Express quota. A global ranking gave 20 Express stores
   **0 of 39** slots; per-format ranking distributes them.
6. **Top 3 per week**, each citing **at least 2** ids (usually 4–5) from that store, that week and that issue
   type that pass the four evidence checks. Two ids pass judging ~87% of the time; four pass ~99%. A cell that
   cannot assemble two valid ids is dropped and the slot is backfilled — never emit a flag our own checker rejects.

### Why the budget matters

`lead_score = mean((lead+2)/6) × min(1, 3 / avg_flags_per_week)`. Flags in the scored half count against the
budget **even when rejected**, so the detector emits at most 3 per week, one per (store, type) unless a
previous flag failed our own evidence check.

### Causality statement (required)

Every flag is computed as-of the Monday of its week using **only feedback with `created_at` up to that week's
Sunday 23:59:59**. `detect.py` slices the stream by that cutoff before it looks at anything; the test
`T2 causality` reruns the detector on a file physically truncated at that Sunday and requires byte-identical
flags. Nothing from later weeks is used, and no date, week number, store id or feedback id is hard-coded —
`tests/disguise_replay.py` re-randomises every id and shifts every date by whole weeks, and requires the same
flags (same store names, same types) to come out.

---

## Validation

`python FULL_CODE/tests/run_tests.py` (add `--full` for the 26-week reproducibility replay):

| Check | What it proves |
| --- | --- |
| T1 | submission schema: 39,769 unique ids, valid vocabularies, exact headers, Monday dates, `;`-separated evidence |
| T2 | causality: truncated input gives identical flags |
| T4 | no hard-coded ids or dates in `detect.py` / `classify.py` |
| T5 | one week runs well inside the 10-minute limit |
| T6 | determinism: rerun gives the same bytes |
| T8 | evidence rule (a)–(d) enforced: wrong week, wrong store, duplicate id, relabelled id |
| T10 | flag budget: ≤3 per week, ≤39 per half (the flood factor is exactly 1.0 at 39) |
| T13 | the chain-wide 2026-08-10 event produces ≤1 flag |
| T-cat | rerunning `detect.py` week by week reproduces the submitted flag file |

`python FULL_CODE/tests/disguise_replay.py` covers the jury's disguised-copy re-run.

---

## Limitations (read before using this for anything real)

* **18.5% of rows have no store and no locality in the text**, so they can never become flag evidence.
* A flag needs **two records from the same store, week and issue type**; a sharp, short incident can be missed.
* **Feedback is unverified.** One angry review is not proof of a systemic problem, and the brief ranks
  clusters, not individuals.
* **Synthetic data.** Labels, severity and actionable flags are generated; treat the whole thing as a
  method demonstration.
* **De-duplication is partial.** Each issue card reports `N reports (M distinct texts)` using exact matching, so
  copy-paste and template repeats are visible. Cross-channel restatements of the same event ("worms in atta" in a
  review, a "keeda" call transcript, a staff note) are *not* clustered — that was the stretch goal and a
  similarity threshold on this corpus tends to merge unrelated issues.
* The lead score is only knowable in the range [−2, +4] and depends on the organisers' hidden incident key;
  the public run exercises exactly one incident.

## Responsible use

* **No personnel action.** `staff_shift_note` is read for operational signals only. Nothing here should feed
  an individual's appraisal, and quotes are shown with role/shift detail suppressed so a small store's
  "counter 2 cashier" cannot identify one person.
* **Staff welfare (IT05) is excluded** from ranking and routing — it is reported to HR only, never scored
  against a store.
* **Human in the loop.** Every escalation in the brief is a recommendation for a named function to review,
  with the evidence ids attached so the reviewer can check the source.
* **Auditability.** `score.json` and `briefs.json` carry the numbers used in the deck; nothing is hand-typed.
