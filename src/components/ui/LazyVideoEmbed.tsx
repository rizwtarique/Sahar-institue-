import React, { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { parseSafeVideoEmbed } from '../../lib/advancedUtils';

interface LazyVideoEmbedProps {
  videoUrl: string | null | undefined;
  thumbnailUrl?: string | null;
  title: string;
  className?: string;
}

export const LazyVideoEmbed: React.FC<LazyVideoEmbedProps> = ({
  videoUrl,
  thumbnailUrl,
  title,
  className = '',
}) => {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [videoUrl]);

  const embed = parseSafeVideoEmbed(videoUrl);

  if (!embed) return null;

  const previewThumb = (thumbnailUrl && thumbnailUrl.trim()) || embed.thumbnailUrl;

  if (loaded) {
    return (
      <div className={`overflow-hidden rounded-xl border border-[var(--border)] bg-black ${className}`}>
        <div className="relative aspect-video w-full">
          <iframe
            src={embed.embedUrl}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 h-full w-full border-0"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-xl border border-[var(--border)] bg-[#1F1A17] ${className}`}>
      <button
        type="button"
        onClick={() => setLoaded(true)}
        aria-label={`Play video: ${title}`}
        className="group relative block aspect-video w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] focus-visible:ring-offset-2 cursor-pointer"
      >
        {previewThumb ? (
          <img
            src={previewThumb}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-105 group-hover:opacity-100 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center dawn-gradient" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--sun-500)] text-[var(--ink-950)] shadow-lg transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none">
            <Play className="ml-0.5 h-6 w-6 fill-current" />
          </span>
          <span className="line-clamp-1 max-w-[90%] rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
            {title}
          </span>
        </div>
      </button>
      <a
        href={embed.watchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white/95 backdrop-blur-sm hover:bg-black/90"
      >
        <span>{embed.provider === 'youtube' ? 'YouTube' : 'Vimeo'}</span>
        <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
};
