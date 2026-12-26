'use client';

import { contributionNotice } from '@/utils/contribution-availability';
import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useComparison } from '@/hooks/use-comparison';
import { useLeaderboard } from '@/hooks/use-leaderboard';
import { createLeaderboardEntry } from '@/services/analytics-service';
import { ProfileCard } from '@/components/comparison/profile-card';
import { StatsComparison } from '@/components/comparison/stats-comparison';
import { RepositoryHighlights } from '@/components/comparison/repository-highlights';
import { getInsightWinnerBadge } from '@/utils/repository-highlights';
import { LanguageChart } from '@/components/comparison/language-chart';
import { ContributionHeatmap } from '@/components/comparison/contribution-heatmap';
import { RadarChart } from '@/components/comparison/radar-chart';
import { ComparisonHeader } from '@/components/comparison/comparison-header';
import { ComparisonSkeleton } from '@/components/shared/loading-skeleton';
import { ErrorState } from '@/components/shared/error-state';
import { Download, Share2, Plus, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import {
  comparisonExportFilename,
  formatComparisonJSON,
  formatComparisonMarkdown,
} from '@/utils/comparison-export';
import { downloadTextFile } from '@/utils/leaderboard-export';
import { calculatePdfPageLayout, safeFilenamePart } from '@/utils/pdf-pagination';

function CompareContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const user1 = searchParams.get('user1');
  const user2 = searchParams.get('user2');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const { result, loading, error, compare } = useComparison();
  const { add } = useLeaderboard();
  const reportRef = useRef<HTMLDivElement>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (user1 && user2) {
      compare(user1, user2);
    }
  }, [user1, user2, compare]);

  useEffect(() => {
    if (statusMessage !== '') {
      const timer = setTimeout(() => {
        setStatusMessage('');
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [statusMessage]);

  const handleAddToLeaderboard = () => {
    if (!result) return;
    const entryA = createLeaderboardEntry(result.userA);
    const entryB = createLeaderboardEntry(result.userB);
    add(entryA);
    add(entryB);
    setStatusMessage('Users added to leaderboard!');
  };

  const handleExportPDF = async () => {
    if (!reportRef.current || !result || exportingPdf) return;
    setExportingPdf(true);
    try {
      const computedBg =
        typeof window !== 'undefined'
          ? window.getComputedStyle(reportRef.current).backgroundColor ||
            window.getComputedStyle(document.body).backgroundColor
          : '#09090b';
      const backgroundColor =
        computedBg && computedBg !== 'rgba(0, 0, 0, 0)' && computedBg !== 'transparent'
          ? computedBg
          : '#09090b';

      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor,
      });

      const layout = calculatePdfPageLayout(canvas.width, canvas.height);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      const sliceCtx = sliceCanvas.getContext('2d');

      const rgbMatch = backgroundColor.match(/\d+/g);
      const [bgR, bgG, bgB] =
        rgbMatch && rgbMatch.length >= 3
          ? [Number(rgbMatch[0]), Number(rgbMatch[1]), Number(rgbMatch[2])]
          : [9, 9, 11];
      const isDark = (bgR * 299 + bgG * 587 + bgB * 114) / 1000 < 128;

      for (let i = 0; i < layout.pages.length; i++) {
        const slice = layout.pages[i];
        if (i > 0) pdf.addPage();

        pdf.setFillColor(bgR, bgG, bgB);
        pdf.rect(0, 0, layout.pageWidthMm, layout.pageHeightMm, 'F');

        sliceCanvas.height = slice.sourceHeight;
        if (sliceCtx) {
          sliceCtx.fillStyle = backgroundColor;
          sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
          sliceCtx.drawImage(
            canvas,
            0,
            slice.sourceY,
            canvas.width,
            slice.sourceHeight,
            0,
            0,
            canvas.width,
            slice.sourceHeight
          );
        }

        const pageImgData = sliceCanvas.toDataURL('image/png');
        pdf.addImage(
          pageImgData,
          'PNG',
          slice.renderXMm,
          slice.renderYMm,
          slice.renderWidthMm,
          slice.renderHeightMm
        );

        pdf.setFontSize(9);
        pdf.setTextColor(isDark ? 161 : 100, isDark ? 161 : 116, isDark ? 170 : 139);
        pdf.text(
          `Page ${slice.pageNumber} of ${slice.totalPages}`,
          layout.pageWidthMm / 2,
          layout.pageHeightMm - layout.marginMm / 2,
          { align: 'center' }
        );
      }

      const loginA = safeFilenamePart(result.userA.user.login);
      const loginB = safeFilenamePart(result.userB.user.login);
      pdf.save(`gitcompare-${loginA}-vs-${loginB}.pdf`);
    } catch (err) {
      console.error('Failed to export PDF:', err);
      setStatusMessage('Failed to export PDF. Please try again.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportText = (format: 'md' | 'json') => {
    if (!result) return;
    const label = format === 'md' ? 'Markdown' : 'JSON';
    try {
      const content = format === 'md' ? formatComparisonMarkdown(result) : formatComparisonJSON(result);
      const mimeType = format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8';
      const filename = comparisonExportFilename(result.userA.user.login, result.userB.user.login, format);
      downloadTextFile(filename, content, mimeType);
      setStatusMessage(`${label} report downloaded!`);
    } catch (err) {
      console.error(`Failed to export ${label}:`, err);
      setStatusMessage(`Failed to export ${label}. Please try again.`);
    }
  };

  const handleShare = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setStatusMessage('Comparison link copied to clipboard!');
    } catch {
      setStatusMessage('Could not copy the link. Please copy it from the address bar.');
    }
  };

  if (!user1 || !user2) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <ErrorState
          title="Invalid Usernames"
          message="Please make sure to enter two usernames from the Home page."
          onRetry={() => router.push('/')}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-16">
        <div className="flex items-center gap-2 mb-8">
          <Link href="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
        <ComparisonSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-16">
        <div className="flex items-center gap-2 mb-8">
          <Link href="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
        <ErrorState
          title="Data Loading Failed"
          message={error}
          onRetry={() => compare(user1, user2)}
        />
      </div>
    );
  }

  if (!result) return null;

  return (
    <div className="container mx-auto px-4 py-12">
      {/* Top Bar Navigation & Actions */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
        <Link
          href="/"
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Home
        </Link>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={handleAddToLeaderboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border dark:border-white/10 bg-card/60 px-4 py-2 text-sm font-semibold hover:bg-card transition-colors"
          >
            <Plus className="h-4 w-4" /> Save to Leaderboard
          </button>
          <button
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border dark:border-white/10 bg-card/60 px-4 py-2 text-sm font-semibold hover:bg-card transition-colors"
          >
            <Share2 className="h-4 w-4" /> Share URL
          </button>
          {(['md', 'json'] as const).map(format => (
            <button key={format} type="button" onClick={() => handleExportText(format)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border dark:border-white/10 bg-card/60 px-4 py-2 text-sm font-semibold hover:bg-card transition-colors">
              <Download className="h-4 w-4" /> Export {format === 'md' ? 'Markdown' : 'JSON'}
            </button>
          ))}
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-2 text-sm font-semibold text-white transition-all hover:shadow-lg hover:shadow-indigo-500/25 hover:-translate-y-0.5 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
          >
            <Download className="h-4 w-4" /> {exportingPdf ? 'Exporting PDF...' : 'Download PDF'}
          </button>
        </div>
      </div>

      <div aria-live="polite">
        {statusMessage !== '' && (
          <p className="text-sm text-muted-foreground border border-white/10 rounded-lg px-4 py-2 w-fit bg-muted">
            {statusMessage}
          </p>
        )}
      </div>

      {/* Renders A4 report content target */}
      <div ref={reportRef} className="space-y-8 bg-background p-2 rounded-2xl">
        {[result.userA, result.userB].some(profile => contributionNotice(profile)) && (
          <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-foreground">
            <p className="font-semibold">Contribution statistics unavailable</p>
            {[result.userA, result.userB].map(profile => {
              const notice = contributionNotice(profile);
              return notice ? <p key={profile.user.login}>@{profile.user.login}: {notice}</p> : null;
            })}
            <p>Contribution, pull request, issue and streak fallback zeros are not measured activity. Public repository statistics remain available.</p>
          </div>
        )}
        <ComparisonHeader userA={result.userA} userB={result.userB} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <ProfileCard profile={result.userA} position="left" />
          <ProfileCard profile={result.userB} position="right" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <RepositoryHighlights profile={result.userA} />
          <RepositoryHighlights profile={result.userB} />
        </div>

        {/* Dynamic insights alert block */}
        {result.insights.length > 0 && (
          <div className="rounded-2xl border border-indigo-500/10 bg-indigo-500/5 p-6 space-y-3">
            <h4 className="text-sm font-bold uppercase tracking-wider text-indigo-400">Platform Insights</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {result.insights.map((insight, i) => {
                const badge = getInsightWinnerBadge(insight.winner, result.userA.user.login, result.userB.user.login);
                return (
                <div key={i} className="flex gap-3 text-sm">
                  <span className="text-xl shrink-0">{insight.icon}</span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h5 className="font-semibold text-foreground">{insight.title}</h5>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>{badge.label}</span>
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed mt-0.5">{insight.description}</p>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}

        <StatsComparison result={result} />

        <RadarChart userA={result.userA} userB={result.userB} />

        <LanguageChart userA={result.userA} userB={result.userB} />

        <ContributionHeatmap userA={result.userA} userB={result.userB} />
      </div>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={
      <div className="container mx-auto px-4 py-16">
        <ComparisonSkeleton />
      </div>
    }>
      <CompareContent />
    </Suspense>
  );
}
