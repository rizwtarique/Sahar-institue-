import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAdminFeesRoute } from './feesService';
import {
  extractAuthToken,
  resolveActorProfileId,
  signAdminToken,
  verifyAdminToken,
  type AdminSessionPayload,
} from './serverAuth';

const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
const COURSE_ID = '22222222-2222-4222-8222-222222222222';
const MATCHING_ADMIN_PROFILE_ID = '33333333-3333-4333-8333-333333333333';
const MISSING_SUPABASE_ADMIN_ID = '44444444-4444-4444-8444-444444444444';
const FORGED_BROWSER_ACTOR_ID = '99999999-9999-4999-8999-999999999999';

interface DbState {
  profiles: Array<Record<string, unknown>>;
  admin_users: Array<Record<string, unknown>>;
  fee_structures: Array<Record<string, unknown>>;
  student_fee_accounts: Array<Record<string, unknown>>;
  fee_installments: Array<Record<string, unknown>>;
  fee_payments: Array<Record<string, unknown>>;
  audit_logs: Array<Record<string, unknown>>;
  authUsers: Record<string, { id: string; email?: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> }>;
}

/**
 * Minimal Supabase client double that strictly enforces the foreign key constraints
 * defined in supabase/migrations/0014_fee_management.sql and 0002_hardening_and_audit.sql.
 */
