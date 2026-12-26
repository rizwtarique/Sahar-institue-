import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Youtube,
} from 'lucide-react';
import { AdmissionEnquiryForm } from '../components/forms/AdmissionEnquiryForm';
import {
  EASE_SETTLE,
  FilterTabs,
  RevealSection,
  SafeImage,
  SectionHeading,
} from '../components/ui/Primitives';
import { OptimizedImage } from '../components/ui/OptimizedImage';
import { ProspectusBanner } from '../components/public/ProspectusBanner';
import { GoogleReviewsSection } from '../components/public/GoogleReviewsSection';
import { INSTITUTE_CONFIG } from '../lib/config';
import { ACADEMIC_DEPARTMENTS, HERO_MEDIA, INSTITUTE_FAQS } from '../lib/seedData';
import { buildWhatsAppUrl } from '../lib/validation';
import type { FacultyMember, Notice, PublicResult } from '../lib/types';
import type { GoogleReviewsPayload, ProspectusRecord } from '../lib/advancedTypes';

interface HomePageProps {
  faculty: FacultyMember[];
  results: PublicResult[];
  notices: Notice[];
  prospectus?: ProspectusRecord | null;
  googleReviews?: GoogleReviewsPayload | null;
  onNavigate: (path: string) => void;
}

const TRACK_STRIP = [
  {
    code: '01',
    title: 'IIT-JEE Track',
    meta: 'Main & Advanced · Classes 11–12',
    path: '/courses/jee',
  },
  {
    code: '02',
    title: 'NEET-UG Track',
    meta: 'NCERT-first Medical · Classes 11–12',
    path: '/courses/neet',
  },
  {
    code: '03',
    title: 'JEE Dropper Batch',
    meta: 'Focused 1-Year Sprint · Repeaters',
    path: '/courses/jee',
  },
  {
    code: '04',
    title: 'NEET Dropper Batch',
    meta: 'Intensive 1-Year Sprint · Repeaters',
    path: '/courses/neet',
  },
];

const METHODOLOGY_STEPS = [
  {
    num: '01',
    title: 'Structured Classroom Teaching',
    body: 'Concept-first offline lectures designed around NCERT fundamentals before advancing into JEE and NEET problem depth.',
  },
  {
    num: '02',
    title: 'Daily Practice & Doubt Desk',
    body: 'Every topic pairs with targeted practice sheets (DPPs) and next-day review so weak concepts never accumulate.',
  },
  {
    num: '03',
    title: 'Periodic OMR & CBT Testing',
    body: 'Bi-weekly part tests and full-syllabus mock papers train speed, stamina, and negative-mark discipline.',
  },
  {
    num: '04',
    title: 'Parent & Student Mentorship',
    body: 'Attendance updates, test progress, and feedback are shared directly with parents through scheduled review calls.',
  },
];

