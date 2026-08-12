# Consent Guard

Know what you're agreeing to — before you click **Accept**.

Consent Guard is a Chrome extension (Manifest V3) that analyzes privacy policies, cookie banners, and consent checkboxes on the sites you visit. It uses AI (via Groq) to flag risky clauses, counts trackers, scores each site on a privacy scale, and lets you block tracking domains with a single click. Every analysis is saved to Supabase and viewable in a built-in privacy-history dashboard.

## Features

- **Privacy policy analysis** — extracts the policy text from a page and uses Groq (LLM) to flag risky clauses (data selling, aggressive sharing, unclear retention, etc.).
- **Cookie banner & checkbox detection** — watches for consent banners and checkbox forms, analyzes linked policies, and reacts when you accept or reject consent.
- **Privacy score (0–100)** — computed from flagged clauses and detected trackers; color-coded risk tiers (High / Medium / Safe) using the Bloodstone–Misty Sage palette.
- **Tracker blocking** — detects tracking domains from your cookies and blocks them via `declarativeNetRequest`.
- **In-page widget** — an auto-showing card in the corner of analyzed pages with the score, risk badge, flagged clauses, tracker count, and quick actions (block trackers, view dashboard).
- **History dashboard** — a full-page view of every analysis, stored in Supabase, sorted by risk.
- **Browser action popup** — run an analysis on the current page and see a summary.

## Tech Stack

- Chrome Extension Manifest V3
- React + TypeScript + Vite + Tailwind CSS
- esbuild (background service worker + content script)
- Groq API (`llama-3.1-8b-instant`) for AI clause analysis
- Supabase (Postgres REST) for history persistence
- pnpm workspace monorepo

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm
- A Groq API key — https://console.groq.com
- A Supabase project with an `anon` key — https://supabase.com/dashboard

### Install

```bash
pnpm install
```

### Supabase setup

In your Supabase project, open **SQL Editor** and run:

```sql
create table if not exists public.site_analysis (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  privacy_score integer not null,
  tracker_count integer not null default 0,
  flagged_clauses jsonb not null default '[]',
  tracker_names jsonb not null default '[]',
  cookie_before_count integer not null default 0,
  cookie_after_count integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.site_analysis enable row level security;

create policy "anon all access" on public.site_analysis
  for all to anon using (true) with check (true);
```

> **Note:** The extension queries this table as `public.site_analysis` (see `src/background/background.ts`, `src/dashboard/Dashboard.tsx`, and `src/lib/supabase-client.ts`). This happens to be the exact table name in the original project — if you create the table with the plain name `site_analysis`, update those three references back to `site_analysis`.

If you use a project that already blocks writes with a row-level-security error (`42501`), the policy above fixes it.

### Environment variables

The extension build reads these from the environment and embeds them into the built files. Set them before building:

| Variable                | Description                             |
| ----------------------- | --------------------------------------- |
| `GROQ_API_KEY`          | Groq API key for AI clause analysis     |
| `SUPABASE_URL`          | e.g. `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY`     | Supabase public anon key                |

**Windows (PowerShell):**

```powershell
$env:GROQ_API_KEY="your-key"
$env:SUPABASE_URL="https://your-project.supabase.co"
$env:SUPABASE_ANON_KEY="your-anon-key"
```

## Build the Extension

```bash
cd artifacts/consent-guard
pnpm run build:extension
```

Output lands in `artifacts/consent-guard/dist-ext/`.

### Load into Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select the `artifacts/consent-guard/dist-ext` folder

> **Security:** `dist-ext` contains your API keys at build time and is **gitignored** — never commit it. `git add .` from the repo root is safe as long as `dist-ext/` is present on disk, but the rule is there to protect the keys from accidental pushes.

## How It Works

1. The **content script** runs on every page, extracts page text, and watches for consent banners/checkboxes.
2. On analysis, the **background service worker** (esbuild-bundled) snapshots cookies, matches known trackers, and sends the policy text to Groq to flag risky clauses.
3. `calculatePrivacyScore` in `src/lib/score-engine.ts` produces a 0–100 score.
4. The result is sent back to the content script (widget update), cached, and persisted to Supabase.
5. Blocking trackers installs `declarativeNetRequest` dynamic rules and removes tracking cookies.

## Project Structure

```
artifacts/consent-guard/
├── manifest.json              # MV3 extension manifest
├── build-extension.mjs        # Production build script (esbuild + Vite)
├── vite.extension.config.mts  # Vite config for popup/dashboard
├── popup.html / dashboard.html
├── public/
│   ├── icons/                 # 16/32/48/128 PNG shield icons
│   ├── favicon.svg            # Master logo
│   └── tracker-list.json      # Known tracker domains
└── src/
    ├── background/background.ts   # Service worker: analysis pipeline, messaging
    ├── content/content-script.ts  # Page analysis, widget UI, banner/checkbox hooks
    ├── popup/                      # Browser action popup
    ├── dashboard/Dashboard.tsx     # History dashboard (Supabase)
    └── lib/                        # Score engine, tracker matcher, Groq client, Supabase client
```

## Troubleshooting

- **Dashboard shows "Could not load history"** — confirm the `site_analysis` table exists and is queryable with your anon key. The most common cause is a table created with a dotted name (`public.site_analysis`) that the dashboard isn't referencing, or the project URL no longer resolving.
- **Supabase saves fail with `401 42501`** — RLS is enabled but no policy allows anonymous access. Run the policy SQL above.
- **`pnpm run typecheck` reports errors in `calendar/drawer/resizable/sonner`** — these are pre-existing, unused shadcn-style components; they aren't part of the extension build.

## License

MIT
