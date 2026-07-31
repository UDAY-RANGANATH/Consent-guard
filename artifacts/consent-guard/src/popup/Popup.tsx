import { Shield, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import type { AnalysisResult } from '../lib/types';
import { getRiskTier } from '../lib/score-engine';
import { Button } from '@/components/ui/button';

interface PopupProps {
  result: AnalysisResult | null;
  loading: boolean;
  error: string | null;
  blocked: boolean;
  onBlockTrackers: () => void;
  onOpenDashboard: () => void;
}

export default function Popup({
  result,
  loading,
  error,
  blocked,
  onBlockTrackers,
  onOpenDashboard,
}: PopupProps) {
  if (loading) {
    return (
      <div className="w-[360px] bg-background" data-testid="popup-loading">
        {/* Header */}
        <div className="bg-primary px-4 py-3 flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary-foreground" />
          <span className="font-bold text-primary-foreground">Consent Guard</span>
        </div>

        {/* Loading skeleton */}
        <div className="p-4 space-y-4">
          <div className="h-24 bg-muted animate-pulse rounded" />
          <div className="h-32 bg-muted animate-pulse rounded" />
          <div className="h-20 bg-muted animate-pulse rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-[360px] bg-background" data-testid="popup-error">
        {/* Header */}
        <div className="bg-primary px-4 py-3 flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary-foreground" />
          <span className="font-bold text-primary-foreground">Consent Guard</span>
        </div>

        {/* Error state */}
        <div className="p-4">
          <div className="bg-accent border border-destructive rounded p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-destructive mb-1">Analysis Failed</p>
              <p className="text-sm text-accent-foreground">{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="w-[360px] bg-background" data-testid="popup-no-data">
        {/* Header */}
        <div className="bg-primary px-4 py-3 flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary-foreground" />
          <span className="font-bold text-primary-foreground">Consent Guard</span>
        </div>

        {/* No data state */}
        <div className="p-4">
          <p className="text-sm text-muted-foreground text-center py-8">
            No analysis available for this site yet.
          </p>
        </div>
      </div>
    );
  }

  const riskTier = getRiskTier(result.privacyScore);
  const cookieDelta = result.cookieAfterCount - result.cookieBeforeCount;

  // Risk color mapping
  const getRiskColor = (tier: 'High' | 'Medium' | 'Low') => {
    if (tier === 'High') return 'hsl(352 76% 21%)'; // Full Bloodstone
    if (tier === 'Medium') return 'hsl(352 55% 55%)'; // Mid Bloodstone tint
    return 'hsl(162 11% 66%)'; // Misty Sage
  };

  const riskColor = getRiskColor(riskTier);
  const scoreBarWidth = `${result.privacyScore}%`;

  return (
    <div className="w-[360px] bg-background max-h-[600px] overflow-y-auto" data-testid="popup-main">
      {/* Header bar */}
      <div className="bg-primary px-4 py-3">
        <div className="flex items-center gap-2 mb-1">
          <Shield className="w-5 h-5 text-primary-foreground" />
          <span className="font-bold text-primary-foreground">Consent Guard</span>
        </div>
        <p className="text-xs text-primary-foreground/70 truncate" data-testid="text-site-name">
          {result.site}
        </p>
      </div>

      {/* Privacy Score section */}
      <div className="bg-background px-4 py-6">
        <p className="text-xs font-semibold tracking-wider text-foreground/50 mb-2">
          PRIVACY SCORE
        </p>
        <div className="flex items-baseline gap-1 mb-3">
          <span className="text-6xl font-bold text-foreground" data-testid="text-privacy-score">
            {result.privacyScore}
          </span>
          <span className="text-2xl text-foreground/60">/ 100</span>
        </div>

        {/* Score bar */}
        <div className="w-full h-2 bg-secondary rounded-full mb-3 overflow-hidden">
          <div
            className="h-full transition-all duration-500"
            style={{
              width: scoreBarWidth,
              backgroundColor: riskColor,
            }}
          />
        </div>

        {/* Risk tier badge */}
        <div
          className="inline-block px-3 py-1 rounded text-xs font-bold tracking-wide"
          style={{
            backgroundColor: riskColor,
            color: 'hsl(44 100% 96%)',
          }}
          data-testid={`badge-risk-${riskTier.toLowerCase()}`}
        >
          {riskTier === 'High' ? 'HIGH RISK' : riskTier === 'Medium' ? 'MEDIUM RISK' : 'SAFE'}
        </div>
      </div>

      {/* Flagged Clauses section */}
      <div className="px-4 pb-4">
        <p className="text-xs font-semibold tracking-wider text-foreground/60 mb-3">
          FLAGGED CLAUSES ({result.flaggedClauses.length})
        </p>

        {result.flaggedClauses.length === 0 ? (
          <p className="text-sm text-secondary py-2" data-testid="text-no-clauses">
            No risky clauses found
          </p>
        ) : (
          <div className="space-y-2">
            {result.flaggedClauses.map((clause, idx) => (
              <div
                key={idx}
                className="bg-card rounded p-3 border-l-[3px]"
                style={{
                  borderLeftColor: getRiskColor(clause.riskLevel),
                }}
                data-testid={`card-clause-${idx}`}
              >
                <p className="font-semibold text-card-foreground text-sm mb-1">
                  {clause.category}
                </p>
                <p className="text-xs text-card-foreground/70 leading-relaxed">
                  {clause.explanation}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trackers section */}
      <div className="px-4 pb-4">
        <p className="text-xs font-semibold tracking-wider text-foreground/60 mb-3">
          TRACKERS FOUND ({result.trackers.length})
        </p>

        {result.trackers.length === 0 ? (
          <p className="text-sm text-secondary py-2" data-testid="text-no-trackers">
            No trackers detected
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {result.trackers.slice(0, 8).map((tracker, idx) => (
              <span
                key={idx}
                className="inline-block px-2 py-1 bg-secondary text-foreground text-xs rounded"
                data-testid={`chip-tracker-${idx}`}
              >
                {tracker.name}
              </span>
            ))}
            {result.trackers.length > 8 && (
              <span
                className="inline-block px-2 py-1 bg-muted text-muted-foreground text-xs rounded"
                data-testid="chip-tracker-more"
              >
                +{result.trackers.length - 8} more
              </span>
            )}
          </div>
        )}
      </div>

      {/* Cookies section */}
      <div className="px-4 pb-4">
        <p className="text-xs font-semibold tracking-wider text-foreground/60 mb-3">COOKIES</p>

        <div className="flex items-center gap-4 justify-center">
          <div className="text-center">
            <p className="text-xs text-foreground/50 mb-1">BEFORE</p>
            <p className="text-3xl font-bold text-foreground" data-testid="text-cookie-before">
              {result.cookieBeforeCount}
            </p>
          </div>

          <ArrowRight className="w-5 h-5 text-foreground/40" />

          <div className="text-center">
            <p className="text-xs text-foreground/50 mb-1">AFTER</p>
            <p className="text-3xl font-bold text-foreground" data-testid="text-cookie-after">
              {result.cookieAfterCount}
            </p>
          </div>
        </div>

        {cookieDelta > 0 && (
          <div className="mt-2 text-center">
            <span
              className="inline-block px-2 py-1 rounded text-xs font-semibold"
              style={{
                backgroundColor: 'hsl(352 55% 55%)',
                color: 'hsl(44 100% 96%)',
              }}
              data-testid="badge-cookie-delta"
            >
              +{cookieDelta} new
            </span>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="px-4 pb-4 space-y-2">
        {!blocked ? (
          <Button
            onClick={onBlockTrackers}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            data-testid="button-block-trackers"
          >
            Block Trackers
          </Button>
        ) : (
          <Button
            disabled
            className="w-full bg-secondary text-foreground cursor-not-allowed"
            data-testid="button-trackers-blocked"
          >
            <CheckCircle2 className="w-4 h-4 mr-2" />
            Trackers Blocked
          </Button>
        )}

        <Button
          variant="outline"
          onClick={onOpenDashboard}
          className="w-full border-primary text-primary hover:bg-accent"
          data-testid="button-view-dashboard"
        >
          View Full Dashboard
        </Button>
      </div>
    </div>
  );
}
