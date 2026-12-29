import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '../ui/Primitives';
import { DawnBackground, HorizonDivider, ThemeToggle } from '../ui/DawnUI';

interface DawnLoginSplitProps {
  portalBadge: string;
  headline: string;
  subheadline: string;
  highlights?: string[];
  backLabel: string;
  onBack: () => void;
  footerNote?: string;
  switchLabel?: string;
  onSwitch?: () => void;
  children: ReactNode;
}

export function DawnLoginSplit({
  portalBadge,
  headline,
  subheadline,
  highlights = [],
  backLabel,
  onBack,
  footerNote = 'Accounts are issued by SAHAR INSTITUTE administration.',
  switchLabel,
  onSwitch,
  children,
}: DawnLoginSplitProps) {
  return (
    <DawnBackground className="min-h-[calc(100vh-4rem)] bg-[var(--bg)] flex items-center justify-center px-4 py-10 sm:py-14">
      <div className="w-full max-w-5xl rounded-3xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] shadow-xl grid grid-cols-1 lg:grid-cols-12">
        {/* Left Atmosphere Column */}
        <div className="lg:col-span-5 relative dawn-gradient text-[#FCF5F9] p-7 sm:p-10 flex flex-col justify-between gap-8 overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 dawn-rays opacity-50" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-1/2 -translate-x-1/2 h-48 w-80 rounded-full blur-3xl bg-[var(--brand-500)]/20"
          />

          <div className="relative z-10 space-y-6">
            <div className="flex items-center gap-3">
              <BrandMark className="h-9 w-9" />
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold tracking-tight text-[#FFFFFF]">
                  SAHAR INSTITUTE
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F8ECF4]">
                  {portalBadge}
                </p>
              </div>
            </div>

            <HorizonDivider showSun className="opacity-90" />

            <div className="space-y-3">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight text-[#FFFFFF]">
                {headline}
              </h2>
              <p className="text-sm text-[#D6C4CE] leading-relaxed">{subheadline}</p>
            </div>

            {highlights.length > 0 && (
              <ul className="space-y-2.5 pt-2">
                {highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#FCF5F9]">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 rounded-full bg-[var(--brand-500)] shrink-0"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="relative z-10 pt-5 border-t border-white/10 text-xs text-[#D6C4CE]">
            Batla House · Jamia Nagar · New Delhi
          </div>
        </div>

        {/* Interactive Form Right Column */}
        <div className="lg:col-span-7 p-6 sm:p-10 bg-[var(--surface)] flex flex-col justify-between gap-6">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{backLabel}</span>
            </button>

            <ThemeToggle variant="pill" />
          </div>

          <div className="my-auto">{children}</div>

          <div className="pt-4 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>{footerNote}</span>
            {switchLabel && onSwitch && (
              <button
                type="button"
                onClick={onSwitch}
                className="font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                {switchLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </DawnBackground>
  );
}
