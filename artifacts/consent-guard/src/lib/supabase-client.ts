/**
 * Supabase client for the React popup and dashboard UIs.
 * The background service worker uses raw fetch() instead of this client.
 */
import { createClient } from '@supabase/supabase-js';
import type { SiteAnalysisRow } from './types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function getAnalysisHistory(): Promise<SiteAnalysisRow[]> {
  const { data, error } = await supabase
    .from('public.site_analysis')
    .select('*')
    .order('privacy_score', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch analysis history: ${error.message}`);
  }

  return (data as SiteAnalysisRow[]) ?? [];
}
