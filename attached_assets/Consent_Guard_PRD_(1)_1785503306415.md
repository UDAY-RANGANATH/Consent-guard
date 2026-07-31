# Product Requirements Document — Consent Guard (Prototype)

## 1. Overview

**Product:** Consent Guard — a browser extension that analyzes Terms & Conditions and cookie/tracker behavior on websites, scores privacy risk, and lets users take action.

**Purpose of this PRD:** define the prototype scope precisely enough to be built directly by an AI coding assistant ("vibe-coded") in a short build window, with no ambiguity about what's in vs. out.

**One-line pitch:** Know what you're agreeing to — before you click Accept.

---

## 2. Goals

- Prove the core loop works end-to-end: detect a policy/cookie moment → analyze it → show a score and clear findings → let the user act on it
- Ship something demoable, not something complete — prototype, not final product
- Every included feature must be fully working; nothing half-built

## 3. Non-Goals (explicitly out of scope for this prototype)
- User accounts / authentication
- Mobile app
- Full 8-category clause coverage (limit to 4-5)
- Industry benchmark comparisons
- AI-drafted legal objection letters
- Robust handling of PDF policies or JS-based (non-`<a>`) checkbox links
- ML-trained risk classifier (LLM-only for risk scoring in this prototype)

---

## 4. User Stories

1. As a user browsing a website, when I land on a page with a visible cookie banner, I want to see what trackers will be set if I accept, so I can decide with real information.
2. As a user on a Terms & Conditions or Privacy Policy page, I want risky clauses flagged and explained in plain language, so I don't have to read the whole document.
3. As a user filling out a signup form with a "I agree to Terms" checkbox, I want the linked policy analyzed automatically, so I get the same protection without extra effort.
4. As a user, I want a single Privacy Score per site, so I can judge risk at a glance without reading details.
5. As a user, I want to block identified trackers with one click, so I can act immediately instead of just being informed.
6. As a user, I want to see a history of every site I've checked, so I can understand my cumulative exposure over time.

---

## 5. Functional Requirements

### FR1 — Page Detection
- Detect when the current page is a Terms & Conditions or Privacy Policy page (URL/title/text keyword match: "terms," "privacy," "policy")
- Detect when a cookie consent banner is present on the page (common banner element patterns)
- Detect signup forms containing a checkbox (`input[type="checkbox"]` or `[role="checkbox"]`) paired with agreement text ("agree," "accept," "terms," "privacy") and a nearby `<a>` link

### FR2 — Policy Text Extraction
- If on a standalone policy page: extract visible body text directly
- If via signup checkbox: fetch the linked policy URL in the background, strip HTML tags to get plain text

### FR3 — AI Clause Analysis
- Send extracted policy text to an LLM (Groq API)
- Detect and return clauses in these categories: Data Sharing/Selling, Auto-Renewal, Arbitration/No-Lawsuit, Liability Waivers, Cancellation Policy
- For each flagged clause return: category, risk level (High/Medium/Low), plain-English explanation, the triggering text snippet
- Request structured JSON output from the LLM for reliable parsing

### FR4 — Cookie & Tracker Detection
- Read all cookies for the current site before consent is given (`chrome.cookies.getAll`)
- Detect the "Accept" click on a cookie banner
- Read cookies again after the click; compute the diff (new cookies added)
- Match each cookie's domain against a bundled open-source tracker list (EasyPrivacy/Disconnect)
- Return: total tracker count, tracker names/domains identified

### FR5 — Privacy Score
- Calculate a score starting at 100:
  - -15 per High-risk clause
  - -8 per Medium-risk clause
  - -10 per advertising/social tracker category present
  - -4 per analytics tracker category present
  - Floor at 0
- Score must be deterministically calculated from FR3 + FR4 outputs (not separately AI-generated)

### FR6 — Block Trackers Action
- Provide a button in the popup: "Block Trackers"
- On click, block network requests to identified tracker domains for the current site using `declarativeNetRequest`, and/or remove already-set tracking cookies via `chrome.cookies.remove()`
- Action must be user-triggered only — never automatic

### FR7 — Popup Display
- Show for the current site: Privacy Score, list of flagged clauses (category, risk level, explanation), tracker count + names, cookie before/after counts, Block Trackers button, link to Dashboard

### FR8 — Data Persistence
- On each completed analysis, write one row to Supabase: site, privacy_score, tracker_count, flagged_clauses (JSON), created_at

### FR9 — Dashboard
- Separate page reading all rows from Supabase
- Display: summary stats (total sites analyzed, total trackers found, highest-risk site), list of analyzed sites sorted by risk score (ascending — riskiest first), each showing site name, score, tracker count, clause count

---

## 6. Non-Functional Requirements

- Extension must load without errors via Chrome's "Load unpacked" flow (Manifest V3)
- Analysis for a given page should complete within ~5-10 seconds (acceptable for a live demo, not production-grade speed)
- UI must use the defined color palette: Plum (#381932) primary, Milk (#FFF3E6) background, with red/amber/sage accents strictly limited to risk indicators
- If any analysis step fails (e.g., fetch blocked by CORS), the extension should fail gracefully — show a "couldn't analyze this page" state rather than crashing

---

## 7. Data Model (Supabase)

**Table: `site_analysis`**
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| site | text | domain analyzed |
| privacy_score | integer | 0-100 |
| tracker_count | integer | |
| flagged_clauses | jsonb | array of {category, risk_level, explanation, snippet} |
| created_at | timestamp | default now() |

---

## 8. Tech Stack

- Chrome Extension, Manifest V3
- React + Tailwind CSS (popup, dashboard)
- Groq API (free tier) — clause analysis only
- Chrome Cookies API + `declarativeNetRequest` — cookie/tracker detection and blocking
- Supabase (free tier) — persistence
- EasyPrivacy / Disconnect.me tracker list — bundled static file, matched locally

---

## 9. Acceptance Criteria (how we know the prototype is done)

- [ ] Visiting a real site with a visible cookie banner produces a popup showing a Privacy Score, at least one flagged clause (if applicable), tracker count, and a correct before/after cookie count
- [ ] Visiting a real site's standalone Privacy Policy page produces flagged clauses with plain-English explanations
- [ ] A signup page with a T&C checkbox triggers analysis of the linked policy automatically
- [ ] Clicking "Block Trackers" measurably reduces tracker requests/cookies on a re-load of the same site
- [ ] Every analysis is saved to Supabase and appears correctly on the Dashboard
- [ ] Dashboard summary stats and per-site sort order are correct given the stored data

---

## 10. Open Questions / Risks to Resolve During Build

- Will `declarativeNetRequest` blocking break demo site functionality? Must test on chosen demo sites before relying on it live.
- Will cross-origin fetch for linked policies (Flow B) work reliably on chosen demo sites, or hit CORS issues? Confirm on actual demo sites, not assumed.
- Cookie banner "Accept" click detection may need per-site tuning — banner structures vary; test on final demo sites specifically, not generically.
