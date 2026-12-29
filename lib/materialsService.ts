import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveActorProfileId, type AdminSessionPayload } from './serverAuth.js';
import {
  studyMaterialCreateSchema,
  studyMaterialUpdateSchema,
  validateGoogleDriveUrl,
} from '../src/lib/materialsValidation.js';
import type {
  AdminMaterialsOverview,
  FacultyBatchSummary,
  StudyMaterialRecord,
  StudyMaterialType,
} from '../src/lib/portalTypes.js';

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

function isMissingMaterialsSchema(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204';
}

function normalizeMaterialType(value: unknown): StudyMaterialType {
  if (
    value === 'pdf_notes' ||
    value === 'study_document' ||
    value === 'question_paper' ||
    value === 'recorded_lecture' ||
    value === 'reference_material'
  ) {
    return value;
  }
  return 'pdf_notes';
}

async function writeMaterialAudit(
  supabase: SupabaseClient,
  params: {
    actorId: string | null;
    actorRole: 'admin' | 'faculty';
    action: string;
    entityId: string | null;
    summary: string;
  },
): Promise<void> {
  try {
    await supabase.from('audit_logs').insert({
      actor_id: params.actorId,
      actor_role: params.actorRole,
      action: params.action,
      entity_type: 'study_material',
      entity_id: params.entityId,
      summary: params.summary,
      metadata: {},
    });
  } catch {
    // Non-fatal if audit_logs unavailable
  }
}

function mapMaterialRow(
  row: Record<string, unknown>,
  batchMap: Map<string, string>,
  subjectMap: Map<string, string>,
  facultyMap: Map<string, string>,
): StudyMaterialRecord {
  const batchId = String(row.batch_id);
  const subjectId = String(row.subject_id);
  const facultyId = row.faculty_id ? String(row.faculty_id) : null;
  return {
    id: String(row.id),
    title: String(row.title || ''),
    description: String(row.description || ''),
    driveUrl: String(row.drive_url || ''),
    materialType: normalizeMaterialType(row.material_type),
    batchId,
    batchName: batchMap.get(batchId) || 'Batch',
    subjectId,
    subjectName: subjectMap.get(subjectId) || 'Subject',
    facultyId,
    facultyName: facultyId ? facultyMap.get(facultyId) || 'Faculty' : 'Administration',
    isPublished: row.is_published !== false,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || row.created_at || ''),
  };
}

export async function getStudentBatchMaterials(params: {
  supabase: SupabaseClient;
  batchIds: string[];
}): Promise<{ materials: StudyMaterialRecord[]; migrationPending: boolean }> {
  const { supabase, batchIds } = params;
  if (batchIds.length === 0) {
    return { materials: [], migrationPending: false };
  }

  const [matRes, batchesRes, subjectsRes, facultyRes] = await Promise.all([
    supabase
      .from('study_materials')
      .select('*')
      .in('batch_id', batchIds)
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('batches').select('id, name').in('id', batchIds),
    supabase.from('subjects').select('id, name'),
    supabase.from('faculty').select('id, display_name'),
  ]);

  if (matRes.error && isMissingMaterialsSchema(matRes.error)) {
    return { materials: [], migrationPending: true };
  }

  const batchMap = new Map(
    ((batchesRes.error ? [] : batchesRes.data) || []).map((b: Record<string, unknown>) => [
      String(b.id),
      String(b.name || 'Batch'),
    ]),
  );
  const subjectMap = new Map(
    ((subjectsRes.error ? [] : subjectsRes.data) || []).map((s: Record<string, unknown>) => [
      String(s.id),
      String(s.name || 'Subject'),
    ]),
  );
  const facultyMap = new Map(
    ((facultyRes.error ? [] : facultyRes.data) || []).map((f: Record<string, unknown>) => [
      String(f.id),
      String(f.display_name || 'Faculty'),
    ]),
  );

  const materials = ((matRes.error ? [] : matRes.data) || []).map((r: Record<string, unknown>) =>
    mapMaterialRow(r, batchMap, subjectMap, facultyMap),
  );

  return { materials, migrationPending: false };
}

