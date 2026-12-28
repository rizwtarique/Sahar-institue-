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
      className="text-sm text-[#6B6675] hover:text-[#5420B8] transition-colors"
    >
      {label}
    </a>
  );

  return (
    <footer className="bg-[#FAF8FE] border-t border-[#E8E3EF]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-20 sm:pb-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-1">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-[#171321]"
            >
              <BrandMark className="h-7 w-7" />
              <span>{INSTITUTE_CONFIG.brandName}</span>
            </a>
            <p className="mt-3 text-sm text-[#6B6675] leading-relaxed">
              Offline classroom coaching for IIT-JEE and NEET-UG students (Classes 11, 12 &amp; Droppers) in Batla House, Okhla, Delhi.
            </p>
            <p className="mt-3 text-xs text-[#6B6675]">
              {INSTITUTE_CONFIG.locationShort}
            </p>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-[#171321] mb-3.5">Programs</h3>
            <ul className="space-y-2.5">
              <li>{link('All Courses', '/courses')}</li>
              <li>{link('IIT-JEE Classroom', '/courses/jee')}</li>
              <li>{link('NEET-UG Classroom', '/courses/neet')}</li>
              <li>{link('Admissions', '/admissions')}</li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-[#171321] mb-3.5">Institute</h3>
            <ul className="space-y-2.5">
              <li>{link('About Sahar', '/about')}</li>
              <li>{link('Faculty', '/faculty')}</li>
              <li>{link('Results', '/results')}</li>
              <li>{link('Success Stories', '/success-stories')}</li>
              <li>{link('Campus Gallery', '/gallery')}</li>
              <li>{link('Book Counselling', '/admissions')}</li>
              <li>{link('Contact', '/contact')}</li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-[#171321] mb-3.5">Contact &amp; Portals</h3>
            <ul className="space-y-2.5 text-sm text-[#6B6675]">
              <li>
                <a href={`tel:${INSTITUTE_CONFIG.officePhone.replace(/[^0-9+]/g, '')}`} className="hover:text-[#5420B8] transition-colors font-mono tabular-nums text-xs">
                  Office: {INSTITUTE_CONFIG.officePhone}
                </a>
              </li>
              <li>
                <a href={`tel:${INSTITUTE_CONFIG.phone.replace(/\s+/g, '')}`} className="hover:text-[#5420B8] transition-colors font-mono tabular-nums text-xs">
                  {INSTITUTE_CONFIG.phone}
                </a>
              </li>
              <li>
                <a href={`mailto:${INSTITUTE_CONFIG.email}`} className="hover:text-[#5420B8] transition-colors text-xs break-all">
                  {INSTITUTE_CONFIG.email}
                </a>
              </li>
              <li>
                <a
                  href={INSTITUTE_CONFIG.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#6B6675] hover:text-[#5420B8] transition-colors"
                >
                  <Youtube className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
                  <span>YouTube (@SaharInstitute)</span>
                </a>
              </li>
              <li className="pt-1 flex flex-wrap gap-x-4 gap-y-1">
                {link('Student Login', '/student/login')}
                {link('Faculty Login', '/faculty/login')}
                {link('Admin Login', '/admin/login')}
              </li>
            </ul>
          </div>
        </div>

        {/* Compact Campus Location Map */}
        <div className="mt-10 pt-8 border-t border-[#E8E3EF]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center rounded-2xl border border-[#E8E3EF] bg-white p-4 sm:p-5">
            <div className="lg:col-span-4 space-y-2 px-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#5420B8]">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Find Our Campus</span>
              </div>
              <h3 className="font-display text-lg font-bold text-[#171321]">
                SAHAR INSTITUTE — Batla House
              </h3>
              <p className="text-xs text-[#6B6675] leading-relaxed">
                {INSTITUTE_CONFIG.addressLine}. Call or message on WhatsApp before visiting for
                counselling slots.
              </p>
              <a
                href={INSTITUTE_CONFIG.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#5420B8] hover:text-[#6D28D9] transition-colors"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
            <div className="lg:col-span-8 overflow-hidden rounded-xl border border-[#E8E3EF] bg-[#F7F3FF] h-48 sm:h-52">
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
        </div>

        <div className="mt-8 pt-6 border-t border-[#E8E3EF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#6B6675] sm:pr-36">
          <span>© {new Date().getFullYear()} SAHAR INSTITUTE · Batla House, Okhla, Delhi</span>
          <span>Offline JEE &amp; NEET Coaching</span>
        </div>
      </div>
    </footer>
  );
}