function createFkEnforcingSupabase(state: DbState) {
  let idCounter = 1;
  const nextUuid = () => `aaaaaaaa-aaaa-4aaa-8aaa-${String(idCounter++).padStart(12, '0')}`;

  const enforceProfileFk = (value: unknown, constraintName: string) => {
    if (value === null || value === undefined) return;
    const exists = state.profiles.some((p) => String(p.id) === String(value));
    if (!exists) {
      throw new Error(`insert or update violates foreign key constraint "${constraintName}" (sent ${String(value)})`);
    }
  };

  class QueryBuilder {
    private table: string;
    private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    private payload: Record<string, unknown> | Array<Record<string, unknown>> | null = null;
    private filters: Array<(row: Record<string, unknown>) => boolean> = [];
    private wantSingle: 'single' | 'maybeSingle' | null = null;
    private maxRows: number | null = null;

    constructor(table: string) {
      this.table = table;
    }

    select(_cols?: string) {
      return this;
    }

    insert(rows: Record<string, unknown> | Array<Record<string, unknown>>) {
      this.op = 'insert';
      this.payload = rows;
      return this;
    }

    update(patch: Record<string, unknown>) {
      this.op = 'update';
      this.payload = patch;
      return this;
    }

    upsert(row: Record<string, unknown>, _opts?: Record<string, unknown>) {
      this.op = 'upsert';
      this.payload = row;
      return this;
    }

    delete() {
      this.op = 'delete';
      return this;
    }

    eq(col: string, val: unknown) {
      this.filters.push((row) => row[col] === val);
      return this;
    }

    ilike(col: string, val: string) {
      const target = val.toLowerCase();
      this.filters.push((row) => String(row[col] ?? '').toLowerCase() === target);
      return this;
    }

    order(_col: string, _opts?: Record<string, unknown>) {
      return this;
    }

    limit(n: number) {
      this.maxRows = n;
      return this;
    }

    single() {
      this.wantSingle = 'single';
      return this;
    }

    maybeSingle() {
      this.wantSingle = 'maybeSingle';
      return this;
    }

    then<TResult1 = unknown, TResult2 = never>(
      onfulfilled?: ((value: { data: unknown; error: { message: string; code?: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return this.execute().then(onfulfilled, onrejected);
    }

    private async execute(): Promise<{ data: unknown; error: { message: string; code?: string } | null }> {
      try {
        const tableData = ((state as unknown) as Record<string, Array<Record<string, unknown>>>)[this.table] || [];
        const matchRow = (row: Record<string, unknown>) => this.filters.every((fn) => fn(row));

        if (this.op === 'select') {
          let rows = tableData.filter(matchRow);
          if (this.maxRows !== null) rows = rows.slice(0, this.maxRows);
          if (this.wantSingle === 'single') {
            if (!rows[0]) return { data: null, error: { message: 'Row not found', code: 'PGRST116' } };
            return { data: rows[0], error: null };
          }
          if (this.wantSingle === 'maybeSingle') {
            return { data: rows[0] ?? null, error: null };
          }
          return { data: rows, error: null };
        }

        if (this.op === 'insert') {
          const list = Array.isArray(this.payload) ? this.payload : [this.payload!];
          const inserted: Array<Record<string, unknown>> = [];
          for (const item of list) {
            if (this.table === 'student_fee_accounts') {
              enforceProfileFk(item.updated_by, 'student_fee_accounts_updated_by_fkey');
            } else if (this.table === 'fee_structures') {
              enforceProfileFk(item.created_by, 'fee_structures_created_by_fkey');
            } else if (this.table === 'fee_payments') {
              enforceProfileFk(item.recorded_by, 'fee_payments_recorded_by_fkey');
            } else if (this.table === 'audit_logs') {
              enforceProfileFk(item.actor_id, 'audit_logs_actor_id_fkey');
            }
            const record = { id: nextUuid(), ...item };
            tableData.push(record);
            inserted.push(record);
          }
          const data = this.wantSingle ? inserted[0] : inserted;
          return { data, error: null };
        }

        if (this.op === 'update') {
          const patch = this.payload as Record<string, unknown>;
          const updated: Array<Record<string, unknown>> = [];
          for (const row of tableData) {
            if (matchRow(row)) {
              if (this.table === 'student_fee_accounts' && 'updated_by' in patch) {
                enforceProfileFk(patch.updated_by, 'student_fee_accounts_updated_by_fkey');
              }
              Object.assign(row, patch);
              updated.push(row);
            }
          }
          const data = this.wantSingle ? (updated[0] ?? null) : updated;
          return { data, error: null };
        }

        if (this.op === 'upsert') {
          const item = this.payload as Record<string, unknown>;
          const idx = tableData.findIndex((r) => r.id && item.id && r.id === item.id);
          if (idx >= 0) {
            Object.assign(tableData[idx], item);
            return { data: tableData[idx], error: null };
          }
          const record = { id: item.id || nextUuid(), ...item };
          tableData.push(record);
          return { data: record, error: null };
        }

        if (this.op === 'delete') {
          const remaining = tableData.filter((r) => !matchRow(r));
          ((state as unknown) as Record<string, Array<Record<string, unknown>>>)[this.table] = remaining;
          return { data: null, error: null };
        }

        return { data: null, error: null };
      } catch (err) {
        return { data: null, error: { message: (err as Error).message, code: '23503' } };
      }
    }
  }

  return {
    from(table: string) {
      return new QueryBuilder(table);
    },
    auth: {
      admin: {
        async getUserById(id: string) {
          const user = state.authUsers[id] || null;
          return { data: { user }, error: user ? null : { message: 'User not found' } };
        },
      },
    },
  };
}

function captureRes() {
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
    },
  };
  return { res, getResult: () => ({ statusCode, body }) };
}

test('passcode/scrypt admin session without matching profile saves null updated_by/created_by/recorded_by without FK violation', async () => {
  const state: DbState = {
    profiles: [],
    admin_users: [],
    fee_structures: [],
    student_fee_accounts: [],
    fee_installments: [],
    fee_payments: [],
    audit_logs: [],
    authUsers: {},
  };
  const supabase = createFkEnforcingSupabase(state);
  const session: AdminSessionPayload = {
    sub: 'admin',
    role: 'admin',
    email: 'admin@sahar.edu',
    jti: 'test-jti-1',
    provider: 'passcode',
    exp: Date.now() + 60_000,
  };

  // 1. Save new Student Fee Account (also ignores forged browser updatedBy/updated_by)
  const createCapture = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'accounts',
    body: {
      studentId: STUDENT_ID,
      feeStructureId: null,
      totalAmount: 95000,
      discountAmount: 5000,
      notes: 'Annual JEE batch',
      updatedBy: FORGED_BROWSER_ACTOR_ID,
      updated_by: FORGED_BROWSER_ACTOR_ID,
      installments: [],
    },
    supabase: supabase as never,
    session,
    res: createCapture.res,
  });

  assert.equal(createCapture.getResult().statusCode, 200);
  assert.equal(state.student_fee_accounts.length, 1);
  assert.equal(state.student_fee_accounts[0].updated_by, null);
  assert.equal(state.student_fee_accounts[0].due_amount, 90000);

  // 2. Update existing Student Fee Account
  const updateCapture = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'accounts',
    body: {
      studentId: STUDENT_ID,
      feeStructureId: null,
      totalAmount: 95000,
      discountAmount: 10000,
      notes: 'Merit scholarship adjusted',
      updatedBy: FORGED_BROWSER_ACTOR_ID,
    },
    supabase: supabase as never,
    session,
    res: updateCapture.res,
  });

  assert.equal(updateCapture.getResult().statusCode, 200);
  assert.equal(state.student_fee_accounts[0].updated_by, null);
  assert.equal(state.student_fee_accounts[0].due_amount, 85000);

  // 3. Create Fee Structure -> created_by is null (no FK violation)
  const structCapture = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'structures',
    body: {
      courseId: COURSE_ID,
      academicSessionId: null,
      name: 'JEE 1-Year Standard',
      totalAmount: 95000,
      installmentCount: 2,
      description: 'Standard structure',
      created_by: FORGED_BROWSER_ACTOR_ID,
    },
    supabase: supabase as never,
    session,
    res: structCapture.res,
  });

  assert.equal(structCapture.getResult().statusCode, 201);
  assert.equal(state.fee_structures[0].created_by, null);

  // 4. Record Fee Payment -> recorded_by is null (no FK violation)
  const payCapture = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'payments',
    body: {
      studentId: STUDENT_ID,
      entryType: 'payment',
      amount: 25000,
      paymentDate: '2026-04-01',
      paymentMethod: 'upi',
      receiptNumber: 'SI-RCP-TEST-001',
      referenceNote: 'First installment',
      recorded_by: FORGED_BROWSER_ACTOR_ID,
    },
    supabase: supabase as never,
    session,
    res: payCapture.res,
  });

  assert.equal(payCapture.getResult().statusCode, 201);
  assert.equal(state.fee_payments[0].recorded_by, null);
  assert.equal(state.student_fee_accounts[0].paid_amount, 25000);
  assert.equal(state.student_fee_accounts[0].due_amount, 60000);
});

