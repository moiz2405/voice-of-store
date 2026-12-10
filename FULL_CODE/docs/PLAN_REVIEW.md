# PLAN_REVIEW — red-team outcome for `PLAN.md`

**Process:** `PLAN.md` v1 + `DATA_FACTS.md` were given to an independent reviewer (adversarial judge + senior ML
engineer) with the full problem statement and read access to the pack. The reviewer returned 12 prioritised findings
and ~30 sub-findings. Every finding that would change the plan was then **re-tested against the data** before being
accepted — `FULL_CODE/docs/analysis/plan_validation.py` is that test, and it is kept in the repo.

**Outcome:** 2 blockers, 6 high-value fixes accepted, **3 claims rejected or corrected** because they did not
reproduce, and 4 accepted with modifications. v2 of the plan is materially different in its flag-budget policy, its
model packaging, its ranking statistic and its evidence-citation policy.

---

## 1. Verdict at a glance

| # | Finding (reviewer) | Sev | Verdict | Evidence / change |
| --- | --- | --- | --- | --- |
| A1 | "Target 1.5 flags/week" is a category error: the flood factor is exactly 1.0 at ≤39 flags, so under-emitting buys nothing and forfeits free lottery tickets | **Block** | **Accepted** | Arithmetic: `min(1, 3/avg)`, `39/13 = 3.000` → 1.0; `20/13 = 1.538` → also 1.0. Rewrote §0, §1.2, §5.2(8), D6, R2: **3/week, ≤38 per half** |
| A2 | Only weeks 14–26 were planned; weeks 1–13 are free and are the only way to score the public run | **Block** | **Accepted (mechanism corrected)** | v1 did say "emit all 26 weeks" but §9 Phase 1 still said "replay weeks 14–26" — contradiction fixed. Correction: the statement says flags outside the scored half are *ignored*, not "ignored for budget only", so early-onset hidden incidents cannot be caught at all. We emit both halves for reproducibility + public self-score, not because it helps the hidden half |
| A3 | `.gitignore` contains `models/`, which matches at **any depth** → `FULL_CODE/models/classifier.joblib` would be excluded → zip ships a detector with no model → "cannot be reproduced" | **Block** | **Accepted** | Verified git semantics. Artefact moved to `FULL_CODE/artifacts/r5_clf.joblib`; T7 now asserts `git check-ignore` is empty and exactly one `.joblib` is tracked. Size corrected to ~20 MB (not "a few MB") |
| A4 | No test that the **submitted flag file equals what `detect.py` produces** | High | **Accepted** | Added **T-cat** (§8) — per-week runs concatenated must byte-equal the submission. Plus T12 isolation test (rename `data/`, run from root) and T3 full-pipeline disguiser |
| A5 | Cite 4–5 evidence ids, not 2: check (d) is judged on *true* labels, so 2 ids pass only ~87% of the time and a rejection at the first valid week kills the incident | High | **Accepted** | §5.2(7): top 4–5 ids, ≥2 argmax-confirmed, backfill the slot if a cell cannot assemble 2. Also added the retry policy (D8) |
| A6 | One-flag-per-(store,type) suppression destroys the only retry path | High | **Accepted (modified)** | Measured: ST-KXEU6/IT10 is legitimately hot for 5 weeks ✅, so suppression saves real slots — but suppression must only apply **after a locally valid flag exists** there |
| A7 | Rank on soft counts; hard counts at n≥2 are a recall cliff at Express and for our weakest classes | High | **Accepted** | §5.2(2): `n_soft = Σ P(t)` for ranking, hard argmax only for evidence |
| A8 | A global ranking starves Express (20 of 60 stores) | High | **Accepted, magnitude larger than claimed** | Measured: global p-ranking over weeks 14–26 → **Hyper 31 / Market 8 / Express 0** of 39 ✅ (reviewer said 15/22/2). Percentile-within-format → **14 / 13 / 12** ✅. §5.2(5) + D5 |
| A9 | The actionable gate is a hand-built rule that is not CV-gated and silently makes 27.7% of rows non-actionable if locality recovery is omitted | Med | **Accepted** | §5.1 rule 2: locality recovery is mandatory; T9 now gates **rules** as well as models |
| A10 | Build an incident injector — otherwise detector recall is unmeasurable and T11 is circular | High | **Accepted** | Phase 0 (A owns it), **T11b** with ~50 injected incidents (k = 2,3,5,10, all formats), target ≥70% caught / median lead ≥ +1. Gate **G2** at hour 11 uses it |
| A11 | Move `PLAN.md` / `DATA_FACTS.md` / `analysis/` under `FULL_CODE/docs/`; pin headers, `;`, confidence clip, Monday semantics; scope the lint | Med | **Accepted** | §4.1, §1.2, §1.3, T1, T4 |
| A12 | Cut PDF export, the FastAPI app, 130 brief files, cosine dedup; spend the hours on rubric artefacts | Med | **Accepted** | §5.3 (5 files, browser print), §5.4 (exact-dup only), Phase 4 (terminal demo), new §12 |
| B1 | "Missing an incident costs its whole 0.33 floor" is wrong | High | **Accepted** | Miss = 0.0 and costs **0.133 primary**; added the full lead→primary table, and the point that *late* flags still score 0.17–0.33 |
| B2 | `store_first_week_starts` (multi-store incidents, per-store reach dates) is missing from the plan | Med | **Accepted** | §1.2 |
| B3 | Classification 0.897 is temporally optimistic; use ~0.872 | **High** | **Rejected as stated** | Re-measured twice: forward holdout (w1–10 → w11–13) **0.8794 issue / 0.890 composite**; backward holdout 0.8805 / 0.8934. Random 5-fold 0.882. The temporal drop is ≈0.003, not 0.025. Adopted the reviewer's *principle* (gate on a holdout) with our measured numbers and a conservative band 0.86–0.89 |
| B4 | Same-week chain share suppresses the 2026-08-10 event; past-only doesn't | **High** | **Partially rejected** | Past-only **and** same-week share both emit **3 IT26 flags** on 2026-08-10 (excess 9.8 / 6.3 / 8.5 — big Hyper stores genuinely dominate the app event) ✅. Same-week share is still adopted, but it is *not sufficient*. Added week-level exposure seasonality, and measured that a per-type guard merely hands the slots to IT23/IT01/IT02 that week ✅ |
| B5 | A `chain z ≥ 3 → suppress type` guard is safe | High | **Rejected** | Naive guard suppressed **ST-01XF3/IT04 on 2026-08-24** — the first week of a genuine incident — because a 2-record store moves a rare type's chain count (z = 3.83) ✅. Replaced with a **leave-one-out** guard + absolute chain-count floor, queued for Phase 2 testing |
| B6 | `novelty` is nearly always 0 (18.6%) and anti-correlated with persistence; `trend` degenerates to a count proxy | Med | **Accepted in direction, numbers corrected** | Measured: novelty base rate **55.1%**, `P(cell next week | n≥2 now) = 0.329` ✅ — novelty is *common*, persistence *rare*, so neither may be a multiplier. Replaced with a CUSUM/EWMA tie-breaker |
| B7 | Model the evaluator's blind spot: hidden lead is unknowable; reconstruct naive detection from predicted labels fires a week early | Med | **Accepted (unverified detail)** | Constraint adopted (report ranges + dev counts). The specific "fires 2026-05-04" figure was not re-run here |
| B8 | Duplicate-text propagation is worth little (223 rows in the hidden half, 85% NI) | Low | **Accepted** | Demoted from "scoring lever" to "self-consistency" in §5.1 |
| B9 | 0.48 baseline conformance check is unfalsifiable (code missing) | Med | **Accepted** | §6: anchor only on the lead→score table and the evidence worked example |
| B10 | 75 of 100 rubric points are not the hidden score; cap detector effort | Med | **Accepted** | §1.4, §9 G2 hard stop at hour 11, new §12 scheduling the artefacts |
| B11 | Phase 0 "all hands, 2 hours" wastes 6 person-hours | Low | **Accepted** | §9 Phase 0 now parallel from minute 0 |
| B12 | T4 lint will fight legitimate constants (weeks 14–26) | Low | **Accepted** | Lint scoped to `detect.py` + `classify.py`; behavioural week-window tests added instead |

