import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Info, RefreshCw } from 'lucide-react';
import { Button, Card, SearchBar, Skeleton } from '../ui/DawnUI';
import {
  STUDY_MATERIAL_TYPES,
  STUDY_MATERIAL_TYPE_LABELS,
} from '../../lib/materialsValidation';
import { portalApi } from '../../lib/portalApi';
import type { StudentMaterialsResponse } from '../../lib/portalTypes';

interface StudentMaterialsPanelProps {
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
}

export function StudentMaterialsPanel({ token, onAuthError }: StudentMaterialsPanelProps) {
  const [data, setData] = useState<StudentMaterialsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [batchFilter, setBatchFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    try {
      const res = await portalApi.student.getMaterials(token);
      setData(res);
    } catch (err) {
      onAuthError(err, 'Unable to load batch study materials.');
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError]);

  useEffect(() => {
    void loadMaterials();
  }, [loadMaterials]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of data?.materials || []) {
      map.set(m.subjectId, m.subjectName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [data?.materials]);

  const filteredMaterials = useMemo(() => {
    const list = data?.materials || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((m) => {
      if (batchFilter && m.batchId !== batchFilter) return false;
      if (typeFilter && m.materialType !== typeFilter) return false;
      if (subjectFilter && m.subjectId !== subjectFilter) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.subjectName.toLowerCase().includes(q) ||
        m.facultyName.toLowerCase().includes(q)
      );
    });
  }, [data?.materials, batchFilter, typeFilter, subjectFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {data?.migrationPending && (
        <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)]">
          <strong>Notice:</strong> Study material storage is awaiting administrator database activation.
        </div>
      )}

      {/* Filter Toolbar */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Google Drive Study Library ({filteredMaterials.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Notes, practice sheets, question papers, and recorded lectures shared specifically for your enrolled batches.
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-[var(--border)] pt-4">
          <select
            aria-label="Filter by batch"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]"
          >
            <option value="">All Enrolled Batches</option>
            {(data?.batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]"
          >
            <option value="">All Subjects</option>
            {subjectOptions.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]"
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
            placeholder="Search topic, faculty..."
            ariaLabel="Search study materials"
          />
        </div>

        {/* Materials List */}
        {loading && !data ? (
          <div className="space-y-2 border-t border-[var(--border)] pt-4" aria-label="Loading study materials">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-16" />
            ))}
          </div>
        ) : filteredMaterials.length === 0 ? (
          <div className="py-10 text-center space-y-2 border-t border-[var(--border)]">
            <p className="text-sm font-medium text-[var(--text)]">No Study Materials Found</p>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              {(data?.materials || []).length === 0
                ? 'Your faculty have not published Google Drive notes or resources for your batch yet.'
                : 'Clear one of the active filters above to see all materials published for your batch.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {filteredMaterials.map((item) => (
              <article
                key={item.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <h3 className="text-sm font-semibold text-[var(--text)]">{item.title}</h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--accent-text)]">
                      {STUDY_MATERIAL_TYPE_LABELS[item.materialType]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.subjectName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.batchName}</span>
                    <span aria-hidden="true">·</span>
                    <span>By {item.facultyName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{item.createdAt.slice(0, 10)}</span>
                  </div>
                  {item.description && (
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">{item.description}</p>
                  )}
                </div>

                <a
                  href={item.driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--sun-500)] text-[var(--ink-950)] text-xs font-semibold hover:bg-[var(--sun-300)] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <span>Open in Google Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </article>
            ))}
          </div>
        )}
      </Card>

      {/* Permission Guidance Notice */}
      <Card raised className="p-5 flex items-start gap-3">
        <Info className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs text-[var(--text-muted)] space-y-1 leading-relaxed">
          <p className="font-semibold text-[var(--text)]">Having trouble opening a Google Drive resource?</p>
          <p>
            Study materials open directly in Google Drive. If Drive displays &ldquo;You need access&rdquo;, ensure you are signed in to your Google account in this browser or inform your subject faculty or institute admin so they can update the link&apos;s Drive sharing permissions.
          </p>
        </div>
      </Card>
    </div>
  );
}
