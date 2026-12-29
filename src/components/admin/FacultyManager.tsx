import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { sortFacultyList } from '../../lib/validation';
import { FilterTabs } from '../ui/Primitives';
import { OptimizedImage } from '../ui/OptimizedImage';
import { ConfirmDialog } from './ConfirmDialog';
import { MediaUploader, type SelectedMediaValue } from './MediaUploader';
import type { FacultyMember } from '../../lib/types';
import { Badge, Button, Card, EmptyState, ErrorState, SearchBar } from '../ui/DawnUI';

interface FacultyManagerProps {
  token: string;
  faculty: FacultyMember[];
  onRefresh: () => Promise<void>;
  onPublicRefresh: () => void;
  onNotify: (msg: string) => void;
}

type StatusFilter = 'ACTIVE' | 'PUBLISHED' | 'HIDDEN' | 'ARCHIVED';

interface FacultyFormState {
  displayName: string;
  subject: string;
  designation: string;
  qualification: string;
  experienceText: string;
  bio: string;
  achievements: string;
  displayOrder: number;
  isPublished: boolean;
  media: SelectedMediaValue;
}

const EMPTY_MEDIA: SelectedMediaValue = {
  photoUrl: null,
  photoDetailUrl: null,
  photoThumbUrl: null,
  photoBlurUrl: null,
};

function makeEmptyForm(nextOrder: number): FacultyFormState {
  return {
    displayName: '',
    subject: 'Physics',
    designation: '',
    qualification: '',
    experienceText: '',
    bio: '',
    achievements: '',
    displayOrder: nextOrder,
    isPublished: true,
    media: { ...EMPTY_MEDIA },
  };
}

const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/20';

