import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveActorProfileId, type AdminSessionPayload } from './serverAuth.js';
import {
  allocateInstallmentStatuses,
  computeFeeLedgerSummary,
  feePaymentRecordSchema,
  feeStructureCreateSchema,
  studentFeeAccountSchema,
} from '../src/lib/phase89Validation.js';
import type {
  AdminFeesOverview,
  FeeEntryType,
  FeeInstallmentRecord,
  FeeInstallmentStatus,
  FeePaymentMethod,
  FeePaymentRecord,
  FeeStructureRecord,
  StudentFeeAccountRecord,
  StudentFeesWorkspace,
} from '../src/lib/portalTypes.js';

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingFeesSchema(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204' || err.code === 'PGRST205';
}

async function writeFeeAudit(
  supabase: SupabaseClient,
  params: {
    actorId: string | null;
    actorEmail?: string;
    action: string;
    entityType: string;
    entityId: string | null;
    summary: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await supabase.from('audit_logs').insert({
      actor_id: params.actorId,
      actor_role: 'admin',
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId,
      summary: params.summary,
      metadata: {
        ...(params.metadata || {}),
        ...(params.actorEmail ? { email: params.actorEmail } : {}),
      },
    });
  } catch {
    // Non-fatal
  }
}

async function recalculateStudentFeeLedger(
  supabase: SupabaseClient,
  feeAccountId: string,
): Promise<void> {
  const [{ data: acc }, { data: payments }, { data: installments }] = await Promise.all([
    supabase
      .from('student_fee_accounts')
      .select('id, total_amount, discount_amount')
      .eq('id', feeAccountId)
      .maybeSingle(),
    supabase
      .from('fee_payments')
      .select('entry_type, amount')
      .eq('fee_account_id', feeAccountId),
    supabase
      .from('fee_installments')
      .select('id, amount, due_date, installment_number')
      .eq('fee_account_id', feeAccountId)
      .order('installment_number', { ascending: true }),
  ]);

  if (!acc) return;

  const summary = computeFeeLedgerSummary({
    totalAmount: Number(acc.total_amount ?? 0),
    discountAmount: Number(acc.discount_amount ?? 0),
    ledgerEntries: ((payments || []) as Array<Record<string, unknown>>).map((p) => ({
      entryType: String(p.entry_type || 'payment'),
      amount: Number(p.amount ?? 0),
    })),
  });

  await supabase
    .from('student_fee_accounts')
    .update({
      paid_amount: summary.paidAmount,
      due_amount: summary.dueAmount,
      updated_at: new Date().toISOString(),
    })
    .eq('id', feeAccountId);

  const instRows = ((installments || []) as Array<Record<string, unknown>>).map((i) => ({
    id: String(i.id),
    amount: Number(i.amount ?? 0),
    dueDate: String(i.due_date || ''),
  }));

  if (instRows.length > 0) {
    const allocated = allocateInstallmentStatuses({
      installments: instRows,
      totalPaid: summary.paidAmount,
    });
    for (const item of allocated) {
      await supabase
        .from('fee_installments')
        .update({
          paid_amount: item.paidAmount,
          status: item.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id);
    }
  }
}

export async function getAdminFeesOverview(supabase: SupabaseClient): Promise<AdminFeesOverview> {
  const [
    coursesRes,
    sessionsRes,
    studentsRes,
    profilesRes,
    enrollRes,
    batchesRes,
    structsRes,
    accountsRes,
    installmentsRes,
    paymentsRes,
  ] = await Promise.all([
    supabase.from('courses').select('id, name, program'),
    supabase.from('academic_sessions').select('id, name'),
    supabase.from('students').select('id, profile_id, admission_number, program, batch_id'),
    supabase.from('profiles').select('id, full_name'),
    supabase.from('batch_students').select('student_id, batch_id, status').eq('status', 'active'),
    supabase.from('batches').select('id, name, course_id'),
    supabase.from('fee_structures').select('*').order('created_at', { ascending: false }),
    supabase.from('student_fee_accounts').select('*').order('updated_at', { ascending: false }),
    supabase.from('fee_installments').select('*').order('installment_number', { ascending: true }),
    supabase.from('fee_payments').select('*').order('payment_date', { ascending: false }).order('created_at', { ascending: false }).limit(500),
  ]);

  const migrationRequired =
    isMissingFeesSchema(structsRes.error) ||
    isMissingFeesSchema(accountsRes.error) ||
    isMissingFeesSchema(paymentsRes.error);

  const courses = ((coursesRes.error ? [] : coursesRes.data) || []).map((c: Record<string, unknown>) => ({
    id: String(c.id),
    name: String(c.name || ''),
    program: String(c.program || 'JEE'),
  }));
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const sessions = ((sessionsRes.error ? [] : sessionsRes.data) || []).map((s: Record<string, unknown>) => ({
    id: String(s.id),
    name: String(s.name || ''),
  }));
  const sessionMap = new Map(sessions.map((s) => [s.id, s.name]));

  const profMap = new Map(
    ((profilesRes.error ? [] : profilesRes.data) || []).map((p: Record<string, unknown>) => [
      String(p.id),
      String(p.full_name || 'Student'),
    ]),
  );

  const batchMap = new Map(
    ((batchesRes.error ? [] : batchesRes.data) || []).map((b: Record<string, unknown>) => [
      String(b.id),
      { name: String(b.name || ''), courseId: String(b.course_id || '') },
    ]),
  );

  const studentBatchMap = new Map<string, string>();
  for (const e of ((enrollRes.error ? [] : enrollRes.data) || []) as Array<Record<string, unknown>>) {
    const sid = String(e.student_id);
    if (!studentBatchMap.has(sid)) studentBatchMap.set(sid, String(e.batch_id));
  }

  const students = ((studentsRes.error ? [] : studentsRes.data) || []).map((s: Record<string, unknown>) => {
    const id = String(s.id);
    const bId = studentBatchMap.get(id) || (s.batch_id ? String(s.batch_id) : '');
    const batchInfo = bId ? batchMap.get(bId) : undefined;
    const courseInfo = batchInfo?.courseId ? courseMap.get(batchInfo.courseId) : undefined;
    return {
      id,
      fullName: profMap.get(String(s.profile_id)) || 'Student',
      admissionNumber: String(s.admission_number || '—'),
      courseName: courseInfo?.name || String(s.program || 'JEE'),
      batchName: batchInfo?.name || 'Unassigned',
    };
  });
  const studentMap = new Map(students.map((s) => [s.id, s]));

  const structures: FeeStructureRecord[] = ((structsRes.error ? [] : structsRes.data) || []).map(
    (row: Record<string, unknown>) => ({
      id: String(row.id),
      courseId: String(row.course_id),
      courseName: courseMap.get(String(row.course_id))?.name || 'Course',
      academicSessionId: row.academic_session_id ? String(row.academic_session_id) : null,
      sessionName: row.academic_session_id ? sessionMap.get(String(row.academic_session_id)) || 'Session' : 'All Sessions',
      name: String(row.name || ''),
      totalAmount: Number(row.total_amount ?? 0),
      installmentCount: Number(row.installment_count ?? 1),
      description: String(row.description || ''),
      isActive: row.is_active !== false,
      createdAt: String(row.created_at || ''),
    }),
  );
  const structMap = new Map(structures.map((s) => [s.id, s.name]));

  const accounts: StudentFeeAccountRecord[] = ((accountsRes.error ? [] : accountsRes.data) || []).map(
    (row: Record<string, unknown>) => {
      const sId = String(row.student_id);
      const st = studentMap.get(sId);
      const totalAmount = Number(row.total_amount ?? 0);
      const discountAmount = Number(row.discount_amount ?? 0);
      const netPayable = Math.max(0, Math.round((totalAmount - discountAmount) * 100) / 100);
      const paidAmount = Number(row.paid_amount ?? 0);
      const dueAmount = Math.max(0, Math.round((netPayable - paidAmount) * 100) / 100);
      const fId = row.fee_structure_id ? String(row.fee_structure_id) : null;
      return {
        id: String(row.id),
        studentId: sId,
        studentName: st?.fullName || 'Student',
        registrationNumber: st?.admissionNumber || '—',
        courseName: st?.courseName || '—',
        batchName: st?.batchName || '—',
        feeStructureId: fId,
        structureName: fId ? structMap.get(fId) || 'Custom Plan' : 'Custom Fee Plan',
        totalAmount,
        discountAmount,
        netPayable,
        paidAmount,
        dueAmount,
        notes: String(row.notes || ''),
        updatedAt: String(row.updated_at || ''),
      };
    },
  );

  const installments: FeeInstallmentRecord[] = ((installmentsRes.error ? [] : installmentsRes.data) || []).map(
    (row: Record<string, unknown>) => ({
      id: String(row.id),
      feeAccountId: String(row.fee_account_id),
      studentId: String(row.student_id),
      installmentNumber: Number(row.installment_number ?? 1),
      title: String(row.title || 'Installment'),
      amount: Number(row.amount ?? 0),
      paidAmount: Number(row.paid_amount ?? 0),
      dueDate: String(row.due_date || ''),
      status: (row.status || 'pending') as FeeInstallmentStatus,
    }),
  );

  const payments: FeePaymentRecord[] = ((paymentsRes.error ? [] : paymentsRes.data) || []).map(
    (row: Record<string, unknown>) => {
      const st = studentMap.get(String(row.student_id));
      return {
        id: String(row.id),
        feeAccountId: String(row.fee_account_id),
        studentId: String(row.student_id),
        studentName: st?.fullName || 'Student',
        registrationNumber: st?.admissionNumber || '—',
        installmentId: row.installment_id ? String(row.installment_id) : null,
        entryType: (row.entry_type || 'payment') as FeeEntryType,
        amount: Number(row.amount ?? 0),
        paymentDate: String(row.payment_date || ''),
        paymentMethod: (row.payment_method || 'upi') as FeePaymentMethod,
        receiptNumber: String(row.receipt_number || ''),
        referenceNote: String(row.reference_note || ''),
        createdAt: String(row.created_at || ''),
      };
    },
  );

  return {
    courses,
    sessions,
    students,
    structures,
    accounts,
    installments,
    payments,
    migrationRequired,
    migrationNote: migrationRequired
      ? 'Apply supabase/migrations/0014_fee_management.sql in Supabase SQL Editor to activate student fee accounts and payment ledgers.'
      : undefined,
  };
}

export async function handleAdminFeesRoute(params: {
  method: string;
  subRoute: string;
  body: Record<string, unknown>;
  supabase: SupabaseClient;
  session: AdminSessionPayload;
  res: ResLike;
}): Promise<void> {
  const { method, subRoute, body, supabase, session, res } = params;
  const actorId = await resolveActorProfileId(supabase, session);

  if (method === 'GET' && (subRoute === '' || subRoute === 'overview')) {
    const overview = await getAdminFeesOverview(supabase);
    res.status(200).json(overview);
    return;
  }

  if (method === 'POST' && subRoute === 'structures') {
    const parsed = feeStructureCreateSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check fee structure details.' });
      return;
    }

    const d = parsed.data;
    console.info('[fees] Saving fee_structures row', {
      sessionProvider: session.provider,
      sessionSub: session.sub,
      created_by: actorId,
    });
    const { data, error } = await supabase
      .from('fee_structures')
      .insert({
        course_id: d.courseId,
        academic_session_id: d.academicSessionId || null,
        name: d.name,
        total_amount: d.totalAmount,
        installment_count: d.installmentCount,
        description: d.description,
        is_active: true,
        created_by: actorId,
      })
      .select('id')
      .single();

    if (error || !data) {
      res.status(isMissingFeesSchema(error) ? 409 : 500).json({
        error: isMissingFeesSchema(error)
          ? 'Apply supabase/migrations/0014_fee_management.sql before creating fee structures.'
          : error?.message || 'Unable to create fee structure.',
      });
      return;
    }

    await writeFeeAudit(supabase, {
      actorId,
      actorEmail: session.email,
      action: 'fee_structure.created',
      entityType: 'fee_structure',
      entityId: String(data.id),
      summary: `Created fee structure "${d.name}" (₹${d.totalAmount})`,
    });

    res.status(201).json({ ok: true, id: String(data.id) });
    return;
  }

  const delStructMatch = method === 'DELETE' ? /^structures\/([^/]+)$/.exec(subRoute) : null;
  if (delStructMatch) {
    const id = delStructMatch[1];
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid fee structure identifier.' });
      return;
    }
    const { error } = await supabase.from('fee_structures').delete().eq('id', id);
    if (error) {
      res.status(500).json({ error: error.message || 'Unable to delete fee structure.' });
      return;
    }
    await writeFeeAudit(supabase, {
      actorId,
      actorEmail: session.email,
      action: 'fee_structure.deleted',
      entityType: 'fee_structure',
      entityId: id,
      summary: `Deleted fee structure ${id}`,
    });
    res.status(200).json({ ok: true });
    return;
  }

  if (method === 'POST' && subRoute === 'accounts') {
    const parsed = studentFeeAccountSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check fee account fields.' });
      return;
    }

    const d = parsed.data;
    const now = new Date().toISOString();

    const { data: existing } = await supabase
      .from('student_fee_accounts')
      .select('id')
      .eq('student_id', d.studentId)
      .maybeSingle();

    let feeAccountId = existing ? String(existing.id) : '';
    console.info('[fees] Saving student_fee_accounts row', {
      operation: existing ? 'update' : 'insert',
      studentId: d.studentId,
      sessionProvider: session.provider,
      sessionSub: session.sub,
      updated_by: actorId,
    });
    if (existing) {
      const { error: updErr } = await supabase
        .from('student_fee_accounts')
        .update({
          fee_structure_id: d.feeStructureId || null,
          total_amount: d.totalAmount,
          discount_amount: d.discountAmount,
          notes: d.notes,
          updated_by: actorId,
          updated_at: now,
        })
        .eq('id', feeAccountId);
      if (updErr) {
        res.status(500).json({ error: updErr.message || 'Failed to update student fee account.' });
        return;
      }
    } else {
      const net = Math.max(0, d.totalAmount - d.discountAmount);
      const { data: insRow, error: insErr } = await supabase
        .from('student_fee_accounts')
        .insert({
          student_id: d.studentId,
          fee_structure_id: d.feeStructureId || null,
          total_amount: d.totalAmount,
          discount_amount: d.discountAmount,
          paid_amount: 0,
          due_amount: net,
          notes: d.notes,
          updated_by: actorId,
        })
        .select('id')
        .single();

      if (insErr || !insRow) {
        res.status(isMissingFeesSchema(insErr) ? 409 : 500).json({
          error: isMissingFeesSchema(insErr)
            ? 'Apply supabase/migrations/0014_fee_management.sql first.'
            : insErr?.message || 'Failed to save student fee account.',
        });
        return;
      }
      feeAccountId = String(insRow.id);
    }

    if (Array.isArray(body.installments)) {
      await supabase.from('fee_installments').delete().eq('fee_account_id', feeAccountId);
      if (d.installments.length > 0) {
        const instPayload = d.installments.map((inst, index) => ({
          fee_account_id: feeAccountId,
          student_id: d.studentId,
          installment_number: index + 1,
          title: inst.title,
          amount: inst.amount,
          paid_amount: 0,
          due_date: inst.dueDate,
          status: 'pending',
        }));
        const { error: instErr } = await supabase.from('fee_installments').insert(instPayload);
        if (instErr) {
          res.status(500).json({ error: instErr.message || 'Saved account, but failed to write installments.' });
          return;
        }
      }
    }

    await recalculateStudentFeeLedger(supabase, feeAccountId);

    await writeFeeAudit(supabase, {
      actorId,
      actorEmail: session.email,
      action: 'fee_account.updated',
      entityType: 'student_fee_account',
      entityId: feeAccountId,
      summary: `Configured fee account for student ${d.studentId} (Total ₹${d.totalAmount}, Discount ₹${d.discountAmount})`,
    });

    res.status(200).json({ ok: true, id: feeAccountId });
    return;
  }

  if (method === 'POST' && subRoute === 'payments') {
    const parsed = feePaymentRecordSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check payment ledger details.' });
      return;
    }

    const d = parsed.data;
    const { data: accountRow, error: accErr } = await supabase
      .from('student_fee_accounts')
      .select('id, student_id')
      .eq('student_id', d.studentId)
      .maybeSingle();

    if (accErr && isMissingFeesSchema(accErr)) {
      res.status(409).json({ error: 'Apply supabase/migrations/0014_fee_management.sql first.' });
      return;
    }

    if (!accountRow) {
      res.status(400).json({
        error: 'Configure this student’s fee account first before recording payments or adjustments.',
      });
      return;
    }

    const ym = d.paymentDate.slice(0, 7).replace('-', '');
    const receiptNumber =
      d.receiptNumber.trim() ||
      `SI-${d.entryType === 'refund' ? 'REF' : d.entryType === 'adjustment' ? 'ADJ' : 'RCP'}-${ym}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const feeAccountId = String(accountRow.id);
    console.info('[fees] Saving fee_payments row', {
      studentId: d.studentId,
      entryType: d.entryType,
      sessionProvider: session.provider,
      sessionSub: session.sub,
      recorded_by: actorId,
    });
    const { data: insertedPay, error: payErr } = await supabase
      .from('fee_payments')
      .insert({
        fee_account_id: feeAccountId,
        student_id: d.studentId,
        installment_id: d.installmentId || null,
        entry_type: d.entryType,
        amount: d.amount,
        payment_date: d.paymentDate,
        payment_method: d.entryType === 'adjustment' ? 'adjustment' : d.paymentMethod,
        receipt_number: receiptNumber,
        reference_note: d.referenceNote,
        recorded_by: actorId,
      })
      .select('id')
      .single();

    if (payErr || !insertedPay) {
      res.status(payErr?.code === '23505' ? 409 : 500).json({
        error:
          payErr?.code === '23505'
            ? `Receipt number "${receiptNumber}" is already used.`
            : payErr?.message || 'Unable to append fee ledger entry.',
      });
      return;
    }

    await recalculateStudentFeeLedger(supabase, feeAccountId);

    await writeFeeAudit(supabase, {
      actorId,
      actorEmail: session.email,
      action: `fee.${d.entryType}_recorded`,
      entityType: 'fee_payment',
      entityId: String(insertedPay.id),
      summary: `Appended ${d.entryType} of ₹${d.amount} (${receiptNumber}) for student ${d.studentId}`,
    });

    res.status(201).json({ ok: true, id: String(insertedPay.id), receiptNumber });
    return;
  }

  res.status(404).json({ error: `Fee endpoint not found: /api/admin/fees/${subRoute}` });
}

export async function getStudentFeesWorkspace(params: {
  supabase: SupabaseClient;
  studentId: string;
}): Promise<StudentFeesWorkspace> {
  const { supabase, studentId } = params;

  const { data: accRow, error: accErr } = await supabase
    .from('student_fee_accounts')
    .select('*')
    .eq('student_id', studentId)
    .maybeSingle();

  if (accErr) {
    return {
      account: null,
      installments: [],
      payments: [],
      migrationPending: isMissingFeesSchema(accErr),
    };
  }

  if (!accRow) {
    return { account: null, installments: [], payments: [], migrationPending: false };
  }

  const [structRes, instRes, payRes] = await Promise.all([
    accRow.fee_structure_id
      ? supabase.from('fee_structures').select('id, name').eq('id', String(accRow.fee_structure_id)).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('fee_installments')
      .select('*')
      .eq('student_id', studentId)
      .order('installment_number', { ascending: true }),
    supabase
      .from('fee_payments')
      .select('*')
      .eq('student_id', studentId)
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  const totalAmount = Number(accRow.total_amount ?? 0);
  const discountAmount = Number(accRow.discount_amount ?? 0);
  const netPayable = Math.max(0, Math.round((totalAmount - discountAmount) * 100) / 100);
  const paidAmount = Number(accRow.paid_amount ?? 0);
  const dueAmount = Math.max(0, Math.round((netPayable - paidAmount) * 100) / 100);

  const account: StudentFeeAccountRecord = {
    id: String(accRow.id),
    studentId,
    studentName: '',
    registrationNumber: '',
    courseName: '',
    batchName: '',
    feeStructureId: accRow.fee_structure_id ? String(accRow.fee_structure_id) : null,
    structureName: structRes.data ? String((structRes.data as Record<string, unknown>).name || 'Fee Plan') : 'Custom Fee Plan',
    totalAmount,
    discountAmount,
    netPayable,
    paidAmount,
    dueAmount,
    notes: String(accRow.notes || ''),
    updatedAt: String(accRow.updated_at || ''),
  };

  const installments: FeeInstallmentRecord[] = ((instRes.error ? [] : instRes.data) || []).map(
    (row: Record<string, unknown>) => ({
      id: String(row.id),
      feeAccountId: String(row.fee_account_id),
      studentId,
      installmentNumber: Number(row.installment_number ?? 1),
      title: String(row.title || 'Installment'),
      amount: Number(row.amount ?? 0),
      paidAmount: Number(row.paid_amount ?? 0),
      dueDate: String(row.due_date || ''),
      status: (row.status || 'pending') as FeeInstallmentStatus,
    }),
  );

  const payments: FeePaymentRecord[] = ((payRes.error ? [] : payRes.data) || []).map(
    (row: Record<string, unknown>) => ({
      id: String(row.id),
      feeAccountId: String(row.fee_account_id),
      studentId,
      studentName: '',
      registrationNumber: '',
      installmentId: row.installment_id ? String(row.installment_id) : null,
      entryType: (row.entry_type || 'payment') as FeeEntryType,
      amount: Number(row.amount ?? 0),
      paymentDate: String(row.payment_date || ''),
      paymentMethod: (row.payment_method || 'upi') as FeePaymentMethod,
      receiptNumber: String(row.receipt_number || ''),
      referenceNote: String(row.reference_note || ''),
      createdAt: String(row.created_at || ''),
    }),
  );

  return {
    account,
    installments,
    payments,
    migrationPending: false,
  };
}
