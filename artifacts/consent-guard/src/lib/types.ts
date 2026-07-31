export type RiskLevel = 'High' | 'Medium' | 'Low';

export interface FlaggedClause {
  category: string;
  riskLevel: RiskLevel;
  explanation: string;
  snippet: string;
}

export interface TrackerInfo {
  name: string;
  domain: string;
  category: 'advertising' | 'analytics' | 'social' | 'other';
}

export interface AnalysisResult {
  site: string;
  privacyScore: number;
  flaggedClauses: FlaggedClause[];
  trackers: TrackerInfo[];
  cookieBeforeCount: number;
  cookieAfterCount: number;
  trackerCount: number;
  blocked?: boolean;
  error?: string;
}

export interface SiteAnalysisRow {
  id: string;
  site: string;
  privacy_score: number;
  tracker_count: number;
  flagged_clauses: FlaggedClause[];
  tracker_names: TrackerInfo[];
  cookie_before_count: number;
  cookie_after_count: number;
  created_at: string;
}
