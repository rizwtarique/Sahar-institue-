import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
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
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Database notice:</strong> Google Drive study materials require applying{' '}
          <span className="font-mono">supabase/migrations/0010_study_materials.sql</span>.
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-[#15803D]/30 bg-[#15803D]/5 px-4 py-3 text-sm text-[#15803D] font-medium"
        >
          {statusMessage}
        </div>
      )}

      {/* Publish Google Drive Study Material */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#171321]">
              Publish Google Drive Study Material
            </h2>
            <p className="text-xs text-[#6B6675] mt-0.5">
              Share notes, DPPs, question papers, or recorded lecture links exclusively with students in your assigned batches.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadMaterials()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {assignedBatches.length === 0 ? (
          <div className="border-t border-[#E8E3EF] pt-4 text-xs text-[#6B6675]">
            You do not have any assigned batches or subjects yet. Ask Admin to link your faculty profile to a batch before publishing study materials.
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4 border-t border-[#E8E3EF] pt-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="text-xs text-[#6B6675] space-y-1">
                <span>Assigned Batch *</span>
                <select
                  required
                  value={batchId}
                  onChange={(e) => handleBatchChange(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171321]"
                >
                  {assignedBatches.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.batchName} ({b.studentCount} students)
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs text-[#6B6675] space-y-1">
                <span>Assigned Subject *</span>
                <select
                  required
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  disabled={availableSubjects.length === 0}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171321]"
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

              <label className="text-xs text-[#6B6675] space-y-1">
                <span>Category *</span>
                <select
                  required
                  value={materialType}
                  onChange={(e) => setMaterialType(e.target.value as StudyMaterialType)}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171321]"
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
              <label className="text-xs text-[#6B6675] space-y-1">
                <span>Material Title *</span>
                <input
                  required
                  minLength={3}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Electrostatics Lecture 04 Notes & DPP"
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
                />
              </label>

              <label className="text-xs text-[#6B6675] space-y-1">
                <span>Google Drive / Docs HTTPS URL *</span>
                <input
                  required
                  type="url"
                  maxLength={600}
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-mono text-[#171321]"
                />
                {driveCheck && (
                  <p
                    className={`text-[11px] font-medium ${
                      driveCheck.valid ? 'text-[#15803D]' : 'text-[#B42318]'
                    }`}
                  >
                    {driveCheck.valid
                      ? `Verified ${driveCheck.resourceKind} link`
                      : driveCheck.error}
                  </p>
                )}
              </label>
            </div>

            <label className="block text-xs text-[#6B6675] space-y-1">
              <span>Description &amp; Study Instructions</span>
              <textarea
                rows={2}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Topics covered, solved example sections, or Drive folder access notes..."
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              />
            </label>

            <div className="rounded-lg bg-[#FAF8FE] border border-[#E8E3EF] px-3.5 py-2.5 text-xs text-[#6B6675]">
              Before publishing, set Google Drive link sharing to <strong className="text-[#171321]">Anyone with the link — Viewer</strong> or explicitly share with batch student emails so students do not encounter Drive access-denied errors.
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#171321] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="rounded border-[#E8E3EF] text-[#5420B8] focus:ring-[#5420B8]"
                />
                <span>Publish immediately to {selectedBatch?.batchName || 'selected batch'} students</span>
              </label>

              <button
                type="submit"
                disabled={saving || availableSubjects.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? 'Publishing...' : 'Publish Study Material'}</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Published Materials Ledger */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#171321]">
              Batch Study Materials ({filteredMaterials.length})
            </h2>
            <p className="text-xs text-[#6B6675] mt-0.5">
              Toggle student visibility or verify uploaded Google Drive links.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter materials by batch"
              value={filterBatch}
              onChange={(e) => setFilterBatch(e.target.value)}
              className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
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
              className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
            >
              <option value="">All Categories</option>
              {STUDY_MATERIAL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {STUDY_MATERIAL_TYPE_LABELS[t]}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search
                className="h-3.5 w-3.5 text-[#6B6675] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title or subject..."
                aria-label="Search published materials"
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs text-[#171321] w-48"
              />
            </div>
          </div>
        </div>

        {loading && !data ? (
          <div className="space-y-2 border-t border-[#E8E3EF] pt-4" aria-label="Loading study materials">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 rounded bg-[#EDE5FF]/40 animate-pulse" />
            ))}
          </div>
        ) : filteredMaterials.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 border-t border-[#E8E3EF]">
            <p className="text-sm font-medium text-[#171321]">No Study Materials Published Yet</p>
            <p className="text-xs text-[#6B6675]">
              Add a Google Drive link above to make lecture notes, DPPs, or recorded lectures available to your assigned batch.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E8E3EF] border-t border-[#E8E3EF]">
            {filteredMaterials.map((item) => {
              const busy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <p className="text-sm font-semibold text-[#171321]">{item.title}</p>
                      <span
                        className={`text-xs font-semibold ${
                          item.isPublished ? 'text-[#15803D]' : 'text-[#6B6675]'
                        }`}
                      >
                        {item.isPublished ? 'Published' : 'Hidden'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                      <span className="font-medium text-[#5420B8]">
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
                      <p className="text-xs text-[#6B6675] leading-relaxed">{item.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={item.driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] transition-colors whitespace-nowrap"
                    >
                      <span>Open Link</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTogglePublish(item)}
                      className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {item.isPublished ? 'Hide' : 'Publish'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(item)}
                      aria-label={`Delete ${item.title}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#B42318] hover:bg-[#B42318]/5 whitespace-nowrap cursor-pointer disabled:opacity-50"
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
      </section>
    </div>
  );
}
