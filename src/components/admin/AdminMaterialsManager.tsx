import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import {
  STUDY_MATERIAL_TYPES,
  STUDY_MATERIAL_TYPE_LABELS,
  validateGoogleDriveUrl,
} from '../../lib/materialsValidation';
import { portalApi } from '../../lib/portalApi';
import type {
  AdminMaterialsOverview,
  StudyMaterialRecord,
  StudyMaterialType,
} from '../../lib/portalTypes';

interface AdminMaterialsManagerProps {
  token: string | null;
  onNotify: (msg: string) => void;
}

export function AdminMaterialsManager({ token, onNotify }: AdminMaterialsManagerProps) {
  const [data, setData] = useState<AdminMaterialsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Form
  const [title, setTitle] = useState('');
  const [materialType, setMaterialType] = useState<StudyMaterialType>('pdf_notes');
  const [batchId, setBatchId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  // Filters
  const [filterBatch, setFilterBatch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.adminMaterials.getOverview(token, {
        batchId: filterBatch || undefined,
        type: filterType || undefined,
      });
      setData(res);
      if (res.batches.length > 0 && !batchId) {
        setBatchId(res.batches[0].id);
      }
      if (res.subjects.length > 0 && !subjectId) {
        setSubjectId(res.subjects[0].id);
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to load study materials oversight.');
    } finally {
      setLoading(false);
    }
  }, [token, filterBatch, filterType, batchId, subjectId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const driveCheck = useMemo(() => {
    if (!driveUrl.trim()) return null;
    return validateGoogleDriveUrl(driveUrl);
  }, [driveUrl]);

  const filteredMaterials = useMemo(() => {
    const list = data?.materials || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.batchName.toLowerCase().includes(q) ||
        m.subjectName.toLowerCase().includes(q) ||
        m.facultyName.toLowerCase().includes(q),
    );
  }, [data?.materials, searchQuery]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateGoogleDriveUrl(driveUrl);
    if (!check.valid || !check.normalizedUrl) {
      onNotify(check.error || 'Enter a valid Google Drive share URL.');
      return;
    }
    setSaving(true);
    try {
      await portalApi.adminMaterials.create(token, {
        title: title.trim(),
        description: description.trim(),
        driveUrl: check.normalizedUrl,
        materialType,
        batchId,
        subjectId,
        facultyId: facultyId || null,
        isPublished,
      });
      setTitle('');
      setDriveUrl('');
      setDescription('');
      onNotify('Study material added');
      await loadOverview();
    } catch (err) {
      onNotify((err as Error).message || 'Unable to add study material.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: StudyMaterialRecord) => {
    setBusyId(item.id);
    try {
      await portalApi.adminMaterials.update(token, item.id, {
        isPublished: !item.isPublished,
      });
      onNotify(!item.isPublished ? 'Material published' : 'Material unpublished');
      await loadOverview();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to update material.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: StudyMaterialRecord) => {
    setBusyId(item.id);
    try {
      await portalApi.adminMaterials.remove(token, item.id);
      onNotify('Material deleted');
      await loadOverview();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to delete material.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {data?.migrationNote && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Database notice:</strong> {data.migrationNote}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]"
        >
          {error}
        </div>
      )}

      {/* Admin Add Material */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#171321]">
              Publish Institute Study Material Link
            </h2>
            <p className="text-xs text-[#6B6675] mt-0.5">
              Publish validated Google Drive study notes, question banks, or recorded lectures directly to any batch.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-3 border-t border-[#E8E3EF] pt-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Batch *</span>
              <select
                required
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              >
                {(data?.batches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Subject *</span>
              <select
                required
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              >
                {(data?.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Category *</span>
              <select
                required
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value as StudyMaterialType)}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              >
                {STUDY_MATERIAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {STUDY_MATERIAL_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Faculty Attribution (Optional)</span>
              <select
                value={facultyId}
                onChange={(e) => setFacultyId(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              >
                <option value="">Administration</option>
                {(data?.faculty || []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.displayName} ({f.subject})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Title *</span>
              <input
                required
                minLength={3}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. NEET Full Syllabus Mock Test Paper 03"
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

          <textarea
            rows={2}
            maxLength={600}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional notes or instructions for students..."
            aria-label="Study material description"
            className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#171321] cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="rounded border-[#E8E3EF] text-[#5420B8]"
              />
              <span>Publish to batch immediately</span>
            </label>

            <button
              type="submit"
              disabled={saving || !batchId || !subjectId}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] cursor-pointer disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Add Material'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Oversight Table */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter materials by batch"
            value={filterBatch}
            onChange={(e) => setFilterBatch(e.target.value)}
            className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
          >
            <option value="">All Batches</option>
            {(data?.batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter materials by category"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
          >
            <option value="">All Categories</option>
            {STUDY_MATERIAL_TYPES.map((t) => (
              <option key={t} value={t}>
                {STUDY_MATERIAL_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <div className="relative lg:col-span-2">
            <Search
              className="h-3.5 w-3.5 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, batch, subject, or faculty..."
              aria-label="Search institute study materials"
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs text-[#171321]"
            />
          </div>
        </div>

        {loading && !data ? (
          <div className="space-y-2 border-t border-[#E8E3EF] pt-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 rounded bg-[#EDE5FF]/40 animate-pulse" />
            ))}
          </div>
        ) : filteredMaterials.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#6B6675] border-t border-[#E8E3EF]">
            No study materials match your filters yet.
          </p>
        ) : (
          <div className="overflow-x-auto border-t border-[#E8E3EF]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                  <th className="py-3 pr-4 font-medium">Title &amp; Category</th>
                  <th className="py-3 px-4 font-medium">Batch &amp; Subject</th>
                  <th className="py-3 px-4 font-medium">Faculty</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 pl-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3EF]">
                {filteredMaterials.map((m) => {
                  const busy = busyId === m.id;
                  return (
                    <tr key={m.id}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-[#171321]">{m.title}</p>
                        <p className="text-xs text-[#5420B8] mt-0.5">
                          {STUDY_MATERIAL_TYPE_LABELS[m.materialType]}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#171321] whitespace-nowrap">
                        <p className="font-medium">{m.subjectName}</p>
                        <p className="text-[#6B6675]">{m.batchName}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#6B6675] whitespace-nowrap">
                        {m.facultyName}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span className={m.isPublished ? 'text-[#15803D] font-semibold' : 'text-[#6B6675] font-medium'}>
                          {m.isPublished ? 'Published' : 'Hidden'}
                        </span>
                      </td>
                      <td className="py-3 pl-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <a
                            href={m.driveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF]"
                          >
                            <span>Open</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggle(m)}
                            className="px-2.5 py-1 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer disabled:opacity-50"
                          >
                            {m.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(m)}
                            aria-label={`Delete ${m.title}`}
                            className="p-1.5 rounded-lg border border-[#E8E3EF] text-[#B42318] hover:bg-[#B42318]/5 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
