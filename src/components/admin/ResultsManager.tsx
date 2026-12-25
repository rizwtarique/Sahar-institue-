import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { sortResultsList } from '../../lib/validation';
import { FilterTabs } from '../ui/Primitives';
import { OptimizedImage } from '../ui/OptimizedImage';
import { ConfirmDialog } from './ConfirmDialog';
import { MediaUploader, type SelectedMediaValue } from './MediaUploader';
import type { PublicResult } from '../../lib/types';

interface ResultsManagerProps {
  token: string;
  results: PublicResult[];
  onRefresh: () => Promise<void>;
  onPublicRefresh: () => void;
  onNotify: (msg: string) => void;
}

type StatusFilter = 'ACTIVE' | 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';

interface ResultFormState {
  studentDisplayName: string;
  program: 'JEE' | 'NEET';
  examYear: number;
  rankOrScore: string;
  percentile: string;
  achievement: string;
  streamNote: string;
  displayOrder: number;
  permissionConfirmed: boolean;
  isPublished: boolean;
  media: SelectedMediaValue;
}

const EMPTY_MEDIA: SelectedMediaValue = {
  photoUrl: null,
  photoDetailUrl: null,
  photoThumbUrl: null,
  photoBlurUrl: null,
};

function makeEmptyResultForm(nextOrder: number): ResultFormState {
  return {
    studentDisplayName: '',
    program: 'JEE',
    examYear: 2026,
    rankOrScore: '',
    percentile: '',
    achievement: '',
    streamNote: 'Classroom Program',
    displayOrder: nextOrder,
    permissionConfirmed: false,
    isPublished: false,
    media: { ...EMPTY_MEDIA },
  };
}

