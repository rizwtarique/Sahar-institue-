import { useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Pause,
  Phone,
  Play,
  Youtube,
} from 'lucide-react';
import { AdmissionEnquiryForm } from '../components/forms/AdmissionEnquiryForm';
import {
  EditorialKicker,
  FilterTabs,
  MagneticWrapper,
  MarkerHighlight,
  RevealSection,
  SafeImage,
} from '../components/ui/Primitives';
import { Modal } from '../components/ui/DawnUI';
import { OptimizedImage } from '../components/ui/OptimizedImage';
import { ProspectusBanner } from '../components/public/ProspectusBanner';
import { GoogleReviewsSection } from '../components/public/GoogleReviewsSection';
import { HeroDualPosters } from '../components/public/HeroDualPosters';
import { HomeFaqSection } from '../components/public/HomeFaqSection';
import { InstituteStaffSection } from '../components/public/InstituteStaffSection';
import { StudentAchieversShowcase } from '../components/public/StudentAchieversShowcase';
import { INSTITUTE_CONFIG } from '../lib/config';
import { ACADEMIC_DEPARTMENTS, CAMPUS_PHOTOS } from '../lib/seedData';
import {
  buildWhatsAppUrl,
  getCleanFacultyDesignation,
  isInstituteFounder,
} from '../lib/validation';
import type { FacultyMember, Notice, ProgramType, PublicResult } from '../lib/types';
import type { GoogleReviewsPayload, ProspectusRecord } from '../lib/advancedTypes';

interface HomePageProps {
  faculty: FacultyMember[];
  results: PublicResult[];
  resultsLoading?: boolean;
  resultsError?: string;
  notices: Notice[];
  prospectus?: ProspectusRecord | null;
  googleReviews?: GoogleReviewsPayload | null;
  onNavigate: (path: string) => void;
}

const PROGRAM_INDEX = [
  {
    eyebrow: 'IIT-JEE · Classes 11 & 12',
    title: 'Two-Year Engineering Classroom Program',
    description:
      'Physics, Chemistry, and Mathematics taught from NCERT fundamentals through JEE Main and Advanced problem depth with daily DPPs.',
    path: '/courses/jee',
    cta: 'Explore JEE track',
  },
  {
    eyebrow: 'NEET-UG · Classes 11 & 12',
    title: 'Two-Year Medical Classroom Program',
    description:
      'Line-by-line NCERT Biology mastery paired with high-accuracy Chemistry, Physics clinics, and timed offline OMR practice.',
    path: '/courses/neet',
    cta: 'Explore NEET track',
  },
  {
    eyebrow: 'JEE Dropper · One-Year Intensive',
    title: 'Focused Repeater Batch for JEE',
    description:
      'Diagnostic entry evaluation, targeted PYQ workshops, and 24-hour weekly offline study discipline for Class 12 pass students.',
    path: '/courses/jee',
    cta: 'View JEE dropper batch',
  },
  {
    eyebrow: 'NEET Dropper · One-Year Intensive',
    title: '720-Mark OMR Medical Sprint',
    description:
      'Full-syllabus NCERT recall sheets, Physics error-clinic sessions, and full-length mock test reviews built for repeaters.',
    path: '/courses/neet',
    cta: 'View NEET dropper batch',
  },
];

const TEACHING_PRINCIPLES = [
  {
    num: '01',
    title: 'Structured Classroom Teaching',
    body: 'Concept-first offline lectures anchored in NCERT clarity before progressing into competitive JEE and NEET problem depth.',
  },
  {
    num: '02',
    title: 'Daily Practice & Same-Day Doubt Desk',
    body: 'Every topic pairs with targeted Daily Practice Problems and next-day faculty review so weak concepts never accumulate.',
  },
  {
    num: '03',
    title: 'Periodic OMR & CBT Testing',
    body: 'Bi-weekly part tests and full-syllabus mock papers train speed, exam stamina, and negative-mark discipline.',
  },
  {
    num: '04',
    title: 'Direct Parent & Student Mentorship',
    body: 'Attendance updates, test progress, and personalised feedback are shared transparently with parents.',
  },
];

