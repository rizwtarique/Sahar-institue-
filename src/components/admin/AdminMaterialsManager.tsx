import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, BookOpen, ExternalLink, Plus, RefreshCw, Trash2 } from 'lucide-react';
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
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  SearchBar,
  Skeleton,
  Table,
} from '../ui/DawnUI';

interface AdminMaterialsManagerProps {
  token: string | null;
  onNotify: (msg: string) => void;
}

const fieldClass =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

export function AdminMaterialsManager({ token, onNotify }: AdminMaterialsManagerProps) {
  const [data, setData] = useState<AdminMaterialsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [materialType, setMaterialType] = useState<StudyMaterialType>('pdf_notes');
  const [batchId, setBatchId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);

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
      if (res.batches.length > 0) {
        setBatchId((prev) => prev || res.batches[0].id);
      }
      if (res.subjects.length > 0) {
        setSubjectId((prev) => prev || res.subjects[0].id);
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to load study materials oversight.');
    } finally {
      setLoading(false);
    }
  }, [token, filterBatch, filterType]);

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
        <div className="rounded-xl border border-[var(--warning)]/35 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)] flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong>Database notice:</strong> {data.migrationNote}
          </div>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => void loadOverview()} />}

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Publish Institute Study Material Link
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Publish validated Google Drive study notes, question banks, or recorded lectures directly to any batch.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void loadOverview()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>

        <form onSubmit={handleCreate} className="space-y-3 border-t border-[var(--border)] pt-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="text-xs text-[var(--text-muted)] space-y-1">
              <span>Batch *</span>
              <select
                required
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className={fieldClass}
              >
                {(data?.batches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-[var(--text-muted)] space-y-1">
              <span>Subject *</span>
              <select
                required
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className={fieldClass}
              >
                {(data?.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-[var(--text-muted)] space-y-1">
              <span>Category *</span>
              <select
                required
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value as StudyMaterialType)}
                className={fieldClass}
              >
                {STUDY_MATERIAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {STUDY_MATERIAL_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-[var(--text-muted)] space-y-1">
              <span>Faculty Attribution (Optional)</span>
              <select
                value={facultyId}
                onChange={(e) => setFacultyId(e.target.value)}
                className={fieldClass}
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
            <label className="text-xs text-[var(--text-muted)] space-y-1">
              <span>Title *</span>
              <input
                required
                minLength={3}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. NEET Full Syllabus Mock Test Paper 03"
                className={fieldClass}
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
                className={`${fieldClass} font-mono`}
              />
              {driveCheck && (
                <p
                  className={`text-[11px] font-medium ${
                    driveCheck.valid ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                  }`}
                >
                  {driveCheck.valid ? `Verified ${driveCheck.resourceKind} link` : driveCheck.error}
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
            className={fieldClass}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--sun-500)]"
              />
              <span>Publish to batch immediately</span>
            </label>

            <Button type="submit" size="sm" disabled={saving || !batchId || !subjectId} loading={saving}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Add Material'}</span>
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter materials by batch"
            value={filterBatch}
            onChange={(e) => setFilterBatch(e.target.value)}
            className={fieldClass}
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
            className={fieldClass}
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
            placeholder="Search title, batch, subject, or faculty..."
            ariaLabel="Search institute study materials"
            className="lg:col-span-2"
          />
        </div>

        {loading && !data ? (
          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-10 w-full" />
            ))}
          </div>
        ) : filteredMaterials.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title="No study materials match your filters"
            description="Add a validated Google Drive resource above or adjust your batch and category filters."
          />
        ) : (
          <Table className="rounded-none border-x-0 border-b-0">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                <th className="py-3 px-4 font-medium">Title &amp; Category</th>
                <th className="py-3 px-4 font-medium">Batch &amp; Subject</th>
                <th className="py-3 px-4 font-medium">Faculty</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filteredMaterials.map((m) => {
                const busy = busyId === m.id;
                return (
                  <tr key={m.id} className="hover:bg-[var(--surface-raised)]/50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[var(--text)]">{m.title}</p>
                      <p className="text-xs text-[var(--accent-text)] mt-0.5">
                        {STUDY_MATERIAL_TYPE_LABELS[m.materialType]}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--text)] whitespace-nowrap">
                      <p className="font-medium">{m.subjectName}</p>
                      <p className="text-[var(--text-muted)]">{m.batchName}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--text-muted)] whitespace-nowrap">
                      {m.facultyName}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <Badge tone={m.isPublished ? 'success' : 'neutral'}>
                        {m.isPublished ? 'Published' : 'Hidden'}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <a
                          href={m.driveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--surface-raised)]"
                        >
                          <span>Open</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void handleToggle(m)}
                        >
                          {m.isPublished ? 'Unpublish' : 'Publish'}
                        </Button>
                        <IconButton
                          disabled={busy}
                          onClick={() => void handleDelete(m)}
                          label={`Delete ${m.title}`}
                          className="h-8 w-8 hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
