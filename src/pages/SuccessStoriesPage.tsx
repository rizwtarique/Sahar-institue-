import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Play, Search, X } from 'lucide-react';
import type { ExamCategory, SuccessStory } from '../lib/advancedTypes';
import { LazyVideoEmbed } from '../components/ui/LazyVideoEmbed';
import { DawnBackground } from '../components/ui/DawnUI';
import { EditorialKicker, MarkerHighlight } from '../components/ui/Primitives';

interface SuccessStoriesPageProps {
  stories: SuccessStory[];
  loading: boolean;
  onNavigate: (path: string) => void;
}

const PAGE_SIZE = 9;

export const SuccessStoriesPage: React.FC<SuccessStoriesPageProps> = ({
  stories,
  loading,
  onNavigate,
}) => {
  const [examFilter, setExamFilter] = useState<'ALL' | ExamCategory>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<SuccessStory | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const years = useMemo(() => {
    const unique = Array.from(new Set(stories.map((s) => s.academicYear))).sort((a, b) => b - a);
    return unique;
  }, [stories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stories.filter((story) => {
      if (examFilter !== 'ALL' && story.examType !== examFilter) return false;
      if (yearFilter !== 'ALL' && String(story.academicYear) !== yearFilter) return false;
      if (q) {
        const hay = `${story.studentName} ${story.achievementTitle} ${story.instituteSelection} ${story.rankText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [stories, examFilter, yearFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const featured = useMemo(() => stories.filter((s) => s.isFeatured).slice(0, 2), [stories]);

  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="border-b border-[var(--border)] bg-[var(--surface-raised)] py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EditorialKicker className="mb-2.5">Verified Journeys</EditorialKicker>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] leading-[1.12] text-[var(--text)] sm:text-4xl text-balance">
            Student <MarkerHighlight>Success Stories</MarkerHighlight>
          </h1>
          <p className="mt-3 max-w-2xl text-base text-[var(--text-muted)]">
            Every story published here is reviewed by SAHAR Institute and shared only with explicit
            student or parent consent.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by examination">
              {(['ALL', 'JEE', 'NEET', 'OTHER'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setExamFilter(cat);
                    setPage(1);
                  }}
                  className={`btn-press min-h-[44px] sm:min-h-[38px] rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
                    examFilter === cat
                      ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                      : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--sun-500)]'
                  }`}
                >
                  {cat === 'ALL' ? 'All Exams' : cat === 'OTHER' ? 'Other' : cat}
                </button>
              ))}
              {years.length > 0 && (
                <select
                  aria-label="Filter by year"
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text)]"
                >
                  <option value="ALL">All Years</option>
                  {years.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name or achievement"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
              />
            </div>
          </div>
        </div>
      </DawnBackground>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 animate-pulse rounded-2xl bg-[var(--surface-raised)]" />
            ))}
          </div>
        ) : stories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-raised)] p-10 text-center">
            <Award className="mx-auto h-10 w-10 text-[var(--accent-text)] dark:text-[var(--sun-500)]" />
            <h2 className="mt-3 font-display text-xl font-bold text-[var(--text)]">
              Verified stories coming soon
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--text-muted)]">
              We only publish student success stories after academic verification and written consent
              from the student or parent. Explore our published faculty and classroom programs in the
              meantime.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="btn-press min-h-[44px] rounded-lg bg-[var(--sun-500)] px-5 py-2.5 text-sm font-semibold text-[var(--ink-950)] hover:bg-[var(--sun-300)] cursor-pointer"
              >
                View Results
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admissions')}
                className="btn-press min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text)] hover:border-[var(--sun-500)] cursor-pointer"
              >
                Book Counselling
              </button>
            </div>
          </div>
        ) : (
          <>
            {featured.length > 0 && examFilter === 'ALL' && yearFilter === 'ALL' && !search && (
              <div className="mb-10 grid gap-6 md:grid-cols-2">
                {featured.map((story) => (
                  <article
                    key={story.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] shadow-xs sm:flex-row"
                  >
                    {story.imageUrl ? (
                      <img
                        src={story.imageUrl}
                        alt={story.studentName}
                        loading="lazy"
                        className="h-56 w-full object-cover sm:h-auto sm:w-48"
                      />
                    ) : (
                      <div className="flex h-40 w-full items-center justify-center bg-[var(--sun-500)] font-display text-3xl font-bold text-[var(--ink-950)] sm:h-auto sm:w-48">
                        {story.studentName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
                        <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                        <span>Featured · {story.examType} {story.academicYear}</span>
                      </div>
                      <h2 className="mt-2 font-display text-xl font-bold text-[var(--text)]">
                        {story.studentName}
                      </h2>
                      <p className="mt-1 text-sm font-medium text-[var(--accent-text)]">
                        {story.achievementTitle}
                      </p>
                      {(story.rankText || story.instituteSelection) && (
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          {[story.rankText, story.instituteSelection].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {story.description && (
                        <p className="mt-2 line-clamp-3 flex-1 text-sm text-[var(--text-muted)]">
                          {story.description}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelected(story)}
                        className="mt-4 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        {story.videoUrl ? <Play className="h-4 w-4" /> : null}
                        <span>{story.videoUrl ? 'Watch story' : 'Read full story'}</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {visible.length === 0 ? (
              <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-8 text-center text-sm text-[var(--text-muted)]">
                No published stories match your current filters.
              </p>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {visible.map((story) => (
                  <article
                    key={story.id}
                    className="editorial-card-lift flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs hover:border-[var(--sun-500)]"
                  >
                    <div className="relative h-52 w-full bg-[var(--surface-raised)]">
                      {story.imageUrl ? (
                        <img
                          src={story.imageUrl}
                          alt={story.studentName}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[var(--sun-500)] font-display text-4xl font-bold text-[var(--ink-950)]">
                          {story.studentName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      {story.videoUrl && (
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-[var(--sun-500)] px-3 py-1 text-xs font-bold text-[var(--ink-950)]">
                          <Play className="h-3 w-3 fill-current" />
                          Video
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <span className="font-semibold text-[var(--accent-text)]">
                          {story.examType} · {story.academicYear}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--success)]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold text-[var(--text)]">
                        {story.studentName}
                      </h3>
                      <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">
                        {story.achievementTitle}
                      </p>
                      {(story.rankText || story.percentile) && (
                        <p className="mt-1 text-xs font-semibold text-[var(--accent-text)]">
                          {[story.rankText, story.percentile].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {story.instituteSelection && (
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{story.instituteSelection}</p>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelected(story)}
                        className="mt-auto pt-4 text-left text-sm font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        Read full story →
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--text)] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="px-3 text-sm text-[var(--text-muted)]">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--text)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="story-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[var(--accent-text)]">
                  {selected.examType} · {selected.academicYear} · Verified Story
                </p>
                <h2
                  id="story-modal-title"
                  className="mt-1 font-display text-2xl font-bold text-[var(--text)]"
                >
                  {selected.studentName}
                </h2>
                <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">
                  {selected.achievementTitle}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close story dialog"
                onClick={() => setSelected(null)}
                className="btn-press h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selected.videoUrl ? (
              <div className="mt-5">
                <LazyVideoEmbed
                  videoUrl={selected.videoUrl}
                  thumbnailUrl={selected.imageUrl}
                  title={`${selected.studentName} — Success Story`}
                />
              </div>
            ) : selected.imageUrl ? (
              <img
                src={selected.imageUrl}
                alt={selected.studentName}
                className="mt-5 max-h-80 w-full rounded-xl object-cover"
              />
            ) : null}

            {(selected.rankText || selected.percentile || selected.instituteSelection) && (
              <div className="mt-5 flex flex-wrap gap-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] p-4 text-sm text-[var(--text)]">
                {selected.rankText && (
                  <span>
                    <strong>Result:</strong> {selected.rankText}
                  </span>
                )}
                {selected.percentile && (
                  <span>
                    <strong>Percentile:</strong> {selected.percentile}
                  </span>
                )}
                {selected.instituteSelection && (
                  <span>
                    <strong>Selection:</strong> {selected.instituteSelection}
                  </span>
                )}
              </div>
            )}

            {selected.description && (
              <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-[var(--text-muted)]">
                {selected.description}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
