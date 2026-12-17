# Voice-of-Store — R5 (Saffron Retail)

This is our R5 submission for the Saffron Retail Voice-of-Store problem. It takes 39,769 feedback rows from 60 stores over 26 weeks — in-app, online reviews, call-centre tickets and staff notes, in English, Hindi and code-mixed text — and turns them into:

- one label triple per row: issue type (`IT01`–`IT30` / `NI01`–`NI03`), severity and actionable `0/1`;
- a weekly emerging-issue flag stream: at most 3 flags per week, each backed by at least 2 cited records from that store, week and issue type;
- weekly regional briefs with top issues, evidence quotes, affected stores, trend, owner and escalation rule;
- a precision statement for the actionable claims.

Once the Python and Node dependencies are installed, everything runs locally from the CSVs. The detector never calls the network, and it only reads the files in the folder containing `--feedback`.

## Quick start

The six CSVs from the pack aren't committed. Put them in `data/` next to this README. If you're in the workspace where they already sit under `official_hackathon_datasets/data/`, link them once:

```bash
ln -s official_hackathon_datasets/data data
```

You'll need Python 3.10+; `pip install -r requirements.txt` installs the pinned runtime this pack was verified with (`pandas==3.0.6`, `numpy==2.5.4`, `scipy==1.18.1`, `scikit-learn==1.10.0`, `joblib==1.6.0`, `fastapi==0.168.1`, `uvicorn[standard]==0.57.0`, `httpx==0.29.0`). For the dashboard, use Node 20.9 or newer (Next 16 requires it).

```bash
# Install the pinned Python dependencies and build the artefacts.
pip install -r requirements.txt

# Build the submission files. Reuses the committed model; trains if it's missing.
python FULL_CODE/pipeline.py --feedback data/feedback.csv --out submission

# Score the public submission (writes score.json).
python FULL_CODE/evaluate.py --submission submission/R5_predictions.csv \
    --truth data/feedback_labels_train.csv --out score.json

# Build the brief artefact served by the dashboard.
python FULL_CODE/brief.py --feedback data/feedback.csv

# Run the validation suite.
python FULL_CODE/tests/run_tests.py

# Start the API...
python -m uvicorn FULL_CODE.app.api.main:app --port 8000

# ...and in another terminal the dashboard -> http://localhost:3000
cd FULL_CODE/app/web
npm ci
npm run dev
```

Want to retrain from scratch? `python FULL_CODE/classify.py --feedback data/feedback.csv --train` overwrites `FULL_CODE/artifacts/r5_clf.joblib`.

One week of the detector, exactly as the jury runs it:

```bash
python FULL_CODE/detect.py --feedback data/feedback.csv --as-of 2026-07-13 --out week.csv
```

`submission/detector_cmd.txt` stores the same command with `{feedback}`, `{asof}` and `{out}` placeholders.

If the API is missing an artefact it returns `503` with the command to build it. The API is read-only; `FULL_CODE/app/README.md` lists the endpoints.

## The dashboard

![Voice-of-Store dashboard](FULL_CODE/docs/dashboard-south-week16.png)

