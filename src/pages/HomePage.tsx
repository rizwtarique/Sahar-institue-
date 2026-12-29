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
import campusClassroomImg from '../assets/images/campus_classroom_1798127243380.jpg';
import { AdmissionEnquiryForm } from '../components/forms/AdmissionEnquiryForm';
import { FilterTabs, RevealSection, SafeImage } from '../components/ui/Primitives';
import { Modal } from '../components/ui/DawnUI';
import { OptimizedImage } from '../components/ui/OptimizedImage';
import { ProspectusBanner } from '../components/public/ProspectusBanner';
import { GoogleReviewsSection } from '../components/public/GoogleReviewsSection';
import { HeroDualPosters } from '../components/public/HeroDualPosters';
import { HomeFaqSection } from '../components/public/HomeFaqSection';
import { StudentAchieversShowcase } from '../components/public/StudentAchieversShowcase';
import { INSTITUTE_CONFIG } from '../lib/config';
import { ACADEMIC_DEPARTMENTS } from '../lib/seedData';
import { buildWhatsAppUrl } from '../lib/validation';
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
      {/* 1. FULL-BLEED DUAL HERO POSTERS (JEE & NEET) */}
      <HeroDualPosters onEnquire={handleHeroEnquire} onNavigate={onNavigate} />

      {/* 2. QUIET CAMPUS NOTICE RIBBON */}
      {notices.length > 0 && (
        <section
          aria-label="Campus notice board"
          className="border-b border-[var(--border)] bg-[var(--surface-raised)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center gap-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)] shrink-0">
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
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] shrink-0 cursor-pointer transition-colors"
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

      {/* 3. ACADEMIC PROGRAMS (White Canvas — Clean Hairline Editorial Index) */}
      <section className="py-20 lg:py-28 bg-[var(--bg)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-end mb-14">
              <div className="lg:col-span-7">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">
                  Academic Programs
                </p>
                <h2 className="mt-2 font-editorial text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight text-[var(--text)] leading-[1.12] text-balance">
                  Structured offline batches for Classes 11, 12 &amp; Droppers
                </h2>
              </div>
              <div className="lg:col-span-5 lg:pb-1 flex flex-col items-start lg:items-end justify-between gap-4">
                <p className="text-[15px] text-[var(--text-muted)] leading-relaxed lg:text-right">
                  Small Batla House classrooms of up to 30 students built around NCERT depth and regular testing.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/courses')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  <span>View all programs</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </RevealSection>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 lg:gap-x-16 border-b border-[var(--border)]">
            {PROGRAM_INDEX.map((item, idx) => (
              <RevealSection key={item.title} delay={idx * 0.04}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className="group w-full h-full text-left border-t border-[var(--border)] py-8 sm:py-9 flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)]"
                >
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-text)]">
                      {item.eyebrow}
                    </p>
                    <h3 className="mt-2 font-editorial text-xl sm:text-2xl font-medium text-[var(--text)] group-hover:text-[var(--accent-text)] transition-colors">
                      {item.title}
                    </h3>
                    <p className="mt-2.5 text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed max-w-lg">
                      {item.description}
                    </p>
                  </div>

                  <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text)] group-hover:text-[var(--accent-text)] transition-colors">
                    <span>{item.cta}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </RevealSection>
            ))}
          </div>
        </div>
      </section>

      {/* 4. STUDENT ACHIEVERS MARQUEE SHOWCASE (Soft Plum Tint #FCF5F9) */}
      <StudentAchieversShowcase
        results={results}
        loading={resultsLoading}
        error={resultsError}
        onNavigate={onNavigate}
      />

      {/* 5. TEACHING SYSTEM & BATLA HOUSE CAMPUS (Deep Charcoal Anchor #1F1A17) */}
      <section className="py-20 lg:py-28 bg-[#1F1A17] text-[#FCF5F9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <RevealSection className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E69EC9]">
                  Batla House Campus
                </p>
                <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-white leading-[1.12] text-balance">
                  Built for distraction-free offline learning
                </h2>
                <p className="mt-4 text-[15px] text-[#D6C4CE] leading-relaxed">
                  Online recordings rarely hold a student consistent for eighteen months. Our classroom system brings peers, teachers, and weekly evaluation into one steady rhythm.
                </p>
              </div>

              <div className="aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#29211F]">
                <SafeImage
                  src={campusClassroomImg}
                  alt="SAHAR INSTITUTE offline classroom hall in bright daylight"
                  className="w-full h-full object-cover"
                  fallbackLabel="Classroom Campus"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/gallery')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-[#E69EC9] transition-colors cursor-pointer"
                >
                  <span>View campus gallery</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/about')}
                  className="text-sm font-medium text-[#D6C4CE] hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
                >
                  About Sahar Institute
                </button>
              </div>
            </RevealSection>

            <div className="lg:col-span-7 divide-y divide-white/12 border-t border-b border-white/12">
              {TEACHING_PRINCIPLES.map((step, i) => (
                <RevealSection key={step.num} delay={i * 0.05}>
                  <div className="py-7 flex items-start gap-6">
                    <span className="font-editorial text-lg font-semibold text-[#E69EC9] tabular-nums pt-0.5 shrink-0">
                      {step.num}
                    </span>
                    <div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-sm sm:text-[15px] text-[#D6C4CE] leading-relaxed max-w-xl">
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

      {/* 6. FACULTY PREVIEW (White Canvas — Borderless Editorial Columns) */}
      <section className="py-20 lg:py-28 bg-[var(--bg)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">
                  Our Faculty
                </p>
                <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text)] text-balance">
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
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Full faculty directory</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </RevealSection>

          {faculty.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {faculty.slice(0, 4).map((member, idx) => (
                <RevealSection key={member.id} delay={idx * 0.05}>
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
                        className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500"
                        fallbackLabel={member.initials}
                        fallbackSubtitle={`${member.subject} Department`}
                      />
                    </div>
                    <div className="mt-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--accent-text)]">
                        {member.subject}
                      </p>
                      <h3 className="mt-1 font-editorial text-xl font-medium text-[var(--text)] leading-snug group-hover:text-[var(--accent-text)] transition-colors">
                        {member.displayName}
                      </h3>
                      <p className="mt-1 text-sm text-[var(--text-muted)]">
                        {member.designation || member.experienceText}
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
                <RevealSection key={dept.subject} delay={idx * 0.04}>
                  <div className="border-t border-[var(--border)] pt-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--accent-text)]">
                      {dept.tracks}
                    </p>
                    <h3 className="mt-2 font-editorial text-2xl font-medium text-[var(--text)]">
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
        </div>
      </section>

      {/* 7. VERIFIED RESULTS PREVIEW (Soft Plum Tint #FCF5F9) */}
      <section className="py-16 lg:py-24 bg-[var(--surface-raised)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">
                  Results &amp; Recognition
                </p>
                <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text)] text-balance">
                  Verified, consent-first publishing
                </h2>
                <p className="mt-2.5 text-[15px] text-[var(--text-muted)] leading-relaxed">
                  Only student outcomes backed by scorecard evidence and family consent appear publicly.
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
                        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent-text)]">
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
                We do not display unverified claims or stock testimonials. Student ranks and scores are published here only after supporting exam evidence and written consent are confirmed.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Read Verification Policy</span>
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
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">
                Admissions Open
              </p>
              <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold text-[var(--text)] tracking-tight text-balance leading-[1.12]">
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
                      className="font-medium text-[var(--text)] hover:underline"
                    >
                      Office: {INSTITUTE_CONFIG.officePhone}
                    </a>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <a
                      href={`tel:${INSTITUTE_CONFIG.phone.replace(/\s+/g, '')}`}
                      className="font-medium text-[var(--text)] hover:underline"
                    >
                      {INSTITUTE_CONFIG.phone}
                    </a>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
                  <a
                    href={`mailto:${INSTITUTE_CONFIG.email}`}
                    className="font-medium text-[var(--text)] hover:underline break-all"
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
                    className="font-medium text-[var(--text)] hover:underline"
                  >
                    Watch on YouTube (@SaharInstitute)
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-3">
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--brand-700)] text-white text-sm font-semibold hover:bg-[var(--brand-600)] transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Message on WhatsApp</span>
                    </a>
                  )}
                  <a
                    href={INSTITUTE_CONFIG.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] hover:underline"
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
