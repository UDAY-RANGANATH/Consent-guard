/// <reference types="chrome"/>

import { getRiskTier } from '../lib/score-engine';
import type { AnalysisResult } from '../lib/types';

// ─── Utilities ───────────────────────────────────────────────────────────────────

function isVisible(el: Element): boolean {
  const style = window.getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    parseFloat(style.opacity) > 0 &&
    rect.width > 0 &&
    rect.height > 0
  );
}

function nearbyText(el: Element): string {
  const parent =
    el.closest('label') ??
    el.closest('p') ??
    el.closest('li') ??
    el.closest('div') ??
    el.parentElement;
  return (parent?.textContent ?? '').toLowerCase().trim();
}

// ─── Detectors ───────────────────────────────────────────────────────────────────

const POLICY_URL_PATTERNS = ['/privacy', '/terms', '/cookie', '/policy', '/legal', '/tos', '/gdpr'];
const POLICY_TITLE_KEYWORDS = ['privacy', 'terms', 'policy', 'terms of service', 'cookie policy', 'legal'];

const BANNER_SELECTORS = [
  '[id*="cookie"][class*="banner"]',
  '[id*="cookie"][class*="consent"]',
  '[class*="cookie-banner"]',
  '[class*="cookie-consent"]',
  '[class*="cookie-notice"]',
  '[class*="cookie-bar"]',
  '[class*="gdpr-banner"]',
  '[class*="consent-banner"]',
  '[class*="consent-notice"]',
  '#cookiebanner',
  '#cookie-banner',
  '#cookie-consent',
  '#cookie-notice',
  '.cc-banner',
  '.cc-window',
  '.cc-revoke',
  '#onetrust-banner-sdk',
  '.CybotCookiebotDialog',
  '#CookieConsent',
  '#cookieConsentBanner',
  '[data-testid*="cookie"]',
  '[aria-label*="cookie" i]',
  '[aria-label*="consent" i]',
  '[role="dialog"][aria-label*="cookie" i]',
];

const ACCEPT_TEXTS = [
  'accept all',
  'accept cookies',
  'allow all',
  'allow cookies',
  'i accept',
  'i agree',
  'agree to all',
  'ok, got it',
  'got it',
  'okay',
  'accept',
  'agree',
  'allow',
];

function isPolicyPage(): boolean {
  const url = window.location.href.toLowerCase();
  const title = document.title.toLowerCase();
  return (
    POLICY_URL_PATTERNS.some((p) => url.includes(p)) ||
    POLICY_TITLE_KEYWORDS.some((k) => title.includes(k))
  );
}

function findCookieBanner(): Element | null {
  for (const sel of BANNER_SELECTORS) {
    try {
      const el = document.querySelector(sel);
      if (el && isVisible(el)) return el;
    } catch {
      /* invalid selector — skip */
    }
  }
  return null;
}

function findAcceptButton(root: Element | Document = document): Element | null {
  const candidates = root.querySelectorAll(
    'button, [role="button"], input[type="button"], input[type="submit"], a',
  );
  for (const el of Array.from(candidates)) {
    const text = (el.textContent ?? '').trim().toLowerCase();
    if (ACCEPT_TEXTS.some((t) => text === t || text.startsWith(t)) && isVisible(el)) {
      return el;
    }
  }
  return null;
}

function findCheckboxPolicyLink(): string | null {
  const agreeTerms = ['agree', 'accept', 'terms', 'privacy', 'consent'];
  const checkboxes = document.querySelectorAll('input[type="checkbox"], [role="checkbox"]');

  for (const cb of Array.from(checkboxes)) {
    const label = nearbyText(cb);
    if (!agreeTerms.some((t) => label.includes(t))) continue;

    const parent =
      cb.closest('label') ??
      cb.closest('p') ??
      cb.closest('li') ??
      cb.closest('div') ??
      cb.parentElement;
    if (!parent) continue;

    const links = parent.querySelectorAll('a[href]');
    for (const link of Array.from(links)) {
      const linkText = (link.textContent ?? '').toLowerCase();
      const href = (link as HTMLAnchorElement).href;
      if (['terms', 'privacy', 'policy', 'agreement'].some((k) => linkText.includes(k) || href.toLowerCase().includes(k))) {
        return href;
      }
    }
  }
  return null;
}

function extractPolicyText(): string {
  const clone = document.body.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('script, style, nav, header, footer, aside, iframe').forEach((el) =>
    el.remove(),
  );
  return (clone.innerText ?? clone.textContent ?? '').replace(/\s+/g, ' ').trim();
}

// ─── Auto-popup widget ───────────────────────────────────────────────────────────

