import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  GraduationCap,
  Menu,
  MessageCircle,
  Phone,
  UserCheck,
  X,
} from 'lucide-react';
import { getActiveNavIndex, type NavLinkItem } from '../../lib/gooeyNav';
import { INSTITUTE_CONFIG } from '../../lib/config';
import { buildWhatsAppUrl } from '../../lib/validation';
import { BrandMark, EASE_SETTLE, MagneticWrapper } from '../ui/Primitives';
import { ThemeToggle } from '../ui/DawnUI';
import { FlowingMenu, type FlowingMenuItem } from '../ui/FlowingMenu';
import { GooeyNav } from './GooeyNav';

interface SiteHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const NAV_LINKS: ReadonlyArray<NavLinkItem> = [
  { label: 'Courses', href: '/courses' },
  { label: 'Faculty', href: '/faculty' },
  { label: 'Results', href: '/results' },
  { label: 'Success', href: '/success-stories' },
  { label: 'Gallery', href: '/gallery' },
  { label: 'Contact', href: '/contact' },
];

const OVERLAY_META: Record<string, { meta: string; index: string; marquee?: string }> = {
  '/courses': { index: '01', meta: 'IIT-JEE & NEET-UG Batches', marquee: 'Courses · Classes 11, 12 & Droppers' },
  '/faculty': { index: '02', meta: 'Senior Educators & Staff', marquee: 'Our Faculty · Subject Specialists' },
  '/results': { index: '03', meta: 'Ranks & Exam Outcomes', marquee: 'Results · Student Outcomes' },
  '/success-stories': { index: '04', meta: 'Student Journeys', marquee: 'Success Stories · Batla House' },
  '/gallery': { index: '05', meta: 'Classrooms & Campus Life', marquee: 'Gallery · Batla House Campus' },
  '/about': { index: '06', meta: 'Mission & Methodology', marquee: 'About Sahar Institute' },
  '/contact': { index: '07', meta: 'Visit & Counselling Desk', marquee: 'Contact · Okhla, New Delhi' },
};

