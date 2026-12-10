# UI plan — Voice-of-Store dashboard

A light, editorial, data-first console. The brief's own language is "one-page brief"; the UI should read
like a printed operations memo that happens to be interactive — not a cyber dashboard.

## Principles

1. **Paper, not glass.** Off-white canvas, white surfaces, hairline rules. No gradients, no glows, no
   glassmorphism, no rounded-pill soup.
2. **One idea per row.** A number sits next to the thing that explains it.
3. **Colour is information.** Chrome is black / grey / white. Hue appears only for severity and trend.
4. **Density with air.** 1280 px measure, 24 px gutters, dividers instead of nested boxes.
5. **Every number has a visual partner** — sparkline, share bar, confidence meter, or distribution bar.
6. **Nothing decorative that is not data.**

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--canvas` | `#F7F7F5` | page background |
| `--surface` | `#FFFFFF` | cards, header |
| `--ink` | `#111110` | headings, primary button, data strokes |
| `--body` | `#292524` | body copy |
| `--muted` | `#78716C` | labels, secondary meta |
| `--line` | `#E7E5E4` | hairlines |
| `--line-strong` | `#D6D3D1` | control borders |
| severity low / medium / high / critical | `#78716C` / `#0369A1` / `#B45309` / `#B91C1C` | chips, mix bars |
| trend up / down | `#B91C1C` / `#15803D` | deltas only |

Type: `ui-serif` (Iowan Old Style, Palatino, Georgia) for the wordmark and section titles; system sans for
everything else; **tabular numerals everywhere a number is compared**. Sizes: 11 px label (uppercase, 0.08 em),
13 px body, 15 px issue title, 22 px wordmark, 30 px score.

Buttons: **primary** black fill / white text · **secondary** white fill / ink border · **ghost** transparent /
muted text. Only these three shapes exist.

## Layout

```
┌ header ────────────────────────────────────────────── wordmark · descriptor · 3 score stats ┐
├ toolbar ─────────────── region segmented (black active) · week stepper + select · record chip ┤
├ KPI strip ───────────── records (+delta, sparkline) │ routed issues │ emerging │ worst severity ┤
├ main (8/4) ──────────────────────────────────────────────────────────────────────────────────┤
│ issues (rank · title · severity · sparkline · count)          │ emerging watchlist              │
│   meta: owner · id · share · trend                             │ routing by function (bars)      │
│   2 quotes (click → source)                                    │ precision statement             │
│   affected stores (format · count)                             │ limitations (<details>)         │
├ footer ──────────────── escalation rule · provenance · generation time ──────────────────────┤
```

## Visual encodings

| Data | Encoding |
| --- | --- |
| Weekly count per issue | 12-week sparkline, ink stroke 1.25 px, 4% ink area, last-point dot |
| Volume trend | KPI sparkline + signed delta vs previous week |
| Share of regional volume | thin bar, filled proportionally, with the % right-aligned |
| Severity | square swatch + label chip; per-issue mix as a 4-segment bar |
| Confidence of a flag | 2 px meter + % |
| Routing load | horizontal bars per owner function, counts right-aligned |
| Evidence | monospace chips, each opening the source record |

## Interaction

Region segmented control, week stepper (`‹` / `›`) plus a native select for jumps, quote → source modal,
`details` for limitations, print stylesheet that collapses to the one-page brief.

## Anti-slop rules

No emoji. No accent hue in the chrome. No shadows except one soft elevation for the modal. No card inside a
card. Maximum two font sizes per block. All numbers tabular and formatted (`1,234`, `12.3%`, `+8%`).
