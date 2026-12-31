import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import heroJeeStudentImg from '../../assets/images/hero_jee_student_1798555078993.jpg';
import heroNeetStudentImg from '../../assets/images/hero_neet_student_1798555078406.jpg';
import {
  HERO_SLIDE_INTERVAL_MS,
  clampHeroIndex,
  getNextHeroIndex,
  getPrevHeroIndex,
} from '../../lib/heroCarousel';
import type { ProgramType } from '../../lib/types';
import { EASE_SETTLE, EditorialKicker, MagneticWrapper } from '../ui/Primitives';

interface HeroDualPostersProps {
  onEnquire: (program: ProgramType) => void;
  onNavigate?: (path: string) => void;
}

interface PosterSpec {
  id: ProgramType;
  kicker: string;
  shortLabel: string;
  headline: string;
  subtitle: string;
  photoSrc: string;
  photoAlt: string;
  ctaStyle: 'plum' | 'white';
}

const HERO_POSTERS: ReadonlyArray<PosterSpec> = [
  {
    id: 'JEE',
    kicker: 'IIT-JEE · Batla House, Okhla',
    shortLabel: '01 · IIT-JEE',
    headline: 'IIT-JEE Classroom Program',
    subtitle:
      'Concept-first Physics, Chemistry, and Mathematics in small offline batches of 30 students.',
    photoSrc: heroJeeStudentImg,
    photoAlt: 'Focused IIT-JEE student studying Physics at SAHAR Institute in Batla House',
    ctaStyle: 'plum',
  },
  {
    id: 'NEET',
    kicker: 'NEET-UG · Batla House, Okhla',
    shortLabel: '02 · NEET-UG',
    headline: 'NEET-UG Medical Program',
    subtitle:
      'Line-by-line NCERT Biology mastery paired with Chemistry, Physics clinics, and OMR drills.',
    photoSrc: heroNeetStudentImg,
    photoAlt: 'NEET-UG medical aspirant holding NCERT Biology volume at SAHAR Institute',
    ctaStyle: 'white',
  },
];