export function SiteHeader({ currentPath, onNavigate }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLink = (path: string) => {
    setMenuOpen(false);
    onNavigate(path);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const activeNavIndex = getActiveNavIndex(currentPath, NAV_LINKS);

  const isActive = (path: string) => {
    if (path === '/' || path === '/faculty') {
      return currentPath === path;
    }
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  const primaryMenuItems: FlowingMenuItem[] = [
    ...NAV_LINKS.slice(0, 5),
    { label: 'About', href: '/about' },
    NAV_LINKS[5],
  ].map((item) => ({
    id: item.href,
    label: item.label,
    href: item.href,
    index: OVERLAY_META[item.href]?.index,
    meta: OVERLAY_META[item.href]?.meta,
    marqueeText: OVERLAY_META[item.href]?.marquee,
    active: isActive(item.href),
    onClick: () => handleLink(item.href),
  }));

  const portalMenuItems: FlowingMenuItem[] = [
    {
      id: '/student/login',
      label: 'Student Portal',
      href: '/student/login',
      marqueeText: 'Student Portal · Classes, CBT & Results',
      icon: GraduationCap,
      active: currentPath.startsWith('/student'),
      onClick: () => handleLink('/student/login'),
    },
    {
      id: '/faculty/login',
      label: 'Faculty Portal',
      href: '/faculty/login',
      marqueeText: 'Faculty Portal · Attendance & Evaluation',
      icon: UserCheck,
      active: currentPath.startsWith('/faculty/'),
      onClick: () => handleLink('/faculty/login'),
    },
  ];

  const waUrl = INSTITUTE_CONFIG.whatsapp
    ? buildWhatsAppUrl(
        INSTITUTE_CONFIG.whatsapp,
        'Hello Sahar Institute, I would like to enquire about JEE / NEET classroom batches.',
      )
    : '';

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/70 dark:bg-[#161210]/70 backdrop-blur-xl backdrop-saturate-150 border-b border-[var(--border)]/80 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Clean Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleLink('/');
            }}
            className="inline-flex items-center gap-2.5 min-h-[44px] sm:min-h-0 text-[var(--text)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] rounded-md"
          >
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="font-display text-sm sm:text-[15px] font-extrabold tracking-tight text-[var(--brand-700)] dark:text-[var(--text)]">
              SAHAR INSTITUTE
            </span>
          </a>

          {/* Zone 2: React Bits GooeyNav with liquid plum capsule & particle splash */}
          <GooeyNav
            items={NAV_LINKS}
            activeIndex={activeNavIndex}
            onNavigate={(href) => handleLink(href)}
            animationTime={550}
            particleCount={14}
            particleDistances={[44, 8]}
            particleR={85}
            timeVariance={240}
            ariaLabel="Primary navigation"
            className="hidden lg:inline-flex gooey-nav-glass"
          />

          {/* Zone 3: ThemeToggle, Primary CTA & Full FlowingMenu Trigger */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <ThemeToggle variant="pill" />

            <div className="hidden sm:inline-flex">
              <MagneticWrapper strength={4}>
                <button
                  type="button"
                  onClick={() => handleLink('/admissions')}
                  className="btn-press inline-flex items-center justify-center px-5 h-9 text-sm font-semibold text-white bg-[var(--brand-700)] rounded-lg hover:bg-[var(--brand-600)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
                >
                  Enquire Now
                </button>
              </MagneticWrapper>
            </div>

            <button
              type="button"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="sahar-flowing-menu-overlay"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="btn-press inline-flex items-center justify-center gap-1.5 h-11 lg:h-9 px-3 rounded-lg border border-[var(--border)] bg-white/75 dark:bg-[var(--surface)]/80 backdrop-blur-md text-[var(--text)] hover:border-[var(--brand-700)]/45 hover:bg-[var(--surface-raised)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)]"
            >
              {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
              <span className="hidden sm:inline text-xs font-semibold tracking-wide">Menu</span>
            </button>
          </div>
        </div>
      </header>

      {/* Full-Viewport Editorial FlowingMenu Overlay (rendered outside <header> to avoid backdrop-filter clipping) */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="sahar-flowing-menu-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Full site navigation menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_SETTLE }}
            className="fixed inset-0 z-50 bg-[#1F1A17] text-[#FCF5F9] flex flex-col overflow-hidden"
          >
            {/* Top Bar inside Overlay */}
            <div className="shrink-0 h-16 px-4 sm:px-6 lg:px-8 border-b border-white/12 flex items-center justify-between gap-4">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  handleLink('/');
                }}
                className="inline-flex items-center gap-2.5 text-white whitespace-nowrap shrink-0"
              >
                <BrandMark className="h-7 w-7 shrink-0" />
                <span className="font-display text-sm sm:text-[15px] font-extrabold tracking-tight">
                  SAHAR INSTITUTE
                </span>
              </a>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-white/20 text-white hover:bg-white/10 transition-colors text-xs font-semibold cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* Main Scrollable Content */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 12, opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_SETTLE }}
              className="flex-1 overflow-y-auto"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                <div className="lg:col-span-8">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E69EC9] mb-4 px-4 sm:px-6 lg:px-8">
                    Explore Sahar Institute
                  </p>
                  <FlowingMenu
                    items={primaryMenuItems}
                    variant="showcase"
                    tone="dark"
                    asNav
                    ariaLabel="Full site navigation"
                    speed={17}
                  />
                </div>

                <div className="lg:col-span-4 space-y-8 lg:pt-1">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E69EC9] mb-3 px-2">
                      Portals &amp; Sign In
                    </p>
                    <FlowingMenu
                      items={portalMenuItems}
                      variant="compact"
                      tone="dark"
                      asNav
                      ariaLabel="Portal sign in links"
                      speed={14}
                    />
                  </div>

                  <div className="px-2 space-y-4 border-t border-white/12 pt-6">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#D8B9CC]">Appearance</span>
                      <ThemeToggle variant="segmented" />
                    </div>

                    <div className="space-y-1.5 text-sm text-[#F8ECF4]">
                      <p className="font-semibold text-white">Batla House, Okhla, New Delhi</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums text-xs text-[#D8B9CC]">
                        <a
                          href={`tel:${INSTITUTE_CONFIG.officePhone.replace(/[^0-9+]/g, '')}`}
                          className="inline-flex items-center gap-1 hover:text-white transition-colors"
                        >
                          <Phone className="h-3 w-3" aria-hidden="true" />
                          <span>{INSTITUTE_CONFIG.officePhone}</span>
                        </a>
                        <span aria-hidden="true">·</span>
                        <a
                          href={`tel:${INSTITUTE_CONFIG.phone.replace(/\s+/g, '')}`}
                          className="hover:text-white transition-colors"
                        >
                          {INSTITUTE_CONFIG.phone}
                        </a>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => handleLink('/admissions')}
                        className="flex-1 min-w-[140px] min-h-[44px] px-4 py-2.5 rounded-lg bg-[#8E1F74] hover:bg-[#B74F8E] text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Enquire Now
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg border border-white/20 text-white text-sm font-semibold hover:bg-white/10 transition-colors"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
