import { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { AdmissionEnquiryForm } from '../components/forms/AdmissionEnquiryForm';
import {
  FilterTabs,
  MagneticWrapper,
  MarkerHighlight,
  RevealSection,
  SectionHeading,
} from '../components/ui/Primitives';
import { DawnBackground } from '../components/ui/DawnUI';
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
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Classroom Programs"
            title={
              filter === 'JEE' ? (
                <>
                  IIT-JEE (Main &amp; Advanced){' '}
                  <MarkerHighlight>Programs</MarkerHighlight>
                </>
              ) : filter === 'NEET' ? (
                <>
                  NEET-UG (Medical){' '}
                  <MarkerHighlight>Programs</MarkerHighlight>
                </>
              ) : (
                <>
                  Offline JEE &amp; NEET{' '}
                  <MarkerHighlight>Classroom Courses</MarkerHighlight>
                </>
              )
            }
            description="Dedicated offline programs for Classes 11, 12, and Droppers. Compare classroom load and subject coverage before booking your counselling call."
            action={
              <FilterTabs
                ariaLabel="Filter courses by program"
                value={filter}
                onChange={handleSelectProgram}
                options={[
                  { value: 'ALL', label: 'All Tracks' },
                  { value: 'JEE', label: 'JEE' },
                  { value: 'NEET', label: 'NEET' },
                ]}
              />
            }
          />
        </div>
      </DawnBackground>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {visibleCourses.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--text-muted)]">
              No published programs found for this track yet. Submit an enquiry below for upcoming batch announcements.
            </div>
          ) : (
            visibleCourses.map((course, idx) => (
              <RevealSection key={course.id} delay={idx * 0.05}>
                <article className="editorial-card-lift rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 hover:border-[var(--sun-500)]">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    <div className="lg:col-span-7">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="rounded bg-[var(--sun-500)] px-2 py-0.5 font-bold text-[var(--ink-950)]">
                          {course.program}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{course.targetClass}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{course.duration}</span>
                        <span aria-hidden="true">·</span>
                        <span>{course.weeklyHours}</span>
                      </div>

                      <h2 className="mt-2.5 font-display text-2xl font-bold text-[var(--text)]">
                        {course.name}
                      </h2>
                      <p className="mt-3 text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed">
                        {course.description}
                      </p>

                      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-[var(--text)]">
                        {course.subjects.map((sub) => (
                          <span key={sub} className="rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1">
                            {sub}
                          </span>
                        ))}
                      </div>

                      <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[var(--text)]">
                        {course.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2">
                            <Check className="h-4 w-4 text-[var(--accent-text)] dark:text-[var(--sun-500)] shrink-0 mt-0.5" aria-hidden="true" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="lg:col-span-5 flex flex-col justify-between lg:border-l lg:border-[var(--border)] lg:pl-8">
                      <div>
                        <h3 className="font-display text-sm font-bold text-[var(--text)] mb-3">
                          Batch Schedule
                        </h3>
                        {course.batches.length > 0 ? (
                          <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
                            {course.batches.map((b) => (
                              <div key={b.id} className="py-3 text-sm">
                                <p className="font-medium text-[var(--text)]">{b.name}</p>
                                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                                  {b.schedule} · Start: <span className="font-mono tabular-nums">{b.startDate}</span>
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[var(--text-muted)] py-3 border-t border-b border-[var(--border)]">
                            Batch dates are shared during counselling after registration.
                          </p>
                        )}
                      </div>

                      <div className="mt-6">
                        <MagneticWrapper strength={4}>
                          <button
                            type="button"
                            onClick={() => {
                              setEnquiryProgram(course.program);
                              document.getElementById('course-enquire')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="btn-press w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--sun-500)] text-[var(--ink-950)] text-sm font-semibold hover:bg-[var(--sun-300)] cursor-pointer"
                          >
                            <span>Enquire for {course.program}</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </MagneticWrapper>
                      </div>
                    </div>
                  </div>
                </article>
              </RevealSection>
            ))
          )}
        </div>
      </section>

      <section id="course-enquire" className="py-14 lg:py-20 bg-[var(--surface-raised)] border-t border-[var(--border)]">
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