export function HomePage({
  faculty,
  results,
  resultsLoading = false,
  resultsError = '',
  notices,
  prospectus,
  googleReviews,
  onNavigate,
}: HomePageProps) {
  const [resultFilter, setResultFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const [tickerPaused, setTickerPaused] = useState(false);
  const [activeNotice, setActiveNotice] = useState<Notice | null>(null);
  const [selectedEnquiryProgram, setSelectedEnquiryProgram] = useState<ProgramType>('JEE');
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [activeCampusIdx, setActiveCampusIdx] = useState(0);

  const handleHeroEnquire = (program: ProgramType) => {
    setSelectedEnquiryProgram(program);
    setEnquiryModalOpen(true);
  };

  const filteredResults =
    resultFilter === 'ALL' ? results : results.filter((r) => r.program === resultFilter);

  const waUrl = INSTITUTE_CONFIG.whatsapp
    ? buildWhatsAppUrl(
        INSTITUTE_CONFIG.whatsapp,
        'Hello Sahar Institute, I would like to enquire about JEE / NEET classroom batches in Batla House.',
      )
    : '';

  const tickerNotices = notices.length > 0 ? [...notices, ...notices] : [];

  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      {/* 1. FULL-BLEED HERO POSTER SLIDER (JEE & NEET) */}
      <HeroDualPosters onEnquire={handleHeroEnquire} onNavigate={onNavigate} />

      {/* 2. QUIET CAMPUS NOTICE RIBBON (Directly below Hero · Crisp Surface) */}
      {notices.length > 0 && (
        <section
          aria-label="Campus notice board"
          className="border-y border-[var(--border)] bg-[var(--surface)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center gap-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-text)] shrink-0">
              Notices
            </span>

            <div className="dawn-ticker-viewport relative flex-1 overflow-hidden">
              <div
                className="dawn-ticker-track items-center gap-10"
                data-paused={tickerPaused ? 'true' : 'false'}
                style={{ animationDuration: `${Math.max(20, notices.length * 10)}s` }}
              >
                {tickerNotices.map((notice, idx) => (
                  <button
                    key={`${notice.id}-${idx}`}
                    type="button"
                    onClick={() => setActiveNotice(notice)}
                    className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--text)] hover:text-[var(--accent-text)] whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <span>{notice.title}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTickerPaused((prev) => !prev)}
              aria-label={tickerPaused ? 'Resume notices ticker' : 'Pause notices ticker'}
              className="btn-press inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-2 sm:px-0 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] shrink-0 cursor-pointer"
            >
              {tickerPaused ? (
                <>
                  <Play className="h-3 w-3" aria-hidden="true" />
                  <span className="hidden sm:inline">Play</span>
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3" aria-hidden="true" />
                  <span className="hidden sm:inline">Pause</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* 3. SAHAR ACHIEVERS MARQUEE SHOWCASE (Soft Plum Tint #FCF5F9) */}
      <StudentAchieversShowcase
        results={results}
        loading={resultsLoading}
        error={resultsError}
        onNavigate={onNavigate}
      />

      {/* 4. FACULTY PREVIEW (Immediately below Sahar Achievers · White Canvas) */}
      <section className="py-20 lg:py-28 bg-[var(--bg)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
              <div className="max-w-2xl">
                <EditorialKicker>Our Faculty</EditorialKicker>
                <h2 className="mt-2.5 font-editorial text-3xl sm:text-4xl font-semibold tracking-[-0.02em] leading-[1.12] text-[var(--text)] text-balance">
                  Subject specialists who stay accessible
                </h2>
                <p className="mt-3 text-[15px] text-[var(--text-muted)] leading-relaxed">
                  {faculty.length > 0
                    ? 'Learn directly from senior classroom faculty across Physics, Chemistry, Biology, and Mathematics.'
                    : 'Core offline departments across Physics, Chemistry, Mathematics, and Biology for JEE and NEET aspirants.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/faculty')}
                className="ink-underline min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Full faculty directory</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </RevealSection>

          {faculty.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {faculty.slice(0, 4).map((member, idx) => (
                <RevealSection key={member.id} delay={idx * 0.06}>
                  <button
                    type="button"
                    onClick={() => onNavigate('/faculty')}
                    className="w-full text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] rounded-lg"
                  >
                    <div className="aspect-[4/5] w-full rounded-lg bg-[var(--surface-raised)] overflow-hidden">
                      <OptimizedImage
                        src={member.photoUrl}
                        thumbSrc={member.photoThumbUrl}
                        detailSrc={member.photoDetailUrl}
                        blurDataUrl={member.photoBlurUrl}
                        alt={member.displayName}
                        variant="card"
                        loading="lazy"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 280px"
                        className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        fallbackLabel={member.initials}
                        fallbackSubtitle={`${member.subject} Department`}
                      />
                    </div>
                    <div className="mt-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-text)]">
                        {member.subject}
                      </p>
                      <h3 className="mt-1 font-editorial text-xl font-medium text-[var(--text)] leading-snug group-hover:text-[var(--accent-text)] transition-colors">
                        {member.displayName}
                      </h3>
                      {isInstituteFounder(member) && (
                        <p className="mt-0.5 text-xs font-semibold text-[var(--accent-text)]">
                          Founder of Sahar Institute
                        </p>
                      )}
                      <p className="mt-1 text-sm text-[var(--text-muted)]">
                        {getCleanFacultyDesignation(member)}
                        {member.qualification ? ` · ${member.qualification}` : ''}
                      </p>
                    </div>
                  </button>
                </RevealSection>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {ACADEMIC_DEPARTMENTS.map((dept, idx) => (
                <RevealSection key={dept.subject} delay={idx * 0.05}>
                  <div className="border-t border-[var(--border)] pt-6">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-text)]">
                      {dept.tracks}
                    </p>
                    <h3 className="mt-2 font-editorial text-2xl font-medium tracking-[-0.015em] text-[var(--text)]">
                      {dept.subject}
                    </h3>
                    <p className="mt-2.5 text-sm text-[var(--text-muted)] leading-relaxed">
                      {dept.focus}
                    </p>
                  </div>
                </RevealSection>
              ))}
            </div>
          )}

          <div className="mt-16 pt-14 border-t border-[var(--border)]">
            <InstituteStaffSection onNavigate={onNavigate} compact />
          </div>
        </div>
      </section>

      {/* 5. ACADEMIC PROGRAMS (White Canvas — Clean Hairline Editorial Index) */}
      <section className="py-20 lg:py-28 bg-[var(--bg)] border-t border-[var(--border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-end mb-14">
              <div className="lg:col-span-7">
                <EditorialKicker>Academic Programs</EditorialKicker>
                <h2 className="mt-2.5 font-editorial text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-[-0.02em] text-[var(--text)] leading-[1.12] text-balance">
                  Structured offline batches for{' '}
                  <MarkerHighlight>Classes 11, 12 &amp; Droppers</MarkerHighlight>
                </h2>
              </div>
              <div className="lg:col-span-5 lg:pb-1 flex flex-col items-start lg:items-end justify-between gap-4">
                <p className="text-[15px] text-[var(--text-muted)] leading-relaxed lg:text-right">
                  Small Batla House classrooms of up to 30 students built around NCERT depth and regular testing.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/courses')}
                  className="ink-underline inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 text-sm font-semibold text-[var(--accent-text)] cursor-pointer whitespace-nowrap"
                >
                  <span>View all programs</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </RevealSection>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 lg:gap-x-16 border-b border-[var(--border)]">
            {PROGRAM_INDEX.map((item, idx) => (
              <RevealSection key={item.title} delay={idx * 0.05}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className="group w-full h-full text-left border-t border-[var(--border)] py-8 sm:py-9 flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)]"
                >
                  <div>
                    <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent-text)]">
                      {item.eyebrow}
                    </p>
                    <h3 className="mt-2 font-editorial text-xl sm:text-2xl font-medium tracking-[-0.015em] text-[var(--text)] group-hover:text-[var(--accent-text)] transition-colors">
                      {item.title}
                    </h3>
                    <p className="mt-2.5 text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed max-w-lg">
                      {item.description}
                    </p>
                  </div>

                  <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text)] group-hover:text-[var(--accent-text)] transition-colors">
                    <span>{item.cta}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </RevealSection>
            ))}
          </div>
        </div>
      </section>

      {/* 6. TEACHING SYSTEM & BATLA HOUSE CAMPUS (Deep Charcoal Anchor #1F1A17) */}
      <section className="grain-surface overflow-hidden py-20 lg:py-28 bg-[#1F1A17] text-[#FCF5F9]">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <RevealSection className="lg:col-span-5 space-y-6">
              <div>
                <EditorialKicker dark>Batla House Campus</EditorialKicker>
                <h2 className="mt-2.5 font-editorial text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-white leading-[1.12] text-balance">
                  Built for distraction-free offline learning
                </h2>
                <p className="mt-4 text-[15px] text-[#F8ECF4] leading-relaxed">
                  Online recordings rarely hold a student consistent for eighteen months. Our classroom system brings peers, teachers, and weekly evaluation into one steady rhythm.
                </p>
              </div>

              <div className="space-y-3">
                <div className="aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#29211F]">
                  <SafeImage
                    key={CAMPUS_PHOTOS[activeCampusIdx].id}
                    src={CAMPUS_PHOTOS[activeCampusIdx].imageUrl}
                    alt={CAMPUS_PHOTOS[activeCampusIdx].title}
                    className="w-full h-full object-cover transition-opacity duration-300"
                    fallbackLabel="Campus Photo"
                  />
                </div>
                <div className="grid grid-cols-6 gap-2" role="group" aria-label="Campus photo selector">
                  {CAMPUS_PHOTOS.map((photo, idx) => {
                    const selected = idx === activeCampusIdx;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setActiveCampusIdx(idx)}
                        aria-label={`View campus photo ${idx + 1}`}
                        aria-pressed={selected}
                        className={`aspect-[4/3] w-full overflow-hidden rounded-md bg-[#29211F] border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E69EC9] ${
                          selected
                            ? 'border-[#E69EC9] opacity-100'
                            : 'border-white/10 opacity-60 hover:opacity-100 hover:border-white/35'
                        }`}
                      >
                        <SafeImage
                          src={photo.imageUrl}
                          alt={photo.title}
                          className="w-full h-full object-cover"
                          fallbackLabel={`${idx + 1}`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/gallery')}
                  className="ink-underline min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-[#E69EC9] transition-colors cursor-pointer"
                >
                  <span>View campus gallery</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/about')}
                  className="ink-underline min-h-[44px] sm:min-h-0 text-sm font-medium text-[#F8ECF4] hover:text-white transition-colors cursor-pointer"
                >
                  About Sahar Institute
                </button>
              </div>
            </RevealSection>

            <div className="lg:col-span-7 divide-y divide-white/15 border-t border-b border-white/15">
              {TEACHING_PRINCIPLES.map((step, i) => (
                <RevealSection key={step.num} delay={i * 0.06}>
                  <div className="py-7 flex items-start gap-6">
                    <span className="font-editorial text-lg font-semibold text-[#E69EC9] tabular-nums pt-0.5 shrink-0">
                      {step.num}
                    </span>
                    <div>
                      <h3 className="font-display text-lg sm:text-xl font-bold tracking-[-0.015em] text-white">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-sm sm:text-[15px] text-[#F8ECF4] leading-relaxed max-w-xl">
                        {step.body}
                      </p>
                    </div>
                  </div>
                </RevealSection>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 7. RESULTS PREVIEW (Soft Plum Tint #FCF5F9) */}
      <section className="py-16 lg:py-24 bg-[var(--surface-raised)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div className="max-w-2xl">
                <EditorialKicker>Results &amp; Recognition</EditorialKicker>
                <h2 className="mt-2.5 font-editorial text-3xl sm:text-4xl font-semibold tracking-[-0.02em] leading-[1.12] text-[var(--text)] text-balance">
                  Student outcomes &amp; success stories
                </h2>
                <p className="mt-2.5 text-[15px] text-[var(--text-muted)] leading-relaxed">
                  Explore JEE and NEET ranks, exam years, and personal preparation stories from our Batla House classrooms.
                </p>
              </div>
              {results.length > 0 && (
                <FilterTabs
                  ariaLabel="Filter results by exam"
                  value={resultFilter}
                  onChange={setResultFilter}
                  options={[
                    { value: 'ALL', label: 'All' },
                    { value: 'JEE', label: 'JEE' },
                    { value: 'NEET', label: 'NEET' },
                  ]}
                />
              )}
            </div>
          </RevealSection>

          {filteredResults.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {filteredResults.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(`/results?student=${encodeURIComponent(item.id)}`)}
                  className="text-left group border-t border-[var(--border)] pt-6 flex flex-col justify-between cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-3.5">
                      <div className="h-14 w-14 rounded-lg overflow-hidden bg-[var(--surface)] shrink-0">
                        <OptimizedImage
                          src={item.photoUrl}
                          thumbSrc={item.photoThumbUrl}
                          blurDataUrl={item.photoBlurUrl}
                          alt={item.studentDisplayName}
                          variant="thumb"
                          loading="lazy"
                          fallbackLabel={
                            item.studentDisplayName
                              .split(/\s+/)
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((p) => p[0]?.toUpperCase() || '')
                              .join('') || 'SI'
                          }
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">
                          {item.program} · {item.examYear}
                        </p>
                        <p className="mt-0.5 font-editorial text-xl font-semibold text-[var(--text)] tabular-nums truncate">
                          {item.rankOrScore}
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 text-base font-semibold text-[var(--text)] group-hover:text-[var(--accent-text)] transition-colors">
                      {item.studentDisplayName}
                    </p>
                    {item.percentile && (
                      <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)] tabular-nums">
                        {item.percentile}
                      </p>
                    )}
                    {item.achievement && (
                      <p className="mt-2 text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                        {item.achievement}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="border-t border-b border-[var(--border)] py-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <p className="text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed max-w-2xl">
                Student ranks, exam years, and detailed preparation stories from our JEE and NEET classroom batches will appear here once published.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="ink-underline min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>View All Results</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 8. COMPREHENSIVE FAQ SECTION (White Canvas) */}
      <HomeFaqSection />

      {/* 9. ADMISSION ENQUIRY + LOCATION (Soft Plum Tint #FCF5F9) */}
      <section id="enquire" className="py-20 lg:py-28 bg-[var(--surface-raised)] border-t border-[var(--border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <RevealSection className="lg:col-span-5">
              <EditorialKicker>Admissions Open</EditorialKicker>
              <h2 className="mt-2.5 font-editorial text-3xl sm:text-4xl font-semibold text-[var(--text)] tracking-[-0.02em] text-balance leading-[1.12]">
                Start with a clear counselling call
              </h2>
              <p className="mt-4 text-[15px] text-[var(--text-muted)] leading-relaxed">
                Honest academic guidance on choosing between JEE and NEET tracks for Classes 11, 12, and Droppers, understanding daily study load, and checking current Batla House batch seats.
              </p>

              <div className="mt-8 space-y-4 border-t border-[var(--border)] pt-7 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-1" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[var(--text)]">Batla House, Okhla, New Delhi</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {INSTITUTE_CONFIG.addressLine}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                    <a
                      href={`tel:${INSTITUTE_CONFIG.officePhone.replace(/[^0-9+]/g, '')}`}
                      className="ink-underline font-medium text-[var(--text)]"
                    >
                      Office: {INSTITUTE_CONFIG.officePhone}
                    </a>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <a
                      href={`tel:${INSTITUTE_CONFIG.phone.replace(/\s+/g, '')}`}
                      className="ink-underline font-medium text-[var(--text)]"
                    >
                      {INSTITUTE_CONFIG.phone}
                    </a>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
                  <a
                    href={`mailto:${INSTITUTE_CONFIG.email}`}
                    className="ink-underline font-medium text-[var(--text)] break-all"
                  >
                    {INSTITUTE_CONFIG.email}
                  </a>
                </div>
                <div className="flex items-center gap-3">
                  <Youtube className="h-4 w-4 text-[var(--danger)] shrink-0" aria-hidden="true" />
                  <a
                    href={INSTITUTE_CONFIG.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ink-underline font-medium text-[var(--text)]"
                  >
                    Watch on YouTube (@SaharInstitute)
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-3">
                  {waUrl && (
                    <MagneticWrapper strength={4}>
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-press inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[var(--brand-700)] text-white text-sm font-semibold hover:bg-[var(--brand-600)]"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Message on WhatsApp</span>
                      </a>
                    </MagneticWrapper>
                  )}
                  <a
                    href={INSTITUTE_CONFIG.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ink-underline min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)]"
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </RevealSection>

            <RevealSection delay={0.08} className="lg:col-span-7">
              <AdmissionEnquiryForm defaultProgram={selectedEnquiryProgram} sourcePage="/" />
            </RevealSection>
          </div>
        </div>
      </section>

      {prospectus && prospectus.published && !prospectus.isArchived && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <ProspectusBanner prospectus={prospectus} />
        </section>
      )}

      <GoogleReviewsSection data={googleReviews} />

      {/* Quick Enquiry Modal opened by Hero JEE / NEET Poster CTAs */}
      <Modal
        open={enquiryModalOpen}
        title={
          selectedEnquiryProgram === 'NEET'
            ? 'Enquire for NEET-UG (Medical)'
            : 'Enquire for IIT-JEE (Main & Advanced)'
        }
        maxWidth="max-w-2xl"
        onClose={() => setEnquiryModalOpen(false)}
      >
        <AdmissionEnquiryForm
          defaultProgram={selectedEnquiryProgram}
          sourcePage={selectedEnquiryProgram === 'NEET' ? '/hero-neet' : '/hero-jee'}
          compact
          heading={
            selectedEnquiryProgram === 'NEET'
              ? 'NEET-UG Counselling & Batch Enquiry'
              : 'IIT-JEE Counselling & Batch Enquiry'
          }
          subheading="Submit student details to connect directly with our Batla House admissions desk on WhatsApp."
        />
      </Modal>

      {/* Notice Reader Modal */}
      <Modal
        open={Boolean(activeNotice)}
        title={activeNotice?.title || 'Institute Notice'}
        onClose={() => setActiveNotice(null)}
      >
        {activeNotice && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                Notice
              </span>
              {activeNotice.publishedAt && (
                <>
                  <span>·</span>
                  <span className="tabular-nums">
                    {new Date(activeNotice.publishedAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </>
              )}
              <span>·</span>
              <span className="capitalize">Audience: {activeNotice.audience}</span>
            </div>
            <p className="text-sm text-[var(--text)] leading-relaxed whitespace-pre-line">
              {activeNotice.body}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
