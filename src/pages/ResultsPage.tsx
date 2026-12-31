import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import {
  FilterTabs,
  MagneticWrapper,
  MarkerHighlight,
  RevealSection,
  SectionHeading,
} from '../components/ui/Primitives';
import { DawnBackground } from '../components/ui/DawnUI';
import { OptimizedImage } from '../components/ui/OptimizedImage';
import { CircularGallery, useGalleryThemeTextColor } from '../components/public/CircularGallery';
import { mapAchieversToGalleryItems } from '../lib/achieverGallery';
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

  const selectedStudent = useMemo(() => {
    if (!selectedStudentId) return null;
    return visibleResults.find((r) => r.id === selectedStudentId) || null;
  }, [visibleResults, selectedStudentId]);

  useEffect(() => {
    if (!selectedStudent) return;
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

  const galleryThemeColor = useGalleryThemeTextColor();
  const galleryItems = useMemo(() => mapAchieversToGalleryItems(filtered), [filtered]);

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
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Results & Student Achievers"
            title={
              <>
                Student achievements &amp;{' '}
                <MarkerHighlight>success stories</MarkerHighlight>
              </>
            }
            description="Explore JEE and NEET student ranks, scores, and detailed preparation stories from SAHAR INSTITUTE classrooms."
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
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text)]"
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
      </DawnBackground>

      {/* EDITORIAL SELECTED STUDENT PROFILE (?student=ID) */}
      {selectedStudent && (
        <section
          ref={spotlightRef}
          aria-labelledby="selected-achiever-heading"
          className="scroll-mt-20 py-10 lg:py-14 bg-[var(--surface-raised)] border-b border-[var(--border)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-text)]">
                <Award className="h-4 w-4" aria-hidden="true" />
                <span>Featured Student Success Profile</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Explore all achievers</span>
              </button>
            </div>

            <article
              className={`rounded-2xl bg-[var(--surface)] overflow-hidden transition-all duration-500 ${
                highlightedId === selectedStudent.id
                  ? 'border-2 border-[var(--sun-500)] shadow-[0_16px_42px_-12px_rgba(142,31,116,0.28)]'
                  : 'border border-[var(--border)] shadow-xs'
              }`}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-5 bg-[var(--surface-raised)] border-b lg:border-b-0 lg:border-r border-[var(--border)] p-6 sm:p-8 flex flex-col justify-between">
                  <div>
                    <div className="aspect-[4/4.4] rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] shadow-xs">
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
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand-700)] text-white px-3 py-1 text-xs font-bold tabular-nums">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Exam Year: {selectedStudent.examYear}</span>
                      </span>
                      {selectedStudent.achievementBadge && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--sun-500)] text-[var(--ink-950)] px-3 py-1 text-xs font-bold">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{selectedStudent.achievementBadge}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 pt-5 border-t border-[var(--border)] grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-[var(--text-muted)] flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[var(--sun-500)]" aria-hidden="true" />
                        <span>Year of Exam</span>
                      </p>
                      <p className="mt-1 font-semibold text-[var(--text)] tabular-nums">
                        {selectedStudent.program} {selectedStudent.examYear}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)] flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[var(--sun-500)]" aria-hidden="true" />
                        <span>Program Track</span>
                      </p>
                      <p className="mt-1 font-semibold text-[var(--text)]">
                        {selectedStudent.course || selectedStudent.streamNote || selectedStudent.program}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)]">Academic Session</p>
                      <p className="mt-1 font-semibold text-[var(--text)] tabular-nums">
                        {selectedStudent.academicSession || `${selectedStudent.examYear} Classroom Batch`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)]">Batch Stream</p>
                      <p className="mt-1 font-semibold text-[var(--text)]">
                        {selectedStudent.streamNote || 'Classroom Program'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
                      <span>{selectedStudent.program}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Exam Year {selectedStudent.examYear}</span>
                      {selectedStudent.streamNote && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--text-muted)]">{selectedStudent.streamNote}</span>
                        </>
                      )}
                    </div>

                    <h2
                      id="selected-achiever-heading"
                      className="mt-2 font-editorial text-2xl sm:text-3xl font-bold text-[var(--text)] tracking-[-0.02em]"
                    >
                      {selectedStudent.studentDisplayName}
                    </h2>

                    {selectedStudent.achievementTitle && (
                      <p className="mt-1.5 font-display text-base sm:text-lg font-semibold text-[var(--accent-text)]">
                        {selectedStudent.achievementTitle}
                      </p>
                    )}

                    {/* Result Highlight Card */}
                    <div className="mt-5 rounded-2xl bg-[var(--brand-600)] border border-[var(--brand-700)]/40 p-5 flex flex-wrap items-center justify-between gap-4 text-white">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-white/90 tabular-nums">
                          {selectedStudent.program} Result · Exam Year {selectedStudent.examYear}
                        </p>
                        <p className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                          {selectedStudent.rankOrScore}
                        </p>
                      </div>
                      {selectedStudent.percentile && (
                        <div className="text-left sm:text-right">
                          <p className="text-xs text-white/90">Score / Percentile</p>
                          <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                            {selectedStudent.percentile}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Detailed Success Story */}
                    <div className="mt-6 space-y-5">
                      {selectedStudent.successStory ? (
                        <div>
                          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--text)]">
                            Detailed Success Story
                          </h3>
                          <p className="mt-2.5 text-sm sm:text-[15px] text-[var(--text)]/90 leading-relaxed whitespace-pre-line">
                            {selectedStudent.successStory}
                          </p>
                          {selectedStudent.achievement &&
                            selectedStudent.achievement.trim() !== selectedStudent.successStory.trim() && (
                              <div className="mt-4 rounded-xl border-l-4 border-[var(--brand-700)] bg-[var(--surface-raised)] px-4 py-3">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-text)]">
                                  Result Highlight ({selectedStudent.program} {selectedStudent.examYear})
                                </p>
                                <p className="mt-1 text-sm text-[var(--text-muted)] leading-relaxed">
                                  {selectedStudent.achievement}
                                </p>
                              </div>
                            )}
                        </div>
                      ) : selectedStudent.achievement ? (
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-5">
                          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--text)]">
                            Success Story &amp; Result Summary
                          </h3>
                          <p className="mt-2 text-sm sm:text-[15px] text-[var(--text)]/90 leading-relaxed whitespace-pre-line">
                            {selectedStudent.achievement}
                          </p>
                          <p className="mt-3 pt-3 border-t border-[var(--border)] text-xs text-[var(--text-muted)] leading-relaxed">
                            {selectedStudent.program} {selectedStudent.examYear} classroom achievement
                            {selectedStudent.course ? ` · ${selectedStudent.course}` : ''}.
                          </p>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-5">
                          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--text)]">
                            Academic Record · {selectedStudent.program} {selectedStudent.examYear}
                          </h3>
                          <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
                            {selectedStudent.studentDisplayName} achieved{' '}
                            <span className="font-semibold text-[var(--text)]">
                              {selectedStudent.rankOrScore}
                            </span>
                            {selectedStudent.percentile ? ` (${selectedStudent.percentile})` : ''} in the{' '}
                            <span className="font-semibold text-[var(--text)]">
                              {selectedStudent.program} {selectedStudent.examYear}
                            </span>{' '}
                            examination as part of SAHAR Institute&apos;s{' '}
                            {selectedStudent.course || selectedStudent.streamNote || 'Classroom Program'}.
                          </p>
                        </div>
                      )}

                      {selectedStudent.preparationJourney && (
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-5">
                          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--accent-text)]">
                            Preparation Journey &amp; Strategy at SAHAR
                          </h3>
                          <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                            {selectedStudent.preparationJourney}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-8 pt-5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('/results')}
                      className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs sm:text-sm font-semibold text-[var(--text)] hover:border-[var(--sun-500)] cursor-pointer"
                    >
                      View All Achievers
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/admissions')}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[var(--sun-500)] text-[var(--ink-950)] text-xs sm:text-sm font-semibold hover:bg-[var(--sun-300)] transition-colors cursor-pointer"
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
        <section className="pt-8 bg-[var(--bg)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-[var(--text-muted)]">
                The requested student profile is currently unpublished or unavailable.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                Show all results
              </button>
            </div>
          </div>
        </section>
      )}

      {/* INTERACTIVE CIRCULAR GALLERY FOR SAHAR RESULTS */}
      {galleryItems.length > 0 && (
        <section
          aria-label="Sahar results interactive showcase"
          className="bg-[var(--bg)] border-b border-[var(--border)] py-6 sm:py-8"
        >
          <div className="relative w-full h-[380px] sm:h-[460px] lg:h-[520px]">
            <CircularGallery
              items={galleryItems}
              bend={0}
              textColor={galleryThemeColor}
              borderRadius={0.05}
              scrollEase={0.05}
              itemSize={1.06}
              itemAspect={0.74}
              gap={0.16}
              fadeEdges={0}
              autoScroll={0.4}
              openActionLabel="Open Student Profile"
              onOpenItemAction={(item) => {
                if (item.id) {
                  onNavigate(`/results?student=${encodeURIComponent(item.id)}`);
                }
              }}
            />
          </div>
          <p className="mt-1 px-4 text-center text-xs text-[var(--text-muted)]">
            Drag horizontally or click a card to zoom in and view the full scorecard story below.
          </p>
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
                    <RevealSection key={item.id} delay={idx * 0.05}>
                      <article
                        className={`editorial-card-lift h-full rounded-2xl bg-[var(--surface)] overflow-hidden flex flex-col ${
                          isCurrent
                            ? 'border-2 border-[var(--sun-500)] shadow-sm'
                            : 'border border-[var(--border)] hover:border-[var(--sun-500)]'
                        }`}
                      >
                        <div className="p-6 flex items-start gap-4">
                          <div className="h-16 w-16 rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)] shrink-0">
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
                            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                              <span className="font-semibold text-[var(--accent-text)]">{item.program}</span>
                              <span className="font-mono tabular-nums">Exam Year {item.examYear}</span>
                            </div>
                            <p className="mt-1.5 font-display text-xl font-bold text-[var(--text)] tabular-nums">
                              {item.rankOrScore}
                            </p>
                            {item.percentile && (
                              <p className="text-xs font-semibold text-[var(--accent-text)] mt-0.5 tabular-nums">
                                {item.percentile}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="px-6 pb-5 flex-1">
                          <h2 className="font-display text-lg font-bold text-[var(--text)]">
                            {item.studentDisplayName}
                          </h2>
                          {(item.achievementTitle || item.successStory || item.achievement) && (
                            <p className="mt-1 text-sm text-[var(--text-muted)] leading-relaxed line-clamp-3">
                              {item.achievementTitle || item.successStory || item.achievement}
                            </p>
                          )}
                          <p className="mt-2 text-xs text-[var(--text-muted)]">
                            {item.course || item.streamNote}
                            {item.academicSession ? ` · ${item.academicSession}` : ''}
                          </p>
                        </div>

                        <div className="px-6 py-4 border-t border-[var(--border)] bg-[var(--surface-raised)]/60 flex items-center justify-between gap-2 text-xs text-[var(--text)]">
                          <span className="inline-flex items-center gap-1.5">
                            <Award className="h-4 w-4 text-[var(--accent-text)] dark:text-[var(--sun-500)] shrink-0" aria-hidden="true" />
                            <span>{item.program} · Exam Year {item.examYear}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/results?student=${encodeURIComponent(item.id)}`)}
                            className="font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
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
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--text)] hover:border-[var(--sun-500)] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Previous</span>
                  </button>
                  <span className="text-sm text-[var(--text-muted)] tabular-nums">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--text)] hover:border-[var(--sun-500)] disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-8 sm:p-10 max-w-3xl">
              <div className="flex items-start gap-4">
                <Award className="h-6 w-6 text-[var(--accent-text)] dark:text-[var(--sun-500)] shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-2xl font-bold text-[var(--text)]">
                    Student results &amp; stories coming soon
                  </h2>
                  <p className="mt-3 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                    No student results are currently listed publicly. Student ranks, exam years, and
                    detailed preparation stories from SAHAR INSTITUTE classroom batches are published here.
                  </p>
                  <p className="mt-3 text-sm text-[var(--text-muted)]">
                    Parents and students are welcome to visit our Batla House campus to discuss
                    teaching methodology, periodic testing, and academic tracking in person.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grain-surface overflow-hidden mt-12 rounded-2xl bg-[#1F1A17] text-[#FCF5F9] border border-white/10 p-8">
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div>
                <h3 className="font-display text-xl font-bold tracking-[-0.015em] text-white">
                  Ready to begin your preparation?
                </h3>
                <p className="mt-1 text-sm text-[#F8ECF4]">
                  Book a campus counselling session at Batla House, Okhla to discuss the right track.
                </p>
              </div>
              <MagneticWrapper strength={4}>
                <button
                  type="button"
                  onClick={() => onNavigate('/admissions')}
                  className="btn-press min-h-[44px] px-6 py-3 rounded-lg bg-[var(--brand-700)] text-white text-sm font-semibold hover:bg-[var(--brand-600)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Enquire Now
                </button>
              </MagneticWrapper>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