export async function getFacultyStudyMaterials(params: {
  supabase: SupabaseClient;
  facultyId: string;
  assignedBatchIds: string[];
  assignedBatches: FacultyBatchSummary[];
}): Promise<{ batches: FacultyBatchSummary[]; materials: StudyMaterialRecord[]; migrationPending: boolean }> {
  const { supabase, facultyId, assignedBatchIds, assignedBatches } = params;

  const [matRes, batchesRes, subjectsRes, facultyRes] = await Promise.all([
    assignedBatchIds.length > 0 || facultyId
      ? supabase
          .from('study_materials')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(250)
      : Promise.resolve({ data: [], error: null }),
    supabase.from('batches').select('id, name'),
    supabase.from('subjects').select('id, name'),
    supabase.from('faculty').select('id, display_name'),
  ]);

  if (matRes.error && isMissingMaterialsSchema(matRes.error)) {
    return { batches: assignedBatches, materials: [], migrationPending: true };
  }

  const assignedSet = new Set(assignedBatchIds);
  const batchMap = new Map(
    ((batchesRes.error ? [] : batchesRes.data) || []).map((b: Record<string, unknown>) => [
      String(b.id),
      String(b.name || 'Batch'),
    ]),
  );
  const subjectMap = new Map(
    ((subjectsRes.error ? [] : subjectsRes.data) || []).map((s: Record<string, unknown>) => [
      String(s.id),
      String(s.name || 'Subject'),
    ]),
  );
  const facultyMap = new Map(
    ((facultyRes.error ? [] : facultyRes.data) || []).map((f: Record<string, unknown>) => [
      String(f.id),
      String(f.display_name || 'Faculty'),
    ]),
  );

  const materials = ((matRes.error ? [] : matRes.data) || [])
    .filter((r: Record<string, unknown>) => {
      const fId = r.faculty_id ? String(r.faculty_id) : '';
      const bId = String(r.batch_id || '');
      return fId === facultyId || assignedSet.has(bId);
    })
    .map((r: Record<string, unknown>) => mapMaterialRow(r, batchMap, subjectMap, facultyMap));

  return { batches: assignedBatches, materials, migrationPending: false };
}

export async function createFacultyStudyMaterial(params: {
  supabase: SupabaseClient;
  profileId: string;
  facultyId: string;
  assignedBatches: FacultyBatchSummary[];
  body: Record<string, unknown>;
}): Promise<{ ok: true; id: string } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, facultyId, assignedBatches, body } = params;

  const parsed = studyMaterialCreateSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Check study material fields and Google Drive link.',
    };
  }

  const input = parsed.data;
  const targetBatch = assignedBatches.find((b) => b.batchId === input.batchId);
  if (!facultyId || !targetBatch) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: you can only publish materials to your assigned batches.',
    };
  }

  if (!targetBatch.subjects.some((s) => s.id === input.subjectId)) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: you are not assigned to teach this subject in the selected batch.',
    };
  }

  const driveCheck = validateGoogleDriveUrl(input.driveUrl);
  if (!driveCheck.valid || !driveCheck.normalizedUrl) {
    return {
      ok: false,
      status: 400,
      error: driveCheck.error || 'Enter a valid HTTPS Google Drive link.',
    };
  }

  const { data, error } = await supabase
    .from('study_materials')
    .insert({
      title: input.title,
      description: input.description,
      drive_url: driveCheck.normalizedUrl,
      material_type: input.materialType,
      batch_id: input.batchId,
      subject_id: input.subjectId,
      faculty_id: facultyId,
      created_by: profileId,
      is_published: input.isPublished,
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      status: isMissingMaterialsSchema(error) ? 503 : 500,
      error: isMissingMaterialsSchema(error)
        ? 'Apply supabase/migrations/0010_study_materials.sql in Supabase SQL Editor first.'
        : error?.message || 'Unable to save study material.',
    };
  }

  await writeMaterialAudit(supabase, {
    actorId: profileId,
    actorRole: 'faculty',
    action: 'study_material.created',
    entityId: String(data.id),
    summary: `Published study material "${input.title}" for ${targetBatch.batchName}`,
  });

  return { ok: true, id: String(data.id) };
}

