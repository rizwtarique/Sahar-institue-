import { useMemo, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { CircularGallery, useGalleryThemeTextColor } from './CircularGallery';
import { EditorialKicker } from '../ui/Primitives';
import { mapAchieversToGalleryItems } from '../../lib/achieverGallery';
import type { PublicResult } from '../../lib/types';

interface StudentAchieversShowcaseProps {
  results: PublicResult[];
  loading?: boolean;
  error?: string;
  onNavigate: (path: string) => void;
}

export function StudentAchieversShowcase({
  results,
  loading = false,
  error = '',
  onNavigate,
}: StudentAchieversShowcaseProps) {
  const [manualPaused, setManualPaused] = useState(false);
  const textColor = useGalleryThemeTextColor();

  const galleryItems = useMemo(() => mapAchieversToGalleryItems(results), [results]);

  return (
    <section
      aria-labelledby="achievers-showcase-heading"
      className="relative w-full overflow-hidden bg-[var(--surface-raised)] py-14 sm:py-16 lg:py-20"
    >
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <EditorialKicker>Sahar Achievers</EditorialKicker>
            <h2
              id="achievers-showcase-heading"
              className="mt-2.5 font-editorial text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-[var(--text)] leading-[1.12] text-balance"
            >
              Our Stars, Our Pride
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
              Verified student outcomes and personal preparation journeys from our Batla House classrooms.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 shrink-0">
            {galleryItems.length > 0 && (
              <button
                type="button"
                onClick={() => setManualPaused((prev) => !prev)}
                aria-label={manualPaused ? 'Resume student showcase' : 'Pause student showcase'}
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-2 sm:px-0 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                {manualPaused ? (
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
              className="ink-underline inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 text-sm font-semibold text-[var(--accent-text)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>All Results</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="relative w-full mt-3 sm:mt-4">
        {loading && galleryItems.length === 0 ? (
          <div
            className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-6"
            aria-label="Loading student achievers"
          >
            {[1, 2, 3, 4].map((slot) => (
              <div
                key={slot}
                className="aspect-[0.74] rounded-2xl bg-[var(--surface)] p-4 flex flex-col justify-end gap-2"
              >
                <div className="h-4 w-3/4 rounded bg-[var(--surface-raised)] animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-[var(--surface-raised)] animate-pulse" />
              </div>
            ))}
          </div>
        ) : galleryItems.length === 0 ? (
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
            <div className="border-t border-b border-[var(--border)] py-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <h3 className="font-editorial text-xl sm:text-2xl font-medium text-[var(--text)]">
                  {error
                    ? 'Student achiever records are temporarily unavailable'
                    : 'Student Achievers & Results'}
                </h3>
                <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
                  {error
                    ? 'Please refresh shortly or explore our Batla House classroom tracks below.'
                    : 'Explore student portraits, ranks, exam years, and personal preparation stories from SAHAR INSTITUTE classrooms.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('/results')}
                  className="ink-underline inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 text-sm font-semibold text-[var(--accent-text)] cursor-pointer"
                >
                  <span>View Results</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/admissions')}
                  className="btn-press min-h-[44px] px-5 py-2.5 rounded-lg bg-[var(--brand-700)] text-white text-sm font-semibold hover:bg-[var(--brand-600)] whitespace-nowrap cursor-pointer"
                >
                  Book Counselling
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div data-testid="achievers-gallery-stage" className="relative w-full">
            <div className="relative w-full h-[390px] sm:h-[480px] lg:h-[540px]">
              <CircularGallery
                items={galleryItems}
                bend={0}
                textColor={textColor}
                borderRadius={0.05}
                scrollEase={0.05}
                itemSize={1.06}
                itemAspect={0.74}
                gap={0.16}
                fadeEdges={0}
                autoScroll={manualPaused ? 0 : 0.4}
                openActionLabel="Read Full Story"
                onOpenItemAction={(item) => {
                  if (item.id) {
                    onNavigate(`/results?student=${encodeURIComponent(item.id)}`);
                  }
                }}
              />
            </div>
            <p className="mt-1 px-4 text-center text-xs text-[var(--text-muted)]">
              Drag, scroll, or click any achiever card to inspect and open their full story.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