export function FacultyManager({
  token,
  faculty,
  onRefresh,
  onPublicRefresh,
  onNotify,
}: FacultyManagerProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FacultyMember | null>(null);
  const [form, setForm] = useState<FacultyFormState>(() => makeEmptyForm(1));
  const [tempUploadedUrls, setTempUploadedUrls] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FacultyMember | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const sortedFaculty = useMemo(() => sortFacultyList(faculty), [faculty]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedFaculty.filter((f) => {
      if (statusFilter === 'ACTIVE' && f.isArchived) return false;
      if (statusFilter === 'PUBLISHED' && (!f.isPublished || f.isArchived)) return false;
      if (statusFilter === 'HIDDEN' && (f.isPublished || f.isArchived)) return false;
      if (statusFilter === 'ARCHIVED' && !f.isArchived) return false;
      if (!q) return true;
      return (
        f.displayName.toLowerCase().includes(q) ||
        f.subject.toLowerCase().includes(q) ||
        (f.designation || '').toLowerCase().includes(q) ||
        f.qualification.toLowerCase().includes(q)
      );
    });
  }, [sortedFaculty, search, statusFilter]);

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
    const maxOrder = sortedFaculty.reduce((m, f) => Math.max(m, f.displayOrder ?? 0), 0);
    setEditing(null);
    setForm(makeEmptyForm(maxOrder + 1));
    setTempUploadedUrls([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (member: FacultyMember) => {
    setEditing(member);
    setForm({
      displayName: member.displayName,
      subject: member.subject || 'Physics',
      designation: member.designation || '',
      qualification: member.qualification || '',
      experienceText: member.experienceText || '',
      bio: member.bio || '',
      achievements: member.achievements || '',
      displayOrder: member.displayOrder ?? 0,
      isPublished: member.isPublished,
      media: {
        photoUrl: member.photoUrl || null,
        photoDetailUrl: member.photoDetailUrl || member.photoUrl || null,
        photoThumbUrl: member.photoThumbUrl || member.photoUrl || null,
        photoBlurUrl: member.photoBlurUrl || null,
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
    if (form.displayName.trim().length < 2) {
      setFormError('Enter the faculty full name (at least 2 characters).');
      return;
    }
    if (form.bio.trim().length < 10) {
      setFormError('Enter a short biography (at least 10 characters).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        displayName: form.displayName.trim(),
        subject: form.subject.trim(),
        designation: form.designation.trim(),
        qualification: form.qualification.trim(),
        experienceText: form.experienceText.trim(),
        bio: form.bio.trim(),
        achievements: form.achievements.trim(),
        displayOrder: Number.isFinite(form.displayOrder) ? form.displayOrder : 0,
        isPublished: form.isPublished,
        photoUrl: form.media.photoUrl,
        photoDetailUrl: form.media.photoDetailUrl,
        photoThumbUrl: form.media.photoThumbUrl,
        photoBlurUrl: form.media.photoBlurUrl,
      };

      if (editing) {
        await api.updateFaculty(token, editing.id, payload);
        onNotify(`Updated ${payload.displayName}`);
      } else {
        await api.createFaculty(token, payload);
        onNotify(`Added ${payload.displayName}`);
      }

      const unused = tempUploadedUrls.filter((u) => u !== payload.photoUrl && u !== payload.photoDetailUrl && u !== payload.photoThumbUrl);
      if (unused.length > 0) {
        await api.deleteMedia(token, unused).catch(() => undefined);
      }

      setTempUploadedUrls([]);
      setModalOpen(false);
      setEditing(null);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      setFormError((err as Error).message || 'Failed to save faculty profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (member: FacultyMember) => {
    setBusyId(member.id);
    try {
      await api.updateFaculty(token, member.id, {
        isPublished: !member.isPublished,
        isArchived: false,
      });
      onNotify(member.isPublished ? `${member.displayName} hidden from public page` : `${member.displayName} published`);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to update visibility.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleArchive = async (member: FacultyMember) => {
    setBusyId(member.id);
    try {
      const nextArchived = !member.isArchived;
      await api.updateFaculty(token, member.id, {
        isArchived: nextArchived,
        isPublished: false,
      });
      onNotify(nextArchived ? `${member.displayName} archived` : `${member.displayName} restored as draft`);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to update archive status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveOrder = async (member: FacultyMember, direction: -1 | 1) => {
    const idx = sortedFaculty.findIndex((f) => f.id === member.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sortedFaculty.length) return;
    const neighbor = sortedFaculty[swapIdx];
    const currentOrder = member.displayOrder ?? idx + 1;
    const neighborOrder = neighbor.displayOrder ?? swapIdx + 1;
    const newCurrent = neighborOrder === currentOrder ? currentOrder + direction : neighborOrder;
    const newNeighbor = currentOrder;

    setBusyId(member.id);
    try {
      await Promise.all([
        api.updateFaculty(token, member.id, { displayOrder: newCurrent }),
        api.updateFaculty(token, neighbor.id, { displayOrder: newNeighbor }),
      ]);
      onNotify('Display order updated');
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to reorder faculty.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteFaculty(token, deleteTarget.id);
      onNotify(`Deleted ${deleteTarget.displayName} and cleaned up stored photo`);
      setDeleteTarget(null);
      await onRefresh();
      onPublicRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to delete faculty member.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search name, subject..."
            ariaLabel="Search faculty"
            className="max-w-xs w-full"
          />
          <FilterTabs
            ariaLabel="Filter faculty by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'PUBLISHED', label: 'Published' },
              { value: 'HIDDEN', label: 'Hidden' },
              { value: 'ARCHIVED', label: 'Archived' },
            ]}
          />
        </div>

        <Button variant="primary" size="md" onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Faculty</span>
        </Button>
      </div>

      {/* Listing */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No faculty profiles here"
          description={
            statusFilter === 'ARCHIVED'
              ? 'Archived faculty members will appear here.'
              : 'Click "Add Faculty" to create a profile with an optimized WebP photograph.'
          }
        />
      ) : (
        <Card className="divide-y divide-[var(--border)]">
          {filtered.map((member) => {
            const globalIdx = sortedFaculty.findIndex((f) => f.id === member.id);
            const isBusy = busyId === member.id;
            return (
              <div
                key={member.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-[var(--surface-raised)]/60 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="h-14 w-14 rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)] shrink-0">
                    <OptimizedImage
                      src={member.photoUrl}
                      thumbSrc={member.photoThumbUrl}
                      blurDataUrl={member.photoBlurUrl}
                      alt={member.displayName}
                      variant="thumb"
                      fallbackLabel={member.initials}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-bold text-[var(--text)] truncate">
                        {member.displayName}
                      </p>
                      <Badge
                        tone={member.isArchived ? 'neutral' : member.isPublished ? 'success' : 'warning'}
                        icon={
                          member.isArchived ? (
                            <Archive className="h-3 w-3" aria-hidden="true" />
                          ) : member.isPublished ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                          )
                        }
                      >
                        {member.isArchived ? 'Archived' : member.isPublished ? 'Published' : 'Hidden'}
                      </Badge>
                      <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                        #{member.displayOrder ?? 0}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--accent-text)] font-medium mt-0.5">
                      {member.subject}
                      {member.designation ? ` · ${member.designation}` : ''}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      {[member.qualification, member.experienceText].filter(Boolean).join(' · ') || 'No qualification added'}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy || globalIdx === 0}
                    onClick={() => void handleMoveOrder(member, -1)}
                    aria-label={`Move ${member.displayName} up`}
                    title="Move up"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || globalIdx === sortedFaculty.length - 1}
                    onClick={() => void handleMoveOrder(member, 1)}
                    aria-label={`Move ${member.displayName} down`}
                    title="Move down"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  {!member.isArchived && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleTogglePublish(member)}
                    >
                      {member.isPublished ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Hide</span>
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
                    onClick={() => openEdit(member)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleArchive(member)}
                    aria-label={member.isArchived ? `Restore ${member.displayName}` : `Archive ${member.displayName}`}
                    title={member.isArchived ? 'Restore as draft' : 'Archive'}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] disabled:opacity-50 cursor-pointer"
                  >
                    {member.isArchived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDeleteTarget(member)}
                    aria-label={`Delete ${member.displayName}`}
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
          aria-labelledby="faculty-modal-title"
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
                <h2 id="faculty-modal-title" className="font-display text-lg font-bold text-[var(--text)]">
                  {editing ? `Edit Faculty — ${editing.displayName}` : 'Add Faculty Member'}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Published profiles appear automatically on the public Faculty and Home pages.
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
                  folder="faculty"
                  label="Faculty Photograph"
                  fallbackLabel={
                    form.displayName
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || '')
                      .join('') || 'SI'
                  }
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
                    <label htmlFor="fac-name" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Full Name *
                    </label>
                    <input
                      id="fac-name"
                      required
                      value={form.displayName}
                      onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                      placeholder="e.g. Anees Ahmad"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="fac-subject" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Subject / Specialization *
                    </label>
                    <select
                      id="fac-subject"
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      className={INPUT_CLASS}
                    >
                      <option value="Physics">Physics</option>
                      <option value="Chemistry">Chemistry</option>
                      <option value="Mathematics">Mathematics</option>
                      <option value="Biology">Biology</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="fac-designation" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Professional Designation
                    </label>
                    <input
                      id="fac-designation"
                      value={form.designation}
                      onChange={(e) => setForm({ ...form, designation: e.target.value })}
                      placeholder="e.g. Senior Physics Faculty"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="fac-qual" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Educational Qualifications
                    </label>
                    <input
                      id="fac-qual"
                      value={form.qualification}
                      onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                      placeholder="e.g. IIT Roorkee"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="fac-exp" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Teaching Experience / Title
                    </label>
                    <input
                      id="fac-exp"
                      value={form.experienceText}
                      onChange={(e) => setForm({ ...form, experienceText: e.target.value })}
                      placeholder="e.g. 12+ Years Experience"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="fac-order" className="block text-sm font-medium text-[var(--text)] mb-1">
                      Display Order
                    </label>
                    <input
                      id="fac-order"
                      type="number"
                      min={0}
                      max={9999}
                      value={form.displayOrder}
                      onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="fac-bio" className="block text-sm font-medium text-[var(--text)] mb-1">
                    Short Biography *
                  </label>
                  <textarea
                    id="fac-bio"
                    required
                    rows={3}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    placeholder="Write a concise, factual summary (at least 10 characters)."
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="fac-ach" className="block text-sm font-medium text-[var(--text)] mb-1">
                    Achievements (Optional)
                  </label>
                  <textarea
                    id="fac-ach"
                    rows={2}
                    value={form.achievements}
                    onChange={(e) => setForm({ ...form, achievements: e.target.value })}
                    placeholder="Optional verified highlights or mentorship milestones"
                    className={INPUT_CLASS}
                  />
                </div>

                <label className="flex items-center gap-2.5 text-sm text-[var(--text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                    className="h-4 w-4 accent-[var(--sun-500)]"
                  />
                  <span>Publish immediately on public Faculty page</span>
                </label>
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
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Faculty Member'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Faculty Member?"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.displayName}? Their stored profile photograph will also be removed. Use Archive if you prefer to hide them temporarily.`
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
