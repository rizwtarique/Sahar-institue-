import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { FilterTabs, RevealSection, SectionHeading } from '../components/ui/Primitives';
import { OptimizedImage } from '../components/ui/OptimizedImage';
import {
  filterVerifiedAchievers,
  parseSelectedStudentId,
  sortResultsList,
} from '../lib/validation';
import type { PublicResult } from '../lib/types';

interface ResultsPageProps {
  results: PublicResult[];
  loading?: boolean;
  locationSearch?: string;
  onNavigate: (path: string) => void;
}

const PAGE_SIZE = 9;

export function ResultsPage({
  results,
  loading = false,
  locationSearch = '',
  onNavigate,
}: ResultsPageProps) {
  const [filter, setFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const [year, setYear] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [highlightedId, setHighlightedId] = useState<string>('');
  const spotlightRef = useRef<HTMLElement | null>(null);

  const visibleResults = useMemo(
    () => sortResultsList(filterVerifiedAchievers(results)),
    [results],
  );

  const selectedStudentId = useMemo(
    () => parseSelectedStudentId(locationSearch || (typeof window !== 'undefined' ? window.location.search : '')),
    [locationSearch],
  );

  // Locate selected student across all published results regardless of active filters
  const selectedStudent = useMemo(() => {
    if (!selectedStudentId) return null;
    return visibleResults.find((r) => r.id === selectedStudentId) || null;
  }, [visibleResults, selectedStudentId]);

  useEffect(() => {
    if (!selectedStudent) return;
    // Reset filters if needed so the full directory below remains helpful
    setFilter('ALL');
    setYear('ALL');
    setPage(1);
    setHighlightedId(selectedStudent.id);

    const scrollTimer = window.setTimeout(() => {
      spotlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    const clearHighlightTimer = window.setTimeout(() => {
      setHighlightedId('');
    }, 2400);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearHighlightTimer);
    };
  }, [selectedStudent]);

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
            kicker="Verified Results & Achievers"
            title="Student achievements & verification policy"
            description="SAHAR INSTITUTE publishes student ranks, scores, and preparation stories only after supporting evidence and student/guardian permission are confirmed."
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

      {/* EDITORIAL SELECTED STUDENT PROFILE (?student=ID) */}
      {selectedStudent && (
        <section
          ref={spotlightRef}
          aria-labelledby="selected-achiever-heading"
          className="scroll-mt-20 py-10 lg:py-14 bg-[#FAF8FE] border-b border-[#E8E3EF]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5420B8]">
                <Award className="h-4 w-4" aria-hidden="true" />
                <span>Featured Student Success Profile</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5420B8] hover:text-[#6D28D9] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Explore all verified achievers</span>
              </button>
            </div>

            <article
              className={`rounded-2xl bg-white overflow-hidden transition-all duration-500 ${
                highlightedId === selectedStudent.id
                  ? 'border-2 border-[#5420B8] shadow-[0_16px_42px_-12px_rgba(84,32,184,0.28)]'
                  : 'border border-[#E8E3EF] shadow-xs'
              }`}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Left Portrait Column */}
                <div className="lg:col-span-5 bg-[#F5F1FF] border-b lg:border-b-0 lg:border-r border-[#E8E3EF] p-6 sm:p-8 flex flex-col justify-between">
                  <div>
                    <div className="aspect-[4/4.4] rounded-2xl overflow-hidden border border-[#E2D6FF] bg-white shadow-xs">
                      <OptimizedImage
                        src={selectedStudent.photoUrl}
                        detailSrc={selectedStudent.photoDetailUrl}
                        thumbSrc={selectedStudent.photoThumbUrl}
                        blurDataUrl={selectedStudent.photoBlurUrl}
                        alt={selectedStudent.studentDisplayName}
                        variant="detail"
                        loading="eager"
                        sizes="(max-width: 1024px) 100vw, 420px"
                        className="w-full h-full object-cover object-top"
                        fallbackLabel={makeInitials(selectedStudent.studentDisplayName)}
                        fallbackSubtitle={`${selectedStudent.program} ${selectedStudent.examYear}`}
                      />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-2">
                      {selectedStudent.achievementBadge && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#5420B8] text-white px-3 py-1 text-xs font-semibold">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{selectedStudent.achievementBadge}</span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-white border border-[#E2D6FF] px-3 py-1 text-xs font-semibold text-[#171321]">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#5420B8]" aria-hidden="true" />
                        <span>Verified Evidence &amp; Consent</span>
                      </span>
                    </div>
                  </div>

                  <div className="mt-6 pt-5 border-t border-[#E2D6FF] grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-[#6B6675] flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-[#5420B8]" aria-hidden="true" />
                        <span>Program Track</span>
                      </p>
                      <p className="mt-1 font-semibold text-[#171321]">
                        {selectedStudent.course || selectedStudent.streamNote || selectedStudent.program}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#6B6675] flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#5420B8]" aria-hidden="true" />
                        <span>Academic Session</span>
                      </p>
                      <p className="mt-1 font-semibold text-[#171321] tabular-nums">
                        {selectedStudent.academicSession || `${selectedStudent.program} ${selectedStudent.examYear}`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right Editorial Story Column */}
                <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#5420B8]">
                      <span>{selectedStudent.program}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{selectedStudent.examYear}</span>
                      {selectedStudent.streamNote && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#6B6675]">{selectedStudent.streamNote}</span>
                        </>
                      )}
                    </div>

                    <h2
                      id="selected-achiever-heading"
                      className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-[#171321] tracking-tight"
                    >
                      {selectedStudent.studentDisplayName}
                    </h2>

                    {selectedStudent.achievementTitle && (
                      <p className="mt-1.5 font-display text-base sm:text-lg font-semibold text-[#5420B8]">
                        {selectedStudent.achievementTitle}
                      </p>
                    )}

                    {/* Result Highlight Box */}
                    <div className="mt-5 rounded-2xl bg-[#F5F1FF] border border-[#E2D6FF] p-5 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#5420B8]">
                          Verified Result
                        </p>
                        <p className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#171321] tabular-nums">
                          {selectedStudent.rankOrScore}
                        </p>
                      </div>
                      {selectedStudent.percentile && (
                        <div className="text-left sm:text-right">
                          <p className="text-xs text-[#6B6675]">Score / Percentile</p>
                          <p className="mt-0.5 font-display text-lg font-bold text-[#5420B8] tabular-nums">
                            {selectedStudent.percentile}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Success Story Narrative */}
                    {(selectedStudent.successStory || selectedStudent.achievement) ? (
                      <div className="mt-6">
                        <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#171321]">
                          Success Story
                        </h3>
                        <p className="mt-2 text-sm sm:text-[15px] text-[#332E40] leading-relaxed whitespace-pre-line">
                          {selectedStudent.successStory || selectedStudent.achievement}
                        </p>
                      </div>
                    ) : (
                      <div className="mt-6 rounded-xl border border-[#E8E3EF] bg-[#FAF8FE] p-5">
                        <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#171321]">
                          Verified Academic Record
                        </h3>
                        <p className="mt-2 text-sm text-[#332E40] leading-relaxed">
                          This {selectedStudent.program} {selectedStudent.examYear} achievement for{' '}
                          {selectedStudent.studentDisplayName} ({selectedStudent.course || selectedStudent.streamNote || 'Classroom Program'}) has been verified against supporting scorecard proof with student and guardian consent.
                        </p>
                      </div>
                    )}

                    {/* Preparation Journey */}
                    {selectedStudent.preparationJourney && (
                      <div className="mt-6 rounded-xl border border-[#E8E3EF] bg-[#FAF8FE] p-5">
                        <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#5420B8]">
                          Preparation Journey at SAHAR
                        </h3>
                        <p className="mt-2 text-sm text-[#332E40] leading-relaxed whitespace-pre-line">
                          {selectedStudent.preparationJourney}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-8 pt-5 border-t border-[#E8E3EF] flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('/results')}
                      className="px-4 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs sm:text-sm font-semibold text-[#171321] hover:bg-[#FAF8FE] cursor-pointer"
                    >
                      View All Achievers
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/admissions')}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-xs sm:text-sm font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer"
                    >
                      <span>Join {selectedStudent.program} Classroom Track</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>
      )}

      {selectedStudentId && !selectedStudent && !loading && (
        <section className="pt-8 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-xl border border-[#E8E3EF] bg-[#FAF8FE] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-[#6B6675]">
                The requested student profile is currently unpublished or unavailable.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="font-semibold text-[#5420B8] hover:underline cursor-pointer"
              >
                Show all verified results
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {paginated.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {paginated.map((item, idx) => {
                  const isCurrent = selectedStudent?.id === item.id;
                  return (
                    <RevealSection key={item.id} delay={idx * 0.04}>
                      <article
                        className={`h-full rounded-2xl bg-white overflow-hidden flex flex-col transition-colors ${
                          isCurrent
                            ? 'border-2 border-[#5420B8] shadow-sm'
                            : 'border border-[#E8E3EF] hover:border-[#C4B5FD]'
                        }`}
                      >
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
                          {(item.achievementTitle || item.achievement) && (
                            <p className="mt-1 text-sm text-[#6B6675] leading-relaxed line-clamp-3">
                              {item.achievementTitle || item.achievement}
                            </p>
                          )}
                          <p className="mt-2 text-xs text-[#6B6675]">
                            {item.course || item.streamNote}
                            {item.academicSession ? ` · ${item.academicSession}` : ''}
                          </p>
                        </div>

                        <div className="px-6 py-4 border-t border-[#E8E3EF] bg-[#FAF8FE]/60 flex items-center justify-between gap-2 text-xs text-[#171321]">
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="h-4 w-4 text-[#5420B8] shrink-0" aria-hidden="true" />
                            <span>Evidence &amp; consent confirmed</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/results?student=${encodeURIComponent(item.id)}`)}
                            className="font-semibold text-[#5420B8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Read Story →
                          </button>
                        </div>
                      </article>
                    </RevealSection>
                  );
                })}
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
