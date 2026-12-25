import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { FilterTabs, RevealSection, SectionHeading } from '../components/ui/Primitives';
import { OptimizedImage } from '../components/ui/OptimizedImage';
import { ACADEMIC_DEPARTMENTS } from '../lib/seedData';
import { sortFacultyList } from '../lib/validation';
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

  return (
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            kicker="Faculty & Departments"
            title={visibleFaculty.length > 0 ? 'Meet the subject mentors' : 'Core academic departments'}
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
      </section>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filtered.map((member, idx) => (
                <RevealSection key={member.id} delay={idx * 0.04}>
                  <button
                    type="button"
                    onClick={() => setSelected(member)}
                    className="w-full h-full text-left group rounded-xl border border-[#E8E3EF] bg-white overflow-hidden hover:border-[#C4B5FD] transition-colors flex flex-col cursor-pointer"
                  >
                    <div className="aspect-square bg-[#F7F3FF] overflow-hidden border-b border-[#E8E3EF]">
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
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <p className="text-xs font-semibold text-[#5420B8]">{member.subject}</p>
                      <h2 className="mt-1 font-display text-base font-bold text-[#171321]">
                        {member.displayName}
                      </h2>
                      {member.designation && (
                        <p className="mt-1 text-xs font-medium text-[#171321]/80">{member.designation}</p>
                      )}
                      {member.qualification && (
                        <p className="mt-1 text-xs text-[#6B6675]">{member.qualification}</p>
                      )}
                      {member.experienceText && (
                        <p className="mt-0.5 text-xs text-[#6B6675]">{member.experienceText}</p>
                      )}
                      <span className="mt-auto pt-4 text-xs font-semibold text-[#5420B8]">
                        View profile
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
                  <article className="h-full rounded-2xl border border-[#E8E3EF] bg-[#FAF8FE] p-7">
                    <p className="text-xs font-semibold text-[#5420B8]">{dept.tracks}</p>
                    <h2 className="mt-2 font-display text-2xl font-bold text-[#171321]">
                      {dept.subject} Department
                    </h2>
                    <p className="mt-3 text-sm text-[#6B6675] leading-relaxed">{dept.focus}</p>
                    <p className="mt-5 pt-4 border-t border-[#E8E3EF] text-xs text-[#6B6675]">
                      Individual faculty profiles are added once verified. Visit our Batla House
                      campus to meet department mentors directly.
                    </p>
                  </article>
                </RevealSection>
              ))}
            </div>
          )}

          <div className="mt-12 rounded-xl border border-[#E8E3EF] bg-[#FAF8FE] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[#6B6675]">
              Want to speak with our academic team before choosing a batch?
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/admissions')}
              className="px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book Counselling
            </button>
          </div>
        </div>
      </section>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selected.displayName}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          onClick={() => setSelected(null)}
        >
          <div
            className="relative w-full max-w-lg rounded-2xl bg-white border border-[#E8E3EF] overflow-hidden shadow-xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {selected.photoUrl && (
              <div className="aspect-[16/10] bg-[#F7F3FF] border-b border-[#E8E3EF]">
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
              className="absolute right-4 top-4 h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E8E3EF] bg-white/95 text-[#171321] hover:bg-[#F7F3FF] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="p-6 sm:p-8">
              <p className="text-xs font-semibold text-[#5420B8]">
                {selected.subject}
                {selected.designation ? ` · ${selected.designation}` : ''}
              </p>
              <h3 className="mt-1 font-display text-2xl font-bold text-[#171321] pr-8">
                {selected.displayName}
              </h3>
              {(selected.qualification || selected.experienceText) && (
                <p className="mt-2 text-sm text-[#6B6675]">
                  {[selected.qualification, selected.experienceText].filter(Boolean).join(' · ')}
                </p>
              )}
              <p className="mt-4 text-sm text-[#171321] leading-relaxed">{selected.bio}</p>
              {selected.achievements && (
                <div className="mt-5 pt-4 border-t border-[#E8E3EF]">
                  <p className="text-xs font-semibold text-[#171321] mb-1.5">Highlights &amp; Achievements</p>
                  <p className="text-sm text-[#6B6675] leading-relaxed">{selected.achievements}</p>
                </div>
              )}
              {selected.focusAreas.length > 0 && (
                <div className="mt-5 pt-4 border-t border-[#E8E3EF]">
                  <p className="text-xs font-semibold text-[#171321] mb-1.5">Focus Areas</p>
                  <p className="text-sm text-[#6B6675]">{selected.focusAreas.join(' · ')}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
