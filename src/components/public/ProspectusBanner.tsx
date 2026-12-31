import React from 'react';
import { Download } from 'lucide-react';
import type { ProspectusRecord } from '../../lib/advancedTypes';
import { formatFileSize } from '../../lib/advancedUtils';
import { isSafeHref } from '../../lib/validation';
import { MagneticWrapper } from '../ui/Primitives';

interface ProspectusBannerProps {
  prospectus: ProspectusRecord | null | undefined;
  compact?: boolean;
}

export const ProspectusBanner: React.FC<ProspectusBannerProps> = ({
  prospectus,
  compact = false,
}) => {
  if (!prospectus || !prospectus.published || prospectus.isArchived || !isSafeHref(prospectus.fileUrl)) {
    return null;
  }

  const sizeLabel = formatFileSize(prospectus.fileSizeBytes);

  return (
    <div
      className={`grain-surface overflow-hidden rounded-xl bg-[#8E1F74] text-white ${
        compact ? 'p-6' : 'p-7 sm:p-10'
      }`}
    >
      <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2.5">
            <span className="h-px w-5 bg-[#F8ECF4] inline-block shrink-0" aria-hidden="true" />
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-[#F8ECF4]">
              Official Brochure · {prospectus.academicYear || 'Latest Edition'}
            </p>
          </div>
          <h3 className="mt-2 font-editorial text-xl sm:text-2xl font-medium tracking-[-0.02em] text-white text-balance">
            {prospectus.title}
          </h3>
          {prospectus.description && (
            <p className="mt-1.5 max-w-2xl text-sm text-[#FCF5F9] leading-relaxed">
              {prospectus.description}
            </p>
          )}
          <p className="mt-2 text-xs text-[#F8ECF4]">
            PDF Document{sizeLabel ? ` · ${sizeLabel}` : ''}
          </p>
        </div>
        <MagneticWrapper strength={4}>
          <a
            href={prospectus.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-press inline-flex shrink-0 items-center justify-center gap-2 min-h-[44px] rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#8E1F74] hover:bg-[#FCF5F9]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download Prospectus</span>
          </a>
        </MagneticWrapper>
      </div>
    </div>
  );
};
