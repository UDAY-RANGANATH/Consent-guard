/// <reference types="chrome"/>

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