The dashboard is a weekly operating brief, not a wall of KPIs. The first card is the one issue to fix this week; below it are the rest of the queue, the watchlist, where the work lands and what happens next. Clicking an issue opens its detail dialog (12-week chart, severity split, stores, quotes); clicking a quote or evidence chip opens the source feedback record. Source-record timestamps are shown exactly as recorded in the pack (the modal labels them as source time rather than converting to the viewer's local timezone); role, shift and counter details are redacted for `staff_shift_note` records. The topbar `Model 0.91 ⓘ` chip opens the Method & limits dialog with the forward-holdout metrics, precision statement, escalation rule and limits. `Ctrl/Cmd-P` prints the one-page regional brief. Deep links look like `?region=South&week=2026-07-13`; `←`/`→` step weeks and `Esc` closes dialogs.

## Results

These are the numbers from the current `submission/` and `FULL_CODE/artifacts/r5_clf.joblib`.

| Check | Result |
| --- | --- |
| Forward holdout (train weeks 1–10 → test 11–13) | **0.908 composite**: issue macro-F1 0.893, severity weighted-F1 0.902 after the policy floor (0.891 raw), actionable F1 0.942 |
| Public score (`score.json` on `submission/`) | **0.799 primary**: classification 0.998 (in-sample), lead 0.500, 3.0 flags/week, 78/78 flags evidence-valid |
| Public incident EX-1 (IT17) | flagged 2026-05-11; naive detector 2026-05-18 (+1 week) |
| Injected incidents (`FULL_CODE/artifacts/injector_results.csv`) | all 6 real-issue incidents with ≥3 records caught at onset; 0/4 with 2 records |

Don't quote the 0.998 classification as a model quality number: the public labels are also the training data. The forward holdout is the honest classification estimate. The public lead score exercises a single incident, so treat it as a smoke test rather than a reliable estimate of hidden-half performance.

The public precision statement covers **1,776 actionable claims at 1.00 precision** and **448 actionable high/critical claims at 1.00 precision** (in-sample, on the 3,000 public labels). The escalation rule is: `critical` -> region head + owning function head immediately (same day); `high` -> owning function owner within 48 hours; `medium` -> weekly function review; `low` -> store manager queue; `NI01–NI03` are never routed. `IT05` (staff welfare) is HR-only and is excluded from ranking, routing, watchlist and generic detector flags (reported only in a separate non-ranked `hr_only` count).

## How it works

### Classifier

Text only: TF-IDF word (1,2) + char_wb (2,5) features feeding three balanced logistic regressions for issue type, severity and actionable. Two rules stay in code because they are how the labels were built:

- severity is `max(policy floor, predicted impact)` using `issue_taxonomy.csv`; harm cues promote `high` to `critical` inside the safety types;
- actionable is `1` only when the row is a real issue (`IT*`, never `NI*`), specific enough to act on, and routable (store known from `store_id` or recovered from locality text, or an order/app/payment/refund/loyalty issue).

We tested adding channel, rating, text length and store flags to the classifier. It hurt issue macro-F1 on the holdout (0.893 → 0.845–0.857), so we left it out; the experiments are in `FULL_CODE/tests/tune_issue*.py`.

### Detector

`detect.py` runs one calendar week at a time. It slices the feedback to that week's Sunday 23:59:59 before doing anything, predicts labels with the same classifier, then ranks store × issue-type cells:

- expected volume is the store's usual weekly volume × a chain-wide seasonality index;
- candidates are scored with soft counts (`Σ P(type)`) and a Poisson tail against the same-week chain share;
- a leave-one-out guard stops a chain-wide surge from excusing or hiding a single-store incident;
- ranking is percentile-within-format so Express stores get a fair shot against Hyper stores;
- at most 3 flags per week, each citing 2–5 records that pass the four evidence checks; flagged cells cool down for two weeks.

No dates, week numbers, store ids or feedback ids are hard-coded. The detector reads only `feedback.csv` and the other allowed pack files next to `--feedback`, and it doesn't import the incident key.

### Briefs and app

`brief.py` precomputes the regional weeks (top-5 issues, quotes, affected stores, routing, watchlist and trend) into `FULL_CODE/artifacts/briefs.json`. The FastAPI app serves that JSON plus `submission/` and `score.json`; the Next.js app renders the weekly brief. Everything is read-only. Tie-breaking in quotes and affected stores is stable, so rebuilding `briefs.json` won't reshuffle cards between machines.

`staff_shift_note` quotes are redacted before they enter `briefs.json` or `/api/feedback/{id}`: the shift label, `opening`/`closing`, counter number and `cashier` role are replaced with explicit placeholders. No dates, weeks, store ids or feedback ids are hard-coded. Each brief carries the escalation rule above and the owner routing totals (excluding `NI*` and `IT05`), while `IT05` is kept in a separate non-ranked `hr_only` block for HR follow-up.

## What's here

| Path | What it is |
| --- | --- |
| `submission/` | `R5_predictions.csv`, `R5_emerging_flags.csv`, `detector_cmd.txt` |
| `FULL_CODE/classify.py` | text classifier + policy rules; trains and predicts |
| `FULL_CODE/detect.py` | causal weekly emerging-issue detector (the CLI the jury re-runs) |
| `FULL_CODE/pipeline.py` | end-to-end build of the three submission files |
| `FULL_CODE/evaluate.py` | local scorer for classification, evidence and lead |
| `FULL_CODE/brief.py` | regional weekly briefs + routing JSON |
| `FULL_CODE/artifacts/` | committed model (~14 MB), `briefs.json`, injector results |
| `FULL_CODE/utils/` | shared pack loading, features, store attribution, evidence checks |
| `FULL_CODE/app/` | FastAPI backend + Next.js dashboard |
| `FULL_CODE/tests/` | validation suite, disguised replay, model-selection scripts |
| `FULL_CODE/docs/` | plan, data notes, UI notes and the dashboard screenshot |

## Data

The pack ships six CSVs: `feedback.csv`, `feedback_labels_train.csv`, `emerging_incidents_train.csv`, `issue_taxonomy.csv`, `store_master.csv` and `week_calendar.csv`. Put them in `data/` next to this README; the scripts default there and the API always reads `data/feedback.csv`. `feedback.csv` has 39,769 rows across 60 stores and 26 weeks; the public labels cover weeks 1–13.

## Tests

`python FULL_CODE/tests/run_tests.py` checks the submission schema, causality (truncated input gives identical flags), no hard-coded ids/dates, evidence fixtures, the 3-per-week budget, repeated runtime (two timed 2026-09-21 runs, each under 600 s, with timings printed), determinism, the chain-wide event, actionable rules, the HR-only IT05 and staff-note redaction policy, malformed-prediction schema handling, and detector replay. By default it replays the last 3 weeks; add `--full` to replay all 26 weeks. `FULL_CODE/tests/disguise_replay.py` re-randomises ids and shifts dates to make sure the detector isn't relying on either, and `FULL_CODE/tests/api_smoke.py` hits the API endpoints, validates unknown `/api/flags` parameters and `/api/health` failure behaviour, and checks API redaction.

If you change the classifier or detector, run the tests before you rebuild `submission/`.

## Limits and responsible use

- About 18.5% of feedback rows name no store and no locality in the text, so they can never become flag evidence.
- A flag needs at least two records from the same store, week and issue type; short, sharp incidents can slip through.
- Feedback is unverified and the data is synthetic. The brief ranks clusters, not people.
- De-duplication is exact-text only. Cross-channel restatements of the same event (a review, a call transcript and a staff note saying the same thing) aren't clustered.
- The public lead score depends on one incident; hidden-half lead depends on the organisers' incident key and is unknowable locally.
- `staff_shift_note` is for operational signals only. Don't use this for individual performance reviews. IT05 (staff welfare) is excluded from top-issue ranking, owner routing, the watchlist and generic detector flags; only a separate non-ranked `hr_only` count remains for HR follow-up. Staff-note quotes and source records have role, shift, counter and cashier details redacted before display. Every escalation in the brief is a recommendation with evidence ids attached so a person can check the source.

More background lives in `FULL_CODE/docs/` (`PLAN.md`, `DATA_FACTS.md`, `UI.md`), and the API endpoints are in `FULL_CODE/app/README.md`.
