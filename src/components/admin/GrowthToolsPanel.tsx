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

interface GrowthToolsPanelProps {
  mode: 'prospectus' | 'reviews' | 'settings';
  token: string;
  prospectuses: ProspectusRecord[];
  siteSettings: SiteSettings;
  googleReviewsStatus: { configured: boolean; missingVars: string[]; reviewsUrl: string };
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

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

  // Reviews live preview & settings state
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
          <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
            Downloadable PDF Prospectus
          </h2>
          <p className="text-sm text-[#4F4A5C]">
            Upload the official institute PDF brochure (up to 20 MB). Only one active published edition is shown publicly.
          </p>
        </div>

        <form onSubmit={handleUploadProspectus} className="space-y-4 rounded-xl border border-purple-100 bg-white p-5 shadow-xs">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Prospectus Title</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171321]">Academic Year</label>
              <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#171321]">Description</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-purple-200 bg-[#F5F1FF] px-4 py-2 text-xs font-semibold text-[#5420B8] hover:bg-purple-100">
              <Upload className="h-4 w-4" />
              <span>{pdfName || 'Select PDF file (max 20 MB)'}</span>
              <input type="file" accept="application/pdf,.pdf" onChange={handleFileChange} className="hidden" />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[#171321]">
              <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
              Publish immediately
            </label>
            <button
              type="submit"
              disabled={busy || !pdfDataUrl}
              className="rounded-lg bg-[#5420B8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#431896] disabled:opacity-50"
            >
              {busy ? 'Uploading…' : 'Upload PDF'}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {prospectuses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
              No prospectus uploaded yet.
            </div>
          ) : (
            prospectuses.map((p) => (
              <div key={p.id} className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#5420B8]" />
                  <div>
                    <p className="font-semibold text-[#171321]">
                      {p.title}{' '}
                      <span className="ml-2 text-xs font-medium text-[#5420B8]">({p.academicYear})</span>
                    </p>
                    <p className="text-xs text-[#6B6578]">
                      {formatFileSize(p.fileSizeBytes)} · {p.published ? 'Published (Live)' : p.isArchived ? 'Archived' : 'Draft'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={p.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 text-xs font-semibold text-[#171321] hover:bg-gray-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.updateProspectus(token, p.id, { published: !p.published, isArchived: false });
                        await onRefresh();
                        onToast(p.published ? 'Prospectus unpublished.' : 'Prospectus published.');
                      } catch (err) {
                        onToast((err as Error).message || 'Could not update prospectus status.', 'error');
                      }
                    }}
                    className="rounded-md border border-purple-200 px-2.5 py-1 text-xs font-semibold text-[#5420B8] hover:bg-[#F5F1FF]"
                  >
                    {p.published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.updateProspectus(token, p.id, { isArchived: true, published: false });
                        await onRefresh();
                        onToast('Prospectus archived.');
                      } catch (err) {
                        onToast((err as Error).message || 'Could not archive prospectus.', 'error');
                      }
                    }}
                    className="rounded-md border border-gray-200 p-1.5 text-amber-700 hover:bg-amber-50"
                    title="Archive"
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.deleteProspectus(token, p.id);
                        await onRefresh();
                        onToast('Prospectus deleted.');
                      } catch (err) {
                        onToast((err as Error).message || 'Could not delete prospectus.', 'error');
                      }
                    }}
                    className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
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
            <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
              Google Maps Reviews Integration
            </h2>
            <p className="text-sm text-[#4F4A5C]">
              Pulls real verified Google Maps reviews directly via Google Places API (New). Zero synthetic reviews are ever created.
            </p>
          </div>
          <button
            type="button"
            disabled={syncingReviews}
            onClick={() => void syncGoogleReviews()}
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#431896] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingReviews ? 'animate-spin' : ''}`} />
            <span>{syncingReviews ? 'Syncing…' : 'Fetch Live Reviews Now'}</span>
          </button>
        </div>

        <div className={`rounded-xl border p-4 text-sm ${googleReviewsStatus.configured ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-amber-200 bg-amber-50 text-amber-950'}`}>
          <div className="flex items-start gap-2.5">
            {googleReviewsStatus.configured ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 text-amber-600" />
            )}
            <div>
              <p className="font-semibold">
                {googleReviewsStatus.configured ? 'Google Places API key connected' : 'Google Places API key missing'}
              </p>
              {!googleReviewsStatus.configured ? (
                <p className="mt-1 text-xs">
                  Add a Google Maps / Places API key (<strong>{googleReviewsStatus.missingVars.join(', ')}</strong>). Once configured, live reviews for SAHAR INSTITUTE load automatically.
                </p>
              ) : (
                <p className="mt-1 text-xs">
                  Automatically resolves SAHAR INSTITUTE&apos;s Google Maps listing or uses your configured Place ID to display genuine reviews.
                </p>
              )}
            </div>
          </div>
        </div>

        {liveReviews && (
          <div className="rounded-xl border border-purple-200 bg-white p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-sm font-bold text-[#171321]">
                  {liveReviews.placeName || 'Google Maps Lookup Result'}
                </p>
                {liveReviews.placeId && (
                  <p className="text-[11px] font-mono text-[#6B6675]">Place ID: {liveReviews.placeId}</p>
                )}
              </div>
              {liveReviews.rating !== null && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {liveReviews.rating.toFixed(1)} ({liveReviews.totalReviews ?? liveReviews.reviews.length} reviews)
                </span>
              )}
            </div>
            {liveReviews.message && (
              <p className="text-xs text-[#4F4A5C]">{liveReviews.message}</p>
            )}
            {liveReviews.reviews.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2 pt-2">
                {liveReviews.reviews.map((r) => (
                  <div key={r.id} className="rounded-lg border border-gray-200 bg-[#FAF8FE] p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#171321]">
                      <span>{r.authorName}</span>
                      <span>{r.rating} ★</span>
                    </div>
                    <p className="mt-1 text-[#4F4A5C] line-clamp-3">{r.text}</p>
                    <p className="mt-1.5 font-mono text-[10px] text-[#6B6675]">ID: {r.id}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
          <div>
            <label className="block text-xs font-semibold text-[#171321]">Official Google Reviews URL</label>
            <div className="mt-1 flex gap-2">
              <input value={reviewsUrl} onChange={(e) => setReviewsUrl(e.target.value)} className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              {isSafeHref(reviewsUrl) && (
                <a href={reviewsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-[#5420B8]">
                  Test <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-[#171321]">
            <input type="checkbox" checked={reviewsVisible} onChange={(e) => setReviewsVisible(e.target.checked)} />
            Show Google Reviews section on the public homepage
          </label>
          <div>
            <label className="block text-xs font-semibold text-[#171321]">Hidden Review IDs (one per line)</label>
            <textarea rows={3} value={hiddenIdsText} onChange={(e) => setHiddenIdsText(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-xs font-mono" />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void saveSettings({
                googleReviewsUrl: reviewsUrl.trim(),
                googleReviewsVisible: reviewsVisible,
                googleReviewsHiddenIds: hiddenIdsText.split('\n').map((s) => s.trim()).filter(Boolean),
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#431896]"
          >
            <Save className="h-4 w-4" /> Save Review Settings
          </button>
        </div>
      </div>
    );
  }

  // Settings mode
  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
          <Settings className="h-5 w-5 text-[#5420B8]" /> Website Settings
        </h2>
        <p className="text-sm text-[#4F4A5C]">Manage default counsellors list and integration display preferences.</p>
      </div>
      <div className="max-w-xl space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
        <div>
          <label className="block text-xs font-semibold text-[#171321]">Admissions Counsellors (one per line)</label>
          <textarea
            rows={4}
            value={counsellorsText}
            onChange={(e) => setCounsellorsText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void saveSettings({
              counsellors: counsellorsText.split('\n').map((s) => s.trim()).filter(Boolean),
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-sm font-semibold text-white"
        >
          <Save className="h-4 w-4" /> Save Website Settings
        </button>
      </div>
    </div>
  );
};
