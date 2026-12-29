import React from 'react';
import { Download } from 'lucide-react';
import type { ProspectusRecord } from '../../lib/advancedTypes';
import { formatFileSize } from '../../lib/advancedUtils';
import { isSafeHref } from '../../lib/validation';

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
      className={`rounded-xl bg-[#8E1F74] text-white ${
        compact ? 'p-6' : 'p-7 sm:p-10'
      }`}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F8ECF4]">
            Official Brochure · {prospectus.academicYear || 'Latest Edition'}
          </p>
          <h3 className="mt-1.5 font-editorial text-xl sm:text-2xl font-medium text-white">
            {prospectus.title}
          </h3>
          {prospectus.description && (
            <p className="mt-1.5 max-w-2xl text-sm text-[#FCF5F9]/90 leading-relaxed">
              {prospectus.description}
            </p>
          )}
          <p className="mt-2 text-xs text-[#FCF5F9]/80">
            PDF Document{sizeLabel ? ` · ${sizeLabel}` : ''}
          </p>
        </div>
        <a
          href={prospectus.fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#8E1F74] transition hover:bg-[#FCF5F9]"
        >
          <Download className="h-4 w-4" />
          <span>Download Prospectus</span>
        </a>
      </div>
    </div>
  );
};
