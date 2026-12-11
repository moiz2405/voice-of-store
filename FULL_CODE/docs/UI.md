# UI plan — Voice-of-Store

A light, editorial operations console. The brief asks for a weekly one-page brief; the interface is that
brief, made interactive. It should read like a well-set report, not a monitoring wall.

## Principles

1. **One focal point per screen.** The region-week title, then the five priorities, then the supporting rail.
2. **Plain language over system language.** "Needs an owner", "Watchlist", "How serious", "Priorities this week".
   Type ids and model metrics are available, never in the way.
3. **Cards, not hairlines.** White surfaces on warm paper, 12 px radius, one soft shadow. Air is part of the design.
4. **One accent.** Deep teal `#0e6b5c` marks the watchlist, links and interactive affordances. Everything else is
   ink, grey and the four severity colours.
5. **Every number has a visual partner** — a sparkline, a composition bar, a meter, a bar chart.
6. **Nothing decorative that is not data.**

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#f5f5f3` | page |
| `--surface` | `#ffffff` | cards, top bar |
| `--surface-2` | `#fafaf8` | quote blocks, inputs |
| `--ink` | `#16150f` | headings, primary values |
| `--text` | `#2a2823` | body |
| `--muted` | `#6f6b63` | secondary |
| `--faint` | `#9a958c` | labels, captions |
| `--line` | `#e6e3dd` | borders |
| `--accent` | `#0e6b5c` | watchlist, links |
| severity | `#8a857c` · `#1d6fa5` · `#a65a00` · `#b3261e` | low / medium / high / critical |
| trend | `#b3261e` up · `#1f7a4d` down | deltas only |

Type: `ui-serif` for the wordmark, region title, card titles and dialog titles; system sans everywhere else;
**tabular numerals** for every number. 14 px body · 16.5 px issue title · 24–30 px figures · 10–11 px labels.

Buttons: **black primary**, **white bordered secondary**, **ghost** for icon-only actions. Focus ring is a 2 px ink
outline. One shadow (`0 1px 2px`) at rest, one lift on hover.

## Layout

```
topbar    mark + Voice-of-Store │ region pills │ quality (primary / held-out / lead) │ link · method · print
hero      South · 13–19 Jul 2026            ‹ week picker ›        flags as of Sun 19 Jul
          one sentence explaining the page
stats     Feedback │ Needs an owner │ On the watchlist │ Most severe      (single card, hairline dividers)
main 2fr  Priorities this week  [severity legend · team filter]
          ┌ issue card ──────────────────────────────────────────┐
          │ 01  title                        [severity]           │
          │     18 reports · 5.7% of the region                    │
          │     [12-week sparkline]                        18      │
          │     “quote”                                     +0     │
          │     [store chips]              [4 quotes & evidence →] │
          └──────────────────────────────────────────────────────┘
rail 1fr  Watchlist (accent border) → How serious → Workload by team → How much to trust this
footer    provenance · how it works · escalation policy
```

## Visual encodings

| Data | Encoding |
| --- | --- |
| Issue volume over time | tight-scale 12-week sparkline (never zero-based — these are movements) |
| Weekly count | 24 px figure plus signed delta against last week |
| Severity | card edge stripe + pill + legend; per-issue mix inside the detail dialog |
| Watchlist confidence | teal meter + percentage |
| Workload | proportional bars per owning team |
| Coverage / trust | two precision figures with their denominators |

## Interaction

- Region pills, week stepper (`←`/`→` keys), week picker, deep links (`?region=&week=`).
- **Issue card → detail dialog**: 4 stat cells, full 12-week chart, severity mix, stores, all quotes.
- **Quote or evidence chip → source record** dialog, with channel, timestamp, store and raw text.
- **Method** dialog: scoring formulas, held-out model card, detector design, limits.
- `Esc` closes dialogs · copy-link toast · print stylesheet for the one-page brief.

## Anti-slop rules

No gradients, no glassmorphism, no emoji in the UI, no accent hue in chrome, no card inside a card, no more than
two type sizes per block, all numbers tabular and formatted, and no sentence that does not carry information.
