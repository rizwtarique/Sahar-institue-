import { ExternalLink, MapPin, Youtube } from 'lucide-react';
import { BrandMark } from '../ui/Primitives';
import { INSTITUTE_CONFIG } from '../../lib/config';

interface SiteFooterProps {
  onNavigate: (path: string) => void;
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const link = (label: string, path: string) => (
    <a
      href={path}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(path);
      }}
      className="text-sm text-[#D6C4CE] hover:text-white hover:underline decoration-[#C76AA3] underline-offset-4 transition-colors"
    >
      {label}
    </a>
  );

  return (
    <footer className="bg-[#1F1A17] text-[#FCF5F9] border-t border-white/10 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12">
          <div className="md:col-span-4">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-white"
            >
              <BrandMark className="h-7 w-7" />
              <span>{INSTITUTE_CONFIG.brandName}</span>
            </a>
            <p className="mt-4 text-sm text-[#D6C4CE] leading-relaxed max-w-xs">
              Offline classroom coaching for IIT-JEE and NEET-UG students (Classes 11, 12 &amp; Droppers) in Batla House, Okhla, New Delhi.
            </p>
            <div className="mt-5 space-y-1.5 text-sm text-[#D6C4CE]">
              <p>
                <a
                  href={`tel:${INSTITUTE_CONFIG.officePhone.replace(/[^0-9+]/g, '')}`}
                  className="hover:text-white transition-colors tabular-nums"
                >
                  Office: {INSTITUTE_CONFIG.officePhone}
                </a>
              </p>
              <p>
                <a
                  href={`tel:${INSTITUTE_CONFIG.phone.replace(/\s+/g, '')}`}
                  className="hover:text-white transition-colors tabular-nums"
                >
                  {INSTITUTE_CONFIG.phone}
                </a>
              </p>
              <p>
                <a
                  href={`mailto:${INSTITUTE_CONFIG.email}`}
                  className="hover:text-white transition-colors break-all"
                >
                  {INSTITUTE_CONFIG.email}
                </a>
              </p>
              <p className="pt-1">
                <a
                  href={INSTITUTE_CONFIG.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-[#D6C4CE] hover:text-white transition-colors"
                >
                  <Youtube className="h-4 w-4 text-[#C76AA3]" aria-hidden="true" />
                  <span>YouTube (@SaharInstitute)</span>
                </a>
              </p>
            </div>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E69EC9] mb-4">
              Programs
            </h3>
            <ul className="space-y-2.5">
              <li>{link('All Courses', '/courses')}</li>
              <li>{link('IIT-JEE Classroom', '/courses/jee')}</li>
              <li>{link('NEET-UG Classroom', '/courses/neet')}</li>
              <li>{link('Admissions', '/admissions')}</li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E69EC9] mb-4">
              Institute
            </h3>
            <ul className="space-y-2.5">
              <li>{link('About Sahar', '/about')}</li>
              <li>{link('Faculty', '/faculty')}</li>
              <li>{link('Verified Results', '/results')}</li>
              <li>{link('Success Stories', '/success-stories')}</li>
              <li>{link('Campus Gallery', '/gallery')}</li>
              <li>{link('Contact', '/contact')}</li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E69EC9] mb-4">
              Portals &amp; Sign In
            </h3>
            <ul className="space-y-2.5">
              <li>{link('Student Portal Login', '/student/login')}</li>
              <li>{link('Faculty Portal Login', '/faculty/login')}</li>
              <li>{link('Admin Portal Login', '/admin/login')}</li>
            </ul>
            <p className="mt-4 text-xs text-[#CCB8C4]/80 leading-relaxed">
              Access classroom attendance, online CBT tests, study materials, and QR-verified report cards.
            </p>
          </div>
        </div>

        {/* Clean Hairline Campus Location Band (no boxed outer frame) */}
        <div className="mt-14 pt-10 border-t border-white/12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#E69EC9]">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Batla House Campus</span>
            </div>
            <h3 className="font-editorial text-xl sm:text-2xl font-medium text-white">
              Visit SAHAR INSTITUTE in Okhla
            </h3>
            <p className="text-sm text-[#D6C4CE] leading-relaxed">
              {INSTITUTE_CONFIG.addressLine}. Call or message on WhatsApp before visiting for counselling slots.
            </p>
            <a
              href={INSTITUTE_CONFIG.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-white hover:text-[#E69EC9] underline underline-offset-4 transition-colors"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
          <div className="lg:col-span-7 overflow-hidden rounded-lg bg-[#29211F] h-48 sm:h-52">
            <iframe
              title="SAHAR INSTITUTE location map in Batla House, Okhla, New Delhi"
              src={INSTITUTE_CONFIG.mapsEmbedUrl}
              className="w-full h-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#CCB8C4] sm:pr-44">
          <span>© {new Date().getFullYear()} SAHAR INSTITUTE · Batla House, Okhla, Delhi</span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {link('Contact', '/contact')}
            {link('Privacy Policy', '/privacy-policy')}
            {link('Terms & Conditions', '/terms-and-conditions')}
          </div>
        </div>
      </div>
    </footer>
  );
}
