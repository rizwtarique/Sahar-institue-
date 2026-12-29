import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  SearchBar,
  Skeleton,
  ToastBanner,
} from '../ui/DawnUI';
import {
  STUDY_MATERIAL_TYPES,
  STUDY_MATERIAL_TYPE_LABELS,
  validateGoogleDriveUrl,
} from '../../lib/materialsValidation';
import { portalApi } from '../../lib/portalApi';
import type {
  FacultyMaterialsResponse,
  StudyMaterialRecord,
  StudyMaterialType,
} from '../../lib/portalTypes';

interface FacultyMaterialsPanelProps {
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
}

export function FacultyMaterialsPanel({ token, onAuthError }: FacultyMaterialsPanelProps) {
  const [data, setData] = useState<FacultyMaterialsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // Form state
  const [batchId, setBatchId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [materialType, setMaterialType] = useState<StudyMaterialType>('pdf_notes');
  const [title, setTitle] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  // Filters
  const [filterBatch, setFilterBatch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await portalApi.faculty.getMaterials(token);
      setData(res);
      if (res.batches.length > 0 && !batchId) {
        const firstBatch = res.batches[0];
        setBatchId(firstBatch.batchId);
        if (firstBatch.subjects.length > 0 && !subjectId) {
          setSubjectId(firstBatch.subjects[0].id);
        }
      }
    } catch (err) {
      onAuthError(err, 'Unable to load faculty study materials.');
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError, batchId, subjectId]);

  useEffect(() => {
    void loadMaterials();
  }, [loadMaterials]);

  const selectedBatch = useMemo(
    () => (data?.batches || []).find((b) => b.batchId === batchId) || null,
    [data?.batches, batchId],
  );

  const availableSubjects = useMemo(() => selectedBatch?.subjects || [], [selectedBatch]);

  const driveCheck = useMemo(() => {
    if (!driveUrl.trim()) return null;
    return validateGoogleDriveUrl(driveUrl);
  }, [driveUrl]);

  const filteredMaterials = useMemo(() => {
    const list = data?.materials || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((m) => {
      if (filterBatch && m.batchId !== filterBatch) return false;
      if (filterType && m.materialType !== filterType) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.subjectName.toLowerCase().includes(q) ||
        m.batchName.toLowerCase().includes(q)
      );
    });
  }, [data?.materials, filterBatch, filterType, searchQuery]);

  const handleBatchChange = (nextBatchId: string) => {
    setBatchId(nextBatchId);
    const found = (data?.batches || []).find((b) => b.batchId === nextBatchId);
    setSubjectId(found?.subjects[0]?.id || '');
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const urlCheck = validateGoogleDriveUrl(driveUrl);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      setErrorMessage(urlCheck.error || 'Enter a valid HTTPS Google Drive link.');
      return;
    }

    if (!batchId || !subjectId) {
      setErrorMessage('Select an assigned batch and subject before publishing.');
      return;
    }

    setSaving(true);
    try {
      await portalApi.faculty.createMaterial(token, {
        title: title.trim(),
        description: description.trim(),
        driveUrl: urlCheck.normalizedUrl,
        materialType,
        batchId,
        subjectId,
        isPublished,
      });
      setTitle('');
      setDriveUrl('');
      setDescription('');
      setStatusMessage(
        isPublished
          ? 'Google Drive material published to assigned batch students.'
          : 'Google Drive material saved as hidden draft.',
      );
      await loadMaterials();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to publish study material.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: StudyMaterialRecord) => {
    setBusyId(item.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await portalApi.faculty.updateMaterial(token, item.id, {
        isPublished: !item.isPublished,
      });
      setStatusMessage(
        !item.isPublished
          ? `"${item.title}" is now visible to ${item.batchName} students.`
          : `"${item.title}" is now hidden from students.`,
      );
      await loadMaterials();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to update publication status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: StudyMaterialRecord) => {
    setBusyId(item.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await portalApi.faculty.deleteMaterial(token, item.id);
      setStatusMessage(`Deleted "${item.title}".`);
      await loadMaterials();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to delete material.');
    } finally {
      setBusyId(null);
    }
  };

  const assignedBatches = data?.batches || [];

  return (
    <div className="space-y-6">
      {data?.migrationPending && (
        <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)]">
          <strong>Database notice:</strong> Google Drive study materials require applying{' '}
          <span className="font-mono">supabase/migrations/0010_study_materials.sql</span>.
        </div>
      )}

      {errorMessage && <ErrorState message={errorMessage} />}

      {statusMessage && (
        <ToastBanner
          message={statusMessage}
          tone="success"
          onDismiss={() => setStatusMessage('')}
        />
      )}

      {/* Publish Google Drive Study Material */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Publish Google Drive Study Material
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Share notes, DPPs, question papers, or recorded lecture links exclusively with students in your assigned batches.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadMaterials()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>

        {assignedBatches.length === 0 ? (
          <div className="border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
            You do not have any assigned batches or subjects yet. Ask Admin to link your faculty profile to a batch before publishing study materials.
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4 border-t border-[var(--border)] pt-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)] space-y-1">
                <span>Assigned Batch *</span>
                <select
                  required
                  value={batchId}
                  onChange={(e) => handleBatchChange(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                >
                  {assignedBatches.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.batchName} ({b.studentCount} students)
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs text-[var(--text-muted)] space-y-1">
                <span>Assigned Subject *</span>
                <select
                  required
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  disabled={availableSubjects.length === 0}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                >
                  {availableSubjects.length === 0 ? (
                    <option value="">No subject assigned in batch</option>
                  ) : (
                    availableSubjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))
                  )}
                </select>
              </label>

              <label className="text-xs text-[var(--text-muted)] space-y-1">
                <span>Category *</span>
                <select
                  required
                  value={materialType}
                  onChange={(e) => setMaterialType(e.target.value as StudyMaterialType)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                >
                  {STUDY_MATERIAL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {STUDY_MATERIAL_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)] space-y-1">
                <span>Material Title *</span>
                <input
                  required
                  minLength={3}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Electrostatics Lecture 04 Notes & DPP"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                />
              </label>

              <label className="text-xs text-[var(--text-muted)] space-y-1">
                <span>Google Drive / Docs HTTPS URL *</span>
                <input
                  required
                  type="url"
                  maxLength={600}
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                />
                {driveCheck && (
                  <p
                    className={`text-[11px] font-medium ${
                      driveCheck.valid ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                    }`}
                  >
                    {driveCheck.valid
                      ? `Verified ${driveCheck.resourceKind} link`
                      : driveCheck.error}
                  </p>
                )}
              </label>
            </div>

            <label className="block text-xs text-[var(--text-muted)] space-y-1">
              <span>Description &amp; Study Instructions</span>
              <textarea
                rows={2}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Topics covered, solved example sections, or Drive folder access notes..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
              />
            </label>

            <div className="rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
              Before publishing, set Google Drive link sharing to <strong className="text-[var(--text)]">Anyone with the link — Viewer</strong> or explicitly share with batch student emails so students do not encounter Drive access-denied errors.
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="rounded border-[var(--border)] accent-[var(--sun-500)]"
                />
                <span>Publish immediately to {selectedBatch?.batchName || 'selected batch'} students</span>
              </label>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={saving || availableSubjects.length === 0}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? 'Publishing...' : 'Publish Study Material'}</span>
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Published Materials Ledger */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Batch Study Materials ({filteredMaterials.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Toggle student visibility or verify uploaded Google Drive links.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter materials by batch"
              value={filterBatch}
              onChange={(e) => setFilterBatch(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="">All Batches</option>
              {assignedBatches.map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  {b.batchName}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter materials by category"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="">All Categories</option>
              {STUDY_MATERIAL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {STUDY_MATERIAL_TYPE_LABELS[t]}
                </option>
              ))}
            </select>

            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search title or subject..."
              ariaLabel="Search published materials"
              className="w-48"
            />
          </div>
        </div>

        {loading && !data ? (
          <div className="space-y-2 border-t border-[var(--border)] pt-4" aria-label="Loading study materials">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-14" />
            ))}
          </div>
        ) : filteredMaterials.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 border-t border-[var(--border)]">
            <p className="text-sm font-medium text-[var(--text)]">No Study Materials Published Yet</p>
            <p className="text-xs text-[var(--text-muted)]">
              Add a Google Drive link above to make lecture notes, DPPs, or recorded lectures available to your assigned batch.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {filteredMaterials.map((item) => {
              const busy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[var(--text)]">{item.title}</p>
                      <Badge tone={item.isPublished ? 'success' : 'neutral'}>
                        {item.isPublished ? 'Published' : 'Hidden'}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="font-medium text-[var(--accent-text)]">
                        {STUDY_MATERIAL_TYPE_LABELS[item.materialType]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.subjectName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.batchName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.createdAt.slice(0, 10)}</span>
                    </div>
                    {item.description && (
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{item.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={item.driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] transition-colors whitespace-nowrap"
                    >
                      <span>Open Link</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleTogglePublish(item)}
                    >
                      {item.isPublished ? 'Hide' : 'Publish'}
                    </Button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(item)}
                      aria-label={`Delete ${item.title}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border)] text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
