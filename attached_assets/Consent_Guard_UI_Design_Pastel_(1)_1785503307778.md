# Consent Guard — UI Design (Popup + Dashboard)

## Color Palette — Only These Three Colors, No Others

| Name | Hex | Role |
|---|---|---|
| Vanilla Custard | `#FFF9EB` | Primary background — dominates ~70% of every screen |
| Misty Sage | `#9FB2AC` | Secondary surfaces, cards, low-risk indicators, borders |
| Bloodstone | `#5D0D18` | Headers, primary buttons, high-emphasis text, high-risk indicators — used sparingly, as the one strong accent |

**Pastel treatment note:** Bloodstone at full strength is a deep, saturated maroon — not pastel on its own. To keep the overall UI reading soft and pastel while staying strictly within this palette, use **tints (lighter, more washed-out versions) of Bloodstone and Misty Sage** for most surfaces, reserving full-strength Bloodstone only for small, high-emphasis elements (header bar, primary CTA button, high-risk badges). Everything else should feel light and airy, sitting on the Vanilla Custard base.

**Risk-level expression (no separate red/amber/green — only these 3 colors, varied by shade):**
- High risk → full-strength Bloodstone
- Medium risk → mid-tint Bloodstone (Bloodstone mixed lighter, roughly 40-50% strength)
- Low risk / safe → Misty Sage

---

## Screen 1: Popup

Compact, ~360px wide, vertical layout.

```
┌─────────────────────────────────┐
│  [Bloodstone header bar]           │
│  🛡 Consent Guard                    │
│  spotify.com                        │  <- Vanilla Custard text on Bloodstone
├─────────────────────────────────┤
│  [Vanilla Custard background]      │
│                                     │
│         Privacy Score                │
│            62 / 100                   │  <- large, Bloodstone text
│      ▓▓▓▓▓▓░░░░  (score bar)         │  <- filled portion: Bloodstone
│                                       │     tint matching risk tier
├─────────────────────────────────┤
│  FLAGGED CLAUSES (3)                  │  <- Bloodstone, bold, condensed
│  ┌───────────────────────────┐      │
│  │ [Misty Sage card, soft edge] │      │
│  │ ▌ Data Sharing                 │      │  <- left border: full Bloodstone
│  │   "May share data with          │      │     (high risk)
│  │    3rd parties"                  │      │
│  └───────────────────────────┘      │
│  ┌───────────────────────────┐      │
│  │ ▌ Auto-Renewal                   │      │  <- left border: mid-tint
│  │   Plain-English note              │      │     Bloodstone (medium risk)
│  └───────────────────────────┘      │
├─────────────────────────────────┤
│  TRACKERS FOUND (12)                  │
│  Google Analytics, Meta Pixel,         │  <- plain text, Misty Sage
│  + 10 more                             │     background chip style
├─────────────────────────────────┤
│  COOKIES: BEFORE → AFTER                │
│      3   →   22                          │  <- large numbers, Bloodstone
│                                          │
├─────────────────────────────────┤
│  [Bloodstone button, full width]         │
│      🚫 Block Trackers                     │  <- Vanilla Custard text
├─────────────────────────────────┤
│  [Misty Sage tint button, outline]        │
│      View Full Dashboard →                 │  <- secondary action, softer
└─────────────────────────────────┘
```

**Notes:**
- Two distinct button weights: "Block Trackers" is the primary action (full Bloodstone, high visual weight — this is the action feature). "View Dashboard" is secondary (soft Misty Sage tint, outline style) so it doesn't compete for attention.
- Clause cards sit on a very light Misty Sage tint (not full-strength) so they're distinguishable from the Vanilla Custard background without introducing a fourth color.
- No icons in colors outside the palette — if icons are used (shield, lock, warning), render them in Bloodstone or Misty Sage only.

---

## Screen 2: Dashboard

Wider layout, card-per-site list.

