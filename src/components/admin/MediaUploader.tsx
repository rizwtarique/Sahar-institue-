import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ImagePlus, Link2, Loader2, Trash2, Upload } from 'lucide-react';
import { api } from '../../lib/api';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  formatByteSize,
  isSafeExternalImageUrlSyntax,
  MAX_IMAGE_UPLOAD_BYTES,
} from '../../lib/validation';
import { Button } from '../ui/DawnUI';
import { OptimizedImage } from '../ui/OptimizedImage';
import type { MediaUploadResult } from '../../lib/types';

export interface SelectedMediaValue {
  photoUrl: string | null;
  photoDetailUrl: string | null;
  photoThumbUrl: string | null;
  photoBlurUrl: string | null;
}

interface MediaUploaderProps {
  token: string;
  folder: 'faculty' | 'results';
  label: string;
  fallbackLabel: string;
  value: SelectedMediaValue;
  onChange: (next: SelectedMediaValue, newlyUploaded?: MediaUploadResult) => void;
}

const ALLOWED_EXT_RE = /\.(png|jpe?g|webp)$/i;

export function MediaUploader({
  token,
  folder,
  label,
  fallbackLabel,
  value,
  onChange,
}: MediaUploaderProps) {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [externalUrl, setExternalUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<MediaUploadResult | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read selected file.'));
      reader.readAsDataURL(file);
    });

  const handleFile = async (file: File) => {
    setError('');
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      setError(`File is ${formatByteSize(file.size)}. Maximum allowed upload size is 5 MB.`);
      return;
    }
    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]) ||
      (file.name && !ALLOWED_EXT_RE.test(file.name))
    ) {
      setError('Only PNG, JPEG, JPG, and WebP images are accepted. SVG and executable files are rejected.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const { asset } = await api.uploadMedia(token, {
        folder,
        dataUrl,
        filename: file.name,
      });
      setStats(asset);
      onChange(
        {
          photoUrl: asset.photoUrl,
          photoDetailUrl: asset.photoDetailUrl,
          photoThumbUrl: asset.photoThumbUrl,
          photoBlurUrl: asset.photoBlurUrl,
        },
        asset,
      );
    } catch (err) {
      setError((err as Error).message || 'Could not process image upload.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleImportUrl = async () => {
    setError('');
    const trimmed = externalUrl.trim();
    if (!isSafeExternalImageUrlSyntax(trimmed)) {
      setError('Enter a valid public HTTPS direct image URL (for example Imgur or ImgBB i.ibb.co link).');
      return;
    }

    setUploading(true);
    try {
      const { asset } = await api.importMediaFromUrl(token, {
        folder,
        url: trimmed,
      });
      setStats(asset);
      setExternalUrl('');
      onChange(
        {
          photoUrl: asset.photoUrl,
          photoDetailUrl: asset.photoDetailUrl,
          photoThumbUrl: asset.photoThumbUrl,
          photoBlurUrl: asset.photoBlurUrl,
        },
        asset,
      );
    } catch (err) {
      setError((err as Error).message || 'Failed to import image from URL.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = () => {
    setError('');
    setStats(null);
    onChange({
      photoUrl: null,
      photoDetailUrl: null,
      photoThumbUrl: null,
      photoBlurUrl: null,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-medium text-[var(--text)]">{label}</label>
        <div className="inline-flex rounded-lg bg-[var(--surface-raised)] p-0.5 border border-[var(--border)]">
          <button
            type="button"
            onClick={() => {
              setMode('upload');
              setError('');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'upload'
                ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload File</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('url');
              setError('');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'url'
                ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Image URL</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-start">
        <div className="relative h-28 w-28 shrink-0 rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)]">
          <OptimizedImage
            src={value.photoUrl}
            thumbSrc={value.photoThumbUrl}
            detailSrc={value.photoDetailUrl}
            blurDataUrl={value.photoBlurUrl}
            alt="Photograph preview"
            variant="card"
            loading="eager"
            fallbackLabel={fallbackLabel}
          />
          {uploading && (
            <div className="absolute inset-0 bg-[var(--surface)]/85 flex items-center justify-center">
              <Loader2 className="h-6 w-6 text-[var(--accent-text)] animate-spin" aria-label="Optimizing image" />
            </div>
          )}
        </div>

        <div className="flex-1 w-full space-y-2.5">
          {mode === 'upload' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
                dragActive
                  ? 'border-[var(--sun-500)] bg-[var(--sun-500)]/10'
                  : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--sun-500)]/60'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
                id={`media-file-${folder}`}
                disabled={uploading}
              />
              <ImagePlus className="h-5 w-5 text-[var(--accent-text)] mx-auto mb-1.5" aria-hidden="true" />
              <p className="text-xs text-[var(--text)] font-medium">
                <label
                  htmlFor={`media-file-${folder}`}
                  className="text-[var(--accent-text)] hover:underline cursor-pointer font-semibold"
                >
                  Choose a photo
                </label>{' '}
                or drag &amp; drop here
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                PNG, JPEG, or WebP up to 5 MB · Automatically resized &amp; optimized to WebP
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://i.ibb.co/... or https://i.imgur.com/..."
                  disabled={uploading}
                  className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={uploading || !externalUrl.trim()}
                  loading={uploading}
                  onClick={handleImportUrl}
                >
                  {uploading ? 'Importing...' : 'Import & Optimize'}
                </Button>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Direct HTTPS image URLs (Imgur, ImgBB, etc.) are securely downloaded, converted to WebP, and stored in our media storage.
              </p>
            </div>
          )}

          {stats && (
            <p className="text-[11px] font-medium text-[var(--success)]" role="status">
              Optimized WebP ready: {formatByteSize(stats.originalBytes)} → {formatByteSize(stats.cardBytes)} card ·{' '}
              {formatByteSize(stats.thumbBytes)} thumb ({stats.storageBackend === 'supabase' ? 'Supabase Storage' : 'Local media'})
            </p>
          )}

          {value.photoUrl && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--danger)] hover:underline cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Remove current photo</span>
            </button>
          )}

          {error && (
            <p className="text-xs text-[var(--danger)]" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