export async function updateFacultyStudyMaterial(params: {
  supabase: SupabaseClient;
  profileId: string;
  facultyId: string;
  assignedBatches: FacultyBatchSummary[];
  materialId: string;
  body: Record<string, unknown>;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, facultyId, assignedBatches, materialId, body } = params;

  const { data: existing, error: fetchErr } = await supabase
    .from('study_materials')
    .select('*')
    .eq('id', materialId)
    .maybeSingle();

  if (fetchErr) {
    return {
      ok: false,
      status: isMissingMaterialsSchema(fetchErr) ? 503 : 500,
      error: isMissingMaterialsSchema(fetchErr)
        ? 'Apply supabase/migrations/0010_study_materials.sql first.'
        : fetchErr.message || 'Unable to load material.',
    };
  }
  if (!existing) {
    return { ok: false, status: 404, error: 'Study material not found.' };
  }
  if (!facultyId || String(existing.faculty_id || '') !== facultyId) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: you can only modify study materials created by your profile.',
    };
  }

  const parsed = studyMaterialUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Invalid update payload.',
    };
  }

  const patchInput = parsed.data;
  const nextBatchId = patchInput.batchId || String(existing.batch_id);
  const nextSubjectId = patchInput.subjectId || String(existing.subject_id);
  const targetBatch = assignedBatches.find((b) => b.batchId === nextBatchId);
  if (!targetBatch || !targetBatch.subjects.some((s) => s.id === nextSubjectId)) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: target batch and subject must be assigned to your faculty profile.',
    };
  }

  const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patchInput.title !== undefined) dbPatch.title = patchInput.title;
  if (patchInput.description !== undefined) dbPatch.description = patchInput.description;
  if (patchInput.driveUrl !== undefined) {
    const check = validateGoogleDriveUrl(patchInput.driveUrl);
    if (!check.valid || !check.normalizedUrl) {
      return { ok: false, status: 400, error: check.error || 'Invalid Google Drive URL.' };
    }
    dbPatch.drive_url = check.normalizedUrl;
  }
  if (patchInput.materialType !== undefined) dbPatch.material_type = patchInput.materialType;
  if (patchInput.batchId !== undefined) dbPatch.batch_id = patchInput.batchId;
  if (patchInput.subjectId !== undefined) dbPatch.subject_id = patchInput.subjectId;
  if (patchInput.isPublished !== undefined) dbPatch.is_published = patchInput.isPublished;

  const { error: updErr } = await supabase
    .from('study_materials')
    .update(dbPatch)
    .eq('id', materialId);

  if (updErr) {
    return { ok: false, status: 500, error: updErr.message || 'Unable to update study material.' };
  }

  await writeMaterialAudit(supabase, {
    actorId: profileId,
    actorRole: 'faculty',
    action: 'study_material.updated',
    entityId: materialId,
    summary: `Updated study material "${String(patchInput.title || existing.title)}"`,
  });

  return { ok: true };
}

export async function deleteFacultyStudyMaterial(params: {
  supabase: SupabaseClient;
  profileId: string;
  facultyId: string;
  materialId: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, facultyId, materialId } = params;
  const { data: existing, error: fetchErr } = await supabase
    .from('study_materials')
    .select('id, title, faculty_id')
    .eq('id', materialId)
    .maybeSingle();

  if (fetchErr) {
    return { ok: false, status: 500, error: fetchErr.message || 'Unable to read material.' };
  }
  if (!existing) {
    return { ok: false, status: 404, error: 'Study material not found.' };
  }
  if (!facultyId || String(existing.faculty_id || '') !== facultyId) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: you can only delete study materials uploaded by your profile.',
    };
  }

  const { error: delErr } = await supabase.from('study_materials').delete().eq('id', materialId);
  if (delErr) {
    return { ok: false, status: 500, error: delErr.message || 'Unable to delete material.' };
  }

  await writeMaterialAudit(supabase, {
    actorId: profileId,
    actorRole: 'faculty',
    action: 'study_material.deleted',
    entityId: materialId,
    summary: `Deleted study material "${String(existing.title || materialId)}"`,
  });

  return { ok: true };
}