const WIDGET_AUTO_HIDE_MS = 45_000;
const WIDGET_STYLE = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, Arial, sans-serif; }
  .cg-card {
    position: fixed; right: 16px; bottom: 16px; width: 320px; max-width: calc(100vw - 32px);
    z-index: 2147483647; border-radius: 10px; overflow: hidden;
    box-shadow: 0 8px 30px rgba(0,0,0,.28); font-size: 13px; color: #3c1118;
  }
  .cg-header { background: #5D0D18; color: #FFF9EB; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; }
  .cg-title { font-weight: 700; letter-spacing: .4px; font-size: 13px; }
  .cg-close { background: transparent; border: none; color: #FFF9EB; font-size: 18px; line-height: 1; cursor: pointer; padding: 0 4px; }
  .cg-body { background: #FFF9EB; padding: 12px; }
  .cg-site { font-size: 12px; color: #5D0D18; font-weight: 600; word-break: break-all; margin-bottom: 8px; }
  .cg-score-row { display: flex; align-items: baseline; gap: 6px; margin-bottom: 6px; }
  .cg-score { font-size: 32px; font-weight: 800; color: #5D0D18; line-height: 1; }
  .cg-score-max { font-size: 14px; color: #7a4a52; }
  .cg-badge { margin-left: auto; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 700; color: #FFF9EB; }
  .cg-bar { height: 6px; border-radius: 3px; background: #d8cdc6; overflow: hidden; margin-bottom: 10px; }
  .cg-bar-fill { height: 100%; }
  .cg-rows { display: grid; gap: 5px; margin-bottom: 12px; }
  .cg-row { display: flex; justify-content: space-between; font-size: 12px; }
  .cg-row span { color: #5D0D18; opacity: .7; }
  .cg-row b { color: #5D0D18; }
  .cg-actions { display: grid; gap: 6px; }
  .cg-btn { padding: 8px; border: none; border-radius: 6px; font-weight: 700; font-size: 13px; cursor: pointer; }
  .cg-btn-primary { background: #5D0D18; color: #FFF9EB; }
  .cg-btn-primary:disabled { background: #9FB2AC; color: #FFF9EB; cursor: not-allowed; }
  .cg-btn-ghost { background: #eee3d9; color: #5D0D18; border: 1px solid #d8cdc6; }
`;

function widgetRiskColor(tier: 'High' | 'Medium' | 'Low'): string {
  if (tier === 'High') return '#5D0D18';
  if (tier === 'Medium') return '#8C3A43';
  return '#9FB2AC';
}

function widgetRiskLabel(tier: 'High' | 'Medium' | 'Low'): string {
  if (tier === 'High') return 'HIGH RISK';
  if (tier === 'Medium') return 'MEDIUM RISK';
  return 'SAFE';
}

let widgetHost: HTMLDivElement | null = null;
let widgetTimer: number | undefined;
let currentWidgetResult: AnalysisResult | null = null;

function hideWidget(): void {
  if (widgetTimer !== undefined) {
    window.clearTimeout(widgetTimer);
    widgetTimer = undefined;
  }
  widgetHost?.remove();
  widgetHost = null;
  currentWidgetResult = null;
}

async function blockTrackersFromWidget(shadow: ShadowRoot): Promise<void> {
  const result = currentWidgetResult;
  if (!result) return;
  try {
    const response = (await chrome.runtime.sendMessage({
      type: 'BLOCK_TRACKERS',
      payload: { site: result.site, trackerDomains: result.trackers.map((t) => t.domain) },
    })) as { success?: boolean } | undefined;
    if (response?.success) {
      updateWidget(shadow, { ...result, blocked: true });
    }
  } catch {
    /* ignore */
  }
}

function updateWidget(shadow: ShadowRoot, result: AnalysisResult): void {
  const tier = getRiskTier(result.privacyScore);
  const color = widgetRiskColor(tier);
  const q = (sel: string): HTMLElement => shadow.querySelector(sel) as HTMLElement;

  q('.cg-site').textContent = result.site;
  q('.cg-score').textContent = String(result.privacyScore);
  q('.cg-badge').textContent = widgetRiskLabel(tier);
  q('.cg-badge').style.backgroundColor = color;
  q('.cg-bar-fill').style.width = `${result.privacyScore}%`;
  q('.cg-bar-fill').style.backgroundColor = color;
  q('.cg-clauses').textContent = String(result.flaggedClauses.length);
  q('.cg-trackers').textContent = String(result.trackers.length);
  q('.cg-cookies').textContent = `${result.cookieBeforeCount} -> ${result.cookieAfterCount}`;

  const blockBtn = q('.cg-block') as HTMLButtonElement;
  if (result.blocked) {
    blockBtn.textContent = 'Trackers Blocked';
    blockBtn.disabled = true;
  } else if (result.trackers.length === 0) {
    blockBtn.textContent = 'Block Trackers';
    blockBtn.disabled = true;
  } else {
    blockBtn.textContent = 'Block Trackers';
    blockBtn.disabled = false;
  }
}

function showWidget(result: AnalysisResult): void {
  currentWidgetResult = result;

  if (!widgetHost) {
    widgetHost = document.createElement('div');
    widgetHost.id = 'consent-guard-widget-host';
    const shadow = widgetHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>${WIDGET_STYLE}</style>
      <div class="cg-card">
        <div class="cg-header">
          <span class="cg-title">Consent Guard</span>
          <button class="cg-close" type="button" aria-label="Close">&times;</button>
        </div>
        <div class="cg-body">
          <div class="cg-site"></div>
          <div class="cg-score-row">
            <span class="cg-score"></span>
            <span class="cg-score-max">/ 100</span>
            <span class="cg-badge"></span>
          </div>
          <div class="cg-bar"><div class="cg-bar-fill"></div></div>
          <div class="cg-rows">
            <div class="cg-row"><span>Clauses flagged</span><b class="cg-clauses"></b></div>
            <div class="cg-row"><span>Trackers found</span><b class="cg-trackers"></b></div>
            <div class="cg-row"><span>Cookies</span><b class="cg-cookies"></b></div>
          </div>
          <div class="cg-actions">
            <button class="cg-btn cg-btn-primary cg-block" type="button">Block Trackers</button>
            <button class="cg-btn cg-btn-ghost cg-dash" type="button">View Full Dashboard</button>
          </div>
        </div>
      </div>`;
    shadow.querySelector('.cg-close')!.addEventListener('click', hideWidget);
    shadow.querySelector('.cg-block')!.addEventListener('click', () => {
      void blockTrackersFromWidget(shadow);
    });
    shadow.querySelector('.cg-dash')!.addEventListener('click', () => {
      try {
        chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD' });
      } catch {
        /* extension context invalidated */
      }
    });
    (document.documentElement ?? document.body).appendChild(widgetHost);
  }

  updateWidget(widgetHost.shadowRoot!, result);

  if (widgetTimer !== undefined) window.clearTimeout(widgetTimer);
  widgetTimer = window.setTimeout(hideWidget, WIDGET_AUTO_HIDE_MS);
}

// ─── Main logic ──────────────────────────────────────────────────────────────────

const site = window.location.hostname;
const sentMessages = new Set<string>();
let consentWatcherActive = false;

function sendOnce(key: string, message: object): void {
  if (sentMessages.has(key)) return;
  sentMessages.add(key);
  try {
    chrome.runtime.sendMessage(message);
  } catch {
    /* extension context may have been invalidated */
  }
}

function attachConsentListener(): void {
  if (consentWatcherActive) return;

  const banner = findCookieBanner();
  const acceptBtn = findAcceptButton(banner ?? document);

  if (acceptBtn) {
    consentWatcherActive = true;
    acceptBtn.addEventListener(
      'click',
      () => {
        sendOnce(`consent-${site}`, {
          type: 'CONSENT_ACCEPTED',
          payload: { site },
        });
      },
      { once: true },
    );
  }
}

async function run(): Promise<void> {
  // Policy page: extract + analyse
  if (isPolicyPage()) {
    const text = extractPolicyText();
    sendOnce(`policy-${site}`, {
      type: 'PAGE_ANALYSIS_REQUEST',
      payload: { site, pageType: 'policy', text },
    });
  }

  // Cookie banner: notify background to snapshot cookies + watch for Accept
  const banner = findCookieBanner();
  if (banner) {
    sendOnce(`banner-${site}`, {
      type: 'PAGE_ANALYSIS_REQUEST',
      payload: { site, pageType: 'cookie-banner', text: '' },
    });
    attachConsentListener();
  }

  // Signup checkbox with linked policy
  const policyUrl = findCheckboxPolicyLink();
  if (policyUrl) {
    sendOnce(`checkbox-${site}-${policyUrl}`, {
      type: 'CHECKBOX_POLICY_FOUND',
      payload: { site, policyUrl },
    });
  }
}

// Watch for dynamically injected banners
const mutationObserver = new MutationObserver(() => {
  if (!consentWatcherActive && findCookieBanner()) {
    sendOnce(`banner-${site}`, {
      type: 'PAGE_ANALYSIS_REQUEST',
      payload: { site, pageType: 'cookie-banner', text: '' },
    });
    attachConsentListener();
  }
});
mutationObserver.observe(document.documentElement, { childList: true, subtree: true });
setTimeout(() => mutationObserver.disconnect(), 15_000);

// SPA URL change detection
let lastHref = window.location.href;
const spaObserver = new MutationObserver(() => {
  if (window.location.href !== lastHref) {
    lastHref = window.location.href;
    consentWatcherActive = false;
    setTimeout(run, 1200);
  }
});
spaObserver.observe(document.body, { childList: true, subtree: true });

// Initial run
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void run());
} else {
  void run();
}

// Receive analysis results pushed from the background worker and show the widget
chrome.runtime.onMessage.addListener(
  (message: { type?: string; result?: AnalysisResult }) => {
    if (message?.type === 'ANALYSIS_RESULT' && message.result) {
      showWidget(message.result);
    }
    return false;
  },
);
