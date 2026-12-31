import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { getActiveNavIndex, type NavLinkItem } from '../../lib/gooeyNav';
import { BrandMark, EASE_SETTLE, MagneticWrapper } from '../ui/Primitives';
import { ThemeToggle } from '../ui/DawnUI';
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

export function SiteHeader({ currentPath, onNavigate }: SiteHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const activeNavIndex = getActiveNavIndex(currentPath, NAV_LINKS);

  const isActive = (path: string) => {
    if (path === '/' || path === '/faculty') {
      return currentPath === path;
    }
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  return (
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

        {/* Zone 3: ThemeToggle & Primary CTA */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="btn-press lg:hidden inline-flex items-center justify-center h-11 w-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-raised)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: EASE_SETTLE }}
            className="lg:hidden overflow-hidden border-t border-[var(--border)] bg-[var(--surface)]"
          >
            <nav aria-label="Mobile navigation" className="px-4 py-5 flex flex-col gap-1">
              {[...NAV_LINKS, { label: 'About', href: '/about' }].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLink(item.href);
                  }}
                  className={`min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-between ${
                    isActive(item.href)
                      ? 'bg-[var(--surface-raised)] text-[var(--brand-700)] dark:text-[var(--text)] font-semibold'
                      : 'text-[var(--text)] hover:bg-[var(--surface-raised)]'
                  }`}
                >
                  <span>{item.label}</span>
                </a>
              ))}

              <div className="flex items-center justify-between gap-2 pt-4 mt-3 border-t border-[var(--border)]">
                <span className="text-xs font-medium text-[var(--text-muted)]">Appearance</span>
                <ThemeToggle variant="segmented" />
              </div>

              <button
                type="button"
                onClick={() => handleLink('/admissions')}
                className="btn-press mt-4 w-full min-h-[44px] py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-[var(--brand-700)] hover:bg-[var(--brand-600)] cursor-pointer"
              >
                Enquire Now
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