---

## 2. The three claims that did not survive re-testing

### 2.1 Temporal optimism of the classifier (B3)

| Measurement | issue macro-F1 | sev wF1 (floor) | F1 act | composite (floor) |
| --- | --- | --- | --- | --- |
| Random 5-fold (v1) | 0.882 | 0.895 (0.916) | 0.928 | 0.897 (0.902) |
| **Forward holdout** w1–10 → w11–13 | **0.879** | 0.891 (0.909) | 0.912 | **0.890** (0.895) |
| Backward holdout w4–13 → w1–3 | 0.880 | 0.892 (0.911) | 0.920 | 0.893 (0.898) |

The reviewer reported 0.849 / 0.872 on "train w1–10 → test w11–13"; our split of the same data does not reproduce
that. We keep the reviewer's *methodological* point (gate on a temporal holdout, quote a band) but plan on
**0.86–0.89** rather than 0.86–0.88, and the deck quotes 0.890 with the holdout shown.

*Side effect:* this resolves the reviewer's "0.902 vs 0.897 inconsistency" — both are correct; 0.897 is
pre-floor-correction, 0.902 post. The plan now reports the floor-corrected composite.

### 2.2 "Same-week chain share kills the 2026-08-10 flood" (B4)

Measured over weeks 14–26, top 3 per week:

