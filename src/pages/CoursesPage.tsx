import { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { AdmissionEnquiryForm } from '../components/forms/AdmissionEnquiryForm';
import { FilterTabs, RevealSection, SectionHeading } from '../components/ui/Primitives';
import type { Course, ProgramType } from '../lib/types';

interface CoursesPageProps {
  courses: Course[];
  initialProgram?: 'ALL' | ProgramType;
  onNavigate: (path: string) => void;
}

export function CoursesPage({ courses, initialProgram = 'ALL', onNavigate }: CoursesPageProps) {
  const [filter, setFilter] = useState<'ALL' | ProgramType>(initialProgram);
  const [enquiryProgram, setEnquiryProgram] = useState<ProgramType>(
    initialProgram === 'ALL' ? 'JEE' : initialProgram,
  );

  const visibleCourses = useMemo(
    () => (filter === 'ALL' ? courses : courses.filter((c) => c.program === filter)),
    [courses, filter],
  );

  const handleSelectProgram = (val: 'ALL' | ProgramType) => {
    setFilter(val);
    if (val !== 'ALL') setEnquiryProgram(val);
    onNavigate(val === 'ALL' ? '/courses' : `/courses/${val.toLowerCase()}`);
  };

  return (
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            kicker="Classroom Programs"
            title={
              filter === 'JEE'
                ? 'IIT-JEE (Main & Advanced) Programs'
                : filter === 'NEET'
                  ? 'NEET-UG (Medical) Programs'
                  : filter === 'FOUNDATION'
                    ? 'Foundation Programs (Classes 9 & 10)'
                    : 'Offline JEE, NEET & Foundation Courses'
            }
            description="Compare target classes, weekly classroom load, subject coverage, and draft batch schedules before booking your counselling call."
            action={
              <FilterTabs
                ariaLabel="Filter courses by program"
                value={filter}
                onChange={handleSelectProgram}
                options={[
                  { value: 'ALL', label: 'All Tracks' },
                  { value: 'JEE', label: 'JEE' },
                  { value: 'NEET', label: 'NEET' },
                  { value: 'FOUNDATION', label: 'Foundation' },
                ]}
              />
            }
          />
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {visibleCourses.length === 0 ? (
            <div className="rounded-xl border border-[#E8E3EF] p-10 text-center text-sm text-[#6B6675]">
              No published programs found for this track yet. Submit an enquiry below for upcoming batch announcements.
            </div>
          ) : (
            visibleCourses.map((course, idx) => (
              <RevealSection key={course.id} delay={idx * 0.04}>
                <article className="rounded-2xl border border-[#E8E3EF] bg-white p-6 sm:p-8 hover:border-[#C4B5FD] transition-colors">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    <div className="lg:col-span-7">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                        <span className="font-semibold text-[#5420B8]">{course.program}</span>
                        <span aria-hidden="true">·</span>
                        <span>{course.targetClass}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{course.duration}</span>
                        <span aria-hidden="true">·</span>
                        <span>{course.weeklyHours}</span>
                      </div>

                      <h2 className="mt-2 font-display text-2xl font-bold text-[#171321]">
                        {course.name}
                      </h2>
                      <p className="mt-3 text-sm sm:text-[15px] text-[#6B6675] leading-relaxed">
                        {course.description}
                      </p>

                      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-[#171321]">
                        {course.subjects.map((sub) => (
                          <span key={sub}>{sub}</span>
                        ))}
                      </div>

                      <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[#171321]">
                        {course.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2">
                            <Check className="h-4 w-4 text-[#5420B8] shrink-0 mt-0.5" aria-hidden="true" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="lg:col-span-5 flex flex-col justify-between lg:border-l lg:border-[#E8E3EF] lg:pl-8">
                      <div>
                        <h3 className="font-display text-sm font-bold text-[#171321] mb-3">
                          Batch Schedule
                        </h3>
                        {course.batches.length > 0 ? (
                          <div className="divide-y divide-[#E8E3EF] border-t border-b border-[#E8E3EF]">
                            {course.batches.map((b) => (
                              <div key={b.id} className="py-3 text-sm">
                                <p className="font-medium text-[#171321]">{b.name}</p>
                                <p className="text-xs text-[#6B6675] mt-0.5">
                                  {b.schedule} · Start: <span className="font-mono tabular-nums">{b.startDate}</span>
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[#6B6675] py-3 border-t border-b border-[#E8E3EF]">
                            Batch dates are shared during counselling after registration.
                          </p>
                        )}
                      </div>

                      <div className="mt-6">
                        <button
                          type="button"
                          onClick={() => {
                            setEnquiryProgram(course.program);
                            document.getElementById('course-enquire')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer"
                        >
                          <span>Enquire for {course.program}</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              </RevealSection>
            ))
          )}
        </div>
      </section>

      <section id="course-enquire" className="py-14 lg:py-20 bg-[#F7F3FF] border-t border-[#E8E3EF]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <AdmissionEnquiryForm
            defaultProgram={enquiryProgram}
            sourcePage={filter === 'ALL' ? '/courses' : `/courses/${filter.toLowerCase()}`}
            heading={`Ask about ${enquiryProgram} admissions`}
          />
        </div>
      </section>
    </div>
  );
}
