import type { TrackerInfo } from './types';

type TrackerEntry = { name: string; category: TrackerInfo['category'] };
type TrackerList = Record<string, TrackerEntry>;

let trackerList: TrackerList = {};
let loaded = false;

export async function loadTrackerList(): Promise<void> {
  if (loaded) return;
  try {
    const url = typeof chrome !== 'undefined'
      ? chrome.runtime.getURL('tracker-list.json')
      : '/tracker-list.json';
    const response = await fetch(url);
    trackerList = await response.json() as TrackerList;
    loaded = true;
  } catch (err) {
    console.error('[ConsentGuard] Failed to load tracker list:', err);
  }
}

function normalizeDomain(domain: string): string {
  return domain.replace(/^\./, '').toLowerCase();
}

function findTrackerEntry(domain: string): TrackerEntry | null {
  const norm = normalizeDomain(domain);
  if (trackerList[norm]) return trackerList[norm];

  // Try progressively shorter parent domains
  const parts = norm.split('.');
  for (let i = 1; i < parts.length - 1; i++) {
    const parent = parts.slice(i).join('.');
    if (trackerList[parent]) return trackerList[parent];
  }
  return null;
}

export function matchTrackers(cookieDomains: string[]): TrackerInfo[] {
  const found: TrackerInfo[] = [];
  const seen = new Set<string>();

  for (const domain of cookieDomains) {
    const norm = normalizeDomain(domain);
    if (seen.has(norm)) continue;

    const entry = findTrackerEntry(norm);
    if (entry) {
      seen.add(norm);
      found.push({ ...entry, domain: norm });
    }
  }

  return found;
}
