import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import heroJeeStudentImg from '../../assets/images/hero_jee_student_1798555078993.jpg';
import heroNeetStudentImg from '../../assets/images/hero_neet_student_1798555078406.jpg';
import { EASE_SETTLE } from '../ui/Primitives';
import type { ProgramType } from '../../lib/types';

interface HeroDualPostersProps {
  onEnquire: (program: ProgramType) => void;
  onNavigate?: (path: string) => void;
}

interface PosterSpec {
  id: ProgramType;
  headline: string;
  photoSrc: string;
  photoAlt: string;
  ctaStyle: 'plum' | 'white';
}

const HERO_POSTERS: ReadonlyArray<PosterSpec> = [
  {
    id: 'JEE',
    headline: 'IIT-JEE Classroom Program',
    photoSrc: heroJeeStudentImg,
    photoAlt: 'Focused IIT-JEE student studying Physics at SAHAR Institute in Batla House',
    ctaStyle: 'plum',
  },
  {
    id: 'NEET',
    headline: 'NEET-UG Medical Program',
    photoSrc: heroNeetStudentImg,
    photoAlt: 'NEET-UG medical aspirant holding NCERT Biology volume at SAHAR Institute',
    ctaStyle: 'white',
  },
];

export function HeroDualPosters({ onEnquire }: HeroDualPostersProps) {
  return (
    <section
      aria-label="IIT-JEE and NEET-UG Classroom Programs"
      className="w-full bg-[#1F1A17]"
    >
      <h1 className="sr-only">
        SAHAR INSTITUTE — IIT-JEE and NEET-UG Offline Classroom Coaching in Batla House, Okhla
      </h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-0 w-full">
        {HERO_POSTERS.map((poster, index) => {
          const isPlumCta = poster.ctaStyle === 'plum';

          return (
            <motion.article
              key={poster.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.55, delay: index * 0.08, ease: EASE_SETTLE }}
              aria-labelledby={`hero-poster-title-${poster.id}`}
              className={`group relative overflow-hidden h-[56svh] min-h-[370px] max-h-[480px] md:h-[calc(100svh-4rem)] md:min-h-[480px] md:max-h-[760px] flex flex-col justify-end ${
                index === 0 ? 'md:border-r md:border-white/15' : ''
              }`}
            >
              <img
                src={poster.photoSrc}
                alt={poster.photoAlt}
                data-testid={`hero-photo-${poster.id.toLowerCase()}`}
                decoding="async"
                fetchPriority="high"
                className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              />

              {/* Editorial dark gradient scrim preserving natural highlights at top and high text contrast below */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 ${
                  poster.id === 'NEET'
                    ? 'bg-gradient-to-t from-[#1F1A17]/92 via-[#521242]/45 to-[#1F1A17]/10'
                    : 'bg-gradient-to-t from-[#1F1A17]/92 via-[#1F1A17]/40 to-[#1F1A17]/10'
                }`}
              />

              <div className="relative z-10 px-6 pb-8 pt-16 sm:px-10 sm:pb-10 lg:px-14 lg:pb-12">
                <h2
                  id={`hero-poster-title-${poster.id}`}
                  className="font-editorial text-[clamp(1.85rem,3vw,3.15rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-white text-balance max-w-md drop-shadow-xs"
                >
                  {poster.headline}
                </h2>

                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => onEnquire(poster.id)}
                    data-testid={`hero-enquire-${poster.id.toLowerCase()}`}
                    className={`inline-flex items-center gap-2.5 rounded-lg px-6 py-3 text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98] ${
                      isPlumCta
                        ? 'bg-[#8E1F74] text-white hover:bg-[#B74F8E] focus-visible:ring-white focus-visible:ring-offset-[#1F1A17]'
                        : 'bg-white text-[#8E1F74] hover:bg-[#FCF5F9] focus-visible:ring-white focus-visible:ring-offset-[#1F1A17]'
                    }`}
                  >
                    <span>Enquire Now</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