export function ResultsManager({
  token,
  results,
  onRefresh,
  onPublicRefresh,
  onNotify,
}: ResultsManagerProps) {
  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PublicResult | null>(null);
  const [form, setForm] = useState<ResultFormState>(() => makeEmptyResultForm(1));
  const [tempUploadedUrls, setTempUploadedUrls] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PublicResult | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const sortedResults = useMemo(() => sortResultsList(results), [results]);

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(results.map((r) => r.examYear))).sort((a, b) => b - a);
    return years;
  }, [results]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedResults.filter((r) => {
      if (statusFilter === 'ACTIVE' && r.isArchived) return false;
      if (statusFilter === 'PUBLISHED' && (!r.isPublished || r.isArchived)) return false;
      if (statusFilter === 'DRAFT' && (r.isPublished || r.isArchived)) return false;
      if (statusFilter === 'ARCHIVED' && !r.isArchived) return false;
      if (programFilter !== 'ALL' && r.program !== programFilter) return false;
      if (yearFilter !== 'ALL' && String(r.examYear) !== yearFilter) return false;
      if (!q) return true;
      return (
        r.studentDisplayName.toLowerCase().includes(q) ||
        r.rankOrScore.toLowerCase().includes(q) ||
        (r.percentile || '').toLowerCase().includes(q) ||
        r.achievement.toLowerCase().includes(q)
      );
    });
  }, [sortedResults, search, programFilter, yearFilter, statusFilter]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) void closeModalWithoutSaving();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, saving, tempUploadedUrls]);

  const openCreate = () => {
    const maxOrder = sortedResults.reduce((m, r) => Math.max(m, r.displayOrder ?? 0), 0);
    setEditing(null);
    setForm(makeEmptyResultForm(maxOrder + 1));
    setTempUploadedUrls([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: PublicResult) => {
    setEditing(item);
    setForm({
      studentDisplayName: item.studentDisplayName,
      program: item.program,
      examYear: item.examYear,
      rankOrScore: item.rankOrScore,
      percentile: item.percentile || '',
      achievement: item.achievement || '',
      streamNote: item.streamNote || 'Classroom Program',
      displayOrder: item.displayOrder ?? 0,
      permissionConfirmed: item.permissionConfirmed,
      isPublished: item.isPublished,
      media: {
        photoUrl: item.photoUrl || null,
        photoDetailUrl: item.photoDetailUrl || item.photoUrl || null,
        photoThumbUrl: item.photoThumbUrl || item.photoUrl || null,
        photoBlurUrl: item.photoBlurUrl || null,
      },
    });
    setTempUploadedUrls([]);
    setFormError('');
    setModalOpen(true);
  };

  const closeModalWithoutSaving = async () => {
    if (tempUploadedUrls.length > 0) {
      await api.deleteMedia(token, tempUploadedUrls).catch(() => undefined);
    }
    setTempUploadedUrls([]);
    setModalOpen(false);
    setEditing(null);
    setFormError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (form.studentDisplayName.trim().length < 2) {
      setFormError('Enter the student name (at least 2 characters).');
      return;
    }
    if (!form.rankOrScore.trim()) {
      setFormError('Enter the verified rank or score.');
      return;
    }
    if (form.isPublished && !form.permissionConfirmed) {
      setFormError('Confirm verification and student/guardian permission before publishing.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        studentDisplayName: form.studentDisplayName.trim(),
        program: form.program,
        examYear: Number(form.examYear),
        rankOrScore: form.rankOrScore.trim(),
        percentile: form.percentile.trim(),
        achievement: form.achievement.trim(),
        streamNote: form.streamNote.trim() || 'Classroom Program',
        displayOrder: Number.isFinite(form.displayOrder) ? form.displayOrder : 0,
        permissionConfirmed: form.permissionConfirmed,
        isPublished: form.isPublished,
        photoUrl: form.media.photoUrl,
        photoDetailUrl: form.media.photoDetailUrl,
        photoThumbUrl: form.media.photoThumbUrl,
        photoBlurUrl: form.media.photoBlurUrl,
      };

      if (editing) {
        await api.updateResult(token, editing.id, payload);
        onNotify(`Updated result for ${payload.studentDisplayName}`);
      } else {
        await api.createResult(token, payload);
        onNotify(`Saved result for ${payload.studentDisplayName}`);
      }

      const unused = tempUploadedUrls.filter(
        (u) => u !== payload.photoUrl && u !== payload.photoDetailUrl && u !== payload.photoThumbUrl,
      );
      if (unused.length > 0) {
        await api.deleteMedia(token, unused).catch(() => undefined);
      }

      setTempUploadedUrls([]);
      setModalOpen(false);
      setEditing(null);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      setFormError((err as Error).message || 'Failed to save student result.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: PublicResult) => {
    if (!item.isPublished && !item.permissionConfirmed) {
      onNotify('Edit this entry and confirm student/guardian permission before publishing.');
      return;
    }
    setBusyId(item.id);
    try {
      await api.updateResult(token, item.id, {
        isPublished: !item.isPublished,
        isArchived: false,
      });
      onNotify(item.isPublished ? `${item.studentDisplayName} unpublished` : `${item.studentDisplayName} published`);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to update result visibility.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleArchive = async (item: PublicResult) => {
    setBusyId(item.id);
    try {
      const nextArchived = !item.isArchived;
      await api.updateResult(token, item.id, {
        isArchived: nextArchived,
        isPublished: false,
      });
      onNotify(nextArchived ? `${item.studentDisplayName} archived` : `${item.studentDisplayName} restored as draft`);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to archive result.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveOrder = async (item: PublicResult, direction: -1 | 1) => {
    const idx = sortedResults.findIndex((r) => r.id === item.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sortedResults.length) return;
    const neighbor = sortedResults[swapIdx];
    const currentOrder = item.displayOrder ?? idx + 1;
    const neighborOrder = neighbor.displayOrder ?? swapIdx + 1;
    const newCurrent = neighborOrder === currentOrder ? currentOrder + direction : neighborOrder;
    const newNeighbor = currentOrder;

    setBusyId(item.id);
    try {
      await Promise.all([
        api.updateResult(token, item.id, { displayOrder: newCurrent }),
        api.updateResult(token, neighbor.id, { displayOrder: newNeighbor }),
      ]);
      onNotify('Result order updated');
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to reorder results.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteResult(token, deleteTarget.id);
      onNotify(`Deleted result for ${deleteTarget.studentDisplayName}`);
      setDeleteTarget(null);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to delete result.');
    } finally {
      setDeleting(false);
    }
  };

  const makeInitials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'ST';

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative max-w-xs w-full">
              <Search className="h-4 w-4 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, rank, score..."
                aria-label="Search results"
                className="w-full rounded-lg border border-[#E8E3EF] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
              />
            </div>

            <select
              aria-label="Filter results by year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
            >
              <option value="ALL">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Result</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <FilterTabs
            ariaLabel="Filter results by exam"
            value={programFilter}
            onChange={setProgramFilter}
            options={[
              { value: 'ALL', label: 'All Exams' },
              { value: 'JEE', label: 'JEE' },
              { value: 'NEET', label: 'NEET' },
            ]}
          />
          <FilterTabs
            ariaLabel="Filter results by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'PUBLISHED', label: 'Published' },
              { value: 'DRAFT', label: 'Draft' },
              { value: 'ARCHIVED', label: 'Archived' },
            ]}
          />
        </div>
      </div>

      {/* Listing */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-10 text-center">
          <ShieldCheck className="h-7 w-7 text-[#5420B8] mx-auto mb-2" aria-hidden="true" />
          <p className="font-display text-base font-bold text-[#171321]">No student results yet</p>
          <p className="mt-1 text-sm text-[#6B6675] max-w-md mx-auto">
            Only verified results with confirmed student/guardian permission are published on the public Results page.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
          {filtered.map((item) => {
            const globalIdx = sortedResults.findIndex((r) => r.id === item.id);
            const isBusy = busyId === item.id;
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-[#FAF8FE]/60 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="h-14 w-14 rounded-xl overflow-hidden border border-[#E8E3EF] bg-[#F7F3FF] shrink-0">
                    <OptimizedImage
                      src={item.photoUrl}
                      thumbSrc={item.photoThumbUrl}
                      blurDataUrl={item.photoBlurUrl}
                      alt={item.studentDisplayName}
                      variant="thumb"
                      fallbackLabel={makeInitials(item.studentDisplayName)}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-bold text-[#171321] truncate">
                        {item.studentDisplayName}
                      </p>
                      <span className="text-[11px] font-semibold text-[#5420B8] bg-[#F7F3FF] px-2 py-0.5 rounded-full">
                        {item.program} {item.examYear}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          item.isArchived
                            ? 'bg-[#E8E3EF] text-[#6B6675]'
                            : item.isPublished
                              ? 'bg-[#15803D]/10 text-[#15803D]'
                              : 'bg-[#F59E0B]/15 text-[#92400E]'
                        }`}
                      >
                        {item.isArchived ? 'Archived' : item.isPublished ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#171321] mt-0.5 tabular-nums">
                      {item.rankOrScore}
                      {item.percentile ? ` · ${item.percentile}` : ''}
                    </p>
                    <p className="text-xs text-[#6B6675] truncate mt-0.5">
                      {item.permissionConfirmed ? 'Permission confirmed' : 'Permission pending'}
                      {item.achievement ? ` · ${item.achievement}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy || globalIdx === 0}
                    onClick={() => void handleMoveOrder(item, -1)}
                    aria-label={`Move ${item.studentDisplayName} up`}
                    title="Move up"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E8E3EF] bg-white text-[#6B6675] hover:text-[#171321] hover:bg-[#F7F3FF] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || globalIdx === sortedResults.length - 1}
                    onClick={() => void handleMoveOrder(item, 1)}
                    aria-label={`Move ${item.studentDisplayName} down`}
                    title="Move down"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E8E3EF] bg-white text-[#6B6675] hover:text-[#171321] hover:bg-[#F7F3FF] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  {!item.isArchived && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTogglePublish(item)}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] disabled:opacity-50 cursor-pointer"
                    >
                      {item.isPublished ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Unpublish</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Publish</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openEdit(item)}
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:bg-[#F7F3FF] disabled:opacity-50 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleArchive(item)}
                    aria-label={item.isArchived ? `Restore ${item.studentDisplayName}` : `Archive ${item.studentDisplayName}`}
                    title={item.isArchived ? 'Restore as draft' : 'Archive'}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E8E3EF] bg-white text-[#6B6675] hover:text-[#5420B8] hover:bg-[#F7F3FF] disabled:opacity-50 cursor-pointer"
                  >
                    {item.isArchived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`Delete ${item.studentDisplayName}`}
                    title="Delete permanently"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E8E3EF] bg-white text-[#6B6675] hover:text-[#B42318] hover:bg-[#B42318]/5 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="result-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          onClick={() => {
            if (!saving) void closeModalWithoutSaving();
          }}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-[#E8E3EF] bg-white shadow-xl my-auto max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-white border-b border-[#E8E3EF] px-6 py-4 flex items-center justify-between">
              <div>
                <h2 id="result-modal-title" className="font-display text-lg font-bold text-[#171321]">
                  {editing ? `Edit Result — ${editing.studentDisplayName}` : 'Add Student Result'}
                </h2>
                <p className="text-xs text-[#6B6675]">
                  Publish only verified results with student/guardian permission confirmed.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                aria-label="Close modal"
                onClick={() => void closeModalWithoutSaving()}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E8E3EF] text-[#171321] hover:bg-[#F7F3FF] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="overflow-y-auto px-6 py-5 space-y-4 flex-1">
                {formError && (
                  <div role="alert" className="rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 px-3.5 py-2.5 text-sm text-[#B42318]">
                    {formError}
                  </div>
                )}

                <MediaUploader
                  token={token}
                  folder="results"
                  label="Student Photograph (Optional)"
                  fallbackLabel={makeInitials(form.studentDisplayName)}
                  value={form.media}
                  onChange={(next, uploaded) => {
                    setForm((prev) => ({ ...prev, media: next }));
                    if (uploaded) {
                      setTempUploadedUrls((prev) => [...prev, uploaded.photoUrl]);
                    }
                  }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="res-name" className="block text-sm font-medium text-[#171321] mb-1">
                      Student Name *
                    </label>
                    <input
                      id="res-name"
                      required
                      value={form.studentDisplayName}
                      onChange={(e) => setForm({ ...form, studentDisplayName: e.target.value })}
                      placeholder="Verified display name"
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="res-exam" className="block text-sm font-medium text-[#171321] mb-1">
                      Examination Type *
                    </label>
                    <select
                      id="res-exam"
                      value={form.program}
                      onChange={(e) => setForm({ ...form, program: e.target.value as 'JEE' | 'NEET' })}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                    >
                      <option value="JEE">JEE</option>
                      <option value="NEET">NEET</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="res-score" className="block text-sm font-medium text-[#171321] mb-1">
                      Rank or Score *
                    </label>
                    <input
                      id="res-score"
                      required
                      value={form.rankOrScore}
                      onChange={(e) => setForm({ ...form, rankOrScore: e.target.value })}
                      placeholder="e.g. AIR or Score / 720"
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="res-pct" className="block text-sm font-medium text-[#171321] mb-1">
                      Percentile (Optional)
                    </label>
                    <input
                      id="res-pct"
                      value={form.percentile}
                      onChange={(e) => setForm({ ...form, percentile: e.target.value })}
                      placeholder="e.g. 99.xx percentile"
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="res-year" className="block text-sm font-medium text-[#171321] mb-1">
                      Examination Year *
                    </label>
                    <input
                      id="res-year"
                      required
                      type="number"
                      min={2015}
                      max={2035}
                      value={form.examYear}
                      onChange={(e) => setForm({ ...form, examYear: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="res-order" className="block text-sm font-medium text-[#171321] mb-1">
                      Display Order
                    </label>
                    <input
                      id="res-order"
                      type="number"
                      min={0}
                      max={9999}
                      value={form.displayOrder}
                      onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="res-stream" className="block text-sm font-medium text-[#171321] mb-1">
                    Batch / Stream Note
                  </label>
                  <input
                    id="res-stream"
                    value={form.streamNote}
                    onChange={(e) => setForm({ ...form, streamNote: e.target.value })}
                    placeholder="Classroom Program"
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                  />
                </div>

                <div>
                  <label htmlFor="res-ach" className="block text-sm font-medium text-[#171321] mb-1">
                    Achievement Description (Optional)
                  </label>
                  <textarea
                    id="res-ach"
                    rows={2}
                    value={form.achievement}
                    onChange={(e) => setForm({ ...form, achievement: e.target.value })}
                    placeholder="Short verified outcome note"
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                  />
                </div>

                <div className="rounded-xl border border-[#E8E3EF] bg-[#FAF8FE] p-4 space-y-2.5">
                  <label className="flex items-start gap-2.5 text-sm text-[#171321] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.permissionConfirmed}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          permissionConfirmed: e.target.checked,
                          isPublished: e.target.checked ? prev.isPublished : false,
                        }))
                      }
                      className="h-4 w-4 mt-0.5 accent-[#5420B8]"
                    />
                    <span>I confirm supporting scorecard evidence and student/guardian permission to display this result and photo.</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-[#6B6675] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isPublished}
                      disabled={!form.permissionConfirmed}
                      onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                      className="h-4 w-4 accent-[#5420B8] disabled:opacity-50"
                    />
                    <span>Publish immediately on public Results page</span>
                  </label>
                </div>
              </div>

              <div className="shrink-0 bg-white px-6 py-4 border-t border-[#E8E3EF] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void closeModalWithoutSaving()}
                  className="px-4 py-2 rounded-lg border border-[#E8E3EF] bg-white text-sm font-medium text-[#171321] hover:bg-[#FAF8FE] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Result'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Student Result?"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.studentDisplayName}'s result record? Their stored photograph will also be deleted.`
            : ''
        }
        confirmLabel="Delete Permanently"
        danger
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
