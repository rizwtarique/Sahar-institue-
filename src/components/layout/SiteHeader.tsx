import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { BrandMark, EASE_SETTLE } from '../ui/Primitives';
import { ThemeToggle } from '../ui/DawnUI';

interface SiteHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const NAV_LINKS = [
  { label: 'Courses', path: '/courses' },
  { label: 'Faculty', path: '/faculty' },
  { label: 'Results', path: '/results' },
  { label: 'Success', path: '/success-stories' },
  { label: 'Gallery', path: '/gallery' },
  { label: 'Contact', path: '/contact' },
];

export function SiteHeader({ currentPath, onNavigate }: SiteHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const isActive = (path: string) => {
    if (path === '/' || path === '/faculty') {
      return currentPath === path;
    }
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[var(--header-bg)] backdrop-blur-md border-b border-[var(--border)] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Clean Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLink('/');
          }}
          className="inline-flex items-center gap-2.5 text-[var(--text)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] rounded-md"
        >
          <BrandMark className="h-7 w-7 shrink-0" />
          <span className="font-display text-sm sm:text-[15px] font-extrabold tracking-tight text-[var(--brand-700)] dark:text-[var(--text)]">
            SAHAR INSTITUTE
          </span>
        </a>

        {/* Zone 2: Single-line primary nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_LINKS.map((item) => {
            const active = isActive(item.path);
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleLink(item.path);
                }}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] rounded ${
                  active
                    ? 'text-[var(--brand-700)] dark:text-[var(--text)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="nav-underline"
                    transition={{ duration: 0.22, ease: EASE_SETTLE }}
                    className="absolute left-0 right-0 -bottom-[2px] h-[2px] bg-[var(--brand-700)] dark:bg-[var(--brand-500)] rounded-full"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: ThemeToggle & Primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          <ThemeToggle variant="pill" />

          <button
            type="button"
            onClick={() => handleLink('/admissions')}
            className="hidden sm:inline-flex items-center justify-center px-5 h-9 text-sm font-semibold text-white bg-[var(--brand-700)] rounded-lg hover:bg-[var(--brand-600)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
          >
            Enquire Now
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)]"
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
              {[...NAV_LINKS, { label: 'About', path: '/about' }].map((item) => (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLink(item.path);
                  }}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-between ${
                    isActive(item.path)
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
                className="mt-4 w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-[var(--brand-700)] hover:bg-[var(--brand-600)] transition-colors cursor-pointer"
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
