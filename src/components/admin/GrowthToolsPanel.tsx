import React, { useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  Save,
  Settings,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../../lib/api';
import type {
  GoogleReviewsPayload,
  ProspectusRecord,
  SiteSettings,
} from '../../lib/advancedTypes';
import { formatFileSize } from '../../lib/advancedUtils';
import { isSafeHref } from '../../lib/validation';
import { Badge, Button, Card, EmptyState, IconButton } from '../ui/DawnUI';

interface GrowthToolsPanelProps {
  mode: 'prospectus' | 'reviews' | 'settings';
  token: string;
  prospectuses: ProspectusRecord[];
  siteSettings: SiteSettings;
  googleReviewsStatus: { configured: boolean; missingVars: string[]; reviewsUrl: string };
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const fieldClass =
  'mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

export const GrowthToolsPanel: React.FC<GrowthToolsPanelProps> = ({
  mode,
  token,
  prospectuses,
  siteSettings,
  googleReviewsStatus,
  onRefresh,
  onToast,
}) => {
  const [title, setTitle] = useState('SAHAR Institute Prospectus');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [description, setDescription] = useState('Complete JEE & NEET classroom curriculum, faculty profiles, and campus details.');
  const [published, setPublished] = useState(true);
  const [pdfDataUrl, setPdfDataUrl] = useState('');
  const [pdfName, setPdfName] = useState('');
  const [busy, setBusy] = useState(false);

  const [reviewsUrl, setReviewsUrl] = useState(siteSettings.googleReviewsUrl || googleReviewsStatus.reviewsUrl);
  const [reviewsVisible, setReviewsVisible] = useState(siteSettings.googleReviewsVisible);
  const [hiddenIdsText, setHiddenIdsText] = useState((siteSettings.googleReviewsHiddenIds || []).join('\n'));
  const [counsellorsText, setCounsellorsText] = useState((siteSettings.counsellors || []).join('\n'));
  const [liveReviews, setLiveReviews] = useState<GoogleReviewsPayload | null>(null);
  const [syncingReviews, setSyncingReviews] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      onToast('Select a valid PDF (.pdf) file.', 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      onToast('PDF exceeds the 20 MB maximum file size.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPdfDataUrl(String(reader.result || ''));
      setPdfName(`${file.name} (${formatFileSize(file.size)})`);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadProspectus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfDataUrl) {
      onToast('Choose a PDF file first.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.uploadProspectus(token, { title, academicYear, description, published, dataUrl: pdfDataUrl });
      setPdfDataUrl('');
      setPdfName('');
      await onRefresh();
      onToast('Prospectus PDF uploaded successfully.');
    } catch (err) {
      onToast((err as Error).message || 'PDF upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async (patch: Partial<SiteSettings>) => {
    setBusy(true);
    try {
      await api.updateAdminSettings(token, patch);
      await onRefresh();
      onToast('Settings saved.');
    } catch (err) {
      onToast((err as Error).message || 'Failed to save settings.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'prospectus') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            Downloadable PDF Prospectus
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Upload the official institute PDF brochure (up to 20 MB). Only one active published edition is shown publicly.
          </p>
        </div>

        <Card className="p-5">
          <form onSubmit={handleUploadProspectus} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Prospectus Title</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className={fieldClass} required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text)]">Academic Year</label>
                <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} className={fieldClass} required />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text)]">Description</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} className={fieldClass} />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] transition-colors">
                <Upload className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                <span>{pdfName || 'Select PDF file (max 20 MB)'}</span>
                <input type="file" accept="application/pdf,.pdf" onChange={handleFileChange} className="hidden" />
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="h-4 w-4 accent-[var(--sun-500)]"
                />
                <span>Publish immediately</span>
              </label>
              <Button type="submit" disabled={busy || !pdfDataUrl} loading={busy}>
                {busy ? 'Uploading…' : 'Upload PDF'}
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-3">
          {prospectuses.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
              title="No prospectus uploaded yet"
              description="Upload your official institute brochure PDF above so students and parents can download it from the website."
            />
          ) : (
            prospectuses.map((p) => (
              <Card key={p.id} className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[var(--text)]">
                      {p.title}{' '}
                      <span className="ml-2 text-xs font-medium text-[var(--accent-text)]">({p.academicYear})</span>
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span>{formatFileSize(p.fileSizeBytes)}</span>
                      <Badge tone={p.published ? 'success' : p.isArchived ? 'neutral' : 'warning'}>
                        {p.published ? 'Published (Live)' : p.isArchived ? 'Archived' : 'Draft'}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={p.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-raised)]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await api.updateProspectus(token, p.id, { published: !p.published, isArchived: false });
                        await onRefresh();
                        onToast(p.published ? 'Prospectus unpublished.' : 'Prospectus published.');
                      } catch (err) {
                        onToast((err as Error).message || 'Could not update prospectus status.', 'error');
                      }
                    }}
                  >
                    {p.published ? 'Unpublish' : 'Publish'}
                  </Button>
                  <IconButton
                    label="Archive prospectus"
                    onClick={async () => {
                      try {
                        await api.updateProspectus(token, p.id, { isArchived: true, published: false });
                        await onRefresh();
                        onToast('Prospectus archived.');
                      } catch (err) {
                        onToast((err as Error).message || 'Could not archive prospectus.', 'error');
                      }
                    }}
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label="Delete prospectus"
                    className="hover:text-[var(--danger)]"
                    onClick={async () => {
                      try {
                        await api.deleteProspectus(token, p.id);
                        await onRefresh();
                        onToast('Prospectus deleted.');
                      } catch (err) {
                        onToast((err as Error).message || 'Could not delete prospectus.', 'error');
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    );
  }

  if (mode === 'reviews') {
    const syncGoogleReviews = async () => {
      setSyncingReviews(true);
      try {
        const res = await api.refreshGoogleReviews(token);
        setLiveReviews(res.googleReviews);
        await onRefresh();
        if (res.googleReviews.status === 'ok') {
          onToast(`Synced ${res.googleReviews.reviews.length} Google review(s).`);
        } else {
          onToast(res.googleReviews.message || 'Check Google Places API settings.', 'error');
        }
      } catch (err) {
        onToast((err as Error).message || 'Failed to sync Google reviews.', 'error');
      } finally {
        setSyncingReviews(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              Google Maps Reviews Integration
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Pulls real verified Google Maps reviews directly via Google Places API (New). Zero synthetic reviews are ever created.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={syncingReviews}
            loading={syncingReviews}
            onClick={() => void syncGoogleReviews()}
            className="self-start"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingReviews ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{syncingReviews ? 'Syncing…' : 'Fetch Live Reviews Now'}</span>
          </Button>
        </div>

        <div
          className={`rounded-xl border p-4 text-sm ${
            googleReviewsStatus.configured
              ? 'border-[var(--success)]/35 bg-[var(--success)]/10 text-[var(--text)]'
              : 'border-[var(--warning)]/35 bg-[var(--warning)]/10 text-[var(--text)]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {googleReviewsStatus.configured ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-[var(--success)] shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 text-[var(--warning)] shrink-0" aria-hidden="true" />
            )}
            <div>
              <p className="font-semibold">
                {googleReviewsStatus.configured ? 'Google Places API key connected' : 'Google Places API key missing'}
              </p>
              {!googleReviewsStatus.configured ? (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Add a Google Maps / Places API key (<strong>{googleReviewsStatus.missingVars.join(', ')}</strong>). Once configured, live reviews for SAHAR INSTITUTE load automatically.
                </p>
              ) : (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Automatically resolves SAHAR INSTITUTE&apos;s Google Maps listing or uses your configured Place ID to display genuine reviews.
                </p>
              )}
            </div>
          </div>
        </div>

        {liveReviews && (
          <Card className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-sm font-bold text-[var(--text)]">
                  {liveReviews.placeName || 'Google Maps Lookup Result'}
                </p>
                {liveReviews.placeId && (
                  <p className="text-[11px] font-mono text-[var(--text-muted)]">Place ID: {liveReviews.placeId}</p>
                )}
              </div>
              {liveReviews.rating !== null && (
                <Badge tone="sun" icon={<Star className="h-3 w-3 fill-current" aria-hidden="true" />}>
                  {liveReviews.rating.toFixed(1)} ({liveReviews.totalReviews ?? liveReviews.reviews.length} reviews)
                </Badge>
              )}
            </div>
            {liveReviews.message && <p className="text-xs text-[var(--text-muted)]">{liveReviews.message}</p>}
            {liveReviews.reviews.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2 pt-2">
                {liveReviews.reviews.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-[var(--text)]">
                      <span>{r.authorName}</span>
                      <span className="text-[var(--accent-text)]">{r.rating} ★</span>
                    </div>
                    <p className="mt-1 text-[var(--text-muted)] line-clamp-3">{r.text}</p>
                    <p className="mt-1.5 font-mono text-[10px] text-[var(--text-muted)]">ID: {r.id}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        <Card className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text)]">Official Google Reviews URL</label>
            <div className="mt-1 flex gap-2">
              <input value={reviewsUrl} onChange={(e) => setReviewsUrl(e.target.value)} className={fieldClass} />
              {isSafeHref(reviewsUrl) && (
                <a
                  href={reviewsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--surface-raised)] shrink-0"
                >
                  <span>Test</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)] cursor-pointer">
            <input
              type="checkbox"
              checked={reviewsVisible}
              onChange={(e) => setReviewsVisible(e.target.checked)}
              className="h-4 w-4 accent-[var(--sun-500)]"
            />
            <span>Show Google Reviews section on the public homepage</span>
          </label>
          <div>
            <label className="block text-xs font-semibold text-[var(--text)]">Hidden Review IDs (one per line)</label>
            <textarea
              rows={3}
              value={hiddenIdsText}
              onChange={(e) => setHiddenIdsText(e.target.value)}
              className={`${fieldClass} font-mono text-xs`}
            />
          </div>
          <Button
            type="button"
            disabled={busy}
            loading={busy}
            onClick={() =>
              void saveSettings({
                googleReviewsUrl: reviewsUrl.trim(),
                googleReviewsVisible: reviewsVisible,
                googleReviewsHiddenIds: hiddenIdsText
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>Save Review Settings</span>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--text)]">
          <Settings className="h-5 w-5 text-[var(--accent-text)]" aria-hidden="true" />
          <span>Website Settings</span>
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          Manage default counsellors list and integration display preferences.
        </p>
      </div>
      <Card className="max-w-xl p-5 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[var(--text)]">
            Admissions Counsellors (one per line)
          </label>
          <textarea
            rows={4}
            value={counsellorsText}
            onChange={(e) => setCounsellorsText(e.target.value)}
            className={fieldClass}
          />
        </div>
        <Button
          type="button"
          disabled={busy}
          loading={busy}
          onClick={() =>
            void saveSettings({
              counsellors: counsellorsText
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>Save Website Settings</span>
        </Button>
      </Card>
    </div>
  );
};
