import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ExternalLink,
  Pencil,
  Plus,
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
import { Badge, Button, Card, EmptyState, ErrorState, SearchBar } from '../ui/DawnUI';

interface ResultsManagerProps {
  token: string;
  results: PublicResult[];
  onRefresh: () => Promise<void>;
  onPublicRefresh: () => void;
  onNavigate?: (path: string) => void;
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
  course: string;
  academicSession: string;
  achievementTitle: string;
  achievementBadge: string;
  successStory: string;
  preparationJourney: string;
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
    course: '',
    academicSession: '',
    achievementTitle: '',
    achievementBadge: '',
    successStory: '',
    preparationJourney: '',
    displayOrder: nextOrder,
    permissionConfirmed: false,
    isPublished: false,
    media: { ...EMPTY_MEDIA },
  };
}

const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/20';

export function ResultsManager({
  token,
  results,
  onRefresh,
  onPublicRefresh,
  onNavigate,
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
      course: item.course || '',
      academicSession: item.academicSession || '',
      achievementTitle: item.achievementTitle || '',
      achievementBadge: item.achievementBadge || '',
      successStory: item.successStory || '',
      preparationJourney: item.preparationJourney || '',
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
      setFormError('Enter the rank or score.');
      return;
    }
    if (!Number.isFinite(form.examYear) || form.examYear < 2015 || form.examYear > 2035) {
      setFormError('Enter a valid examination year between 2015 and 2035.');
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
        course: form.course.trim(),
        academicSession: form.academicSession.trim(),
        achievementTitle: form.achievementTitle.trim(),
        achievementBadge: form.achievementBadge.trim(),
        successStory: form.successStory.trim(),
        preparationJourney: form.preparationJourney.trim(),
        displayOrder: Number.isFinite(form.displayOrder) ? form.displayOrder : 0,
        permissionConfirmed: true,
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
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search student, rank, score..."
              ariaLabel="Search results"
              className="max-w-xs w-full"
            />

            <select
              aria-label="Filter results by year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
            >
              <option value="ALL">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <Button variant="primary" size="md" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Result</span>
          </Button>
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
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          title="No student results yet"
          description="Add student ranks, exam years, and detailed success stories to display on the public Results page."
        />
      ) : (
        <Card className="divide-y divide-[var(--border)]">
          {filtered.map((item) => {
            const globalIdx = sortedResults.findIndex((r) => r.id === item.id);
            const isBusy = busyId === item.id;
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-[var(--surface-raised)]/60 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="h-14 w-14 rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)] shrink-0">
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
                      <p className="font-display text-sm font-bold text-[var(--text)] truncate">
                        {item.studentDisplayName}
                      </p>
                      <Badge tone="neutral">
                        {item.program} {item.examYear}
                      </Badge>
                      <Badge
                        tone={item.isArchived ? 'neutral' : item.isPublished ? 'success' : 'warning'}
                        icon={
                          item.isArchived ? (
                            <Archive className="h-3 w-3" aria-hidden="true" />
                          ) : item.isPublished ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3 w-3" aria-hidden="true" />
                          )
                        }
                      >
                        {item.isArchived ? 'Archived' : item.isPublished ? 'Published' : 'Draft'}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-[var(--text)] mt-0.5 tabular-nums">
                      {item.rankOrScore}
                      {item.percentile ? ` · ${item.percentile}` : ''}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      {`Exam Year ${item.examYear}`}
                      {item.successStory ? ' · Detailed story ready' : ' · Add detailed story'}
                      {item.achievementTitle || item.achievement
                        ? ` · ${item.achievementTitle || item.achievement}`
                        : ''}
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
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || globalIdx === sortedResults.length - 1}
                    onClick={() => void handleMoveOrder(item, 1)}
                    aria-label={`Move ${item.studentDisplayName} down`}
                    title="Move down"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  {item.isPublished && !item.isArchived && onNavigate && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => onNavigate(`/results?student=${encodeURIComponent(item.id)}`)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>View Story</span>
                    </Button>
                  )}

                  {!item.isArchived && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleTogglePublish(item)}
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
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => openEdit(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleArchive(item)}
                    aria-label={item.isArchived ? `Restore ${item.studentDisplayName}` : `Archive ${item.studentDisplayName}`}
                    title={item.isArchived ? 'Restore as draft' : 'Archive'}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] disabled:opacity-50 cursor-pointer"
                  >
                    {item.isArchived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`Delete ${item.studentDisplayName}`}
                    title="Delete permanently"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/10 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="result-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => {
            if (!saving) void closeModalWithoutSaving();
          }}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl my-auto max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-[var(--surface)] border-b border-[var(--border)] px-6 py-4 flex items-center justify-between">
              <div>
                <h2 id="result-modal-title" className="font-display text-lg font-bold text-[var(--text)]">
                  {editing ? `Edit Result — ${editing.studentDisplayName}` : 'Add Student Result'}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Publish student results, exam years, and detailed success stories on the public Results page.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                aria-label="Close modal"
                onClick={() => void closeModalWithoutSaving()}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="overflow-y-auto px-6 py-5 space-y-4 flex-1">
                {formError && <ErrorState message={formError} />}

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
                    <label htmlFor="res-name" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Student Name *
                    </label>
                    <input
                      id="res-name"
                      required
                      value={form.studentDisplayName}
                      onChange={(e) => setForm({ ...form, studentDisplayName: e.target.value })}
                      placeholder="Verified display name"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="res-exam" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Examination Type *
                    </label>
                    <select
                      id="res-exam"
                      value={form.program}
                      onChange={(e) => setForm({ ...form, program: e.target.value as 'JEE' | 'NEET' })}
                      className={INPUT_CLASS}
                    >
                      <option value="JEE">JEE</option>
                      <option value="NEET">NEET</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="res-score" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Rank or Score *
                    </label>
                    <input
                      id="res-score"
                      required
                      value={form.rankOrScore}
                      onChange={(e) => setForm({ ...form, rankOrScore: e.target.value })}
                      placeholder="e.g. AIR or Score / 720"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="res-pct" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Percentile (Optional)
                    </label>
                    <input
                      id="res-pct"
                      value={form.percentile}
                      onChange={(e) => setForm({ ...form, percentile: e.target.value })}
                      placeholder="e.g. 99.xx percentile"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="res-year" className="block text-sm font-medium text-[var(--text)] mb-1">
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
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="res-order" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Display Order
                    </label>
                    <input
                      id="res-order"
                      type="number"
                      min={0}
                      max={9999}
                      value={form.displayOrder}
                      onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="res-course" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Course / Batch
                    </label>
                    <input
                      id="res-course"
                      value={form.course}
                      onChange={(e) => setForm({ ...form, course: e.target.value })}
                      placeholder="e.g. Two-Year JEE Classroom"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="res-session" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Academic Session
                    </label>
                    <input
                      id="res-session"
                      value={form.academicSession}
                      onChange={(e) => setForm({ ...form, academicSession: e.target.value })}
                      placeholder="e.g. 2024–2026"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="res-stream" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Batch / Stream Note
                    </label>
                    <input
                      id="res-stream"
                      value={form.streamNote}
                      onChange={(e) => setForm({ ...form, streamNote: e.target.value })}
                      placeholder="Classroom Program"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="res-badge" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Highlight Badge (Optional)
                    </label>
                    <input
                      id="res-badge"
                      value={form.achievementBadge}
                      onChange={(e) => setForm({ ...form, achievementBadge: e.target.value })}
                      placeholder="e.g. JEE 2026 Star or Top 1%"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="res-story-title" className="block text-sm font-medium text-[var(--text)] mb-1">
                    Success Story Headline (Optional)
                  </label>
                  <input
                    id="res-story-title"
                    value={form.achievementTitle}
                    onChange={(e) => setForm({ ...form, achievementTitle: e.target.value })}
                    placeholder="Concise headline displayed on the student's profile page"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="res-ach" className="block text-sm font-medium text-[var(--text)] mb-1">
                    Short Outcome Summary (Optional)
                  </label>
                  <textarea
                    id="res-ach"
                    rows={2}
                    value={form.achievement}
                    onChange={(e) => setForm({ ...form, achievement: e.target.value })}
                    placeholder="Short outcome note shown on summary cards"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="res-success-story" className="block text-sm font-medium text-[var(--text)] mb-1">
                    Detailed Success Story
                  </label>
                  <textarea
                    id="res-success-story"
                    rows={4}
                    maxLength={2400}
                    value={form.successStory}
                    onChange={(e) => setForm({ ...form, successStory: e.target.value })}
                    placeholder="Share the student's full story, turning points, subject breakthroughs, and mentorship impact shown on /results?student=..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="res-prep-journey" className="block text-sm font-medium text-[var(--text)] mb-1">
                    Preparation Journey &amp; Strategy (Optional)
                  </label>
                  <textarea
                    id="res-prep-journey"
                    rows={3}
                    maxLength={2400}
                    value={form.preparationJourney}
                    onChange={(e) => setForm({ ...form, preparationJourney: e.target.value })}
                    placeholder="Daily study routine, mock-test analysis, NCERT/module strategy, and doubt-clearing habits..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
                  <label className="flex items-center gap-2.5 text-sm font-medium text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isPublished}
                      onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                      className="h-4 w-4 accent-[var(--sun-500)]"
                    />
                    <span>Publish immediately on public Results page</span>
                  </label>
                </div>
              </div>

              <div className="shrink-0 bg-[var(--surface)] px-6 py-4 border-t border-[var(--border)] flex items-center justify-end gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void closeModalWithoutSaving()}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Result'}
                </Button>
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