export async function handleAdminMaterialsRoute(params: {
  method: string;
  subRoute: string;
  query: Record<string, string | string[] | undefined>;
  body: Record<string, unknown>;
  supabase: SupabaseClient | null;
  session: AdminSessionPayload;
  res: ResLike;
}): Promise<void> {
  const { method, subRoute, query, body, supabase, session, res } = params;

  if (!supabase) {
    res.status(503).json({
      error: 'Study materials management requires Supabase PostgreSQL credentials on the server.',
    });
    return;
  }

  const parts = subRoute.split('/').filter(Boolean);
  const head = parts[0] || '';
  const itemId = head && head !== 'overview' ? head : parts[1];

  const readParam = (key: string): string => {
    const v = query[key];
    if (typeof v === 'string') return v.trim();
    if (Array.isArray(v) && typeof v[0] === 'string') return v[0].trim();
    return '';
  };

  // GET /api/admin/materials or /api/admin/materials/overview
  if (method === 'GET' && (subRoute === '' || head === 'overview')) {
    const batchFilter = readParam('batchId');
    const typeFilter = readParam('type');

    let matQuery = supabase
      .from('study_materials')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);

    if (batchFilter) matQuery = matQuery.eq('batch_id', batchFilter);
    if (typeFilter) matQuery = matQuery.eq('material_type', typeFilter);

    const [matRes, batchesRes, subjectsRes, facultyRes] = await Promise.all([
      matQuery,
      supabase.from('batches').select('id, name, batch_code').order('name', { ascending: true }),
      supabase.from('subjects').select('id, name, course_id').order('name', { ascending: true }),
      supabase.from('faculty').select('id, display_name, subject').order('display_name', { ascending: true }),
    ]);

    const migrationRequired = isMissingMaterialsSchema(matRes.error);
    const batchMap = new Map<string, string>();
    const batches = ((batchesRes.error ? [] : batchesRes.data) || []).map(
      (b: Record<string, unknown>) => {
        const id = String(b.id);
        const name = String(b.name || 'Batch');
        batchMap.set(id, name);
        return { id, name, batchCode: String(b.batch_code || '') };
      },
    );
    const subjectMap = new Map<string, string>();
    const subjects = ((subjectsRes.error ? [] : subjectsRes.data) || []).map(
      (s: Record<string, unknown>) => {
        const id = String(s.id);
        const name = String(s.name || 'Subject');
        subjectMap.set(id, name);
        return { id, name, courseId: String(s.course_id || '') };
      },
    );
    const facultyMap = new Map<string, string>();
    const faculty = ((facultyRes.error ? [] : facultyRes.data) || []).map(
      (f: Record<string, unknown>) => {
        const id = String(f.id);
        const displayName = String(f.display_name || 'Faculty');
        facultyMap.set(id, displayName);
        return { id, displayName, subject: String(f.subject || '') };
      },
    );

    const materials = ((matRes.error ? [] : matRes.data) || []).map((r: Record<string, unknown>) =>
      mapMaterialRow(r, batchMap, subjectMap, facultyMap),
    );

    const payload: AdminMaterialsOverview = {
      batches,
      subjects,
      faculty,
      materials,
      migrationRequired,
      migrationNote: migrationRequired
        ? 'Apply supabase/migrations/0010_study_materials.sql in Supabase SQL Editor to enable Google Drive study materials.'
        : undefined,
    };
    res.status(200).json(payload);
    return;
  }

  // POST /api/admin/materials
  if (method === 'POST' && subRoute === '') {
    const parsed = studyMaterialCreateSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Check study material fields.',
      });
      return;
    }
    const input = parsed.data;
    const driveCheck = validateGoogleDriveUrl(input.driveUrl);
    if (!driveCheck.valid || !driveCheck.normalizedUrl) {
      res.status(400).json({ error: driveCheck.error || 'Enter a valid Google Drive URL.' });
      return;
    }

    const actorId = await resolveActorProfileId(supabase, session);
    const { data, error } = await supabase
      .from('study_materials')
      .insert({
        title: input.title,
        description: input.description,
        drive_url: driveCheck.normalizedUrl,
        material_type: input.materialType,
        batch_id: input.batchId,
        subject_id: input.subjectId,
        faculty_id: input.facultyId || null,
        created_by: actorId,
        is_published: input.isPublished,
      })
      .select('id')
      .single();

    if (error || !data) {
      res.status(isMissingMaterialsSchema(error) ? 503 : 500).json({
        error: isMissingMaterialsSchema(error)
          ? 'Apply supabase/migrations/0010_study_materials.sql first.'
          : error?.message || 'Unable to create study material.',
      });
      return;
    }

    await writeMaterialAudit(supabase, {
      actorId,
      actorRole: 'admin',
      action: 'study_material.created',
      entityId: String(data.id),
      summary: `Admin published study material "${input.title}"`,
    });

    res.status(201).json({ ok: true, id: String(data.id) });
    return;
  }

  // PATCH /api/admin/materials/:id
  if (method === 'PATCH' && itemId) {
    const parsed = studyMaterialUpdateSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid update payload.',
      });
      return;
    }
    const patchInput = parsed.data;
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patchInput.title !== undefined) dbPatch.title = patchInput.title;
    if (patchInput.description !== undefined) dbPatch.description = patchInput.description;
    if (patchInput.driveUrl !== undefined) {
      const check = validateGoogleDriveUrl(patchInput.driveUrl);
      if (!check.valid || !check.normalizedUrl) {
        res.status(400).json({ error: check.error || 'Invalid Google Drive URL.' });
        return;
      }
      dbPatch.drive_url = check.normalizedUrl;
    }
    if (patchInput.materialType !== undefined) dbPatch.material_type = patchInput.materialType;
    if (patchInput.batchId !== undefined) dbPatch.batch_id = patchInput.batchId;
    if (patchInput.subjectId !== undefined) dbPatch.subject_id = patchInput.subjectId;
    if (patchInput.isPublished !== undefined) dbPatch.is_published = patchInput.isPublished;

    const { error } = await supabase.from('study_materials').update(dbPatch).eq('id', itemId);
    if (error) {
      res.status(isMissingMaterialsSchema(error) ? 503 : 500).json({
        error: isMissingMaterialsSchema(error)
          ? 'Apply supabase/migrations/0010_study_materials.sql first.'
          : error.message || 'Unable to update study material.',
      });
      return;
    }

    const actorId = await resolveActorProfileId(supabase, session);
    await writeMaterialAudit(supabase, {
      actorId,
      actorRole: 'admin',
      action: 'study_material.updated',
      entityId: itemId,
      summary: `Admin updated study material (${itemId})`,
    });

    res.status(200).json({ ok: true });
    return;
  }

  // DELETE /api/admin/materials/:id
  if (method === 'DELETE' && itemId) {
    const { data: existing } = await supabase
      .from('study_materials')
      .select('id, title')
      .eq('id', itemId)
      .maybeSingle();
    if (!existing) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }

    const { error } = await supabase.from('study_materials').delete().eq('id', itemId);
    if (error) {
      res.status(500).json({ error: error.message || 'Unable to delete study material.' });
      return;
    }

    const actorId = await resolveActorProfileId(supabase, session);
    await writeMaterialAudit(supabase, {
      actorId,
      actorRole: 'admin',
      action: 'study_material.deleted',
      entityId: itemId,
      summary: `Admin deleted study material "${String(existing.title || itemId)}"`,
    });

    res.status(200).json({ ok: true });
    return;
  }

  res.status(404).json({ error: `Materials endpoint not found: /api/admin/materials/${subRoute}` });
}
