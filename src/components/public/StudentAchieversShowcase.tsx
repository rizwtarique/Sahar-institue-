import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  ArrowRight,
  Award,
  MoveHorizontal,
  Pause,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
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

  // Build two identical halves, repeating items when few records exist so desktop viewports never show blank gaps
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

  // Clear selection when user clicks outside any card or presses Escape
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

  // Clear stale selection if the selected record was removed/unpublished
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
      // Ignore horizontal drag/swipe gestures on mobile touchscreens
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
      className="relative w-full overflow-hidden bg-gradient-to-b from-[#F5F1FF] via-[#FAF8FE] to-white border-b border-[#E8E3EF] py-5 sm:py-6 min-h-[500px] lg:min-h-[520px] flex flex-col justify-between"
    >
      {/* Header Row */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#5420B8]">
              SAHAR ACHIEVERS
            </p>
            <h2
              id="achievers-showcase-heading"
              className="mt-1 font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-extrabold tracking-tight text-[#171321] leading-tight"
            >
              Our Stars, Our Pride
            </h2>
            <p className="mt-1 text-sm sm:text-[15px] text-[#6B6675]">
              Every achievement has a story. Meet the students who made us proud.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {verifiedAchievers.length > 0 && (
              <div className="inline-flex items-center gap-2 text-xs text-[#6B6675] bg-white/90 border border-[#E8E3EF] rounded-lg px-3 py-1.5">
                {isPaused ? (
                  <Pause className="h-3.5 w-3.5 text-[#5420B8] shrink-0" aria-hidden="true" />
                ) : (
                  <MoveHorizontal className="h-3.5 w-3.5 text-[#5420B8] shrink-0" aria-hidden="true" />
                )}
                <span className="font-medium text-[#171321]">
                  {selectedKey
                    ? 'Paused · Card selected'
                    : manualPaused
                      ? 'Showcase paused'
                      : 'Rolling showcase · Click any card'}
                </span>
                {selectedKey ? (
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    className="ml-1 font-semibold text-[#5420B8] hover:underline cursor-pointer"
                  >
                    Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setManualPaused((prev) => !prev)}
                    aria-label={manualPaused ? 'Resume student showcase' : 'Pause student showcase'}
                    className="ml-1 inline-flex items-center gap-1 font-semibold text-[#5420B8] hover:underline cursor-pointer"
                  >
                    {manualPaused ? (
                      <>
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Resume</span>
                      </>
                    ) : (
                      <span>Pause</span>
                    )}
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate('/results')}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>All Verified Results</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Marquee / States Band */}
      <div className="relative w-full mt-5 sm:mt-6 flex-1 flex items-center">
        {loading && verifiedAchievers.length === 0 ? (
          <div
            className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
            aria-label="Loading student achievers"
          >
            {[1, 2, 3, 4].map((slot) => (
              <div
                key={slot}
                className="rounded-2xl border border-[#E8E3EF] bg-white overflow-hidden h-[368px] flex flex-col"
              >
                <div className="h-48 bg-[#EDE5FF]/60 animate-pulse" />
                <div className="p-4 space-y-2.5 flex-1">
                  <div className="h-4 w-3/4 rounded bg-[#EDE5FF]/70 animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-[#EDE5FF]/50 animate-pulse" />
                  <div className="h-12 w-full rounded-xl bg-[#F5F1FF] animate-pulse mt-3" />
                </div>
              </div>
            ))}
          </div>
        ) : verifiedAchievers.length === 0 ? (
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl border border-[#E8E3EF] bg-white p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-xs">
              <div className="flex items-start gap-4 max-w-2xl">
                <div className="h-12 w-12 rounded-xl bg-[#F5F1FF] border border-[#E2D6FF] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-6 w-6 text-[#5420B8]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5420B8]">
                    Verified-Only Publishing
                  </p>
                  <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#171321]">
                    {error
                      ? 'Student achiever records are temporarily unavailable'
                      : 'Verified Student Achievers are being published for the current session'}
                  </h3>
                  <p className="mt-2 text-sm text-[#6B6675] leading-relaxed">
                    {error
                      ? 'We could not load the latest student achiever showcase right now. Please refresh shortly or explore our Batla House classroom tracks below.'
                      : 'SAHAR INSTITUTE never displays synthetic ranks or fabricated toppers. Real student portraits, verified ranks, and personal preparation stories appear here as soon as scorecard proof and consent are confirmed.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('/results')}
                  className="px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Verification Policy
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/admissions')}
                  className="px-5 py-2.5 rounded-lg border border-[#E8E3EF] bg-[#FAF8FE] text-sm font-semibold text-[#171321] hover:border-[#5420B8]/40 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Book Counselling
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="achievers-marquee-viewport relative w-full overflow-x-auto sm:overflow-hidden py-3">
            {/* Subtle edge gradient fades for desktop editorial presentation */}
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute inset-y-0 left-0 w-14 lg:w-24 z-10 bg-gradient-to-r from-[#F7F3FF] via-[#F7F3FF]/75 to-transparent"
            />
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-14 lg:w-24 z-10 bg-gradient-to-l from-[#F7F3FF] via-[#F7F3FF]/75 to-transparent"
            />

            <div
              className="achievers-marquee-track items-stretch gap-5 px-4 sm:px-6"
              data-paused={isPaused ? 'true' : 'false'}
              style={{ animationDuration: `${durationSeconds}s` }}
            >
              {duplicatedTrack.map(({ item, trackKey, isClone }) => {
                const isSelected = selectedKey === trackKey;
                const badgeText = item.achievementBadge || `${item.program} · ${item.examYear}`;
                const sessionLabel = item.academicSession || `${item.program} ${item.examYear}`;
                const courseLabel = item.course || item.streamNote || 'Classroom Program';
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
                    className={`group relative w-[76vw] max-w-[300px] sm:w-[292px] lg:w-[304px] shrink-0 rounded-2xl bg-white overflow-hidden flex flex-col text-left transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] focus-visible:ring-offset-2 ${
                      isSelected
                        ? 'scale-[1.03] z-20 border-2 border-[#5420B8] shadow-[0_20px_44px_-12px_rgba(84,32,184,0.34)]'
                        : 'border border-[#E8E3EF] shadow-xs hover:border-[#7C3AED]/60 hover:shadow-md'
                    }`}
                  >
                    {/* A. Student Portrait */}
                    <div className="relative h-44 sm:h-48 w-full bg-[#EDE5FF] overflow-hidden border-b border-[#E8E3EF]">
                      <OptimizedImage
                        src={item.photoUrl}
                        thumbSrc={item.photoThumbUrl}
                        detailSrc={item.photoDetailUrl}
                        blurDataUrl={item.photoBlurUrl}
                        alt={`${item.studentDisplayName} — ${item.program} Achiever`}
                        variant="card"
                        loading="eager"
                        sizes="(max-width: 640px) 78vw, 310px"
                        className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                        fallbackLabel={makeInitials(item.studentDisplayName)}
                        fallbackSubtitle={`${item.program} ${item.examYear}`}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#171321]/70 via-[#171321]/25 to-transparent"
                      />

                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-white/95 backdrop-blur-xs px-2.5 py-1 text-[11px] font-semibold text-[#5420B8] border border-[#E2D6FF]/80 shadow-xs">
                          <Award className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate max-w-[165px]">{badgeText}</span>
                        </span>
                        {isSelected && (
                          <button
                            type="button"
                            aria-label={`Close selection for ${item.studentDisplayName}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedKey(null);
                            }}
                            className="h-7 w-7 rounded-md bg-[#171321]/85 text-white inline-flex items-center justify-center hover:bg-[#5420B8] transition-colors cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between gap-2 text-white">
                        <p className="font-display text-base font-bold leading-snug truncate drop-shadow-xs">
                          {item.studentDisplayName}
                        </p>
                        <span className="font-mono text-[11px] font-semibold text-[#EDE5FF] shrink-0 tabular-nums">
                          {item.examYear}
                        </span>
                      </div>
                    </div>

                    {/* B. Editorial Achievement & Result Body */}
                    <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="flex flex-col">
                        <p className="text-[11px] font-semibold text-[#5420B8] truncate">
                          {courseLabel}
                        </p>
                        <p className="mt-0.5 text-xs text-[#6B6675] truncate">{sessionLabel}</p>

                        {/* Prominent Result Highlight */}
                        <div
                          className={`mt-2.5 rounded-xl px-3.5 py-2.5 border transition-colors min-h-[58px] flex flex-col justify-center ${
                            isSelected
                              ? 'bg-[#5420B8] border-[#5420B8] text-white'
                              : 'bg-[#F5F1FF] border-[#E2D6FF] text-[#171321]'
                          }`}
                        >
                          <p
                            className={`font-display text-lg font-extrabold leading-tight tabular-nums ${
                              isSelected ? 'text-white' : 'text-[#5420B8]'
                            }`}
                          >
                            {item.rankOrScore}
                          </p>
                          {item.percentile && (
                            <p
                              className={`mt-0.5 text-xs font-medium tabular-nums ${
                                isSelected ? 'text-[#EDE5FF]' : 'text-[#171321]'
                              }`}
                            >
                              {item.percentile}
                            </p>
                          )}
                        </div>

                        {storyHeadline ? (
                          <p className="mt-2.5 text-xs text-[#6B6675] leading-relaxed line-clamp-2 min-h-[2.4rem]">
                            {storyHeadline}
                          </p>
                        ) : (
                          <p className="mt-2.5 text-xs text-[#6B6675] leading-relaxed min-h-[2.4rem]">
                            Verified {item.program} achievement · Click to read full profile
                          </p>
                        )}
                      </div>

                      {/* C. Interactive Selected Action Bar or Quiet Hint */}
                      {isSelected ? (
                        <div className="pt-2 border-t border-[#E8E3EF] flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigate(`/results?student=${encodeURIComponent(item.id)}`);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5420B8] hover:bg-[#6D28D9] text-white px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span>View Success Story</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedKey(null);
                            }}
                            className="rounded-lg border border-[#E8E3EF] bg-[#FAF8FE] px-2.5 py-2 text-xs font-medium text-[#171321] hover:bg-[#F5F1FF] transition-colors cursor-pointer"
                          >
                            Resume
                          </button>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-[#E8E3EF]/80 flex items-center justify-between text-[11px] text-[#6B6675]">
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="h-3.5 w-3.5 text-[#5420B8]" aria-hidden="true" />
                            <span>Verified Profile</span>
                          </span>
                          <span className="font-semibold text-[#5420B8] group-hover:translate-x-0.5 transition-transform">
                            Read Story →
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
