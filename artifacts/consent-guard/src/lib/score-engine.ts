import type { FlaggedClause, TrackerInfo } from './types';

/**
 * Calculates a privacy score (0–100) from flagged clauses and tracker data.
 * - -15 per High-risk clause
 * - -8 per Medium-risk clause
 * - -10 per advertising/social tracker category present
 * - -4 per analytics tracker category present
 * Floor at 0.
 */
export function calculatePrivacyScore(
  clauses: FlaggedClause[],
  trackers: TrackerInfo[]
): number {
  let score = 100;

  for (const clause of clauses) {
    if (clause.riskLevel === 'High') score -= 15;
    else if (clause.riskLevel === 'Medium') score -= 8;
  }

  const categories = new Set(trackers.map((t) => t.category));
  for (const cat of categories) {
    if (cat === 'advertising' || cat === 'social') score -= 10;
    else if (cat === 'analytics') score -= 4;
  }

  return Math.max(0, score);
}

export function getRiskTier(score: number): 'High' | 'Medium' | 'Low' {
  if (score < 50) return 'High';
  if (score < 75) return 'Medium';
  return 'Low';
}
