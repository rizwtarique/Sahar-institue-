import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Play, Search, X } from 'lucide-react';
import type { ExamCategory, SuccessStory } from '../lib/advancedTypes';
import { LazyVideoEmbed } from '../components/ui/LazyVideoEmbed';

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
    <div className="bg-white">
      <section className="border-b border-purple-100 bg-gradient-to-b from-[#F5F1FF] to-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#5420B8]">
            Verified Journeys
          </p>
          <h1 className="mt-2 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold tracking-tight text-[#171321] sm:text-4xl">
            Student Success Stories
          </h1>
          <p className="mt-3 max-w-2xl text-base text-[#4F4A5C]">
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
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    examFilter === cat
                      ? 'bg-[#5420B8] text-white'
                      : 'border border-purple-200 bg-white text-[#3F3A4D] hover:border-[#5420B8]/50'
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
                  className="rounded-lg border border-purple-200 bg-white px-3 py-2 text-sm font-medium text-[#171321]"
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
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name or achievement"
                className="w-full rounded-lg border border-purple-200 bg-white py-2 pl-9 pr-3 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 animate-pulse rounded-2xl bg-purple-50" />
            ))}
          </div>
        ) : stories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-purple-200 bg-[#F7F3FF]/60 p-10 text-center">
            <Award className="mx-auto h-10 w-10 text-[#5420B8]/70" />
            <h2 className="mt-3 font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
              Verified stories coming soon
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[#4F4A5C]">
              We only publish student success stories after academic verification and written consent
              from the student or parent. Explore our published faculty and classroom programs in the
              meantime.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="rounded-lg bg-[#5420B8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#431896]"
              >
                View Results
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admissions')}
                className="rounded-lg border border-purple-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#5420B8] hover:bg-[#F5F1FF]"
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
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#5420B8]/20 bg-[#F5F1FF]/60 shadow-xs sm:flex-row"
                  >
                    {story.imageUrl ? (
                      <img
                        src={story.imageUrl}
                        alt={story.studentName}
                        loading="lazy"
                        className="h-56 w-full object-cover sm:h-auto sm:w-48"
                      />
                    ) : (
                      <div className="flex h-40 w-full items-center justify-center bg-[#5420B8] font-['Plus_Jakarta_Sans'] text-3xl font-bold text-white sm:h-auto sm:w-48">
                        {story.studentName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#5420B8]">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>Featured · {story.examType} {story.academicYear}</span>
                      </div>
                      <h2 className="mt-2 font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
                        {story.studentName}
                      </h2>
                      <p className="mt-1 text-sm font-medium text-[#5420B8]">
                        {story.achievementTitle}
                      </p>
                      {(story.rankText || story.instituteSelection) && (
                        <p className="mt-1 text-xs text-[#4F4A5C]">
                          {[story.rankText, story.instituteSelection].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {story.description && (
                        <p className="mt-2 line-clamp-3 flex-1 text-sm text-[#3F3A4D]">
                          {story.description}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelected(story)}
                        className="mt-4 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-[#5420B8] hover:underline"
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
              <p className="rounded-xl border border-gray-200 bg-gray-50 p-8 text-center text-sm text-gray-600">
                No published stories match your current filters.
              </p>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {visible.map((story) => (
                  <article
                    key={story.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-purple-100 bg-white shadow-xs transition hover:border-[#5420B8]/30 hover:shadow-md"
                  >
                    <div className="relative h-52 w-full bg-[#F5F1FF]">
                      {story.imageUrl ? (
                        <img
                          src={story.imageUrl}
                          alt={story.studentName}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#5420B8] to-[#7C3AED] font-['Plus_Jakarta_Sans'] text-4xl font-bold text-white">
                          {story.studentName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      {story.videoUrl && (
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-xs font-semibold text-white">
                          <Play className="h-3 w-3 fill-current" />
                          Video
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#4F4A5C]">
                        <span className="font-semibold text-[#5420B8]">
                          {story.examType} · {story.academicYear}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      </div>
                      <h3 className="mt-2 font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#171321]">
                        {story.studentName}
                      </h3>
                      <p className="mt-1 text-sm font-medium text-[#3F3A4D]">
                        {story.achievementTitle}
                      </p>
                      {(story.rankText || story.percentile) && (
                        <p className="mt-1 text-xs font-semibold text-[#5420B8]">
                          {[story.rankText, story.percentile].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {story.instituteSelection && (
                        <p className="mt-1 text-xs text-[#6B6578]">{story.instituteSelection}</p>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelected(story)}
                        className="mt-auto pt-4 text-left text-sm font-semibold text-[#5420B8] hover:underline"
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
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="px-3 text-sm text-[#4F4A5C]">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium disabled:opacity-40"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#5420B8]">
                  {selected.examType} · {selected.academicYear} · Verified Story
                </p>
                <h2
                  id="story-modal-title"
                  className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-bold text-[#171321]"
                >
                  {selected.studentName}
                </h2>
                <p className="mt-1 text-sm font-medium text-[#3F3A4D]">
                  {selected.achievementTitle}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close story dialog"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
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
              <div className="mt-5 flex flex-wrap gap-3 rounded-xl bg-[#F5F1FF] p-4 text-sm text-[#171321]">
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
              <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-[#332E40]">
                {selected.description}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
