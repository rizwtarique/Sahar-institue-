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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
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
              Offline classroom coaching for IIT-JEE, NEET-UG, and Foundation students in Batla House, Okhla, Delhi.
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
              <li>{link('Foundation (9–10)', '/courses/foundation')}</li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-[#171321] mb-3.5">Institute</h3>
            <ul className="space-y-2.5">
              <li>{link('About Sahar', '/about')}</li>
              <li>{link('Faculty', '/faculty')}</li>
              <li>{link('Results', '/results')}</li>
              <li>{link('Campus Gallery', '/gallery')}</li>
              <li>{link('Admissions', '/admissions')}</li>
              <li>{link('Contact', '/contact')}</li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-[#171321] mb-3.5">Portals</h3>
            <ul className="space-y-2.5">
              <li>{link('Student Portal', '/student/login')}</li>
              <li>{link('Admin Dashboard', '/admin/login')}</li>
            </ul>
            <p className="mt-4 text-xs text-[#6B6675] leading-relaxed">
              Preview records marked as sample or draft must be verified and approved by the institute before public launch.
            </p>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#E8E3EF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#6B6675]">
          <span>© {new Date().getFullYear()} SAHAR INSTITUTE · Batla House, Okhla, Delhi</span>
          <span>Offline JEE &amp; NEET Coaching</span>
        </div>
      </div>
    </footer>
  );
}
