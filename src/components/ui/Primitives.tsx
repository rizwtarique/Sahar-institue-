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
      className={`${className} rounded-full object-cover ring-1 ring-black/10 shrink-0 bg-white`}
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
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F7F3FF] via-[#EDE5FF] to-[#E2D6FF] text-[#5420B8] select-none ${aspectClass} ${className}`}
        role="img"
        aria-label={alt}
      >
        <GraduationCap className="h-9 w-9 opacity-70 mb-2" aria-hidden="true" />
        <span className="font-display text-sm font-bold tracking-tight opacity-85">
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
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.48, delay, ease: EASE_SETTLE }}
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
          <p
            className={`text-sm font-medium mb-2 ${
              dark ? 'text-[#C4B5FD]' : 'text-[#5420B8]'
            }`}
          >
            {kicker}
          </p>
        )}
        <HeadingTag
          className={`font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-balance ${
            dark ? 'text-white' : 'text-[#171321]'
          }`}
        >
          {title}
        </HeadingTag>
        {description && (
          <p
            className={`mt-3 text-[15px] sm:text-base leading-relaxed max-w-xl ${
              dark ? 'text-[#D6D0E3]' : 'text-[#6B6675]'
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
      className="inline-flex flex-nowrap overflow-x-auto max-w-full items-center gap-1 p-1 rounded-lg bg-[#F7F3FF] border border-[#E8E3EF]"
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
            className={`relative px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] ${
              active
                ? 'bg-[#5420B8] text-white shadow-xs'
                : 'text-[#6B6675] hover:text-[#171321]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