test('passcode/scrypt admin session with matching admin profile resolves and writes that profile UUID', async () => {
  const state: DbState = {
    profiles: [
      {
        id: MATCHING_ADMIN_PROFILE_ID,
        role: 'admin',
        email: 'admin@sahar.edu',
        full_name: 'SAHAR Admin',
        is_active: true,
      },
    ],
    admin_users: [],
    fee_structures: [],
    student_fee_accounts: [],
    fee_installments: [],
    fee_payments: [],
    audit_logs: [],
    authUsers: {},
  };
  const supabase = createFkEnforcingSupabase(state);
  const session: AdminSessionPayload = {
    sub: 'admin',
    role: 'admin',
    email: 'Admin@SAHAR.edu',
    jti: 'test-jti-2',
    provider: 'passcode',
    exp: Date.now() + 60_000,
  };

  const accountCapture = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'accounts',
    body: {
      studentId: STUDENT_ID,
      feeStructureId: null,
      totalAmount: 80000,
      discountAmount: 0,
      notes: 'Matched admin test',
      updatedBy: FORGED_BROWSER_ACTOR_ID,
    },
    supabase: supabase as never,
    session,
    res: accountCapture.res,
  });

  assert.equal(accountCapture.getResult().statusCode, 200);
  assert.equal(state.student_fee_accounts[0].updated_by, MATCHING_ADMIN_PROFILE_ID);

  const structCapture = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'structures',
    body: {
      courseId: COURSE_ID,
      name: 'NEET Plan',
      totalAmount: 80000,
      installmentCount: 1,
    },
    supabase: supabase as never,
    session,
    res: structCapture.res,
  });
  assert.equal(structCapture.getResult().statusCode, 201);
  assert.equal(state.fee_structures[0].created_by, MATCHING_ADMIN_PROFILE_ID);

  const payCapture = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'payments',
    body: {
      studentId: STUDENT_ID,
      entryType: 'payment',
      amount: 15000,
      paymentDate: '2026-04-02',
      paymentMethod: 'cash',
      receiptNumber: 'SI-RCP-TEST-002',
    },
    supabase: supabase as never,
    session,
    res: payCapture.res,
  });
  assert.equal(payCapture.getResult().statusCode, 201);
  assert.equal(state.fee_payments[0].recorded_by, MATCHING_ADMIN_PROFILE_ID);
});

