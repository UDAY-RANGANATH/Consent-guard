/// <reference types="chrome"/>

import type { AnalysisResult, FlaggedClause, TrackerInfo } from '../lib/types';
import { calculatePrivacyScore } from '../lib/score-engine';
import { loadTrackerList, matchTrackers } from '../lib/tracker-matcher';
import { analyzePolicy } from '../lib/groq-client';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

// Load tracker list on service worker startup
loadTrackerList().catch(console.error);

// In-memory caches
const analysisCache = new Map<string, AnalysisResult>();
const cookiesBeforeCache = new Map<string, chrome.cookies.Cookie[]>();
const pendingAnalysis = new Set<string>();

// ─── Supabase helpers (raw fetch — no supabase-js in service worker) ───────────

async function saveAnalysisToSupabase(result: AnalysisResult): Promise<void> {
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/public.site_analysis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        site: result.site,
        privacy_score: result.privacyScore,
        tracker_count: result.trackerCount,
        flagged_clauses: result.flaggedClauses,
        tracker_names: result.trackers,
        cookie_before_count: result.cookieBeforeCount,
        cookie_after_count: result.cookieAfterCount,
      }),
    });
    if (!response.ok) {
      const body = await response.text();
      console.error('[ConsentGuard] Supabase save failed:', response.status, body);
    }
  } catch (err) {
    console.error('[ConsentGuard] Supabase save error:', err);
  }
}

// ─── Cookie helpers ─────────────────────────────────────────────────────────────

function getCookies(domain: string): Promise<chrome.cookies.Cookie[]> {
  return new Promise((resolve) =>
    chrome.cookies.getAll({ domain }, (cookies) => resolve(cookies ?? []))
  );
}

function sendAnalysisToTab(tabId: number | undefined, result: AnalysisResult): void {
  if (!tabId) return;
  void chrome.tabs
    .sendMessage(tabId, { type: 'ANALYSIS_RESULT', result })
    .catch(() => {
      /* content script invalidated or tab navigated away */
    });
}

// ─── Core analysis pipeline ─────────────────────────────────────────────────────

async function runAnalysis(site: string, text: string): Promise<AnalysisResult> {
  // Snapshot cookies before analysis
  const cookiesBefore = await getCookies(site);
  cookiesBeforeCache.set(site, cookiesBefore);

  // AI clause analysis
  let flaggedClauses: FlaggedClause[] = [];
  if (text.trim().length > 100) {
    flaggedClauses = await analyzePolicy(text);
  }

  // Tracker matching from current cookies
  const cookieDomains = cookiesBefore.map((c) => c.domain);
  const trackers: TrackerInfo[] = matchTrackers(cookieDomains);

  const privacyScore = calculatePrivacyScore(flaggedClauses, trackers);

  const result: AnalysisResult = {
    site,
    privacyScore,
    flaggedClauses,
    trackers,
    cookieBeforeCount: cookiesBefore.length,
    cookieAfterCount: cookiesBefore.length,
    trackerCount: trackers.length,
  };

  analysisCache.set(site, result);

  // Persist asynchronously (don't block the response)
  saveAnalysisToSupabase(result).catch(console.error);

  return result;
}

// ─── Message handlers ────────────────────────────────────────────────────────────

async function handlePageAnalysis(
  payload: { site: string; pageType: string; text: string },
  sendResponse: (r: unknown) => void,
  tabId?: number,
): Promise<void> {
  const { site, text } = payload;

  // Return cached result if already analysed recently
  const cached = analysisCache.get(site);
  if (cached) {
    sendAnalysisToTab(tabId, cached);
    sendResponse({ status: 'cached', result: cached });
    return;
  }

  if (pendingAnalysis.has(site)) {
    sendResponse({ status: 'pending' });
    return;
  }

  pendingAnalysis.add(site);
  try {
    const result = await runAnalysis(site, text);
    sendAnalysisToTab(tabId, result);
    sendResponse({ status: 'complete', result });
  } catch (err) {
    console.error('[ConsentGuard] Analysis error:', err);
    sendResponse({ status: 'error', error: String(err) });
  } finally {
    pendingAnalysis.delete(site);
  }
}

async function handleCheckboxPolicy(
  payload: { site: string; policyUrl: string },
  sendResponse: (r: unknown) => void,
  tabId?: number,
): Promise<void> {
  const { site, policyUrl } = payload;

  const cached = analysisCache.get(site);
  if (cached) {
    sendAnalysisToTab(tabId, cached);
    sendResponse({ status: 'cached', result: cached });
    return;
  }

  if (pendingAnalysis.has(site)) {
    sendResponse({ status: 'pending' });
    return;
  }

  pendingAnalysis.add(site);
  try {
    const fetchResponse = await fetch(policyUrl);
    if (!fetchResponse.ok) throw new Error(`HTTP ${fetchResponse.status}`);

    const html = await fetchResponse.text();
    const text = html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const result = await runAnalysis(site, text);
    sendAnalysisToTab(tabId, result);
    sendResponse({ status: 'complete', result });
  } catch (err) {
    console.error('[ConsentGuard] Checkbox policy fetch failed:', err);
    sendResponse({ status: 'error', error: 'Could not fetch linked policy — CORS may be blocking it.' });
  } finally {
    pendingAnalysis.delete(site);
  }
}

