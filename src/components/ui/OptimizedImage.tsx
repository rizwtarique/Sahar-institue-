import { useEffect, useRef, useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface OptimizedImageProps {
  src: string | null | undefined;
  detailSrc?: string | null | undefined;
  thumbSrc?: string | null | undefined;
  blurDataUrl?: string | null | undefined;
  alt: string;
  variant?: 'thumb' | 'card' | 'detail';
  width?: number;
  height?: number;
  sizes?: string;
  loading?: 'lazy' | 'eager';
  className?: string;
  fallbackLabel?: string;
  fallbackSubtitle?: string;
}

export function OptimizedImage({
  src,
  detailSrc,
  thumbSrc,
  blurDataUrl,
  alt,
  variant = 'card',
  width,
  height,
  sizes,
  loading = 'lazy',
  className = 'w-full h-full object-cover object-top',
  fallbackLabel = 'SI',
  fallbackSubtitle,
}: OptimizedImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const primarySrc =
    variant === 'thumb'
      ? thumbSrc || src || detailSrc
      : variant === 'detail'
        ? detailSrc || src || thumbSrc
        : src || detailSrc || thumbSrc;

  useEffect(() => {
    setFailed(false);
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [primarySrc]);

  if (!primarySrc || failed) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center bg-[var(--surface-raised)] text-[var(--text)] select-none px-3 text-center"
        role="img"
        aria-label={alt}
      >
        {variant === 'thumb' ? (
          <span className="font-display text-sm font-bold">{fallbackLabel}</span>
        ) : (
          <>
            {fallbackLabel.length <= 3 ? (
              <span className="font-display text-4xl font-extrabold tracking-tight text-[var(--accent-text)] dark:text-[var(--sun-500)]">
                {fallbackLabel}
              </span>
            ) : (
              <GraduationCap className="h-9 w-9 text-[var(--sun-600)] dark:text-[var(--sun-500)] mb-1" aria-hidden="true" />
            )}
            {fallbackSubtitle && (
              <span className="mt-1.5 text-xs font-medium text-[var(--text-muted)]">{fallbackSubtitle}</span>
            )}
          </>
        )}
      </div>
    );
  }

  const srcSetParts: string[] = [];
  if (thumbSrc && thumbSrc !== src) srcSetParts.push(`${thumbSrc} 160w`);
  if (src) srcSetParts.push(`${src} 640w`);
  if (detailSrc && detailSrc !== src && variant === 'detail') srcSetParts.push(`${detailSrc} 1000w`);

  const defaultSizes =
    sizes ||
    (variant === 'thumb'
      ? '80px'
      : variant === 'detail'
        ? '(max-width: 640px) 100vw, 520px'
        : '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px');

  const resolvedWidth = width ?? (variant === 'thumb' ? 160 : variant === 'detail' ? 800 : 640);
  const resolvedHeight = height ?? (variant === 'thumb' ? 160 : variant === 'detail' ? 800 : 640);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[var(--surface-raised)]"
      style={
        blurDataUrl && !loaded
          ? {
              backgroundImage: `url("${blurDataUrl}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : undefined
      }
    >
      <img
        ref={imgRef}
        src={primarySrc}
        srcSet={srcSetParts.length > 1 && variant !== 'thumb' ? srcSetParts.join(', ') : undefined}
        sizes={srcSetParts.length > 1 && variant !== 'thumb' ? defaultSizes : undefined}
        alt={alt}
        width={resolvedWidth}
        height={resolvedHeight}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-90'}`}
      />
    </div>
  );
}
