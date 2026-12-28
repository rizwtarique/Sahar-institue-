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
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { filterVerifiedAchievers, sortResultsList } from '../../lib/validation';
import { FilterTabs } from '../ui/Primitives';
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
      {/* Overview Summary Banner */}
      <div className="rounded-xl border border-[#E2D6FF] bg-[#F5F1FF] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5420B8]">
            Homepage Marquee &amp; Verified Results Directory
          </p>
          <h2 className="mt-1 font-display text-lg font-bold text-[#171321]">
            &ldquo;Our Stars, Our Pride&rdquo; Student Achievers Showcase
          </h2>
          <p className="mt-1 text-xs text-[#6B6675] max-w-2xl leading-relaxed">
            Published &amp; verified achievers appear automatically in the homepage rolling marquee and link directly to their individual success story on the Results page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="rounded-lg bg-white border border-[#E2D6FF] px-3.5 py-2 text-center">
            <p className="text-[11px] text-[#6B6675]">Live in Marquee</p>
            <p className="font-display text-lg font-extrabold text-[#5420B8] tabular-nums">
              {liveShowcaseCount}
            </p>
          </div>
          <div className="rounded-lg bg-white border border-[#E2D6FF] px-3.5 py-2 text-center">
            <p className="text-[11px] text-[#6B6675]">Drafts</p>
            <p className="font-display text-lg font-extrabold text-[#171321] tabular-nums">
              {draftCount}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2D6FF] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#5420B8] hover:bg-[#FAF8FE] cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View Homepage</span>
          </button>
        </div>
      </div>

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
                placeholder="Search achiever, rank, batch, story..."
                aria-label="Search student achievers"
                className="w-full rounded-lg border border-[#E8E3EF] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
              />
            </div>

            <select
              aria-label="Filter achievers by year"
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
            <span>Add Student Achiever</span>
          </button>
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

      {/* Listing */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-10 text-center">
          <Sparkles className="h-7 w-7 text-[#5420B8] mx-auto mb-2" aria-hidden="true" />
          <p className="font-display text-base font-bold text-[#171321]">
            No verified student achievers match this filter
          </p>
          <p className="mt-1 text-sm text-[#6B6675] max-w-md mx-auto">
            Add real verified student portraits, ranks, course batches, and preparation stories. Only confirmed &amp; published entries appear in the homepage showcase.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
          {filtered.map((item) => {
            const globalIdx = sortedResults.findIndex((r) => r.id === item.id);
            const isBusy = busyId === item.id;
            const isLiveShowcase =
              item.isPublished && item.permissionConfirmed && !item.isArchived && !item.isSample;
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4 hover:bg-[#FAF8FE]/60 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="h-16 w-16 rounded-xl overflow-hidden border border-[#E8E3EF] bg-[#F7F3FF] shrink-0">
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
                      <span className="text-[11px] font-semibold text-[#5420B8] bg-[#F5F1FF] px-2 py-0.5 rounded-md">
                        {item.achievementBadge || `${item.program} ${item.examYear}`}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                          item.isArchived
                            ? 'bg-[#E8E3EF] text-[#6B6675]'
                            : isLiveShowcase
                              ? 'bg-[#15803D]/10 text-[#15803D]'
                              : 'bg-[#F59E0B]/15 text-[#92400E]'
                        }`}
                      >
                        {item.isArchived
                          ? 'Archived'
                          : isLiveShowcase
                            ? 'Live in Showcase'
                            : 'Draft'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#171321] mt-1 tabular-nums">
                      {item.rankOrScore}
                      {item.percentile ? ` · ${item.percentile}` : ''}
                      {item.course ? ` · ${item.course}` : ''}
                      {item.academicSession ? ` (${item.academicSession})` : ''}
                    </p>
                    <p className="text-xs text-[#6B6675] truncate mt-0.5">
                      {item.achievementTitle || item.achievement || 'No headline set'}
                      {item.successStory ? ' · Story ready' : ' · Story optional'}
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

                  {isLiveShowcase && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/results?student=${encodeURIComponent(item.id)}`)}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#E2D6FF] bg-[#F5F1FF] text-xs font-semibold text-[#5420B8] hover:bg-[#EDE5FF] cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>View Story</span>
                    </button>
                  )}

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
                    title={item.isArchived ? 'Restore to draft' : 'Archive'}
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

      {/* Add / Edit Editorial Modal with Live Card & Story Preview */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="achiever-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
          onClick={() => {
            if (!saving) void closeModalWithoutSaving();
          }}
        >
          <div
            className="w-full max-w-5xl rounded-2xl border border-[#E8E3EF] bg-white shadow-xl my-auto max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-white border-b border-[#E8E3EF] px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <h2 id="achiever-modal-title" className="font-display text-lg font-bold text-[#171321]">
                  {editing ? `Edit Achiever — ${editing.studentDisplayName}` : 'Add Verified Student Achiever'}
                </h2>
                <p className="text-xs text-[#6B6675]">
                  Powers both the homepage continuous showcase and the individual Editorial Success Story on /results.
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
              <div className="overflow-y-auto px-6 py-5 flex-1">
                {formError && (
                  <div role="alert" className="mb-4 rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 px-3.5 py-2.5 text-sm text-[#B42318]">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left Form Fields */}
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
                        <label htmlFor="ach-name" className="block text-sm font-medium text-[#171321] mb-1">
                          Student Name *
                        </label>
                        <input
                          id="ach-name"
                          required
                          value={form.studentDisplayName}
                          onChange={(e) => setForm({ ...form, studentDisplayName: e.target.value })}
                          placeholder="Verified display name"
                          className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-badge" className="block text-sm font-medium text-[#171321] mb-1">
                          Achievement Badge
                        </label>
                        <input
                          id="ach-badge"
                          value={form.achievementBadge}
                          onChange={(e) => setForm({ ...form, achievementBadge: e.target.value })}
                          placeholder="e.g. NEET 2026 or Top 1% Club"
                          className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-program" className="block text-sm font-medium text-[#171321] mb-1">
                          Exam Track *
                        </label>
                        <select
                          id="ach-program"
                          value={form.program}
                          onChange={(e) => setForm({ ...form, program: e.target.value as 'JEE' | 'NEET' })}
                          className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        >
                          <option value="NEET">NEET</option>
                          <option value="JEE">JEE</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ach-year" className="block text-sm font-medium text-[#171321] mb-1">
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
                          className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-course" className="block text-sm font-medium text-[#171321] mb-1">
                          Course / Batch
                        </label>
                        <input
                          id="ach-course"
                          value={form.course}
                          onChange={(e) => setForm({ ...form, course: e.target.value })}
                          placeholder="e.g. Two-Year NEET Classroom"
                          className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-session" className="block text-sm font-medium text-[#171321] mb-1">
                          Academic Session
                        </label>
                        <input
                          id="ach-session"
                          value={form.academicSession}
                          onChange={(e) => setForm({ ...form, academicSession: e.target.value })}
                          placeholder="e.g. 2024–2026"
                          className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-score" className="block text-sm font-medium text-[#171321] mb-1">
                          Rank or Score *
                        </label>
                        <input
                          id="ach-score"
                          required
                          value={form.rankOrScore}
                          onChange={(e) => setForm({ ...form, rankOrScore: e.target.value })}
                          placeholder="e.g. Score / 720 or AIR Rank"
                          className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-pct" className="block text-sm font-medium text-[#171321] mb-1">
                          Percentile / Merit Note
                        </label>
                        <input
                          id="ach-pct"
                          value={form.percentile}
                          onChange={(e) => setForm({ ...form, percentile: e.target.value })}
                          placeholder="e.g. 99.64 percentile"
                          className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div className="sm:col-span-2">
                        <label htmlFor="ach-title" className="block text-sm font-medium text-[#171321] mb-1">
                          Achievement Headline
                        </label>
                        <input
                          id="ach-title"
                          value={form.achievementTitle}
                          onChange={(e) => setForm({ ...form, achievementTitle: e.target.value })}
                          placeholder="Concise editorial headline for marquee & profile"
                          className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="ach-order" className="block text-sm font-medium text-[#171321] mb-1">
                          Display Order
                        </label>
                        <input
                          id="ach-order"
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
                      <label htmlFor="ach-summary" className="block text-sm font-medium text-[#171321] mb-1">
                        Short Summary Note
                      </label>
                      <textarea
                        id="ach-summary"
                        rows={2}
                        value={form.achievement}
                        onChange={(e) => setForm({ ...form, achievement: e.target.value })}
                        placeholder="One-line outcome summary shown on cards if headline is omitted"
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                      />
                    </div>

                    <div>
                      <label htmlFor="ach-story" className="block text-sm font-medium text-[#171321] mb-1">
                        Detailed Success Story
                      </label>
                      <textarea
                        id="ach-story"
                        rows={3}
                        value={form.successStory}
                        onChange={(e) => setForm({ ...form, successStory: e.target.value })}
                        placeholder="Student's authentic reflection, key turning points, and mentorship impact..."
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                      />
                    </div>

                    <div>
                      <label htmlFor="ach-journey" className="block text-sm font-medium text-[#171321] mb-1">
                        Preparation Journey &amp; Strategy
                      </label>
                      <textarea
                        id="ach-journey"
                        rows={3}
                        value={form.preparationJourney}
                        onChange={(e) => setForm({ ...form, preparationJourney: e.target.value })}
                        placeholder="Daily study rhythm, mock-test corrections, NCERT discipline, and faculty guidance..."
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
                        <span>
                          I confirm verified scorecard evidence and written student/guardian permission to display this portrait, rank, and story publicly.
                        </span>
                      </label>
                      <label className="flex items-center gap-2.5 text-xs text-[#6B6675] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.isPublished}
                          disabled={!form.permissionConfirmed}
                          onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                          className="h-4 w-4 accent-[#5420B8] disabled:opacity-50"
                        />
                        <span>Publish live in Homepage Achievers Marquee &amp; Results Showcase</span>
                      </label>
                    </div>
                  </div>

                  {/* Right Live Editorial Preview */}
                  <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#5420B8]">
                        Live Editorial Preview
                      </p>
                      <div className="inline-flex rounded-lg bg-[#F7F3FF] p-0.5 border border-[#E8E3EF]">
                        <button
                          type="button"
                          onClick={() => setPreviewMode('card')}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            previewMode === 'card'
                              ? 'bg-[#5420B8] text-white'
                              : 'text-[#6B6675] hover:text-[#171321]'
                          }`}
                        >
                          Card Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode('story')}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            previewMode === 'story'
                              ? 'bg-[#5420B8] text-white'
                              : 'text-[#6B6675] hover:text-[#171321]'
                          }`}
                        >
                          Story Preview
                        </button>
                      </div>
                    </div>

                    {previewMode === 'card' ? (
                      <div className="rounded-2xl border border-[#E8E3EF] bg-[#FAF8FE] p-4 flex justify-center">
                        <div className="w-[292px] rounded-2xl bg-white border border-[#E8E3EF] shadow-sm overflow-hidden flex flex-col">
                          <div className="relative h-48 w-full bg-[#EDE5FF] overflow-hidden border-b border-[#E8E3EF]">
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
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#171321]/70 to-transparent"
                            />
                            <div className="absolute top-3 left-3">
                              <span className="inline-flex items-center gap-1 rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#5420B8] border border-[#E2D6FF]">
                                <Award className="h-3 w-3" aria-hidden="true" />
                                <span className="truncate max-w-[165px]">
                                  {form.achievementBadge.trim() || `${form.program} · ${form.examYear}`}
                                </span>
                              </span>
                            </div>
                            <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between gap-2 text-white">
                              <p className="font-display text-base font-bold truncate">
                                {form.studentDisplayName.trim() || 'Student Name'}
                              </p>
                              <span className="font-mono text-[11px] font-semibold text-[#EDE5FF] shrink-0 tabular-nums">
                                {form.examYear || 2026}
                              </span>
                            </div>
                          </div>

                          <div className="p-4 space-y-2.5">
                            <div>
                              <p className="text-[11px] font-semibold text-[#5420B8] truncate">
                                {form.course.trim() || form.streamNote.trim() || 'Classroom Program'}
                              </p>
                              <p className="text-xs text-[#6B6675] truncate">
                                {form.academicSession.trim() || `${form.program} ${form.examYear}`}
                              </p>
                            </div>
                            <div className="rounded-xl bg-[#F5F1FF] border border-[#E2D6FF] px-3.5 py-2.5">
                              <p className="font-display text-lg font-extrabold text-[#5420B8] tabular-nums">
                                {form.rankOrScore.trim() || 'Verified Rank / Score'}
                              </p>
                              {form.percentile.trim() && (
                                <p className="text-xs font-medium text-[#171321] tabular-nums">
                                  {form.percentile.trim()}
                                </p>
                              )}
                            </div>
                            <p className="text-xs text-[#6B6675] line-clamp-2 min-h-[2rem]">
                              {form.achievementTitle.trim() ||
                                form.achievement.trim() ||
                                'Concise headline appears here in the homepage rolling marquee.'}
                            </p>
                            <div className="pt-2 border-t border-[#E8E3EF] flex items-center justify-between text-[11px] text-[#6B6675]">
                              <span className="inline-flex items-center gap-1">
                                <ShieldCheck className="h-3.5 w-3.5 text-[#5420B8]" aria-hidden="true" />
                                <span>{form.permissionConfirmed ? 'Verified Profile' : 'Pending Consent'}</span>
                              </span>
                              <span className="font-semibold text-[#5420B8] inline-flex items-center gap-1">
                                <span>Read Story</span>
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-[#E8E3EF] bg-white overflow-hidden shadow-xs">
                        <div className="bg-[#F5F1FF] border-b border-[#E8E3EF] p-4 flex items-center gap-3.5">
                          <div className="h-16 w-16 rounded-xl overflow-hidden border border-[#E2D6FF] bg-white shrink-0">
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
                            <p className="text-[11px] font-semibold text-[#5420B8] truncate">
                              {form.achievementBadge.trim() || `${form.program} · ${form.examYear}`}
                            </p>
                            <h3 className="font-display text-base font-bold text-[#171321] truncate">
                              {form.studentDisplayName.trim() || 'Student Name'}
                            </h3>
                            <p className="text-xs font-semibold text-[#5420B8] tabular-nums">
                              {form.rankOrScore.trim() || 'Rank / Score'}
                              {form.percentile.trim() ? ` · ${form.percentile.trim()}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="p-4 space-y-3 text-xs">
                          <div className="grid grid-cols-2 gap-2.5 text-[#6B6675] bg-[#FAF8FE] rounded-lg p-2.5 border border-[#E8E3EF]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <BookOpen className="h-3.5 w-3.5 text-[#5420B8] shrink-0" aria-hidden="true" />
                              <span className="truncate">{form.course.trim() || 'Classroom Program'}</span>
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Calendar className="h-3.5 w-3.5 text-[#5420B8] shrink-0" aria-hidden="true" />
                              <span className="truncate tabular-nums">
                                {form.academicSession.trim() || `${form.program} ${form.examYear}`}
                              </span>
                            </div>
                          </div>

                          <div>
                            <p className="font-semibold text-[#171321]">
                              {form.achievementTitle.trim() || 'Achievement Headline'}
                            </p>
                            <p className="mt-1 text-[#6B6675] leading-relaxed whitespace-pre-line">
                              {form.successStory.trim() ||
                                form.achievement.trim() ||
                                'Detailed student success story appears here when a visitor clicks "View Success Story".'}
                            </p>
                          </div>

                          {form.preparationJourney.trim() && (
                            <div className="pt-2.5 border-t border-[#E8E3EF]">
                              <p className="font-semibold text-[#5420B8] uppercase tracking-wider text-[10px]">
                                Preparation Journey
                              </p>
                              <p className="mt-1 text-[#6B6675] leading-relaxed whitespace-pre-line">
                                {form.preparationJourney.trim()}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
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
                  {saving ? 'Saving...' : editing ? 'Save Achiever' : 'Create Achiever'}
                </button>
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
