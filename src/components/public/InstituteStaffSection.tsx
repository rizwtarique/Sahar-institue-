import { ArrowRight, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { INSTITUTE_CONFIG } from '../../lib/config';
import { buildTelHref, buildWhatsAppUrl, isSafeHref } from '../../lib/validation';
import { EditorialKicker, MagneticWrapper, RevealSection } from '../ui/Primitives';

interface InstituteStaffSectionProps {
  onNavigate: (path: string) => void;
  compact?: boolean;
}

export function InstituteStaffSection({
  onNavigate,
  compact = false,
}: InstituteStaffSectionProps) {
  const mobileTelHref = buildTelHref(INSTITUTE_CONFIG.phone);
  const officeTelHref = buildTelHref(INSTITUTE_CONFIG.officePhone);
  const waHref = INSTITUTE_CONFIG.whatsapp
    ? buildWhatsAppUrl(
        INSTITUTE_CONFIG.whatsapp,
        'Hello SAHAR INSTITUTE Staff Desk, I would like assistance regarding admissions, timings, or student support.',
      )
    : '';
  const mailHref = INSTITUTE_CONFIG.email ? `mailto:${INSTITUTE_CONFIG.email}` : '';
  const mapsHref = isSafeHref(INSTITUTE_CONFIG.mapsUrl) ? INSTITUTE_CONFIG.mapsUrl : '';

  const desks = [
    {
      kicker: '01 · Admissions & Counselling',
      title: 'Admissions & Parent Desk',
      description:
        'Connect directly with our counselling coordinator for batch seats, JEE and NEET track guidance, and campus visit slots.',
      details: `${INSTITUTE_CONFIG.phone} · Mon – Sat`,
      primaryLabel: 'Call Admissions Desk',
      primaryHref: mobileTelHref,
      secondaryAction: waHref && isSafeHref(waHref)
        ? {
            label: 'WhatsApp Staff Desk',
            href: waHref,
            external: true,
          }
        : undefined,
    },
    {
      kicker: '02 · Campus Coordination',
      title: 'Front Office & Timetable Desk',
      description:
        'Reach the Batla House front office staff for daily class schedules, test calendars, attendance updates, and walk-in assistance.',
      details: `${INSTITUTE_CONFIG.officePhone} · ${INSTITUTE_CONFIG.locationShort}`,
      primaryLabel: 'Call Campus Office',
      primaryHref: officeTelHref,
      secondaryAction: mapsHref
        ? {
            label: 'Directions on Google Maps',
            href: mapsHref,
            external: true,
          }
        : undefined,
    },
    {
      kicker: '03 · Records & Fee Support',
      title: 'Student Records & Fee Desk',
      description:
        'Contact our administrative staff for fee receipts, prospectus copies, scholarship enquiries, and documented parent queries.',
      details: INSTITUTE_CONFIG.email,
      primaryLabel: 'Email Staff Support',
      primaryHref: mailHref,
      secondaryAction: {
        label: 'Open Contact Page',
        onClick: () => onNavigate('/contact'),
      },
    },
  ];

  return (
    <div
      id="staff-contact"
      className={`scroll-mt-24 ${compact ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'}`}
    >
      <RevealSection>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <EditorialKicker>Institute Staff &amp; Support</EditorialKicker>
            <h2
              id="staff-contact-heading"
              className="mt-2.5 font-editorial text-3xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.1] text-[var(--text)] text-balance"
            >
              Campus Staff &amp; Student Contact Desk
            </h2>
            <p className="mt-3 text-[15px] text-[var(--text-muted)] leading-relaxed">
              Reach our Batla House coordination, admissions, and office staff directly for enquiries, walk-ins, and parent support. Individual staff contact profiles will also be published here.
            </p>
          </div>

          <MagneticWrapper strength={4}>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="btn-press inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[var(--brand-700)] text-white text-sm font-semibold hover:bg-[var(--brand-600)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)]"
            >
              <span>Contact Campus Office</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </MagneticWrapper>
        </div>
      </RevealSection>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-10 gap-y-8 border-b border-[var(--border)]">
        {desks.map((desk, idx) => (
          <RevealSection key={desk.title} delay={idx * 0.05}>
            <article className="h-full border-t border-[var(--border)] pt-7 pb-8 flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-text)]">
                  {desk.kicker}
                </p>
                <h3 className="mt-2 font-editorial text-2xl font-bold tracking-[-0.02em] text-[var(--text)] leading-snug">
                  {desk.title}
                </h3>
                <p className="mt-2.5 text-sm text-[var(--text-muted)] leading-relaxed">
                  {desk.description}
                </p>
                <p className="mt-4 text-xs font-semibold text-[var(--text)] tabular-nums break-words">
                  {desk.details}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[var(--border)] flex flex-wrap items-center gap-x-5 gap-y-2">
                {desk.primaryHref && isSafeHref(desk.primaryHref) && (
                  <a
                    href={desk.primaryHref}
                    className="ink-underline min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] whitespace-nowrap"
                  >
                    {desk.primaryHref.startsWith('mailto:') ? (
                      <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{desk.primaryLabel}</span>
                  </a>
                )}

                {desk.secondaryAction &&
                  ('href' in desk.secondaryAction && desk.secondaryAction.href ? (
                    <a
                      href={desk.secondaryAction.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ink-underline min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text)] hover:text-[var(--accent-text)] whitespace-nowrap"
                    >
                      {desk.secondaryAction.href.includes('wa.me') ? (
                        <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{desk.secondaryAction.label}</span>
                    </a>
                  ) : 'onClick' in desk.secondaryAction ? (
                    <button
                      type="button"
                      onClick={desk.secondaryAction.onClick}
                      className="ink-underline min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text)] hover:text-[var(--accent-text)] whitespace-nowrap cursor-pointer"
                    >
                      <span>{desk.secondaryAction.label}</span>
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  ) : null)}
              </div>
            </article>
          </RevealSection>
        ))}
      </div>

      <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
        <p className="inline-flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
          <span>{INSTITUTE_CONFIG.officeHours} · {INSTITUTE_CONFIG.addressLine}</span>
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/admissions')}
          className="ink-underline min-h-[44px] sm:min-h-0 self-start sm:self-auto inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] cursor-pointer"
        >
          <span>Book a campus counselling visit</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