| Chain baseline | Flags on 2026-08-10 | What they are |
| --- | --- | --- |
| Past-only | **3** | ST-J3CVQ IT26 (19 records), ST-YH5K1 IT26 (14), ST-C1BTY IT26 (12) |
| Same-week share (their proposal) | **3** | same three, excess still 9.8 / 6.3 / 8.5 |
| Per-type guard (`chain z ≥ 3`) then top-3 | **3** | ST-NH03L IT23, ST-XAHPU IT01, ST-YH5K1 IT02 |

**Conclusion:** the flood is not a single-type artefact. The chain's total volume rises 30% that week, so every
store's counts inflate and the next type simply takes the freed slots. The fix must divide the week-level surge out
of the *exposure*, not filter issue types. That is now §5.2(1) and the T13 regression test (≤1 flag on 08-10).

### 2.3 "Novelty is rare (18.6%) and persistence is common (66%)" (B6)

| Quantity | Reviewer | Measured here |
| --- | --- | --- |
| Cells with no same cell in the prior 2 weeks | 18.6% | **55.1%** (831 of 1,509) |
| `P(cell present next week | n≥2 this week)` | 0.664 | **0.329** |

Directionally the reviewer's conclusion holds (neither feature is a reliable multiplier) but the base rates are
inverted, which matters: persistence is a *minority* property, so a CUSUM tie-breaker must be additive and weak, not
a gate. Our implementation plan would have been wrong if we had taken the numbers at face value.

---

## 3. Where we kept v1 and the reviewer agreed

* Severity floor rule — reviewer called it "a real, provable insight and a great slide" (measured +0.021, 0 violations).
* No transformers — reviewer agreed the runtime/download argument is correct under an artefact budget.
* Refusing to hand-place flags (R4/R5) — "keep that discipline, it is worth rubric points".
* Format-pooled baselines, the 2026-08-10 case study, the decision to rebuild `evaluate.py`.

## 4. Residual disagreements we accept as risk

1. **Emit the full 3 flags/week.** The reviewer is right mechanically. We accept the extra rows but keep the rule
   that a flag must pass our own validity check and that slots are backfilled — otherwise the extra flags are not
   "free lottery tickets", they are copy-paste noise that damages the printed flag precision.
2. **Express quota.** A hard quota can force a weak flag into a slot. We implement it as "≥1 of 3 when a cell clears
   the bar", not an unconditional reservation — stated in §5.2(5).
3. **Injector realism.** Injected incidents drawn from a type's existing texts will be easier to detect than the
   organisers' planted ones. We treat T11b as a *sensitivity* curve, not a score estimate, and keep T11a as the
   reality anchor.

## 5. Changes applied to `PLAN.md` (v1 → v2)

1. §0–§1.2: corrected lead arithmetic (miss = 0.0 / 0.133 primary), full lead→primary table, per-half denominators,
   `store_first_week_starts`, Monday mapping, locality-only-when-`store_id`-empty.
2. §1.3–§1.4: banned `emerging_incidents_train.csv`, reproducibility rule, rubric weights elevated to their true role.
3. §2–§3: holdout numbers, locality-adjusted candidate pool, public-run number (0.73), Express/chain-guard measurements.
4. §4.1: `artifacts/` instead of `models/` (blocker), 20 MB artefact, docs relocation.
5. §5.1: holdout gate; actionable rule CV-gated; honest value of duplicate propagation.
6. §5.2: rewritten — exposure seasonality, soft counts, contemporaneous chain share, LOO guard, format percentile +
   quota, CUSUM not novelty, 4–5 cited ids, backfill, retry policy, ≤38 per half, all 26 weeks.
7. §5.3–§5.4: 5 briefs not 130, no PDF pipeline, exact-dup dedup only, suppressed role+shift in quotes.
8. §6: evaluator anchors limited to what is testable; naive-reconstruction noise documented.
9. §7–§8: new risks R2/R3/R6/R8/R9/R12; tests T-cat, T11b, T12, T13, holdout gate, packaging assertions.
10. §9: parallel Phase 0, gates G1/G1b/G2, hard stop at hour 11, pairing on `evaluate.py`.
11. §10: decisions D4–D8, D10 added/changed.
12. §12: new — the rubric artefacts that carry 75 of 100 points.


