# Consent Guard — Technical Architecture (Prototype)

## 1. System Overview

Consent Guard is a Chrome Extension (Manifest V3) with three runtime contexts that communicate via message passing, plus one external database and one external AI API.

```
┌──────────────────────────────────────────────────────────────┐
│                        BROWSER TAB                             │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  CONTENT SCRIPT (runs inside the webpage)                 │  │
│  │  - Detects page type (T&C page / cookie banner / signup)   │  │
│  │  - Extracts policy text or finds policy link                │  │
│  │  - Detects "Accept" click on cookie banners                 │  │
│  │  - Sends messages to background script                       │  │
│  └───────────────────────┬────────────────────────────────┘  │
└──────────────────────────┼─────────────────────────────────────┘
                            │ chrome.runtime.sendMessage
                            ▼
┌──────────────────────────────────────────────────────────────┐
│  BACKGROUND SERVICE WORKER (persistent logic, no DOM access)     │
│  - Receives messages from content scripts                        │
│  - Fetches linked policy pages (Flow B)                           │
│  - Calls Groq API for clause analysis                            │
│  - Reads cookies via chrome.cookies API                              │
│  - Matches cookies against bundled tracker list                       │
│  - Calculates Privacy Score                                            │
│  - Writes results to Supabase                                           │
│  - Handles Block Trackers requests via declarativeNetRequest             │
└───────────┬──────────────────────────────────┬──────────────────┘
            │                                    │
            ▼                                    ▼
   ┌─────────────────┐                 ┌──────────────────────┐
   │   Groq API      │                 │      Supabase           │
   │  (clause analysis) │                 │  (site_analysis table)   │
   └─────────────────┘                 └──────────────────────┘
            ▲                                    ▲
            │                                    │
┌───────────┴────────────────────────────────────┴──────────────┐
│                         POPUP UI (React)                          │
│  - Requests latest analysis for current tab from background        │
│  - Renders Privacy Score, clauses, trackers, cookie diff             │
│  - Triggers Block Trackers action                                     │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│                       DASHBOARD (React, separate page)             │
│  - Reads all rows directly from Supabase                            │
│  - Renders summary stats + sorted site history list                   │
└──────────────────────────────────────────────────────────────┘
```

---

## 2. Component Breakdown

### 2.1 Content Script (`content-script.js`)
Runs on every page (per `manifest.json` matches). Responsibilities:
- **Page type detection** — checks URL, `document.title`, and page text against keyword patterns
- **Flow A (standalone page):** if page is a T&C/Privacy page, extracts `document.body.innerText`
- **Flow A (cookie banner):** watches for banner elements via `MutationObserver`, and attaches a click listener to likely "Accept" buttons
- **Flow B (signup checkbox):** queries `input[type="checkbox"], [role="checkbox"]`, inspects nearby text/links, extracts the policy URL if found
- Sends all findings to the background script via `chrome.runtime.sendMessage`
- Injects a small UI badge near detected checkboxes (Flow B) or relies on the toolbar icon popup (Flow A)

### 2.2 Background Service Worker (`background.js`)
The coordination hub — has no DOM access, but can make network requests and use extension-only APIs.
- **Message listener:** receives `{type, payload}` messages from content scripts
- **Policy fetch (Flow B only):** `fetch(policyUrl)`, strips HTML to plain text
- **Clause analysis:** calls Groq API with the extracted text and a fixed prompt template; expects structured JSON back
- **Cookie tracking:** `chrome.cookies.getAll({domain})` called before and after the Accept click; diffs the two arrays
- **Tracker matching:** checks each cookie's domain against a bundled tracker list (loaded once at startup from a static JSON file)
- **Score calculation:** pure function taking clause results + tracker results, returns a 0-100 integer
- **Persistence:** writes the completed analysis to Supabase via its REST API or JS client
- **Blocking:** on request from the popup, generates `declarativeNetRequest` rules to block tracker domains for the active tab's site, and/or calls `chrome.cookies.remove()` for tracking cookies already set

### 2.3 Popup UI (`popup/`, React app)
- On open, requests the current tab's URL, asks the background script for its latest analysis (or triggers one if none exists yet)
- Renders: Privacy Score hero, flagged clause cards, tracker list, cookie before/after numbers, Block Trackers button, link to dashboard
- Sends a message to background script when Block Trackers is clicked; updates UI to reflect blocked state

### 2.4 Dashboard (`dashboard/`, React app, separate HTML page)
- On load, queries Supabase directly (read-only) for all rows in `site_analysis`
- Computes summary stats client-side (total sites, total trackers, highest-risk site) from the fetched rows
- Renders a sorted list of site cards