test('supabase session missing from profiles never sends unverified session.sub; falls back to null when unresolvable', async () => {
  const state: DbState = {
    profiles: [],
    admin_users: [],
    fee_structures: [],
    student_fee_accounts: [],
    fee_installments: [],
    fee_payments: [],
    audit_logs: [],
    authUsers: {},
  };
  const supabase = createFkEnforcingSupabase(state);
  const session: AdminSessionPayload = {
    sub: MISSING_SUPABASE_ADMIN_ID,
    role: 'admin',
    email: 'missing@sahar.edu',
    jti: 'test-jti-3',
    provider: 'supabase',
    exp: Date.now() + 60_000,
  };

  const resolved = await resolveActorProfileId(supabase as never, session);
  assert.equal(resolved, null);

  const accountCapture = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'accounts',
    body: {
      studentId: STUDENT_ID,
      totalAmount: 50000,
      discountAmount: 0,
      notes: 'Missing profile safe fallback',
    },
    supabase: supabase as never,
    session,
    res: accountCapture.res,
  });

  assert.equal(accountCapture.getResult().statusCode, 200);
  assert.equal(state.student_fee_accounts[0].updated_by, null);
});

test('signed admin HMAC cookie session saves student fee account without updated_by FK violation', async () => {
  const state: DbState = {
    profiles: [],
    admin_users: [],
    fee_structures: [],
    student_fee_accounts: [],
    fee_installments: [],
    fee_payments: [],
    audit_logs: [],
    authUsers: {},
  };
  const supabase = createFkEnforcingSupabase(state);

  const { token } = signAdminToken({
    sub: 'admin',
    email: 'rizwtarique4@gmail.com',
    provider: 'passcode',
  });
  const extracted = extractAuthToken({
    cookie: `sahar_admin_session=${encodeURIComponent(token)}`,
  });
  assert.equal(extracted.source, 'cookie');
  const verifiedSession = verifyAdminToken(extracted.token);
  assert.ok(verifiedSession);
  assert.equal(verifiedSession.sub, 'admin');

  // Step A: No matching profile row yet -> sends null (not 'admin')
  const firstSave = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'accounts',
    body: {
      studentId: STUDENT_ID,
      feeStructureId: null,
      totalAmount: 72000,
      discountAmount: 2000,
      notes: 'Cookie session save test',
      updatedBy: FORGED_BROWSER_ACTOR_ID,
    },
    supabase: supabase as never,
    session: verifiedSession,
    res: firstSave.res,
  });
  assert.equal(firstSave.getResult().statusCode, 200);
  assert.equal(state.student_fee_accounts[0].updated_by, null);
  assert.equal(state.student_fee_accounts[0].due_amount, 70000);

  // Step B: Admin profile row exists -> resolves matching profile UUID strictly from verified session
  state.profiles.push({
    id: MATCHING_ADMIN_PROFILE_ID,
    role: 'admin',
    email: 'rizwtarique4@gmail.com',
    full_name: 'Sahar Admin',
    is_active: true,
  });
  const secondSave = captureRes();
  await handleAdminFeesRoute({
    method: 'POST',
    subRoute: 'accounts',
    body: {
      studentId: STUDENT_ID,
      feeStructureId: null,
      totalAmount: 72000,
      discountAmount: 7000,
      notes: 'Updated with matched admin profile',
      updated_by: FORGED_BROWSER_ACTOR_ID,
    },
    supabase: supabase as never,
    session: verifiedSession,
    res: secondSave.res,
  });
  assert.equal(secondSave.getResult().statusCode, 200);
  assert.equal(state.student_fee_accounts[0].updated_by, MATCHING_ADMIN_PROFILE_ID);
  assert.equal(state.student_fee_accounts[0].due_amount, 65000);
});