export function HomePage({
  faculty,
  results,
  notices,
  prospectus,
  googleReviews,
  onNavigate,
}: HomePageProps) {
  const [resultFilter, setResultFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const filteredResults =
    resultFilter === 'ALL' ? results : results.filter((r) => r.program === resultFilter);

  const featuredNotice = notices[0];
  const waUrl = INSTITUTE_CONFIG.whatsapp
    ? buildWhatsAppUrl(
        INSTITUTE_CONFIG.whatsapp,
        'Hello Sahar Institute, I would like to enquire about JEE / NEET classroom batches in Batla House.',
      )
    : '';

  return (
    <div className="bg-white">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#F7F3FF] via-white to-white hero-grid-surface border-b border-[#E8E3EF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left Copy Column */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE_SETTLE }}
              className="lg:col-span-7 flex flex-col justify-center"
            >
              <p className="text-sm font-semibold text-[#5420B8] mb-3">
                Offline JEE &amp; NEET Coaching · Batla House, Okhla, Delhi
              </p>

              <h1 className="font-display text-[clamp(2.35rem,4.5vw,3.9rem)] font-extrabold leading-[1.08] tracking-[-0.02em] text-[#171321] text-balance">
                Focused classroom coaching built for{' '}
                <span className="text-[#5420B8] underline decoration-[#C4B5FD] decoration-4 underline-offset-8">
                  real rank discipline
                </span>
              </h1>

              <p className="mt-5 text-base sm:text-lg text-[#6B6675] leading-relaxed max-w-xl">
                SAHAR INSTITUTE trains engineering and medical aspirants through disciplined offline
                lectures, daily practice sheets, scheduled mock testing, and direct faculty mentoring.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <a
                  href="#enquire"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] focus-visible:ring-offset-2"
                >
                  <span>Book Free Counselling</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('/courses')}
                  className="inline-flex items-center gap-1.5 px-0 sm:px-3 py-3 text-sm font-semibold text-[#171321] hover:text-[#5420B8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Explore Programs</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {featuredNotice && (
                <div className="mt-8 pt-5 border-t border-[#E8E3EF] flex items-center gap-3 text-sm text-[#6B6675] max-w-xl">
                  <span className="font-semibold text-[#5420B8] whitespace-nowrap shrink-0">Notice</span>
                  <span aria-hidden="true" className="text-[#C4B5FD]">·</span>
                  <span className="truncate">{featuredNotice.title}</span>
                </div>
              )}
            </motion.div>

            {/* Right Visual Column */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.62, delay: 0.08, ease: EASE_SETTLE }}
              className="lg:col-span-5 relative flex items-stretch"
            >
              <div className="relative w-full min-h-[340px] lg:min-h-[430px] rounded-2xl overflow-hidden bg-[#EDE5FF] border border-[#E8E3EF]">
                <SafeImage
                  src={HERO_MEDIA.studentPortrait}
                  alt="JEE and NEET student preparing with Physics textbook at SAHAR INSTITUTE"
                  className="w-full h-full object-cover object-top"
                  fallbackLabel="SAHAR INSTITUTE"
                />

                {/* Quiet editorial rhythm overlay inspired by EduStream */}
                <div className="absolute left-4 right-4 bottom-4 rounded-xl bg-white/95 backdrop-blur-md border border-[#E8E3EF] p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-[#6B6675]">Weekly Study Rhythm</p>
                      <p className="font-display text-sm font-bold text-[#171321] mt-0.5">
                        Classes · DPP Review · Doubt Desk · Mock Test
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/courses')}
                      className="text-xs font-semibold text-[#5420B8] hover:text-[#6D28D9] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View Programs
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* 4-Column Track Strip below hero split */}
          <div className="mt-10 pt-8 border-t border-[#E8E3EF] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-[#E8E3EF]">
            {TRACK_STRIP.map((track) => (
              <button
                key={track.code}
                type="button"
                onClick={() => onNavigate(track.path)}
                className="group text-left lg:px-6 first:lg:pl-0 last:lg:pr-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] rounded-md"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-medium text-[#5420B8] tabular-nums">
                    {track.code}
                  </span>
                  <ArrowUpRight
                    className="h-4 w-4 text-[#6B6675] group-hover:text-[#5420B8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 font-display text-base font-bold text-[#171321] group-hover:text-[#5420B8] transition-colors">
                  {track.title}
                </p>
                <p className="mt-1 text-xs text-[#6B6675]">{track.meta}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ASYMMETRIC PROGRAMS BENTO */}
      <section className="py-16 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <SectionHeading
              kicker="Academic Programs"
              title="Structured offline tracks for every stage"
              description="Inspired by proven classroom coaching systems—built around small batches, NCERT clarity, and regular exam-simulation practice."
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('/courses')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9] cursor-pointer whitespace-nowrap"
                >
                  <span>View all programs</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              }
            />
          </RevealSection>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Marquee JEE Card */}
            <RevealSection className="lg:col-span-7">
              <div className="h-full rounded-2xl border border-[#E8E3EF] bg-[#FAF8FE] p-7 sm:p-8 flex flex-col justify-between hover:border-[#C4B5FD] transition-colors">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#6B6675] mb-3">
                    <span className="font-semibold text-[#5420B8]">IIT-JEE</span>
                    <span aria-hidden="true">·</span>
                    <span>Classes 11, 12 &amp; Dropper</span>
                    <span aria-hidden="true">·</span>
                    <span>Offline Classroom</span>
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#171321] tracking-tight">
                    Engineering entrance depth with board alignment
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-[#6B6675] leading-relaxed max-w-lg">
                    Physics, Chemistry, and Mathematics delivered through multi-step derivation lectures,
                    daily practice workbooks, and CBT-style periodic evaluations.
                  </p>
                  <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#171321]">
                    <li className="border-t border-[#E8E3EF] pt-3">Two-Year Class 11–12 Track</li>
                    <li className="border-t border-[#E8E3EF] pt-3">One-Year Dropper Sprint</li>
                    <li className="border-t border-[#E8E3EF] pt-3">Bi-weekly Part Tests</li>
                    <li className="border-t border-[#E8E3EF] pt-3">After-class Doubt Desk</li>
                  </ul>
                </div>
                <div className="mt-8 flex items-center justify-between pt-4 border-t border-[#E8E3EF]">
                  <span className="text-xs text-[#6B6675]">Batches confirmed during counselling</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/courses/jee')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9] cursor-pointer whitespace-nowrap"
                  >
                    <span>Explore JEE</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </RevealSection>

            {/* Right Stack: NEET + Dropper Sprint */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              <RevealSection delay={0.06} className="flex-1">
                <div className="h-full rounded-2xl border border-[#E8E3EF] bg-white p-7 flex flex-col justify-between hover:border-[#C4B5FD] transition-colors">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#6B6675] mb-2">
                      <span className="font-semibold text-[#5420B8]">NEET-UG</span>
                      <span aria-hidden="true">·</span>
                      <span>Medical Track</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#171321]">
                      NCERT mastery with timed OMR mock practice
                    </h3>
                    <p className="mt-2.5 text-sm text-[#6B6675] leading-relaxed">
                      Focused Botany, Zoology, Chemistry, and Physics clinics engineered for high accuracy
                      and negative-mark discipline.
                    </p>
                  </div>
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => onNavigate('/courses/neet')}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9] cursor-pointer"
                    >
                      <span>Explore NEET</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </RevealSection>

              <RevealSection delay={0.1} className="flex-1">
                <div className="h-full rounded-2xl border border-[#E8E3EF] bg-white p-7 flex flex-col justify-between hover:border-[#C4B5FD] transition-colors">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#6B6675] mb-2">
                      <span className="font-semibold text-[#5420B8]">Dropper / Repeater</span>
                      <span aria-hidden="true">·</span>
                      <span>1-Year Intensive</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#171321] text-balance">
                      Dedicated sprint batches for Class 12 pass students
                    </h3>
                    <p className="mt-2.5 text-sm text-[#6B6675] leading-relaxed">
                      Rapid full-syllabus revision, previous-year question clinics, and frequent mock
                      tests engineered for serious JEE and NEET repeaters.
                    </p>
                  </div>
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => onNavigate('/courses')}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9] cursor-pointer"
                    >
                      <span>View Dropper Tracks</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </RevealSection>
            </div>
          </div>
        </div>
      </section>

      {/* DARK CONTRAST METHODOLOGY SECTION (EduStream-inspired rhythm) */}
      <section className="py-16 lg:py-24 bg-[#171321] text-white dark-grid-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <SectionHeading
              dark
              kicker="Teaching System"
              title="A repeatable study loop that replaces guesswork"
              description="Students perform best when teaching, practice sheets, testing, and mentorship follow one predictable weekly cadence."
            />
          </RevealSection>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 divide-y divide-white/12 border-t border-b border-white/12">
              {METHODOLOGY_STEPS.map((step, i) => (
                <RevealSection key={step.num} delay={i * 0.05}>
                  <div className="py-6 flex items-start gap-5">
                    <span className="font-mono text-sm text-[#C4B5FD] tabular-nums pt-0.5 shrink-0">
                      {step.num}
                    </span>
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">{step.title}</h3>
                      <p className="mt-1.5 text-sm text-[#D6D0E3] leading-relaxed max-w-lg">
                        {step.body}
                      </p>
                    </div>
                  </div>
                </RevealSection>
              ))}
            </div>

            {/* Clean Architectural SVG Testing Cycle Graphic */}
            <RevealSection delay={0.12} className="lg:col-span-5">
              <div className="rounded-2xl border border-white/15 bg-[#221B33] p-6 sm:p-7">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <p className="text-xs text-[#C4B5FD] font-medium">Illustrative Test Cycle</p>
                    <h3 className="font-display text-lg font-bold text-white mt-0.5">
                      Assessment &amp; Revision Flow
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-[#D6D0E3] tabular-nums">Monthly</span>
                </div>

                <svg viewBox="0 0 360 175" className="w-full h-auto" role="img" aria-label="Monthly test and revision progression diagram">
                  <line x1="24" y1="140" x2="336" y2="140" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
                  <line x1="24" y1="95" x2="336" y2="95" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" strokeWidth="1" />
                  <line x1="24" y1="50" x2="336" y2="50" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" strokeWidth="1" />

                  <rect x="44" y="96" width="44" height="44" rx="6" fill="rgba(196,181,253,0.35)" />
                  <rect x="118" y="76" width="44" height="64" rx="6" fill="rgba(167,139,250,0.55)" />
                  <rect x="192" y="56" width="44" height="84" rx="6" fill="#7C3AED" />
                  <rect x="266" y="34" width="44" height="106" rx="6" fill="#C4B5FD" />

                  <path
                    d="M66 90 L140 70 L214 50 L288 28"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="66" cy="90" r="3.5" fill="#FFFFFF" />
                  <circle cx="140" cy="70" r="3.5" fill="#FFFFFF" />
                  <circle cx="214" cy="50" r="3.5" fill="#FFFFFF" />
                  <circle cx="288" cy="28" r="3.5" fill="#FFFFFF" />

                  <text x="66" y="160" textAnchor="middle" fill="#D6D0E3" fontSize="11">Week 1</text>
                  <text x="140" y="160" textAnchor="middle" fill="#D6D0E3" fontSize="11">Week 2</text>
                  <text x="214" y="160" textAnchor="middle" fill="#D6D0E3" fontSize="11">Week 3</text>
                  <text x="288" y="160" textAnchor="middle" fill="#D6D0E3" fontSize="11">Week 4</text>
                </svg>

                <div className="mt-5 pt-4 border-t border-white/12 grid grid-cols-3 gap-4 text-left">
                  <div>
                    <p className="font-display text-sm font-bold text-white">DPPs</p>
                    <p className="text-xs text-[#D6D0E3] mt-0.5">Daily sets</p>
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-white">Tests</p>
                    <p className="text-xs text-[#D6D0E3] mt-0.5">Scheduled</p>
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-white">Reviews</p>
                    <p className="text-xs text-[#D6D0E3] mt-0.5">Error log</p>
                  </div>
                </div>
              </div>
            </RevealSection>
          </div>
        </div>
      </section>

      {/* CAMPUS SPOTLIGHT */}
      <section className="py-16 lg:py-24 bg-[#FAF8FE] border-b border-[#E8E3EF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <RevealSection className="lg:col-span-7">
              <div className="rounded-2xl overflow-hidden border border-[#E8E3EF] aspect-16/10 bg-[#EDE5FF]">
                <SafeImage
                  src={HERO_MEDIA.classroomWide}
                  alt="SAHAR INSTITUTE offline classroom hall in bright daylight"
                  className="w-full h-full object-cover"
                  fallbackLabel="Classroom Campus"
                />
              </div>
            </RevealSection>

            <RevealSection delay={0.08} className="lg:col-span-5">
              <p className="text-sm font-semibold text-[#5420B8] mb-2">Batla House Campus</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#171321] tracking-tight text-balance">
                Built for distraction-free offline learning
              </h2>
              <p className="mt-4 text-[15px] text-[#6B6675] leading-relaxed">
                Online videos alone rarely keep a teenager consistent for 18 months. Our classroom
                routine brings students into a focused academic environment with real peer energy,
                structured attendance, and face-to-face teacher feedback.
              </p>
              <div className="mt-6 flex flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('/gallery')}
                  className="px-5 py-2.5 rounded-lg bg-[#171321] text-white text-sm font-semibold hover:bg-[#241C35] transition-colors cursor-pointer"
                >
                  View Campus Gallery
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/about')}
                  className="px-4 py-2.5 text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9] cursor-pointer"
                >
                  About Sahar Institute
                </button>
              </div>
            </RevealSection>
          </div>
        </div>
      </section>

      {/* FACULTY PREVIEW */}
      <section className="py-16 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <SectionHeading
              kicker="Our Faculty"
              title="Subject specialists who stay accessible"
              description={
                faculty.length > 0
                  ? 'Learn directly from our senior classroom faculty across Physics, Chemistry, Biology, and Mathematics for Classes 11, 12, and Droppers.'
                  : 'Core offline departments built around Physics, Chemistry, Mathematics, and Biology for JEE and NEET students (Classes 11, 12 & Droppers).'
              }
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('/faculty')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9] cursor-pointer whitespace-nowrap"
                >
                  <span>Full faculty directory</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              }
            />
          </RevealSection>

          {faculty.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {faculty.slice(0, 4).map((member, idx) => (
                <RevealSection key={member.id} delay={idx * 0.05}>
                  <button
                    type="button"
                    onClick={() => onNavigate('/faculty')}
                    className="w-full h-full text-left group rounded-xl border border-[#E8E3EF] bg-white overflow-hidden hover:border-[#C4B5FD] transition-colors flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8]"
                  >
                    <div className="aspect-square bg-[#F7F3FF] overflow-hidden border-b border-[#E8E3EF]">
                      <OptimizedImage
                        src={member.photoUrl}
                        thumbSrc={member.photoThumbUrl}
                        detailSrc={member.photoDetailUrl}
                        blurDataUrl={member.photoBlurUrl}
                        alt={member.displayName}
                        variant="card"
                        loading="lazy"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 280px"
                        className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                        fallbackLabel={member.initials}
                        fallbackSubtitle={`${member.subject} Department`}
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col">
                      <p className="text-xs text-[#5420B8] font-medium">{member.subject}</p>
                      <h3 className="mt-1 font-display text-base font-bold text-[#171321] leading-snug">
                        {member.displayName}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-[#171321]/80">
                        {member.designation || member.experienceText}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6B6675]">{member.qualification}</p>
                    </div>
                  </button>
                </RevealSection>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {ACADEMIC_DEPARTMENTS.map((dept, idx) => (
                <RevealSection key={dept.subject} delay={idx * 0.04}>
                  <div className="h-full rounded-xl border border-[#E8E3EF] bg-[#FAF8FE] p-6 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-semibold text-[#5420B8]">{dept.tracks}</p>
                      <h3 className="mt-2 font-display text-xl font-bold text-[#171321]">
                        {dept.subject}
                      </h3>
                      <p className="mt-2 text-sm text-[#6B6675] leading-relaxed">{dept.focus}</p>
                    </div>
                    <p className="mt-5 pt-3 border-t border-[#E8E3EF] text-xs text-[#6B6675]">
                      Meet faculty during campus counselling
                    </p>
                  </div>
                </RevealSection>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* VERIFIED RESULTS PREVIEW */}
      <section className="py-16 lg:py-24 bg-[#FAF8FE] border-t border-b border-[#E8E3EF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <SectionHeading
              kicker="Results & Recognition"
              title="Built for verified, permission-first publishing"
              description="Only entries with supporting evidence and student/guardian consent are published here."
              action={
                results.length > 0 ? (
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
                ) : undefined
              }
            />
          </RevealSection>

          {filteredResults.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredResults.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#E8E3EF] bg-white p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start gap-3">
                      <div className="h-12 w-12 rounded-lg overflow-hidden border border-[#E8E3EF] bg-[#F7F3FF] shrink-0">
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
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between text-xs text-[#6B6675]">
                          <span className="font-semibold text-[#5420B8]">{item.program}</span>
                          <span className="font-mono tabular-nums">{item.examYear}</span>
                        </div>
                        <p className="mt-1 font-display text-lg font-bold text-[#171321] tabular-nums">
                          {item.rankOrScore}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 text-sm font-semibold text-[#171321]">
                      {item.studentDisplayName}
                    </p>
                    {item.percentile && (
                      <p className="text-xs font-medium text-[#5420B8] mt-0.5">{item.percentile}</p>
                    )}
                    {item.achievement && (
                      <p className="mt-1.5 text-xs text-[#6B6675] leading-relaxed">
                        {item.achievement}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#E8E3EF] flex items-center gap-1.5 text-xs text-[#6B6675]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#5420B8]" aria-hidden="true" />
                    <span>Evidence &amp; consent confirmed</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#E8E3EF] bg-white p-7 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start gap-4 max-w-2xl">
                <ShieldCheck className="h-6 w-6 text-[#5420B8] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[#171321]">
                    Verified student outcomes are published here
                  </h3>
                  <p className="mt-1.5 text-sm text-[#6B6675] leading-relaxed">
                    We do not display unverified claims or stock testimonials. Student ranks and
                    scores are posted only after supporting exam evidence and written consent are
                    confirmed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="px-5 py-2.5 rounded-lg border border-[#E8E3EF] bg-[#FAF8FE] text-sm font-semibold text-[#171321] hover:bg-[#F7F3FF] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Read Verification Policy
              </button>
            </div>
          )}
        </div>
      </section>

      {/* FAQ SECTION */}
      <section className="py-16 lg:py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <SectionHeading
              kicker="Common Questions"
              title="Straight answers for students and parents"
            />
          </RevealSection>

          <div className="divide-y divide-[#E8E3EF] border-t border-b border-[#E8E3EF]">
            {INSTITUTE_FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] rounded"
                  >
                    <span className="font-display text-base font-semibold text-[#171321]">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 text-[#6B6675] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#5420B8]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: EASE_SETTLE }}
                        className="overflow-hidden"
                      >
                        <p className="pb-5 text-sm text-[#6B6675] leading-relaxed">
                          {faq.answer}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ADMISSION ENQUIRY + LOCATION */}
      <section id="enquire" className="py-16 lg:py-24 bg-[#F7F3FF] border-t border-[#E8E3EF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <RevealSection className="lg:col-span-5">
              <p className="text-sm font-semibold text-[#5420B8] mb-2">Admissions Open</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#171321] tracking-tight text-balance">
                Start with a clear counselling call
              </h2>
              <p className="mt-4 text-[15px] text-[#6B6675] leading-relaxed">
                No pushy promises—just honest guidance on choosing between JEE and NEET tracks for
                Classes 11, 12, and Droppers, understanding daily study load, and checking current
                batch availability.
              </p>

              <div className="mt-8 space-y-4 border-t border-[#E2D6FF] pt-6 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-[#5420B8] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#171321]">Batla House, Okhla, Delhi</p>
                    <p className="text-xs text-[#6B6675] mt-0.5">
                      {INSTITUTE_CONFIG.addressLine}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-[#5420B8] shrink-0" aria-hidden="true" />
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <a
                      href={`tel:${INSTITUTE_CONFIG.officePhone.replace(/[^0-9+]/g, '')}`}
                      className="font-mono text-sm font-medium text-[#171321] hover:text-[#5420B8] tabular-nums"
                    >
                      Office: {INSTITUTE_CONFIG.officePhone}
                    </a>
                    <span aria-hidden="true" className="text-[#C4B5FD]">·</span>
                    <a
                      href={`tel:${INSTITUTE_CONFIG.phone.replace(/\s+/g, '')}`}
                      className="font-mono text-sm font-medium text-[#171321] hover:text-[#5420B8] tabular-nums"
                    >
                      {INSTITUTE_CONFIG.phone}
                    </a>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-[#5420B8] shrink-0" aria-hidden="true" />
                  <a
                    href={`mailto:${INSTITUTE_CONFIG.email}`}
                    className="text-sm font-medium text-[#171321] hover:text-[#5420B8] break-all"
                  >
                    {INSTITUTE_CONFIG.email}
                  </a>
                </div>
                <div className="flex items-center gap-3">
                  <Youtube className="h-4 w-4 text-[#DC2626] shrink-0" aria-hidden="true" />
                  <a
                    href={INSTITUTE_CONFIG.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-[#171321] hover:text-[#5420B8]"
                  >
                    Watch on YouTube (@SaharInstitute)
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#15803D]/30 bg-white text-[#15803D] text-sm font-semibold hover:bg-[#15803D]/5 transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Message Admissions on WhatsApp</span>
                    </a>
                  )}
                  <a
                    href={INSTITUTE_CONFIG.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9]"
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </RevealSection>

            <RevealSection delay={0.08} className="lg:col-span-7">
              <AdmissionEnquiryForm sourcePage="/" />
            </RevealSection>
          </div>
        </div>
      </section>

      {prospectus && prospectus.published && !prospectus.isArchived && (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <ProspectusBanner prospectus={prospectus} />
        </section>
      )}

      <GoogleReviewsSection data={googleReviews} />
    </div>
  );
}
