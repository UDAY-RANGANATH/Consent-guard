# Consent Guard — System Design (Prototype)

## 1. Problem Restatement

Design a system that: detects when a user is about to consent to a website's terms or cookies, analyzes what they're agreeing to, scores the privacy risk, lets the user block identified trackers, and persists a history of every site checked.

## 2. Requirements

**Functional**
- Detect T&C pages, cookie banners, and signup consent checkboxes across arbitrary websites
- Analyze policy text and return risk-flagged clauses
- Detect and diff cookies before/after consent
- Match cookies against known trackers
- Compute a deterministic privacy score
- Allow one-click tracker blocking
- Persist and display historical results

**Non-functional**
- Must run entirely client-side except for two external calls (LLM inference, database read/write) — no custom backend server to build/host/maintain
- Analysis latency acceptable up to ~10s (demo context, not production SLA)
- Must degrade gracefully on failure (CORS blocks, malformed AI output) rather than crash
- Zero cost to run at hackathon scale (all free tiers)

**Out of scope for this system design**
- Multi-user accounts / auth
- High-availability or scaling considerations beyond a single demo session
- Server-side rendering or hosting infrastructure of our own

---

## 3. High-Level Design

Three logical layers, matching how Chrome extensions are structured:

**Layer 1 — Sensing (Content Script)**
Runs inside the webpage. Its only job is detection and extraction — it has DOM access but is otherwise "dumb": it doesn't call APIs or make decisions, it just reports what it sees.

**Layer 2 — Processing (Background Service Worker)**
No DOM access, but can make network calls and use privileged Chrome APIs (cookies, declarativeNetRequest). This is where all business logic lives: calling the LLM, matching trackers, calculating scores, persisting to the database, and executing blocks.

**Layer 3 — Presentation (Popup + Dashboard, both React)**
Stateless views. They ask Layer 2 for data and render it; they don't compute anything themselves beyond simple formatting.

This separation exists because Chrome extensions enforce it structurally (content scripts and service workers are genuinely separate execution contexts) — but it's also good design on its own: sensing, processing, and presentation are cleanly independent, so any one of them could be modified without touching the others.

---

## 4. Component Design

### 4.1 Detector (inside Content Script)
Input: the live DOM of the current page
Output: one of three signals sent to the background worker —
- `{type: 'STANDALONE_POLICY', text}` — full policy text already on this page
- `{type: 'CHECKBOX_POLICY', policyUrl}` — a linked policy found near a consent checkbox
- `{type: 'COOKIE_BANNER_PRESENT', bannerAcceptSelector}` — a cookie banner detected, plus a reference to its Accept button for later click detection

### 4.2 Analyzer (inside Background Worker)
Input: policy text (from either detection path)
Output: structured clause list
- Calls Groq's chat completion endpoint with a fixed system prompt requesting JSON output: `[{category, riskLevel, explanation, snippet}]`
- Validates the response is parseable JSON; on failure, retries once with a stricter "return only JSON" instruction, then falls back to an empty result with an error flag rather than crashing

### 4.3 Tracker Matcher (inside Background Worker)
Input: list of cookies (before and after consent)
Output: `{newCookies: [...], trackers: [{name, domain, category}]}`
- Pure, deterministic function — no external calls
- Loads a bundled static tracker-list JSON once at service worker startup, keeps it in memory for the session
- Diff logic: `after.filter(c => !before.includes(c))`

### 4.4 Score Engine (inside Background Worker)
Input: clause list + tracker list
Output: integer 0-100
- Pure function, no side effects, fully unit-testable in isolation:
```
score = 100
for each clause: score -= (riskLevel === 'High' ? 15 : riskLevel === 'Medium' ? 8 : 0)
for each tracker category present: score -= (category === 'advertising'|'social' ? 10 : category === 'analytics' ? 4 : 0)
score = max(score, 0)
```

### 4.5 Blocker (inside Background Worker)
Input: list of tracker domains for the current site
Output: success/failure + count blocked
- Generates `declarativeNetRequest` dynamic rules (block requests to those domains, scoped to the current tab if possible)
- Calls `chrome.cookies.remove()` for any already-set tracking cookies matching those domains
- User-triggered only, never automatic

