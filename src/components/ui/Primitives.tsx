import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { GraduationCap } from 'lucide-react';

import { INSTITUTE_CONFIG } from '../../lib/config';

export const EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];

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
  return (
    <motion.div
      initial={{ opacity: 1, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.4, delay, ease: EASE_SETTLE }}
      className={className}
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
  title: string;
  description?: string;
  dark?: boolean;
  action?: ReactNode;
  as?: 'h1' | 'h2';
}) {
  const HeadingTag = as;
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
      <div className="max-w-2xl">
        {kicker && (
          <div className="inline-flex items-center gap-2.5 mb-2.5">
            <span className="h-[2px] w-6 bg-[var(--brand-500)] inline-block shrink-0" aria-hidden="true" />
            <p
              className={`text-xs font-semibold uppercase tracking-[0.14em] ${
                dark ? 'text-[#E69EC9]' : 'text-[var(--accent-text)]'
              }`}
            >
              {kicker}
            </p>
          </div>
        )}
        <HeadingTag
          className={`font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-balance ${
            dark ? 'text-[#FFFFFF]' : 'text-[var(--brand-700)] dark:text-[var(--text)]'
          }`}
        >
          {title}
        </HeadingTag>
        {description && (
          <p
            className={`mt-3 text-[15px] sm:text-base leading-relaxed max-w-xl ${
              dark ? 'text-[#D6C4CE]' : 'text-[var(--text-muted)]'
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
            className={`relative px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] ${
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
