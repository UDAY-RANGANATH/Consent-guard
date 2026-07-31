# Consent Guard — Tech Stack (Prototype)

## Overview
Everything below is free-tier / free-and-open-source. No custom backend server to build, deploy, or host — the extension talks directly to two external services (Groq, Supabase) plus built-in Chrome APIs.

---

## Extension Core

| Piece | Choice | Why |
|---|---|---|
| Extension platform | Chrome Extension, Manifest V3 | Current standard for Chrome extensions; required for new extension submissions |
| Content script | Vanilla JavaScript | Runs inside webpages — detects page type, extracts text, watches for consent clicks |
| Background logic | Vanilla JavaScript, Service Worker | Coordinates analysis, API calls, scoring, blocking, persistence |

## Frontend (Popup + Dashboard)

| Piece | Choice | Why |
|---|---|---|
| UI framework | React | Component-based, fast to build small UIs like a popup and dashboard |
| Styling | Tailwind CSS | Fast to style without writing custom CSS files; good fit for a short build window |
| Design reference | Google Stitch (Plum #381932 / Milk #FFF3E6 palette) | Used to generate the visual design before implementation |

## AI / Analysis

| Piece | Choice | Why |
|---|---|---|
| LLM provider | Groq API | Fast inference, free tier, OpenAI-compatible request format |
| Use case | Clause extraction + plain-English explanation only | Scoped narrowly to what LLMs are actually good at — everything else (tracker matching, scoring) is deterministic, not AI |

## Browser APIs (built-in, free)

| API | Purpose |
|---|---|
| `chrome.cookies` | Read cookies before/after consent, remove tracking cookies when blocking |
| `chrome.declarativeNetRequest` | Block network requests to identified tracker domains |
| `chrome.runtime` (messaging) | Communication between content script, background worker, and popup |
| `chrome.storage` | Any lightweight local state not requiring persistence in the DB |

## Data / Tracker Reference

| Piece | Choice | Why |
|---|---|---|
| Database | Supabase (Postgres, free tier) | Real persistent DB, no server to manage, simple JS client for reads/writes |
| Tracker domain list | EasyPrivacy / Disconnect.me (open-source, bundled as a static file) | Verified, real tracker data — deterministic matching, no AI guessing |

## Development Tooling

| Piece | Choice | Why |
|---|---|---|
| Runtime | Node.js (for build tooling, npm) | Needed to bundle/build the React popup and dashboard |
| Package manager | npm | Default with Node.js |
| Bundler | Vite (recommended) | Fast, simple setup for a React + extension project on a tight timeline |

---

## What We're Deliberately NOT Using

| Not using | Why |
|---|---|
| Custom backend server (Node/Express, etc.) | Supabase + Groq already cover persistence and AI inference — a custom server adds hosting/deployment risk for no functional gain |
| Authentication system | Out of scope for the prototype — single-session, no user accounts |
| A trained ML model (as primary risk engine) | LLM (Groq) handles clause analysis; deterministic tracker matching handles the rest. A trained classifier is an optional bonus layer only, not core stack |
| Native mobile frameworks | Browser extension only, no mobile app in this prototype |

---

## Summary — One Line Each

- **Extension:** Chrome Manifest V3, vanilla JS content script + background service worker
- **UI:** React + Tailwind, built with Vite
- **AI:** Groq API, clause analysis only
- **Data:** Supabase (Postgres), one table
- **Trackers:** static open-source list, matched locally, no AI
- **Blocking:** native Chrome `declarativeNetRequest` + `cookies` APIs
