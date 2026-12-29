import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Calendar,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { filterVerifiedAchievers, sortResultsList } from '../../lib/validation';
import { FilterTabs } from '../ui/Primitives';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, SearchBar } from '../ui/DawnUI';
import { OptimizedImage } from '../ui/OptimizedImage';
import { ConfirmDialog } from './ConfirmDialog';
import { MediaUploader, type SelectedMediaValue } from './MediaUploader';
import type { PublicResult } from '../../lib/types';

interface StudentAchieversManagerProps {
  token: string;
  results: PublicResult[];
  onRefresh: () => Promise<void>;
  onPublicRefresh: () => void;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
}

type StatusFilter = 'ACTIVE' | 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';
type PreviewMode = 'card' | 'story';

interface AchieverFormState {
  studentDisplayName: string;
  program: 'JEE' | 'NEET';
  examYear: number;
  course: string;
  academicSession: string;
  streamNote: string;
  rankOrScore: string;
  percentile: string;
  achievementBadge: string;
  achievementTitle: string;
  achievement: string;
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

const fieldClass =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

function makeEmptyAchieverForm(nextOrder: number): AchieverFormState {
  return {
    studentDisplayName: '',
    program: 'NEET',
    examYear: 2026,
    course: 'Target Classroom Batch',
    academicSession: '2025–2026',
    streamNote: 'Classroom Program',
    rankOrScore: '',
    percentile: '',
    achievementBadge: 'Verified Achiever',
    achievementTitle: '',
    achievement: '',
    successStory: '',
    preparationJourney: '',
    displayOrder: nextOrder,
    permissionConfirmed: false,
    isPublished: false,
    media: { ...EMPTY_MEDIA },
  };
}

function makeInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'SI'
  );
}