### 4.6 Persistence Layer
- Background worker writes one row per completed analysis to Supabase's `site_analysis` table (via REST or JS client)
- Dashboard reads directly from Supabase (read-only, no write path needed from the dashboard)

### 4.7 Presentation Components
- **Popup:** requests current-tab analysis from background worker on open; if none cached yet, triggers detection/analysis pipeline and shows a loading state
- **Dashboard:** queries all rows on load, computes summary stats client-side, renders sorted list

---

## 5. Data Model

Single table is sufficient for prototype scope — no need for normalization/joins:

**`site_analysis`**
```
id            uuid, primary key
site          text
privacy_score integer (0-100)
tracker_count integer
flagged_clauses jsonb   -- [{category, riskLevel, explanation, snippet}]
tracker_names jsonb    -- [{name, domain, category}]
cookie_before_count integer
cookie_after_count integer
created_at    timestamp, default now()
```

Denormalized on purpose — this is a demo-scale system with no query complexity beyond "list all rows, sort by score." Normalizing clauses/trackers into separate tables would add join complexity with zero benefit at this scale.

---

## 6. Sequence Diagram (Flow A — cookie banner path)

```
User          ContentScript       BackgroundWorker        Groq API      Supabase
 │                  │                     │                    │             │
 │─visits page──────▶                     │                    │             │
 │                  │─detect banner───────▶                    │             │
 │                  │                     │─cookies.getAll()───┤             │
 │                  │─extract policy text─▶                    │             │
 │                  │                     │─analyze(text)──────▶             │
 │                  │                     │◀────clauses────────┤             │
 │─clicks Accept────▶                     │                    │             │
 │                  │─consent event───────▶                    │             │
 │                  │                     │─cookies.getAll()───┤             │
 │                  │                     │─diff + match trackers            │
 │                  │                     │─compute score                    │
 │                  │                     │─write result───────────────────▶ │
 │─opens popup──────┼─────────────────────▶                    │             │
 │                  │                     │─return cached result             │
 │◀─────────────────┼─────────────────────┤                    │             │
 │─clicks Block─────┼─────────────────────▶                    │             │
 │                  │                     │─declarativeNetRequest rules      │
 │                  │                     │─cookies.remove()                 │
 │◀────blocked──────┼─────────────────────┤                    │             │
```

---

## 7. Failure Modes & Handling

| Failure | Handling |
|---|---|
| Groq API call fails or returns malformed JSON | Retry once with stricter prompt; if still failing, show "couldn't analyze this policy" in popup, log the raw response for debugging |
| Cross-origin fetch blocked (Flow B) | Catch the error, show "couldn't fetch linked policy," fall back to just flagging that a policy link exists without full analysis |
| Cookie banner Accept button not detected | Cookie diff simply won't trigger; clause analysis (if a policy page exists) still works independently — partial results are still useful |
| Supabase write fails | Retry once; if still failing, keep the result in local popup state so the current session still works, just don't persist to history |
| declarativeNetRequest blocking breaks site functionality | Scope blocking to be reversible — provide an "unblock" action; test thoroughly on chosen demo sites in advance so this is a known-safe operation by demo day |

---

## 8. Why This Design, Not Alternatives

- **Why no custom backend server?** Supabase + Groq already provide the two things a backend would otherwise do (persistence, AI inference) — building our own server adds hosting/deployment risk for zero functional gain at this scale.
- **Why deterministic tracker matching instead of AI?** Verifiable, no hallucination risk, and it's the honest answer to "what's your real technical contribution beyond prompting."
- **Why one denormalized table instead of a relational schema?** No query pattern in this prototype benefits from normalization; added complexity would only slow down the build.
- **Why keep blocking strictly manual (button click), not automatic?** Automatic blocking risks breaking site functionality silently, which is both a bad user experience and a genuine demo risk.

---

## 9. Future Scaling Considerations (not needed now, worth knowing)

If this went from prototype to real product: would need per-user auth, a properly indexed database (site + user_id), rate-limiting on the LLM calls, and a maintained/updated tracker list pipeline instead of a static bundled file. None of this affects the prototype build — noted here only so the team can answer "how would this scale" if asked.
