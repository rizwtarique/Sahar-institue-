import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { GraduationCap } from 'lucide-react';

import { INSTITUTE_CONFIG } from '../../lib/config';

export const EASE_SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <img
      src={INSTITUTE_CONFIG.logoUrl}
      alt="SAHAR INSTITUTE logo"
      className={`${className} rounded-full object-cover ring-2 ring-[var(--brand-700)]/75 shrink-0 bg-white`}
    />
  );
}

interface SafeImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  aspectClass?: string;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel = 'SAHAR INSTITUTE',
  aspectClass = '',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[var(--surface-raised)] text-[var(--text)] border border-[var(--border)] select-none ${aspectClass} ${className}`}
        role="img"
        aria-label={alt}
      >
        <GraduationCap className="h-9 w-9 text-[var(--accent-text)] mb-2" aria-hidden="true" />
        <span className="font-display text-sm font-bold tracking-tight">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function RevealSection({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 24, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.7, delay, ease: EASE_SETTLE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function EditorialKicker({
  children,
  dark = false,
  separator = 'rule',
  className = '',
}: {
  children: ReactNode;
  dark?: boolean;
  separator?: 'rule' | 'dot';
  className?: string;
}) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      {separator === 'rule' ? (
        <span
          className={`h-px w-6 inline-block shrink-0 ${
            dark ? 'bg-[#E69EC9]' : 'bg-[var(--brand-500)]'
          }`}
          aria-hidden="true"
        />
      ) : (
        <span
          className={`h-1.5 w-1.5 rounded-full inline-block shrink-0 ${
            dark ? 'bg-[#E69EC9]' : 'bg-[var(--brand-600)]'
          }`}
          aria-hidden="true"
        />
      )}
      <p
        className={`text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] ${
          dark ? 'text-[#F8ECF4]' : 'text-[var(--accent-text)]'
        }`}
      >
        {children}
      </p>
    </div>
  );
}

export function MarkerHighlight({
  children,
  tone = 'light',
}: {
  children: ReactNode;
  tone?: 'light' | 'dark';
}) {
  const shouldReduceMotion = useReducedMotion();
  const fillClass =
    tone === 'dark'
      ? 'text-[#B74F8E]/45'
      : 'text-[#C76AA3]/26 dark:text-[#B74F8E]/40';

  return (
    <span className="relative inline-block px-1 -mx-1 whitespace-normal">
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 220 26"
        preserveAspectRatio="none"
        initial={shouldReduceMotion ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0.4 }}
        whileInView={{ scaleX: 1, opacity: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.65, delay: 0.16, ease: EASE_SETTLE }}
        style={{ transformOrigin: 'left center' }}
        className={`pointer-events-none absolute inset-x-0 bottom-[0.06em] h-[0.44em] w-full ${fillClass}`}
      >
        <path
          d="M3 16 C 55 9, 145 10, 217 13 L 214 23 C 142 20, 58 21, 1 23 Z"
          fill="currentColor"
        />
      </motion.svg>
      <span className="relative z-10">{children}</span>
    </span>
  );
}

export function MagneticWrapper({
  children,
  strength = 5,
  className = '',
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [finePointer, setFinePointer] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 280, damping: 22, mass: 0.45 });
  const y = useSpring(rawY, { stiffness: 280, damping: 22, mass: 0.45 });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    setFinePointer(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setFinePointer(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const displayClass = /\b(hidden|block|inline-block|flex|inline-flex|grid)\b/.test(className)
    ? className
    : `inline-flex ${className}`;

  if (shouldReduceMotion || !finePointer) {
    return <span className={displayClass}>{children}</span>;
  }

  const handleMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
    rawX.set(Math.max(-1, Math.min(1, relX)) * strength);
    rawY.set(Math.max(-1, Math.min(1, relY)) * (strength * 0.8));
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      style={{ x, y }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={displayClass}
    >
      {children}
    </motion.div>
  );
}

export function SectionHeading({
  kicker,
  title,
  description,
  dark = false,
  action,
  as = 'h2',
}: {
  kicker?: string;
  title: ReactNode;
  description?: string;
  dark?: boolean;
  action?: ReactNode;
  as?: 'h1' | 'h2';
}) {
  const HeadingTag = as;
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
      <div className="max-w-2xl">
        {kicker && <EditorialKicker dark={dark} className="mb-2.5">{kicker}</EditorialKicker>}
        <HeadingTag
          className={`font-editorial text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-[-0.025em] leading-[1.08] text-balance ${
            dark ? 'text-[#FFFFFF]' : 'text-[var(--brand-700)] dark:text-[var(--text)]'
          }`}
        >
          {title}
        </HeadingTag>
        {description && (
          <p
            className={`mt-3 text-[15px] sm:text-base leading-relaxed max-w-xl ${
              dark ? 'text-[#F8ECF4]' : 'text-[var(--text-muted)]'
            }`}
          >
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function FilterTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-nowrap overflow-x-auto max-w-full items-center gap-1 p-1 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)]"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`btn-press relative min-h-[44px] sm:min-h-[36px] px-3.5 sm:px-4 py-2 sm:py-1.5 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] ${
              active
                ? 'bg-[var(--sun-500)] text-[var(--ink-950)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