---

## 3. Data Flow — Full Sequence (Flow A example: cookie banner)

1. User navigates to a page with a visible cookie banner.
2. Content script's `MutationObserver` detects the banner element, sends `{type: 'BANNER_DETECTED', site}` to background.
3. Background script calls `chrome.cookies.getAll({domain: site})`, stores the result as `cookiesBefore`.
4. In parallel, content script detects this is (or has) a Privacy Policy page, extracts text, sends `{type: 'POLICY_TEXT', text, site}`.
5. Background script sends `text` to Groq API, receives structured clause results, stores them.
6. Background script computes tracker matches from `cookiesBefore` against the tracker list.
7. Background script computes a preliminary Privacy Score, saves a partial result.
8. User clicks "Accept" on the banner. Content script's click listener fires, sends `{type: 'CONSENT_ACCEPTED', site}`.
9. Background script calls `chrome.cookies.getAll({domain: site})` again — `cookiesAfter`.
10. Background script diffs `cookiesBefore` vs `cookiesAfter`, re-runs tracker matching on the new cookies, recalculates the final Privacy Score.
11. Background script writes the final result row to Supabase.
12. User clicks the extension icon. Popup requests the analysis for the current site from background script (from in-memory cache, keyed by site+tabId).
13. Popup renders the full result.
14. User clicks "Block Trackers." Popup sends `{type: 'BLOCK_TRACKERS', site, trackerDomains}` to background.
15. Background script creates `declarativeNetRequest` block rules for those domains, removes matching tracking cookies, responds with success.
16. Popup updates to show trackers as blocked.

**Flow B (signup checkbox)** differs only in steps 1-4: content script detects the checkbox+link pattern instead of a banner, sends the policy URL to background, which fetches it before proceeding through the same clause-analysis and scoring steps (7 onward, minus the cookie-diff step since there's no "Accept" click in this flow — cookie monitoring only applies where a cookie banner exists).

---

## 4. Manifest Configuration (`manifest.json`)

```json
{
  "manifest_version": 3,
  "name": "Consent Guard",
  "version": "0.1",
  "permissions": [
    "cookies",
    "storage",
    "scripting",
    "activeTab",
    "declarativeNetRequest"
  ],
  "host_permissions": ["<all_urls>"],
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content-script.js"],
      "run_at": "document_idle"
    }
  ],
  "action": {
    "default_popup": "popup/index.html"
  }
}
```

---

## 5. Message Contract (content script ↔ background)

All messages follow `{type: string, payload: object}`:

| type | direction | payload |
|---|---|---|
| `PAGE_ANALYSIS_REQUEST` | content → background | `{site, pageType, text}` |
| `CHECKBOX_POLICY_FOUND` | content → background | `{site, policyUrl}` |
| `CONSENT_ACCEPTED` | content → background | `{site}` |
| `GET_LATEST_ANALYSIS` | popup → background | `{site}` |
| `ANALYSIS_RESULT` | background → popup | `{privacyScore, clauses, trackers, cookieBefore, cookieAfter}` |
| `BLOCK_TRACKERS` | popup → background | `{site, trackerDomains}` |
| `BLOCK_RESULT` | background → popup | `{success, blockedCount}` |

---

## 6. External Dependencies

| Dependency | Purpose | Cost |
|---|---|---|
| Groq API | Clause extraction and explanation | Free tier |
| Supabase | Persistent storage for dashboard | Free tier |
| EasyPrivacy / Disconnect.me list | Tracker domain matching | Free, open-source |
| Chrome Extension APIs (cookies, declarativeNetRequest, storage) | Core browser integration | Free, built-in |

---

## 7. Known Technical Risks

- **CORS on Flow B fetch:** some sites may block background fetches of their policy pages despite `host_permissions`. Fallback: if fetch fails, surface a "couldn't fetch policy" state in the popup rather than crashing.
- **Cookie banner structural variance:** "Accept" button detection via generic selectors won't work on every site. Mitigate by testing specifically on chosen demo sites, not assuming general reliability.
- **`declarativeNetRequest` breaking site functionality:** blocking trackers can occasionally break embedded content (e.g. some sites tightly couple analytics scripts to core functionality). Test blocking on demo sites in advance.
- **Groq output consistency:** LLM responses can vary in structure. Mitigate by explicitly requesting JSON output in the prompt and adding a parsing fallback (retry once, or degrade gracefully if parsing fails).
