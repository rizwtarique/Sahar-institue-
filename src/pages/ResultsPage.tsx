import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { FilterTabs, RevealSection, SectionHeading } from '../components/ui/Primitives';
import { OptimizedImage } from '../components/ui/OptimizedImage';
import { sortResultsList } from '../lib/validation';
import type { PublicResult } from '../lib/types';

interface ResultsPageProps {
  results: PublicResult[];
  onNavigate: (path: string) => void;
}

const PAGE_SIZE = 9;

export function ResultsPage({ results, onNavigate }: ResultsPageProps) {
  const [filter, setFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const [year, setYear] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const visibleResults = useMemo(
    () =>
      sortResultsList(
        results.filter((r) => r.isPublished && r.permissionConfirmed && !r.isArchived),
      ),
    [results],
  );

  const availableYears = useMemo(
    () => Array.from(new Set(visibleResults.map((r) => r.examYear))).sort((a, b) => b - a),
    [visibleResults],
  );

  const filtered = useMemo(
    () =>
      visibleResults.filter((r) => {
        if (filter !== 'ALL' && r.program !== filter) return false;
        if (year !== 'ALL' && String(r.examYear) !== year) return false;
        return true;
      }),
    [visibleResults, filter, year],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const makeInitials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'SI';

  return (
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Verified Results"
            title="Student achievements & verification policy"
            description="SAHAR INSTITUTE publishes student ranks and scores only after supporting evidence and student/guardian permission are confirmed."
            action={
              visibleResults.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <FilterTabs
                    ariaLabel="Filter results by exam"
                    value={filter}
                    onChange={(next) => {
                      setFilter(next);
                      setPage(1);
                    }}
                    options={[
                      { value: 'ALL', label: 'All' },
                      { value: 'JEE', label: 'JEE' },
                      { value: 'NEET', label: 'NEET' },
                    ]}
                  />
                  {availableYears.length > 1 && (
                    <select
                      aria-label="Filter results by examination year"
                      value={year}
                      onChange={(e) => {
                        setYear(e.target.value);
                        setPage(1);
                      }}
                      className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm font-medium text-[#171321]"
                    >
                      <option value="ALL">All Years</option>
                      {availableYears.map((yr) => (
                        <option key={yr} value={String(yr)}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : undefined
            }
          />
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {paginated.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {paginated.map((item, idx) => (
                  <RevealSection key={item.id} delay={idx * 0.04}>
                    <article className="h-full rounded-2xl border border-[#E8E3EF] bg-white overflow-hidden flex flex-col">
                      <div className="p-6 flex items-start gap-4">
                        <div className="h-16 w-16 rounded-xl overflow-hidden border border-[#E8E3EF] bg-[#F7F3FF] shrink-0">
                          <OptimizedImage
                            src={item.photoUrl}
                            thumbSrc={item.photoThumbUrl}
                            blurDataUrl={item.photoBlurUrl}
                            alt={item.studentDisplayName}
                            variant="thumb"
                            loading={idx < 6 ? 'eager' : 'lazy'}
                            fallbackLabel={makeInitials(item.studentDisplayName)}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-xs text-[#6B6675]">
                            <span className="font-semibold text-[#5420B8]">{item.program}</span>
                            <span className="font-mono tabular-nums">{item.examYear}</span>
                          </div>
                          <p className="mt-1.5 font-display text-xl font-bold text-[#171321] tabular-nums">
                            {item.rankOrScore}
                          </p>
                          {item.percentile && (
                            <p className="text-xs font-semibold text-[#5420B8] mt-0.5 tabular-nums">
                              {item.percentile}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-6 pb-5 flex-1">
                        <h2 className="font-display text-lg font-bold text-[#171321]">
                          {item.studentDisplayName}
                        </h2>
                        {item.achievement && (
                          <p className="mt-1 text-sm text-[#6B6675] leading-relaxed">{item.achievement}</p>
                        )}
                        <p className="mt-2 text-xs text-[#6B6675]">{item.streamNote}</p>
                      </div>

                      <div className="px-6 py-4 border-t border-[#E8E3EF] bg-[#FAF8FE]/60 flex items-center gap-2 text-xs text-[#171321]">
                        <ShieldCheck className="h-4 w-4 text-[#5420B8] shrink-0" aria-hidden="true" />
                        <span>Evidence &amp; consent confirmed</span>
                      </div>
                    </article>
                  </RevealSection>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-[#E8E3EF] bg-white text-sm font-medium text-[#171321] hover:bg-[#F7F3FF] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Previous</span>
                  </button>
                  <span className="text-sm text-[#6B6675] tabular-nums">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-[#E8E3EF] bg-white text-sm font-medium text-[#171321] hover:bg-[#F7F3FF] disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-[#E8E3EF] bg-[#FAF8FE] p-8 sm:p-10 max-w-3xl">
              <div className="flex items-start gap-4">
                <ShieldCheck className="h-6 w-6 text-[#5420B8] shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#171321]">
                    Verified results are published after confirmation
                  </h2>
                  <p className="mt-3 text-sm sm:text-base text-[#6B6675] leading-relaxed">
                    No student results are currently listed publicly. Every rank, percentile, or
                    score card published on this page must pass two checks: verified supporting
                    evidence and written student/guardian permission.
                  </p>
                  <p className="mt-3 text-sm text-[#6B6675]">
                    Parents and students are welcome to visit our Batla House campus to discuss
                    teaching methodology, periodic testing, and academic tracking in person.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-12 rounded-2xl bg-[#171321] text-white p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <h3 className="font-display text-xl font-bold">Ready to begin your preparation?</h3>
              <p className="mt-1 text-sm text-[#D6D0E3]">
                Book a campus counselling session at Batla House, Okhla to discuss the right track.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/admissions')}
              className="px-6 py-3 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enquire Now
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