export function HeroDualPosters({ onEnquire }: HeroDualPostersProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isControlActive, setIsControlActive] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(false);

  const totalSlides = HERO_POSTERS.length;
  const activePoster = HERO_POSTERS[activeIndex] ?? HERO_POSTERS[0];
  const isPaused = isControlActive || isPageHidden || Boolean(shouldReduceMotion);

  const goToSlide = useCallback(
    (index: number) => {
      setActiveIndex(clampHeroIndex(index, totalSlides));
    },
    [totalSlides],
  );

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => getNextHeroIndex(prev, totalSlides));
  }, [totalSlides]);

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => getPrevHeroIndex(prev, totalSlides));
  }, [totalSlides]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => setIsPageHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    if (isPaused || totalSlides <= 1) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => getNextHeroIndex(prev, totalSlides));
    }, HERO_SLIDE_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, isPaused, totalSlides]);

  return (
    <section
      aria-label="IIT-JEE and NEET-UG Classroom Programs"
      aria-roledescription="carousel"
      data-active-poster={activePoster.id}
      data-active-index={activeIndex}
      className="relative w-full overflow-hidden bg-[#1F1A17]"
    >
      <h1 className="sr-only">
        SAHAR INSTITUTE — IIT-JEE and NEET-UG Offline Classroom Coaching in Batla House, Okhla
      </h1>

      <motion.div
        animate={{ x: `-${activeIndex * 100}%` }}
        transition={
          shouldReduceMotion
            ? { duration: 0.01 }
            : { duration: 0.85, ease: EASE_SETTLE }
        }
        className="flex w-full will-change-transform"
      >
        {HERO_POSTERS.map((poster, index) => {
          const isActive = index === activeIndex;
          const isPlumCta = poster.ctaStyle === 'plum';
          const words = poster.headline.split(' ');

          return (
            <article
              key={poster.id}
              aria-hidden={!isActive}
              aria-labelledby={`hero-poster-title-${poster.id}`}
              className="grain-surface group relative w-full shrink-0 overflow-hidden h-[76svh] min-h-[480px] max-h-[640px] md:h-[calc(100svh-4rem)] md:min-h-[540px] md:max-h-[780px] flex flex-col justify-end"
            >
              <img
                src={poster.photoSrc}
                alt={poster.photoAlt}
                data-testid={`hero-photo-${poster.id.toLowerCase()}`}
                decoding="async"
                fetchPriority={index === 0 ? 'high' : 'auto'}
                className="absolute inset-0 z-0 h-full w-full object-cover object-[50%_20%] sm:object-[50%_22%] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.015]"
              />

              {/* Dual editorial scrim: bottom weight for headline + subtle left weight across wide hero */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-[1] ${
                  poster.id === 'NEET'
                    ? 'bg-gradient-to-t from-[#1F1A17]/96 via-[#1F1A17]/68 md:via-[#521242]/48 to-[#1F1A17]/15'
                    : 'bg-gradient-to-t from-[#1F1A17]/96 via-[#1F1A17]/64 md:via-[#1F1A17]/42 to-[#1F1A17]/15'
                }`}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#1F1A17]/75 via-[#1F1A17]/25 to-transparent"
              />

              <div className="relative z-10 w-full max-w-7xl mx-auto px-5 pb-8 pt-16 sm:px-8 sm:pb-10 lg:px-10 lg:pb-14">
                <div className="max-w-2xl">
                  <EditorialKicker dark separator="rule" className="mb-3">
                    {poster.kicker}
                  </EditorialKicker>

                  <h2
                    id={`hero-poster-title-${poster.id}`}
                    className="font-editorial text-[clamp(2rem,4.4vw,4.15rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-white text-balance drop-shadow-xs"
                  >
                    {words.map((word, wordIdx) => (
                      <span
                        key={`${poster.id}-${wordIdx}`}
                        className="inline-block overflow-hidden align-bottom pb-[0.06em] -mb-[0.06em] mr-[0.25em] last:mr-0"
                      >
                        <motion.span
                          className="inline-block"
                          initial={
                            shouldReduceMotion
                              ? { y: '0%', opacity: 1 }
                              : { y: '108%', opacity: 0 }
                          }
                          animate={
                            isActive || shouldReduceMotion
                              ? { y: '0%', opacity: 1 }
                              : { y: '28%', opacity: 0.35 }
                          }
                          transition={
                            shouldReduceMotion
                              ? { duration: 0.01 }
                              : {
                                  duration: 0.68,
                                  delay: isActive ? wordIdx * 0.055 : 0,
                                  ease: EASE_SETTLE,
                                }
                          }
                        >
                          {word}
                        </motion.span>
                      </span>
                    ))}
                  </h2>

                  <p className="mt-3.5 text-sm sm:text-base lg:text-[17px] leading-relaxed text-[#F8ECF4] max-w-xl">
                    {poster.subtitle}
                  </p>

                  <div
                    className="mt-6 flex flex-wrap items-center gap-4"
                    onMouseEnter={() => setIsControlActive(true)}
                    onMouseLeave={() => setIsControlActive(false)}
                  >
                    <MagneticWrapper strength={5}>
                      <button
                        type="button"
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => onEnquire(poster.id)}
                        data-testid={`hero-enquire-${poster.id.toLowerCase()}`}
                        className={`btn-press inline-flex items-center gap-2.5 rounded-lg min-h-[44px] px-6 py-3 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                          isPlumCta
                            ? 'bg-[#8E1F74] text-white hover:bg-[#B74F8E] focus-visible:ring-white focus-visible:ring-offset-[#1F1A17]'
                            : 'bg-white text-[#8E1F74] hover:bg-[#FCF5F9] focus-visible:ring-white focus-visible:ring-offset-[#1F1A17]'
                        }`}
                      >
                        <span>Enquire Now</span>
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                    </MagneticWrapper>

                    {/* Editorial slide switcher & 5-second timing indicator */}
                    <div
                      className="inline-flex items-center gap-2 sm:gap-3"
                      role="group"
                      aria-label="Program poster switcher"
                    >
                      <div className="inline-flex items-center gap-2 rounded-lg bg-[#1F1A17]/65 backdrop-blur-sm border border-white/15 px-2 py-1">
                        {HERO_POSTERS.map((tabPoster, tabIdx) => {
                          const selected = tabIdx === activeIndex;
                          return (
                            <button
                              key={tabPoster.id}
                              type="button"
                              tabIndex={isActive ? 0 : -1}
                              onClick={() => goToSlide(tabIdx)}
                              aria-pressed={selected}
                              aria-label={`Show ${tabPoster.headline} poster`}
                              data-testid={`hero-tab-${tabPoster.id.toLowerCase()}`}
                              className={`relative min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 text-xs font-semibold tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                                selected
                                  ? 'text-white'
                                  : 'text-[#F8ECF4]/70 hover:text-white'
                              }`}
                            >
                              <span>{tabPoster.shortLabel}</span>
                              {selected && (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-2.5 right-2.5 bottom-0.5 h-[2px] rounded-full bg-white/25 overflow-hidden"
                                >
                                  {shouldReduceMotion || isPaused ? (
                                    <span className="block h-full w-full bg-[#E69EC9]" />
                                  ) : (
                                    <motion.span
                                      key={`progress-${activeIndex}-${tabPoster.id}`}
                                      initial={{ scaleX: 0 }}
                                      animate={{ scaleX: 1 }}
                                      transition={{
                                        duration: HERO_SLIDE_INTERVAL_MS / 1000,
                                        ease: 'linear',
                                      }}
                                      style={{ transformOrigin: 'left center' }}
                                      className="block h-full w-full bg-[#E69EC9]"
                                    />
                                  )}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="hidden sm:inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          tabIndex={isActive ? 0 : -1}
                          onClick={handlePrev}
                          aria-label="Previous program poster"
                          data-testid="hero-prev"
                          className="btn-press inline-flex items-center justify-center h-11 w-11 rounded-lg bg-[#1F1A17]/65 backdrop-blur-sm border border-white/15 text-white hover:bg-[#8E1F74] hover:border-[#8E1F74] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          tabIndex={isActive ? 0 : -1}
                          onClick={handleNext}
                          aria-label="Next program poster"
                          data-testid="hero-next"
                          className="btn-press inline-flex items-center justify-center h-11 w-11 rounded-lg bg-[#1F1A17]/65 backdrop-blur-sm border border-white/15 text-white hover:bg-[#8E1F74] hover:border-[#8E1F74] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </motion.div>
    </section>
  );
}
