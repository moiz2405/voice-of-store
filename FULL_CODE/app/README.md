# Demo app

Two processes. Both are read-only over the artefacts that the pipeline produces, so nothing here
can change `submission/`.

```
# terminal 1 — API (port 8000)
uvicorn FULL_CODE.app.api.main:app --port 8000

# terminal 2 — dashboard (port 3000)
cd FULL_CODE/app/web
npm ci
npm run dev
```

Open <http://localhost:3000>. Interactive API docs: <http://127.0.0.1:8000/docs>.

Artefacts the API expects (built by the commands in the root README):

| File | Built by |
| --- | --- |
| `FULL_CODE/artifacts/briefs.json` | `python FULL_CODE/brief.py --feedback data/feedback.csv` |
| `score.json` | `python FULL_CODE/evaluate.py --submission submission/R5_predictions.csv --truth data/feedback_labels_train.csv` |
| `submission/R5_emerging_flags.csv` | `python FULL_CODE/pipeline.py` |
| `data/feedback.csv` | the pack |

If either is missing the API answers `503` with the exact command to run, and the dashboard shows it.

## Endpoints

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/api/health` | which artefacts exist |
| GET | `/api/meta` | weeks, regions, taxonomy, escalation rule, limitations, precision statement |
| GET | `/api/brief/{region}?week=YYYY-MM-DD` | top-5 issues with quotes, stores, trend, emerging flags |
| GET | `/api/brief/{region}/latest` | same, latest week |
| GET | `/api/flags?week=&region=` | the flag rows with issue names and owners |
| GET | `/api/feedback/{feedback_id}` | one source record (used by the quote click-through) |
| GET | `/api/summary` | `score.json` summary: primary score, lead, precision, schema problems |

## Notes

* CORS allows `localhost:3000` / `127.0.0.1:3000`.
* No network access at runtime; no write endpoints; no credentials.
* Production build: `npm run build && npm start`. The dev server is what we demo.
