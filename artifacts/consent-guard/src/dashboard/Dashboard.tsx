import { useState, useEffect } from 'react';
import { Shield } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import type { SiteAnalysisRow } from '../lib/types';
import { getRiskTier } from '../lib/score-engine';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_ANON_KEY as string
);

export default function Dashboard() {
  const [sites, setSites] = useState<SiteAnalysisRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const { data, error: dbError } = await supabase
          .from('public.site_analysis')
          .select('*')
          .order('privacy_score', { ascending: true }); // Riskiest first

        if (dbError) throw dbError;

        setSites(data || []);
        setError(null);
      } catch (err) {
        setError('Could not load history — please check your Supabase configuration.');
        console.error('Dashboard fetch error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Calculate summary stats
  const totalSites = sites.length;
  const totalTrackers = sites.reduce((sum, site) => sum + site.tracker_count, 0);
  const highestRiskSite = sites.length > 0 ? sites[0] : null; // First site (lowest score)

  // Risk color helper
  const getRiskColor = (score: number) => {
    const tier = getRiskTier(score);
    if (tier === 'High') return 'hsl(352 76% 21%)'; // Full Bloodstone
    if (tier === 'Medium') return 'hsl(352 55% 55%)'; // Mid Bloodstone tint
    return 'hsl(162 11% 66%)'; // Misty Sage
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background" data-testid="dashboard-loading">
        {/* Header bar */}
        <div className="bg-primary px-6 py-4">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-primary-foreground" />
            <h1 className="text-xl font-bold text-primary-foreground">
              Consent Guard — Privacy History
            </h1>
          </div>
        </div>

        {/* Loading skeleton */}
        <div className="max-w-6xl mx-auto px-6 py-8">
          <div className="h-32 bg-muted animate-pulse rounded mb-6" />
          <div className="space-y-4">
            <div className="h-24 bg-muted animate-pulse rounded" />
            <div className="h-24 bg-muted animate-pulse rounded" />
            <div className="h-24 bg-muted animate-pulse rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background" data-testid="dashboard-error">
        {/* Header bar */}
        <div className="bg-primary px-6 py-4">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-primary-foreground" />
            <h1 className="text-xl font-bold text-primary-foreground">
              Consent Guard — Privacy History
            </h1>
          </div>
        </div>

        {/* Error state */}
        <div className="max-w-6xl mx-auto px-6 py-8">
          <div className="bg-accent border border-destructive rounded p-6 text-center">
            <p className="text-destructive font-semibold">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (totalSites === 0) {
    return (
      <div className="min-h-screen bg-background" data-testid="dashboard-empty">
        {/* Header bar */}
        <div className="bg-primary px-6 py-4">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-primary-foreground" />
            <h1 className="text-xl font-bold text-primary-foreground">
              Consent Guard — Privacy History
            </h1>
          </div>
        </div>

        {/* Empty state */}
        <div className="max-w-4xl mx-auto px-6 py-16 text-center">
          <Shield className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
          <p className="text-lg text-foreground mb-2 font-semibold">No sites analyzed yet</p>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Install the Consent Guard extension and browse the web to see your privacy history
            here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background" data-testid="dashboard-main">
      {/* Header bar */}
      <div className="bg-primary px-6 py-4">
        <div className="flex items-center gap-3">
          <Shield className="w-6 h-6 text-primary-foreground" />
          <h1 className="text-xl font-bold text-primary-foreground">
            Consent Guard — Privacy History
          </h1>
        </div>
      </div>

      {/* Summary banner */}
      <div className="bg-secondary/20 border-b border-border">
        <div className="max-w-6xl mx-auto px-6 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Total sites */}
            <div className="bg-card rounded-lg p-6 border border-card-border">
              <p className="text-xs font-semibold tracking-wider text-card-foreground/50 mb-2">
                TOTAL SITES ANALYZED
              </p>
              <p className="text-4xl font-bold text-card-foreground" data-testid="stat-total-sites">
                {totalSites}
              </p>
            </div>

            {/* Total trackers */}
            <div className="bg-card rounded-lg p-6 border border-card-border">
              <p className="text-xs font-semibold tracking-wider text-card-foreground/50 mb-2">
                TOTAL TRACKERS FOUND
              </p>
              <p className="text-4xl font-bold text-card-foreground" data-testid="stat-total-trackers">
                {totalTrackers}
              </p>
            </div>

            {/* Highest risk site */}
            <div className="bg-card rounded-lg p-6 border border-card-border">
              <p className="text-xs font-semibold tracking-wider text-card-foreground/50 mb-2">
                HIGHEST RISK SITE
              </p>
              {highestRiskSite && (
                <div>
                  <p className="text-lg font-bold text-card-foreground truncate mb-1" data-testid="stat-highest-risk-site">
                    {highestRiskSite.site}
                  </p>
                  <p className="text-sm text-card-foreground/60">
                    Score: {highestRiskSite.privacy_score}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Site list */}
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="space-y-4">
          {sites.map((site) => {
            const tier = getRiskTier(site.privacy_score);
            const stripColor = getRiskColor(site.privacy_score);

            return (
              <div
                key={site.id}
                className="bg-card rounded-lg overflow-hidden border border-card-border shadow-sm"
                data-testid={`card-site-${site.id}`}
              >
                {/* Header strip */}
                <div
                  className="px-6 py-3"
                  style={{ backgroundColor: stripColor }}
                >
                  <p className="font-bold text-primary-foreground truncate" data-testid={`text-site-name-${site.id}`}>
                    {site.site}
                  </p>
                </div>

                {/* Detail section */}
                <div className="px-6 py-4 bg-background">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mb-3">
                    <div>
                      <span className="text-sm font-semibold text-foreground">
                        Score: {site.privacy_score}/100
                      </span>
                      <span
                        className="ml-2 inline-block px-2 py-0.5 rounded text-xs font-bold"
                        style={{
                          backgroundColor: stripColor,
                          color: 'hsl(44 100% 96%)',
                        }}
                      >
                        {tier === 'High' ? 'HIGH RISK' : tier === 'Medium' ? 'MEDIUM RISK' : 'SAFE'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground/70">
                    <span data-testid={`text-trackers-${site.id}`}>
                      Trackers: {site.tracker_count}
                    </span>
                    <span className="text-foreground/40">|</span>
                    <span data-testid={`text-clauses-${site.id}`}>
                      Clauses flagged: {site.flagged_clauses.length}
                    </span>
                  </div>

                  <p className="text-xs text-muted-foreground mt-3" data-testid={`text-date-${site.id}`}>
                    {new Date(site.created_at).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
