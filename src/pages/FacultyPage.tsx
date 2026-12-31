import { useEffect, useState } from 'react';
import { Play, X } from 'lucide-react';
import { EditorialKicker, FilterTabs, MarkerHighlight, RevealSection, SectionHeading } from '../components/ui/Primitives';
import { DawnBackground } from '../components/ui/DawnUI';
import { OptimizedImage } from '../components/ui/OptimizedImage';
import { LazyVideoEmbed } from '../components/ui/LazyVideoEmbed';
import { InstituteStaffSection } from '../components/public/InstituteStaffSection';
import { ACADEMIC_DEPARTMENTS } from '../lib/seedData';
import { parseSafeVideoEmbed } from '../lib/advancedUtils';
import {
  getCleanFacultyDesignation,
  isInstituteFounder,
  sortFacultyList,
} from '../lib/validation';
import type { FacultyMember } from '../lib/types';

interface FacultyPageProps {
  faculty: FacultyMember[];
  onNavigate: (path: string) => void;
}

export function FacultyPage({ faculty, onNavigate }: FacultyPageProps) {
  const [subject, setSubject] = useState('ALL');
  const [selected, setSelected] = useState<FacultyMember | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const visibleFaculty = sortFacultyList(faculty.filter((f) => f.isPublished && !f.isArchived));
  const filtered =
    subject === 'ALL'
      ? visibleFaculty
      : visibleFaculty.filter((f) => f.subject.toLowerCase() === subject.toLowerCase());

  const filteredDepts =
    subject === 'ALL'
      ? ACADEMIC_DEPARTMENTS
      : ACADEMIC_DEPARTMENTS.filter((d) => d.subject.toLowerCase() === subject.toLowerCase());

  const videoFaculty = filtered.filter(
    (f) => Boolean(f.videoPublished) && Boolean(parseSafeVideoEmbed(f.videoUrl)),
  );

  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Faculty & Departments"
            title={
              visibleFaculty.length > 0 ? (
                <>
                  Meet the <MarkerHighlight>subject mentors</MarkerHighlight>
                </>
              ) : (
                <>
                  Core academic <MarkerHighlight>departments</MarkerHighlight>
                </>
              )
            }
            description={
              visibleFaculty.length > 0
                ? 'Senior subject faculty teaching offline JEE and NEET classrooms for Classes 11, 12, and Droppers at Batla House.'
                : 'Our classroom coaching is organized across four subject departments for Classes 11, 12, and Droppers.'
            }
            action={
              <FilterTabs
                ariaLabel="Filter faculty by subject"
                value={subject}
                onChange={setSubject}
                options={[
                  { value: 'ALL', label: 'All' },
                  { value: 'Physics', label: 'Physics' },
                  { value: 'Chemistry', label: 'Chemistry' },
                  { value: 'Mathematics', label: 'Mathematics' },
                  { value: 'Biology', label: 'Biology' },
                ]}
              />
            }
          />
        </div>
      </DawnBackground>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filtered.map((member, idx) => (
                <RevealSection key={member.id} delay={idx * 0.05}>
                  <button
                    type="button"
                    onClick={() => setSelected(member)}
                    className="editorial-card-lift w-full h-full text-left group rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--sun-500)] flex flex-col cursor-pointer"
                  >
                    <div className="relative aspect-square bg-[var(--surface-raised)] overflow-hidden border-b border-[var(--border)]">
                      <OptimizedImage
                        src={member.photoUrl}
                        thumbSrc={member.photoThumbUrl}
                        detailSrc={member.photoDetailUrl}
                        blurDataUrl={member.photoBlurUrl}
                        alt={member.displayName}
                        variant="card"
                        loading={idx < 4 ? 'eager' : 'lazy'}
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 280px"
                        className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                        fallbackLabel={member.initials}
                        fallbackSubtitle={member.subject}
                      />
                      {member.videoPublished && member.videoUrl && (
                        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--sun-500)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-950)] shadow-xs">
                          <Play className="h-3 w-3 fill-current" />
                          Intro Video
                        </span>
                      )}
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <p className="text-xs font-semibold text-[var(--accent-text)]">{member.subject}</p>
                      <h2 className="mt-1 font-display text-base font-bold text-[var(--text)]">
                        {member.displayName}
                      </h2>
                      {isInstituteFounder(member) && (
                        <p className="mt-0.5 text-xs font-semibold text-[var(--accent-text)]">
                          Founder of Sahar Institute
                        </p>
                      )}
                      {getCleanFacultyDesignation(member) && (
                        <p className="mt-1 text-xs font-medium text-[var(--text)]/80">
                          {getCleanFacultyDesignation(member)}
                        </p>
                      )}
                      {member.qualification && (
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{member.qualification}</p>
                      )}
                      {member.experienceText && (
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">{member.experienceText}</p>
                      )}
                      <span className="mt-auto pt-4 text-xs font-semibold text-[var(--accent-text)]">
                        View profile →
                      </span>
                    </div>
                  </button>
                </RevealSection>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredDepts.map((dept, idx) => (
                <RevealSection key={dept.subject} delay={idx * 0.04}>
                  <article className="h-full rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-7">
                    <p className="text-xs font-semibold text-[var(--accent-text)]">{dept.tracks}</p>
                    <h2 className="mt-2 font-display text-2xl font-bold text-[var(--text)]">
                      {dept.subject} Department
                    </h2>
                    <p className="mt-3 text-sm text-[var(--text-muted)] leading-relaxed">{dept.focus}</p>
                    <p className="mt-5 pt-4 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">
                      Faculty mentors teach small offline batches across Classes 11, 12, and Droppers.
                      Visit our Batla House campus to meet department mentors directly.
                    </p>
                  </article>
                </RevealSection>
              ))}
            </div>
          )}

          {videoFaculty.length > 0 && (
            <section aria-labelledby="faculty-videos-heading" className="mt-16 pt-12 border-t border-[var(--border)]">
              <div className="mb-8">
                <EditorialKicker className="mb-2">Classroom Teaching Style</EditorialKicker>
                <h2
                  id="faculty-videos-heading"
                  className="font-editorial text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text)] text-balance"
                >
                  Faculty Introduction Videos
                </h2>
                <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
                  Watch short subject introductions from our mentors before visiting the Batla House campus.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {videoFaculty.map((member) => (
                  <article
                    key={`video-${member.id}`}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs flex flex-col"
                  >
                    <LazyVideoEmbed
                      videoUrl={member.videoUrl}
                      thumbnailUrl={member.videoThumbnailUrl || member.photoUrl}
                      title={`${member.displayName} — ${member.subject}`}
                    />
                    <div className="mt-3.5 flex-1">
                      <p className="text-xs font-semibold text-[var(--accent-text)]">{member.subject}</p>
                      <h3 className="mt-0.5 font-display text-base font-bold text-[var(--text)]">
                        {member.displayName}
                      </h3>
                      {member.videoDescription && (
                        <p className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed">
                          {member.videoDescription}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

        </div>
      </section>

      <section
        aria-labelledby="staff-contact-heading"
        className="py-16 lg:py-24 bg-[var(--surface-raised)] border-t border-[var(--border)]"
      >
        <InstituteStaffSection onNavigate={onNavigate} />
      </section>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selected.displayName}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setSelected(null)}
        >
          <div
            className="relative w-full max-w-lg rounded-2xl bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] overflow-hidden shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {selected.photoUrl && (
              <div className="aspect-[16/10] bg-[var(--surface-raised)] border-b border-[var(--border)]">
                <OptimizedImage
                  src={selected.photoUrl}
                  detailSrc={selected.photoDetailUrl}
                  thumbSrc={selected.photoThumbUrl}
                  blurDataUrl={selected.photoBlurUrl}
                  alt={selected.displayName}
                  variant="detail"
                  loading="eager"
                  className="w-full h-full object-cover object-top"
                  fallbackLabel={selected.initials}
                />
              </div>
            )}
            <button
              type="button"
              aria-label="Close profile modal"
              onClick={() => setSelected(null)}
              className="btn-press absolute right-4 top-4 h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)]/95 text-[var(--text)] hover:bg-[var(--surface-raised)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="p-6 sm:p-8">
              <p className="text-xs font-semibold text-[var(--accent-text)]">
                {selected.subject}
                {getCleanFacultyDesignation(selected)
                  ? ` · ${getCleanFacultyDesignation(selected)}`
                  : ''}
              </p>
              <h3 className="mt-1 font-editorial text-2xl font-bold text-[var(--text)] pr-8">
                {selected.displayName}
              </h3>
              {isInstituteFounder(selected) && (
                <p className="mt-0.5 text-xs font-semibold text-[var(--accent-text)]">
                  Founder of Sahar Institute
                </p>
              )}
              {(selected.qualification || selected.experienceText) && (
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  {[selected.qualification, selected.experienceText].filter(Boolean).join(' · ')}
                </p>
              )}
              <p className="mt-4 text-sm text-[var(--text)] leading-relaxed">{selected.bio}</p>
              {selected.achievements && (
                <div className="mt-5 pt-4 border-t border-[var(--border)]">
                  <p className="text-xs font-semibold text-[var(--text)] mb-1.5">Highlights &amp; Achievements</p>
                  <p className="text-sm text-[var(--text-muted)] leading-relaxed">{selected.achievements}</p>
                </div>
              )}
              {selected.videoPublished && selected.videoUrl && (
                <div className="mt-5 pt-4 border-t border-[var(--border)]">
                  <p className="text-xs font-semibold text-[var(--text)] mb-2">Faculty Introduction</p>
                  <LazyVideoEmbed
                    videoUrl={selected.videoUrl}
                    thumbnailUrl={selected.videoThumbnailUrl || selected.photoUrl}
                    title={`${selected.displayName} — Introduction`}
                  />
                  {selected.videoDescription && (
                    <p className="mt-2 text-xs text-[var(--text-muted)]">{selected.videoDescription}</p>
                  )}
                </div>
              )}
              {selected.focusAreas.length > 0 && (
                <div className="mt-5 pt-4 border-t border-[var(--border)]">
                  <p className="text-xs font-semibold text-[var(--text)] mb-1.5">Focus Areas</p>
                  <p className="text-sm text-[var(--text-muted)]">{selected.focusAreas.join(' · ')}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