```
┌─────────────────────────────────────────────┐
│  [Bloodstone header bar]                        │
│  🛡 Consent Guard — Your Privacy History           │
├─────────────────────────────────────────────┤
│  [Vanilla Custard background]                    │
│                                                   │
│  [Soft Misty Sage banner]                          │
│  Total sites analyzed: 14                           │
│  Total trackers found: 87                             │
│  ⚠ Highest risk: instagram.com (Score: 41)              │
│                                                         │
│  ┌───────────────────────────────────────┐          │
│  │ [Bloodstone header strip]                  │          │
│  │ instagram.com                                │          │
│  │ [Vanilla Custard detail section]              │          │
│  │ Score: 41/100   ● High Risk                    │          │
│  │ Trackers: 18    Clauses flagged: 5              │          │
│  └───────────────────────────────────────┘          │
│                                                         │
│  ┌───────────────────────────────────────┐          │
│  │ [Mid-tint Bloodstone header strip]          │          │
│  │ theguardian.com                              │          │
│  │ Score: 74/100   ● Low Risk                     │          │
│  │ Trackers: 6     Clauses flagged: 2              │          │
│  └───────────────────────────────────────┘          │
│                                                         │
│  (sorted by risk, highest first, scrollable)             │
└─────────────────────────────────────────────┘
```

**Notes:**
- Card header strip intensity directly reflects risk — full Bloodstone for high risk, progressively lighter tints for lower risk. This gives an at-a-glance risk read down the whole list without needing extra color.
- Summary banner uses a soft Misty Sage fill to visually separate it from the individual site cards below.
- Risk dot (●) next to each score uses the same three-tier Bloodstone-shade system as the popup, for visual consistency between the two screens.

---

## Typography
- Headers: bold, condensed, all-caps for section labels — Bloodstone on Vanilla Custard, or Vanilla Custard on Bloodstone (header bars)
- Body text: regular weight, Bloodstone (dark) on Vanilla Custard for readability — avoid pure black, keep everything within the palette family
- Numbers (Privacy Score, cookie counts): largest, boldest text on the screen — these are the two "hero" data points

---

## Refined Bolt Prompt

> Build a Chrome browser extension prototype called **Consent Guard**, based on the attached PRD, system design, technical architecture, and tech stack documents. Follow those documents exactly for functionality and data model — do not add features beyond what's specified.
>
> **Stack:** React + Tailwind CSS for the popup and dashboard UI, Supabase (Postgres) as the database using the `site_analysis` schema from the system design doc, Groq API for clause analysis only. Chrome Manifest V3 extension: content script, background service worker, popup, and a separate dashboard page.
>
> **Color palette — use ONLY these three colors, no others (no black, no additional accent hues):**
> - Vanilla Custard `#FFF9EB` — primary background, dominant across ~70% of the UI
> - Misty Sage `#9FB2AC` — secondary surfaces, cards, low-risk indicators
> - Bloodstone `#5D0D18` — headers, primary buttons, high-emphasis text, high-risk indicators
>
> Since Bloodstone and Misty Sage are not inherently pastel at full strength, use **lighter tints of these two colors** for most surfaces and card backgrounds so the overall UI reads soft and pastel, reserving full-strength Bloodstone only for the header bar, the primary "Block Trackers" button, and high-risk indicators. Express risk levels (high/medium/low) using only shade variation within Bloodstone (full strength / mid-tint) and Misty Sage (low risk) — do not introduce red/amber/green or any color outside this palette.
>
> **Popup:** Bloodstone header bar with site name, large Privacy Score as the hero element with a score bar, flagged clause cards on a soft Misty Sage tint with a left-edge color stripe indicating risk level, a tracker count summary, a cookie before/after comparison as two large numbers, a full-strength Bloodstone "Block Trackers" button as the primary action, and a softer outlined "View Dashboard" secondary button.
>
> **Dashboard:** Bloodstone header, a soft Misty Sage summary stats banner (total sites, total trackers, highest-risk site), followed by a sorted list of site cards — each with a header strip shaded by that site's risk level (full Bloodstone for high risk, lighter tints for lower risk) and a Vanilla Custard detail section showing score, tracker count, and clause count.
>
> Prioritize the core working loop (detect → analyze → score → display → persist to Supabase) over visual extras — but keep strictly within the three specified colors throughout.
