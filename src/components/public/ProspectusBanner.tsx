import React from 'react';
import { Download, FileText } from 'lucide-react';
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
      className={`rounded-2xl border border-[#5420B8]/15 bg-gradient-to-r from-[#5420B8] to-[#7C3AED] text-white shadow-sm ${
        compact ? 'p-5' : 'p-6 sm:p-8'
      }`}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur-xs">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-purple-100">
              Official Brochure · {prospectus.academicYear || 'Latest Edition'}
            </p>
            <h3 className="mt-1 font-['Plus_Jakarta_Sans'] text-lg font-bold sm:text-xl">
              {prospectus.title}
            </h3>
            {prospectus.description && (
              <p className="mt-1 max-w-2xl text-sm text-purple-100">{prospectus.description}</p>
            )}
            <p className="mt-1.5 text-xs text-purple-200">
              PDF Document{sizeLabel ? ` · ${sizeLabel}` : ''}
            </p>
          </div>
        </div>
        <a
          href={prospectus.fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#5420B8] shadow-xs transition hover:bg-[#F5F1FF]"
        >
          <Download className="h-4 w-4" />
          <span>Download Prospectus</span>
        </a>
      </div>
    </div>
  );
};
