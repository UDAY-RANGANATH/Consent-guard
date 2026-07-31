/// <reference types="chrome"/>
import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { AnalysisResult } from '../lib/types';
import Popup from './Popup';
import '../index.css';

function PopupApp() {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    void fetchAnalysis();
  }, []);

  async function fetchAnalysis() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const url = tab?.url;
      if (!url || url.startsWith('chrome://') || url.startsWith('chrome-extension://')) {
        setError('Open a regular website to see its privacy analysis.');
        setLoading(false);
        return;
      }

      const site = new URL(url).hostname;
      const response = await chrome.runtime.sendMessage({
        type: 'GET_LATEST_ANALYSIS',
        payload: { site },
      }) as { result?: AnalysisResult; status?: string } | null;

      if (response?.result) {
        setResult(response.result);
        setBlocked(response.result.blocked ?? false);
      } else if (response?.status === 'pending') {
        setError('Analysis in progress — try again in a few seconds.');
      } else {
        setError(
          'No analysis for this site yet. Visit a page with a privacy policy, cookie banner, or sign-up form.',
        );
      }
    } catch (err) {
      setError('Could not load analysis. Make sure you are on a real website.');
      console.error('[ConsentGuard] Popup fetch error:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleBlockTrackers() {
    if (!result) return;
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'BLOCK_TRACKERS',
        payload: {
          site: result.site,
          trackerDomains: result.trackers.map((t) => t.domain),
        },
      }) as { success?: boolean };

      if (response?.success) {
        setBlocked(true);
        setResult((prev) => (prev ? { ...prev, blocked: true } : null));
      }
    } catch (err) {
      console.error('[ConsentGuard] Block trackers error:', err);
    }
  }

  function handleOpenDashboard() {
    void chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
    window.close();
  }

  return (
    <Popup
      result={result}
      loading={loading}
      error={error}
      blocked={blocked}
      onBlockTrackers={handleBlockTrackers}
      onOpenDashboard={handleOpenDashboard}
    />
  );
}

createRoot(document.getElementById('root')!).render(<PopupApp />);