export function StudentAchieversManager({
  token,
  results,
  onRefresh,
  onPublicRefresh,
  onNavigate,
  onNotify,
}: StudentAchieversManagerProps) {
  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('card');
  const [editing, setEditing] = useState<PublicResult | null>(null);
  const [form, setForm] = useState<AchieverFormState>(() => makeEmptyAchieverForm(1));
  const [tempUploadedUrls, setTempUploadedUrls] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PublicResult | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const sortedResults = useMemo(() => sortResultsList(results), [results]);

  const liveShowcaseCount = useMemo(
    () => filterVerifiedAchievers(sortedResults).length,
    [sortedResults],
  );

  const draftCount = useMemo(
    () => sortedResults.filter((r) => !r.isArchived && (!r.isPublished || !r.permissionConfirmed)).length,
    [sortedResults],
  );

  const availableYears = useMemo(
    () => Array.from(new Set(results.map((r) => r.examYear))).sort((a, b) => b - a),
    [results],
  );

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
        (r.achievementBadge || '').toLowerCase().includes(q) ||
        (r.achievementTitle || '').toLowerCase().includes(q) ||
        (r.course || '').toLowerCase().includes(q) ||
        (r.academicSession || '').toLowerCase().includes(q) ||
        (r.achievement || '').toLowerCase().includes(q) ||
        (r.successStory || '').toLowerCase().includes(q)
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
    setForm(makeEmptyAchieverForm(maxOrder + 1));
    setTempUploadedUrls([]);
    setFormError('');
    setPreviewMode('card');
    setModalOpen(true);
  };

  const openEdit = (item: PublicResult) => {
    setEditing(item);
    setForm({
      studentDisplayName: item.studentDisplayName,
      program: item.program,
      examYear: item.examYear,
      course: item.course || item.streamNote || 'Classroom Program',
      academicSession: item.academicSession || `${item.program} ${item.examYear}`,
      streamNote: item.streamNote || 'Classroom Program',
      rankOrScore: item.rankOrScore,
      percentile: item.percentile || '',
      achievementBadge: item.achievementBadge || `${item.program} · ${item.examYear}`,
      achievementTitle: item.achievementTitle || item.achievement || '',
      achievement: item.achievement || '',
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
    setPreviewMode('card');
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
      setFormError('Enter the student display name (at least 2 characters).');
      return;
    }
    if (!form.rankOrScore.trim()) {
      setFormError('Enter the verified rank or score (for example, 658 / 720 or AIR 412).');
      return;
    }
    if (form.isPublished && !form.permissionConfirmed) {
      setFormError('Confirm verified scorecard evidence and student/guardian consent before publishing to the homepage showcase.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        studentDisplayName: form.studentDisplayName.trim(),
        program: form.program,
        examYear: Number(form.examYear),
        course: form.course.trim(),
        academicSession: form.academicSession.trim(),
        streamNote: form.streamNote.trim() || form.course.trim() || 'Classroom Program',
        rankOrScore: form.rankOrScore.trim(),
        percentile: form.percentile.trim(),
        achievementBadge: form.achievementBadge.trim(),
        achievementTitle: form.achievementTitle.trim(),
        achievement: form.achievement.trim() || form.achievementTitle.trim(),
        successStory: form.successStory.trim(),
        preparationJourney: form.preparationJourney.trim(),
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
        onNotify(`Updated Student Achiever profile for ${payload.studentDisplayName}`);
      } else {
        await api.createResult(token, payload);
        onNotify(`Added Student Achiever profile for ${payload.studentDisplayName}`);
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
      setFormError((err as Error).message || 'Failed to save student achiever profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: PublicResult) => {
    if (!item.isPublished && !item.permissionConfirmed) {
      onNotify('Open Edit and confirm student/guardian consent before publishing to the showcase.');
      return;
    }
    setBusyId(item.id);
    try {
      await api.updateResult(token, item.id, {
        isPublished: !item.isPublished,
        isArchived: false,
      });
      onNotify(
        item.isPublished
          ? `${item.studentDisplayName} removed from public showcase`
          : `${item.studentDisplayName} published to homepage showcase`,
      );
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to update showcase status.');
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
      onNotify(
        nextArchived
          ? `${item.studentDisplayName} archived`
          : `${item.studentDisplayName} restored to drafts`,
      );
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to update archive status.');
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
      onNotify('Showcase display order updated');
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to reorder achievers.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteResult(token, deleteTarget.id);
      onNotify(`Deleted achiever profile for ${deleteTarget.studentDisplayName}`);
      setDeleteTarget(null);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to delete student achiever.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card raised className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--accent-text)]">
            Homepage Marquee &amp; Verified Results Directory
          </p>
          <h2 className="mt-1 font-display text-lg font-bold text-[var(--text)]">
            &ldquo;Our Stars, Our Pride&rdquo; Student Achievers Showcase
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)] max-w-2xl leading-relaxed">
            Published &amp; verified achievers appear automatically in the homepage rolling marquee and link directly to their individual success story on the Results page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3.5 py-2 text-center">
            <p className="text-[11px] text-[var(--text-muted)]">Live in Marquee</p>
            <p className="font-display text-lg font-extrabold text-[var(--accent-text)] tabular-nums">
              {liveShowcaseCount}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] px-3.5 py-2 text-center">
            <p className="text-[11px] text-[var(--text-muted)]">Drafts</p>
            <p className="font-display text-lg font-extrabold text-[var(--text)] tabular-nums">
              {draftCount}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => onNavigate('/')}>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View Homepage</span>
          </Button>
        </div>
      </Card>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search achiever, rank, batch, story..."
              ariaLabel="Search student achievers"
              className="max-w-xs w-full"
            />

            <select
              aria-label="Filter achievers by year"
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

          <Button type="button" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Student Achiever</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <FilterTabs
            ariaLabel="Filter achievers by exam"
            value={programFilter}
            onChange={setProgramFilter}
            options={[
              { value: 'ALL', label: 'All Exams' },
              { value: 'JEE', label: 'JEE' },
              { value: 'NEET', label: 'NEET' },
            ]}
          />
          <FilterTabs
            ariaLabel="Filter achievers by status"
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

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
          title="No verified student achievers match this filter"
          description="Add real verified student portraits, ranks, course batches, and preparation stories. Only confirmed & published entries appear in the homepage showcase."
        />
      ) : (
        <Card className="divide-y divide-[var(--border)] overflow-hidden">
          {filtered.map((item) => {
            const globalIdx = sortedResults.findIndex((r) => r.id === item.id);
            const isBusy = busyId === item.id;
            const isLiveShowcase =
              item.isPublished && item.permissionConfirmed && !item.isArchived && !item.isSample;
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4 hover:bg-[var(--surface-raised)]/50 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="h-16 w-16 rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)] shrink-0">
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
                        {item.achievementBadge || `${item.program} ${item.examYear}`}
                      </Badge>
                      <Badge
                        tone={
                          item.isArchived ? 'neutral' : isLiveShowcase ? 'success' : 'warning'
                        }
                      >
                        {item.isArchived
                          ? 'Archived'
                          : isLiveShowcase
                            ? 'Live in Showcase'
                            : 'Draft'}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-[var(--text)] mt-1 tabular-nums">
                      {item.rankOrScore}
                      {item.percentile ? ` · ${item.percentile}` : ''}
                      {item.course ? ` · ${item.course}` : ''}
                      {item.academicSession ? ` (${item.academicSession})` : ''}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      {item.achievementTitle || item.achievement || 'No headline set'}
                      {item.successStory ? ' · Story ready' : ' · Story optional'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <IconButton
                    disabled={isBusy || globalIdx === 0}
                    onClick={() => void handleMoveOrder(item, -1)}
                    label={`Move ${item.studentDisplayName} up`}
                    className="h-8 w-8"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    disabled={isBusy || globalIdx === sortedResults.length - 1}
                    onClick={() => void handleMoveOrder(item, 1)}
                    label={`Move ${item.studentDisplayName} down`}
                    className="h-8 w-8"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>

                  {isLiveShowcase && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => onNavigate(`/results?student=${encodeURIComponent(item.id)}`)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>View Story</span>
                    </Button>
                  )}

                  {!item.isArchived && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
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
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => openEdit(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>

                  <IconButton
                    disabled={isBusy}
                    onClick={() => void handleToggleArchive(item)}
                    label={item.isArchived ? `Restore ${item.studentDisplayName}` : `Archive ${item.studentDisplayName}`}
                    className="h-8 w-8"
                  >
                    {item.isArchived ? <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" /> : <Archive className="h-3.5 w-3.5" aria-hidden="true" />}
                  </IconButton>

                  <IconButton
                    disabled={isBusy}
                    onClick={() => setDeleteTarget(item)}
                    label={`Delete ${item.studentDisplayName}`}
                    className="h-8 w-8 hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="achiever-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => {
            if (!saving) void closeModalWithoutSaving();
          }}
        >
          <div
            className="w-full max-w-5xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-[var(--surface)] border-b border-[var(--border)] px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <h2 id="achiever-modal-title" className="font-display text-lg font-bold text-[var(--text)]">
                  {editing ? `Edit Achiever — ${editing.studentDisplayName}` : 'Add Verified Student Achiever'}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Powers both the homepage continuous showcase and the individual Editorial Success Story on /results.
                </p>
              </div>
              <IconButton
                disabled={saving}
                label="Close modal"
                onClick={() => void closeModalWithoutSaving()}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="overflow-y-auto px-6 py-5 flex-1">
                {formError && (
                  <div className="mb-4">
                    <ErrorState message={formError} />
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 space-y-4">
                    <MediaUploader
                      token={token}
                      folder="results"
                      label="Student Portrait Photograph (Recommended for Showcase)"
                      fallbackLabel={makeInitials(form.studentDisplayName || 'Student')}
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
                        <label htmlFor="ach-name" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Student Name *
                        </label>
                        <input
                          id="ach-name"
                          required
                          value={form.studentDisplayName}
                          onChange={(e) => setForm({ ...form, studentDisplayName: e.target.value })}
                          placeholder="Verified display name"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-badge" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Achievement Badge
                        </label>
                        <input
                          id="ach-badge"
                          value={form.achievementBadge}
                          onChange={(e) => setForm({ ...form, achievementBadge: e.target.value })}
                          placeholder="e.g. NEET 2026 or Top 1% Club"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-program" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Exam Track *
                        </label>
                        <select
                          id="ach-program"
                          value={form.program}
                          onChange={(e) => setForm({ ...form, program: e.target.value as 'JEE' | 'NEET' })}
                          className={fieldClass}
                        >
                          <option value="NEET">NEET</option>
                          <option value="JEE">JEE</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ach-year" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Exam Year *
                        </label>
                        <input
                          id="ach-year"
                          required
                          type="number"
                          min={2015}
                          max={2035}
                          value={form.examYear}
                          onChange={(e) => setForm({ ...form, examYear: Number(e.target.value) })}
                          className={`${fieldClass} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-course" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Course / Batch
                        </label>
                        <input
                          id="ach-course"
                          value={form.course}
                          onChange={(e) => setForm({ ...form, course: e.target.value })}
                          placeholder="e.g. Two-Year NEET Classroom"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-session" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Academic Session
                        </label>
                        <input
                          id="ach-session"
                          value={form.academicSession}
                          onChange={(e) => setForm({ ...form, academicSession: e.target.value })}
                          placeholder="e.g. 2024–2026"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-score" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Rank or Score *
                        </label>
                        <input
                          id="ach-score"
                          required
                          value={form.rankOrScore}
                          onChange={(e) => setForm({ ...form, rankOrScore: e.target.value })}
                          placeholder="e.g. Score / 720 or AIR Rank"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-pct" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Percentile / Merit Note
                        </label>
                        <input
                          id="ach-pct"
                          value={form.percentile}
                          onChange={(e) => setForm({ ...form, percentile: e.target.value })}
                          placeholder="e.g. 99.64 percentile"
                          className={fieldClass}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div className="sm:col-span-2">
                        <label htmlFor="ach-title" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Achievement Headline
                        </label>
                        <input
                          id="ach-title"
                          value={form.achievementTitle}
                          onChange={(e) => setForm({ ...form, achievementTitle: e.target.value })}
                          placeholder="Concise editorial headline for marquee & profile"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-order" className="block text-sm font-medium text-[var(--text)] mb-1">
                          Display Order
                        </label>
                        <input
                          id="ach-order"
                          type="number"
                          min={0}
                          max={9999}
                          value={form.displayOrder}
                          onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
                          className={`${fieldClass} tabular-nums`}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="ach-summary" className="block text-sm font-medium text-[var(--text)] mb-1">
                        Short Summary Note
                      </label>
                      <textarea
                        id="ach-summary"
                        rows={2}
                        value={form.achievement}
                        onChange={(e) => setForm({ ...form, achievement: e.target.value })}
                        placeholder="One-line outcome summary shown on cards if headline is omitted"
                        className={fieldClass}
                      />
                    </div>

                    <div>
                      <label htmlFor="ach-story" className="block text-sm font-medium text-[var(--text)] mb-1">
                        Detailed Success Story
                      </label>
                      <textarea
                        id="ach-story"
                        rows={3}
                        value={form.successStory}
                        onChange={(e) => setForm({ ...form, successStory: e.target.value })}
                        placeholder="Student's authentic reflection, key turning points, and mentorship impact..."
                        className={fieldClass}
                      />
                    </div>

                    <div>
                      <label htmlFor="ach-journey" className="block text-sm font-medium text-[var(--text)] mb-1">
                        Preparation Journey &amp; Strategy
                      </label>
                      <textarea
                        id="ach-journey"
                        rows={3}
                        value={form.preparationJourney}
                        onChange={(e) => setForm({ ...form, preparationJourney: e.target.value })}
                        placeholder="Daily study rhythm, mock-test corrections, NCERT discipline, and faculty guidance..."
                        className={fieldClass}
                      />
                    </div>

                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2.5">
                      <label className="flex items-start gap-2.5 text-sm text-[var(--text)] cursor-pointer">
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
                          className="h-4 w-4 mt-0.5 accent-[var(--sun-500)]"
                        />
                        <span>
                          I confirm verified scorecard evidence and written student/guardian permission to display this portrait, rank, and story publicly.
                        </span>
                      </label>
                      <label className="flex items-center gap-2.5 text-xs text-[var(--text-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.isPublished}
                          disabled={!form.permissionConfirmed}
                          onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                          className="h-4 w-4 accent-[var(--sun-500)] disabled:opacity-50"
                        />
                        <span>Publish live in Homepage Achievers Marquee &amp; Results Showcase</span>
                      </label>
                    </div>
                  </div>

                  {/* Right Live Editorial Preview */}
                  <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-text)]">
                        Live Editorial Preview
                      </p>
                      <div className="inline-flex rounded-lg bg-[var(--surface-raised)] p-0.5 border border-[var(--border)]">
                        <button
                          type="button"
                          onClick={() => setPreviewMode('card')}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            previewMode === 'card'
                              ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          Card Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode('story')}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            previewMode === 'story'
                              ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          Story Preview
                        </button>
                      </div>
                    </div>

                    {previewMode === 'card' ? (
                      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 flex justify-center">
                        <div className="w-[292px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm overflow-hidden flex flex-col">
                          <div className="relative h-48 w-full bg-[var(--surface-raised)] overflow-hidden border-b border-[var(--border)]">
                            <OptimizedImage
                              src={form.media.photoUrl}
                              thumbSrc={form.media.photoThumbUrl}
                              detailSrc={form.media.photoDetailUrl}
                              blurDataUrl={form.media.photoBlurUrl}
                              alt={form.studentDisplayName || 'Student portrait preview'}
                              variant="card"
                              loading="eager"
                              className="w-full h-full object-cover object-top"
                              fallbackLabel={makeInitials(form.studentDisplayName || 'Student')}
                              fallbackSubtitle={`${form.program} ${form.examYear}`}
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#1F1A17]/85 to-transparent"
                            />
                            <div className="absolute top-3 left-3">
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--sun-500)] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                                <Award className="h-3 w-3" aria-hidden="true" />
                                <span className="truncate max-w-[165px]">
                                  {form.achievementBadge.trim() || `${form.program} · ${form.examYear}`}
                                </span>
                              </span>
                            </div>
                            <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between gap-2 text-[#FCF5F9]">
                              <p className="font-display text-base font-bold truncate">
                                {form.studentDisplayName.trim() || 'Student Name'}
                              </p>
                              <span className="font-mono text-[11px] font-semibold text-[#F8ECF4] shrink-0 tabular-nums">
                                {form.examYear || 2026}
                              </span>
                            </div>
                          </div>

                          <div className="p-4 space-y-2.5">
                            <div>
                              <p className="text-[11px] font-semibold text-[var(--accent-text)] truncate">
                                {form.course.trim() || form.streamNote.trim() || 'Classroom Program'}
                              </p>
                              <p className="text-xs text-[var(--text-muted)] truncate">
                                {form.academicSession.trim() || `${form.program} ${form.examYear}`}
                              </p>
                            </div>
                            <div className="rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] px-3.5 py-2.5">
                              <p className="font-display text-lg font-extrabold text-[var(--accent-text)] tabular-nums">
                                {form.rankOrScore.trim() || 'Verified Rank / Score'}
                              </p>
                              {form.percentile.trim() && (
                                <p className="text-xs font-medium text-[var(--text)] tabular-nums">
                                  {form.percentile.trim()}
                                </p>
                              )}
                            </div>
                            <p className="text-xs text-[var(--text-muted)] line-clamp-2 min-h-[2rem]">
                              {form.achievementTitle.trim() ||
                                form.achievement.trim() ||
                                'Concise headline appears here in the homepage rolling marquee.'}
                            </p>
                            <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                              <span className="inline-flex items-center gap-1">
                                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                                <span>{form.permissionConfirmed ? 'Verified Profile' : 'Pending Consent'}</span>
                              </span>
                              <span className="font-semibold text-[var(--accent-text)] inline-flex items-center gap-1">
                                <span>Read Story</span>
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <Card className="overflow-hidden">
                        <div className="bg-[var(--surface-raised)] border-b border-[var(--border)] p-4 flex items-center gap-3.5">
                          <div className="h-16 w-16 rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] shrink-0">
                            <OptimizedImage
                              src={form.media.photoUrl}
                              thumbSrc={form.media.photoThumbUrl}
                              blurDataUrl={form.media.photoBlurUrl}
                              alt={form.studentDisplayName || 'Student story preview'}
                              variant="thumb"
                              fallbackLabel={makeInitials(form.studentDisplayName || 'Student')}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[var(--accent-text)] truncate">
                              {form.achievementBadge.trim() || `${form.program} · ${form.examYear}`}
                            </p>
                            <h3 className="font-display text-base font-bold text-[var(--text)] truncate">
                              {form.studentDisplayName.trim() || 'Student Name'}
                            </h3>
                            <p className="text-xs font-semibold text-[var(--accent-text)] tabular-nums">
                              {form.rankOrScore.trim() || 'Rank / Score'}
                              {form.percentile.trim() ? ` · ${form.percentile.trim()}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="p-4 space-y-3 text-xs">
                          <div className="grid grid-cols-2 gap-2.5 text-[var(--text-muted)] bg-[var(--surface-raised)] rounded-lg p-2.5 border border-[var(--border)]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <BookOpen className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
                              <span className="truncate">{form.course.trim() || 'Classroom Program'}</span>
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Calendar className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
                              <span className="truncate tabular-nums">
                                {form.academicSession.trim() || `${form.program} ${form.examYear}`}
                              </span>
                            </div>
                          </div>

                          <div>
                            <p className="font-semibold text-[var(--text)]">
                              {form.achievementTitle.trim() || 'Achievement Headline'}
                            </p>
                            <p className="mt-1 text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                              {form.successStory.trim() ||
                                form.achievement.trim() ||
                                'Detailed student success story appears here when a visitor clicks "View Success Story".'}
                            </p>
                          </div>

                          {form.preparationJourney.trim() && (
                            <div className="pt-2.5 border-t border-[var(--border)]">
                              <p className="font-semibold text-[var(--accent-text)] uppercase tracking-wider text-[10px]">
                                Preparation Journey
                              </p>
                              <p className="mt-1 text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                                {form.preparationJourney.trim()}
                              </p>
                            </div>
                          )}
                        </div>
                      </Card>
                    )}
                  </div>
                </div>
              </div>

              <div className="shrink-0 bg-[var(--surface)] px-6 py-4 border-t border-[var(--border)] flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => void closeModalWithoutSaving()}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving} loading={saving}>
                  {saving ? 'Saving...' : editing ? 'Save Achiever' : 'Create Achiever'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Student Achiever?"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.studentDisplayName}'s achiever profile and stored photograph?`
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
