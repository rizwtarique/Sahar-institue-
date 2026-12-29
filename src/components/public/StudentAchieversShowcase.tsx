import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowRight, Pause, Play, X } from 'lucide-react';
import { OptimizedImage } from '../ui/OptimizedImage';
import {
  computeMarqueeDurationSeconds,
  computeMarqueeRepeatCount,
  filterVerifiedAchievers,
  sortResultsList,
} from '../../lib/validation';
import type { PublicResult } from '../../lib/types';

interface StudentAchieversShowcaseProps {
  results: PublicResult[];
  loading?: boolean;
  error?: string;
  onNavigate: (path: string) => void;
}

function makeInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'SI'
  );
}

export function StudentAchieversShowcase({
  results,
  loading = false,
  error = '',
  onNavigate,
}: StudentAchieversShowcaseProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [manualPaused, setManualPaused] = useState(false);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const showcaseRef = useRef<HTMLElement | null>(null);

  const verifiedAchievers = useMemo(
    () => sortResultsList(filterVerifiedAchievers(results)),
    [results],
  );

  const { halfTrack, durationSeconds } = useMemo(() => {
    if (verifiedAchievers.length === 0) {
      return { halfTrack: [] as Array<{ key: string; item: PublicResult }>, durationSeconds: 40 };
    }
    const repeat = computeMarqueeRepeatCount(verifiedAchievers.length, 6);
    const half: Array<{ key: string; item: PublicResult }> = [];
    for (let rep = 0; rep < repeat; rep += 1) {
      for (const item of verifiedAchievers) {
        half.push({ key: `${rep}-${item.id}`, item });
      }
    }
    return {
      halfTrack: half,
      durationSeconds: computeMarqueeDurationSeconds(half.length),
    };
  }, [verifiedAchievers]);

  const isPaused = Boolean(selectedKey) || manualPaused;

  useEffect(() => {
    if (!selectedKey) return;

    const handlePointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-achiever-card="true"]')) {
        return;
      }
      setSelectedKey(null);
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedKey(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedKey]);

  useEffect(() => {
    if (!selectedKey) return;
    const stillExists = verifiedAchievers.some((item) => selectedKey.endsWith(`-${item.id}`));
    if (!stillExists) {
      setSelectedKey(null);
    }
  }, [verifiedAchievers, selectedKey]);

  const handleCardPointerDown = (event: PointerEvent<HTMLElement>) => {
    pointerDownRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleCardSelect = (cardKey: string, event?: { clientX?: number; clientY?: number }) => {
    if (pointerDownRef.current && event?.clientX !== undefined && event?.clientY !== undefined) {
      const dx = Math.abs(event.clientX - pointerDownRef.current.x);
      const dy = Math.abs(event.clientY - pointerDownRef.current.y);
      pointerDownRef.current = null;
      if (dx > 10 || dy > 10) return;
    }
    setSelectedKey((prev) => (prev === cardKey ? null : cardKey));
  };

  const handleCardKeyDown = (cardKey: string, itemId: string, event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (selectedKey === cardKey) {
        onNavigate(`/results?student=${encodeURIComponent(itemId)}`);
      } else {
        setSelectedKey(cardKey);
      }
    } else if (event.key === 'Escape' && selectedKey === cardKey) {
      event.preventDefault();
      setSelectedKey(null);
    }
  };

  const duplicatedTrack = useMemo(() => {
    if (halfTrack.length === 0) return [];
    return [
      ...halfTrack.map((entry) => ({ ...entry, trackKey: `a-${entry.key}`, isClone: false })),
      ...halfTrack.map((entry) => ({ ...entry, trackKey: `b-${entry.key}`, isClone: true })),
    ];
  }, [halfTrack]);

  return (
    <section
      ref={showcaseRef}
      aria-labelledby="achievers-showcase-heading"
      className="relative w-full overflow-hidden bg-[var(--surface-raised)] py-16 sm:py-20 lg:py-24"
    >
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">
              Sahar Achievers
            </p>
            <h2
              id="achievers-showcase-heading"
              className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text)] leading-tight"
            >
              Our Stars, Our Pride
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
              Verified student outcomes and personal preparation journeys from our Batla House classrooms.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 shrink-0">
            {verifiedAchievers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (selectedKey) {
                    setSelectedKey(null);
                  } else {
                    setManualPaused((prev) => !prev);
                  }
                }}
                aria-label={isPaused ? 'Resume student showcase' : 'Pause student showcase'}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                {isPaused ? (
                  <>
                    <Play className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                    <span>Resume motion</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                    <span>Pause motion</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('/results')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>All Verified Results</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="relative w-full mt-10">
        {loading && verifiedAchievers.length === 0 ? (
          <div
            className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-6"
            aria-label="Loading student achievers"
          >
            {[1, 2].map((slot) => (
              <div
                key={slot}
                className="rounded-xl bg-[var(--surface)] p-5 grid grid-cols-12 gap-5 items-stretch"
              >
                <div className="col-span-5 h-44 sm:h-48 rounded-lg bg-[var(--surface-raised)] animate-pulse" />
                <div className="col-span-7 flex flex-col justify-between gap-3 py-1">
                  <div className="space-y-2">
                    <div className="h-4 w-20 rounded bg-[var(--surface-raised)] animate-pulse" />
                    <div className="h-6 w-3/4 rounded bg-[var(--surface-raised)] animate-pulse" />
                    <div className="h-4 w-1/2 rounded bg-[var(--surface-raised)] animate-pulse" />
                  </div>
                  <div className="h-12 w-full rounded bg-[var(--surface-raised)] animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : verifiedAchievers.length === 0 ? (
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
            <div className="border-t border-b border-[var(--border)] py-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <h3 className="font-editorial text-xl sm:text-2xl font-medium text-[var(--text)]">
                  {error
                    ? 'Student achiever records are temporarily unavailable'
                    : 'Verified Student Achievers are published here once scorecards are confirmed'}
                </h3>
                <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
                  {error
                    ? 'Please refresh shortly or explore our Batla House classroom tracks below.'
                    : 'SAHAR INSTITUTE never publishes fabricated scores or stock portraits. Real student photographs, verified ranks, and personal stories appear here only after scorecard proof and consent are verified.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('/results')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] hover:underline underline-offset-4 cursor-pointer"
                >
                  <span>Verification Policy</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/admissions')}
                  className="px-5 py-2.5 rounded-lg bg-[var(--brand-700)] text-white text-sm font-semibold hover:bg-[var(--brand-600)] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Book Counselling
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="achievers-marquee-viewport relative w-full overflow-x-auto sm:overflow-hidden py-2">
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute inset-y-0 left-0 w-16 lg:w-28 z-10 bg-gradient-to-r from-[var(--surface-raised)] via-[var(--surface-raised)]/80 to-transparent"
            />
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-16 lg:w-28 z-10 bg-gradient-to-l from-[var(--surface-raised)] via-[var(--surface-raised)]/80 to-transparent"
            />

            <div
              className="achievers-marquee-track items-stretch gap-6 px-4 sm:px-6"
              data-paused={isPaused ? 'true' : 'false'}
              style={{ animationDuration: `${durationSeconds}s` }}
            >
              {duplicatedTrack.map(({ item, trackKey, isClone }) => {
                const isSelected = selectedKey === trackKey;
                const courseLabel = item.course || item.streamNote || 'Classroom Batch';
                const storyHeadline = item.achievementTitle || item.achievement;

                return (
                  <article
                    key={trackKey}
                    data-achiever-card="true"
                    data-student-id={item.id}
                    aria-hidden={isClone ? undefined : false}
                    tabIndex={0}
                    role="button"
                    aria-pressed={isSelected}
                    aria-label={`${item.studentDisplayName}, ${item.rankOrScore}. ${
                      isSelected ? 'Selected. Press Enter to view success story.' : 'Select to pause and view success story.'
                    }`}
                    onPointerDown={handleCardPointerDown}
                    onClick={(e) => handleCardSelect(trackKey, { clientX: e.clientX, clientY: e.clientY })}
                    onKeyDown={(e) => handleCardKeyDown(trackKey, item.id, e)}
                    className={`group relative w-[320px] sm:w-[480px] lg:w-[510px] shrink-0 rounded-xl bg-[var(--surface)] overflow-hidden grid grid-cols-12 text-left transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] focus-visible:ring-offset-2 ${
                      isSelected
                        ? 'scale-[1.015] z-20 ring-2 ring-[var(--brand-700)] shadow-[0_20px_48px_-16px_rgba(142,31,116,0.28)]'
                        : 'shadow-[0_12px_32px_-16px_rgba(31,26,23,0.12)] hover:shadow-[0_18px_40px_-14px_rgba(142,31,116,0.18)]'
                    }`}
                  >
                    {/* Left Student Portrait Rectangle */}
                    <div className="col-span-5 relative min-h-[195px] sm:min-h-[220px] bg-[var(--surface-raised)] overflow-hidden">
                      <OptimizedImage
                        src={item.photoUrl}
                        thumbSrc={item.photoThumbUrl}
                        detailSrc={item.photoDetailUrl}
                        blurDataUrl={item.photoBlurUrl}
                        alt={`${item.studentDisplayName} — ${item.program} Achiever`}
                        variant="card"
                        loading="eager"
                        sizes="(max-width: 640px) 150px, 220px"
                        className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                        fallbackLabel={makeInitials(item.studentDisplayName)}
                        fallbackSubtitle={`${item.program} ${item.examYear}`}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#1F1A17]/88 via-[#1F1A17]/30 to-transparent"
                      />
                      <div className="absolute bottom-3 left-3 right-3">
                        <span className="block truncate text-xs sm:text-sm font-bold text-white tabular-nums">
                          {item.rankOrScore}
                        </span>
                      </div>
                    </div>

                    {/* Right Clean Editorial Summary */}
                    <div className="col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent-text)] truncate">
                            {item.program} {item.examYear} · {courseLabel}
                          </p>
                          {isSelected && (
                            <button
                              type="button"
                              aria-label={`Close selection for ${item.studentDisplayName}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedKey(null);
                              }}
                              className="h-6 w-6 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        <h3 className="mt-1.5 font-editorial text-lg sm:text-xl font-semibold text-[var(--text)] leading-snug truncate">
                          {item.studentDisplayName}
                        </h3>
                        {item.percentile && (
                          <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)] tabular-nums truncate">
                            {item.percentile}
                          </p>
                        )}
                      </div>

                      <p className="text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-3">
                        {storyHeadline
                          ? `“${storyHeadline}”`
                          : `Verified ${item.program} outcome from SAHAR Institute Batla House.`}
                      </p>

                      {isSelected ? (
                        <div className="pt-2 border-t border-[var(--border)] flex items-center gap-3">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigate(`/results?student=${encodeURIComponent(item.id)}`);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-700)] hover:bg-[var(--brand-600)] text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>View Story</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedKey(null);
                            }}
                            className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                          >
                            Resume
                          </button>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs">
                          <span className="text-[var(--text-muted)] truncate">Verified outcome</span>
                          <span className="font-semibold text-[var(--accent-text)] shrink-0 group-hover:translate-x-0.5 transition-transform">
                            Read story →
                          </span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