async function handleConsentAccepted(
  payload: { site: string },
  sendResponse: (r: unknown) => void,
  tabId?: number,
): Promise<void> {
  const { site } = payload;

  try {
    // Give the browser time to set cookies after consent
    await new Promise((r) => setTimeout(r, 1200));

    const cookiesAfter = await getCookies(site);
    const cookiesBefore = cookiesBeforeCache.get(site) ?? [];

    const beforeKeys = new Set(cookiesBefore.map((c) => `${c.domain}::${c.name}`));
    const newCookies = cookiesAfter.filter((c) => !beforeKeys.has(`${c.domain}::${c.name}`));
    const newTrackers = matchTrackers(newCookies.map((c) => c.domain));

    const existing = analysisCache.get(site);
    if (!existing) {
      sendResponse({ status: 'no-prior-analysis' });
      return;
    }

    const existingDomains = new Set(existing.trackers.map((t) => t.domain));
    const mergedTrackers = [
      ...existing.trackers,
      ...newTrackers.filter((t) => !existingDomains.has(t.domain)),
    ];

    const updated: AnalysisResult = {
      ...existing,
      trackers: mergedTrackers,
      trackerCount: mergedTrackers.length,
      cookieAfterCount: cookiesAfter.length,
      privacyScore: calculatePrivacyScore(existing.flaggedClauses, mergedTrackers),
    };

    analysisCache.set(site, updated);
    saveAnalysisToSupabase(updated).catch(console.error);
    sendAnalysisToTab(tabId, updated);

    sendResponse({ status: 'complete', result: updated });
  } catch (err) {
    console.error('[ConsentGuard] Consent accepted handler error:', err);
    sendResponse({ status: 'error', error: String(err) });
  }
}

function handleGetAnalysis(
  payload: { site: string },
  sendResponse: (r: unknown) => void,
): void {
  const { site } = payload;
  const result = analysisCache.get(site);

  if (result) {
    sendResponse({ result });
  } else if (pendingAnalysis.has(site)) {
    sendResponse({ status: 'pending', result: null });
  } else {
    sendResponse({ result: null });
  }
}

async function handleBlockTrackers(
  payload: { site: string; trackerDomains: string[] },
  sendResponse: (r: unknown) => void,
): Promise<void> {
  const { site, trackerDomains } = payload;

  try {
    // Build declarativeNetRequest rules
    const ruleIds = trackerDomains.map((_, i) => 2000 + i);
    const rules = trackerDomains.map((domain, i) => ({
      id: 2000 + i,
      priority: 1,
      action: { type: 'block' as chrome.declarativeNetRequest.RuleActionType },
      condition: {
        urlFilter: `*${domain}*`,
        resourceTypes: [
          'script',
          'image',
          'xmlhttprequest',
          'sub_frame',
          'stylesheet',
          'font',
          'media',
        ] as chrome.declarativeNetRequest.ResourceType[],
      },
    }));

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: ruleIds,
      addRules: rules,
    });

    // Remove tracking cookies already set
    for (const domain of trackerDomains) {
      const cookies = await getCookies(domain);
      await Promise.all(
        cookies.map((cookie) =>
          chrome.cookies.remove({
            url: `https://${cookie.domain.replace(/^\./, '')}${cookie.path}`,
            name: cookie.name,
          }),
        ),
      );
    }

    // Mark as blocked in cache
    const existing = analysisCache.get(site);
    if (existing) {
      analysisCache.set(site, { ...existing, blocked: true });
    }

    sendResponse({ success: true, blockedCount: trackerDomains.length });
  } catch (err) {
    console.error('[ConsentGuard] Block trackers error:', err);
    sendResponse({ success: false, error: String(err) });
  }
}

// ─── Message listener ────────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type, payload } = message as { type: string; payload: Record<string, unknown> };
  const tabId = sender.tab?.id;

  switch (type) {
    case 'PAGE_ANALYSIS_REQUEST':
      handlePageAnalysis(payload as { site: string; pageType: string; text: string }, sendResponse, tabId);
      return true;

    case 'CHECKBOX_POLICY_FOUND':
      handleCheckboxPolicy(payload as { site: string; policyUrl: string }, sendResponse, tabId);
      return true;

    case 'CONSENT_ACCEPTED':
      handleConsentAccepted(payload as { site: string }, sendResponse, tabId);
      return true;

    case 'GET_LATEST_ANALYSIS':
      handleGetAnalysis(payload as { site: string }, sendResponse);
      return true;

    case 'BLOCK_TRACKERS':
      handleBlockTrackers(payload as { site: string; trackerDomains: string[] }, sendResponse);
      return true;

    case 'OPEN_DASHBOARD':
      void chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
      return false;

    default:
      return false;
  }
});

console.log('[ConsentGuard] Background service worker started.');
