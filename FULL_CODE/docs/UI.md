# UI plan — Voice-of-Store

A weekly operating brief, not a dashboard. The page answers one question first — *what do I fix this week?* —
then everything else in order of decreasing urgency. If a reader only looks at the first card, they still know
what to do and who owns it.

## The rule that shapes everything

**One decision per screen.** The first card is the single highest-priority issue, full size. Rows 2–5 are a
compact queue. Everything else (severity mix, per-store counts, model metrics, precision, limits) lives one click
away, inside the issue dialog or the Method dialog. If a number does not change a decision on this screen, it is not
on this screen.

## Reading order

```
topbar    Voice-of-Store │ Central East North South West │ Model 0.91 ⓘ │ link · print
lede      South · 13–19 Jul 2026                       ‹ 13–19 Jul 2026 · W16 ›
          318 reports this week · 253 need an owner · 1 on the watchlist
main      ┌ FIX FIRST · HIGH · SUPPLY CHAIN ────────────────────────────────┐
          │ Out of stock / empty shelves                                     │
          │ 18 reports   5.7% of feedback   — steady vs last week   〰 12wk   │
          │ “Note: GRN la rava 2 kg varala, OOS”   staff note · Fairlands    │
          │ [store chips]                             See the evidence →    │
          └──────────────────────────────────────────────────────────────────┘
          Next priorities                              4 more issues, ranked
          ┌ 02  Wrong or missing items in online order   〰   18  › ┐
          ┌ 03  Billing error at counter                 〰   14  › ┐
          ┌ 04  Refund / return not processed            〰   13  › ┐
          ┌ 05  Long checkout queue                      〰   13  › ┐
rail      Emerging Issue Detection  →  Where it lands  →  What happens next
footer    provenance · Method & limits
```

## What moved off the screen

| Was on screen | Now |
| --- | --- |
| Four KPI tiles (12 numbers) | one sentence in the lede |
| Primary / held-out / lead scores | a single `Model 0.91 ⓘ` chip → Method dialog |
| Severity composition card | inside the issue detail dialog |
| Workload bars with five counts | one stacked bar with a four-row legend |
| Precision statement + limitations | Method dialog and the detail dialog |
| Two quotes per issue | one quote on the first card, all quotes in the detail |
| Evidence id chips | collapsed behind “Evidence · 5 records” |

Net effect: the first screen went from ~40 numbers to ~12, with a single focal card.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--bg` / `--surface` | `#f5f5f3` / `#ffffff` | paper and cards |
| `--ink` / `--text` / `--muted` / `--faint` | `#16150f` / `#2a2823` / `#6f6b63` / `#9a958c` | type ramp |
| `--line` / `--line-2` | `#e6e3dd` / `#d9d5ce` | borders |
| `--accent` | `#0e6b5c` | links, watchlist meter, “See the evidence” |
| severity | `#8a857c` · `#1d6fa5` · `#a65a00` · `#b3261e` | low · medium · high · critical |
| team ramp | ink → `#bdb7ab` | stacked workload bar |

Serif for the region title, the hero issue title and card headings; system sans for everything else; tabular numerals
for all figures. Radius 14–16 px, one soft shadow, one lift on hover.

## Interaction

- **Hero or row → issue dialog**: four stat cells, full 12-week chart, severity split, stores, every quote.
- **Quote or evidence chip → source record**: channel, source timestamp (shown as recorded, no viewer-timezone conversion), store, text (role/shift/counter details redacted for `staff_shift_note`).
- **Model chip / Policy / Method & limits → Method dialog**: formulas, held-out model card, precision statement, escalation rule, limits and responsible-use notes.
- Region pills, week stepper (also `←` / `→`), week picker, deep links, `Esc` to close, copy link, print.

## Print

The same page becomes the one-page regional brief: hero, four priorities, emerging issue detection, workload, escalation — without
chrome, interactive affordances or evidence chips.

## Anti-slop rules

No gradients, no glassmorphism, no emoji, no accent colour in chrome, no card inside a card, no more than two type
sizes per block, no sentence that does not carry information. One focal point per screen.
