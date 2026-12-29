import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, Plus, UserCheck, Users, UserX, XCircle } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { ManagedUserRecord, PortalRole } from '../../lib/portalTypes';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  SearchBar,
  Skeleton,
  Table,
} from '../ui/DawnUI';

interface AdminUsersManagerProps {
  token: string;
  onNotify: (msg: string) => void;
}

type RoleFilter = 'all' | 'student' | 'faculty' | 'admin';

const inputClass =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

export function AdminUsersManager({ token, onNotify }: AdminUsersManagerProps) {
  const [users, setUsers] = useState<ManagedUserRecord[]>([]);
  const [unlinkedFaculty, setUnlinkedFaculty] = useState<Array<{ id: string; displayName: string; subject: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [query, setQuery] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({
    role: 'student' as PortalRole,
    fullName: '',
    email: '',
    phone: '',
    temporaryPassword: '',
    mustChangePassword: true,
    admissionNumber: '',
    program: 'JEE' as 'JEE' | 'NEET' | 'FOUNDATION',
    currentClass: 'Class 11',
    guardianName: '',
    facultyCode: '',
    subject: 'Physics',
    designation: 'Senior Faculty',
    existingFacultyId: '',
    adminRole: 'staff_admin' as 'super_admin' | 'staff_admin',
  });

  const [resetTarget, setResetTarget] = useState<ManagedUserRecord | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await portalApi.adminUsers.list(token);
      setUsers(res.users || []);
      setUnlinkedFaculty(res.unlinkedFaculty || []);
    } catch (err) {
      setLoadError((err as Error).message || 'Unable to load portal accounts.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.admissionNumber || '').toLowerCase().includes(q) ||
        (u.facultyCode || '').toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, query]);

  const counts = useMemo(() => {
    return {
      all: users.length,
      student: users.filter((u) => u.role === 'student').length,
      faculty: users.filter((u) => u.role === 'faculty').length,
      admin: users.filter((u) => u.role === 'admin').length,
    };
  }, [users]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      await portalApi.adminUsers.create(token, form);
      onNotify(`Created ${form.role} portal account for ${form.fullName}.`);
      setShowCreate(false);
      setForm({
        ...form,
        fullName: '',
        email: '',
        phone: '',
        temporaryPassword: '',
        admissionNumber: '',
        guardianName: '',
        facultyCode: '',
        existingFacultyId: '',
      });
      await loadUsers();
    } catch (err) {
      setCreateError((err as Error).message || 'Unable to provision account.');
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (user: ManagedUserRecord) => {
    try {
      await portalApi.adminUsers.update(token, user.id, { isActive: !user.isActive });
      onNotify(`${user.fullName} is now ${!user.isActive ? 'active' : 'deactivated'}.`);
      await loadUsers();
    } catch (err) {
      onNotify((err as Error).message || 'Unable to update user status.');
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget || resetPassword.length < 8) return;
    setResetBusy(true);
    try {
      await portalApi.adminUsers.update(token, resetTarget.id, {
        newTemporaryPassword: resetPassword,
      });
      onNotify(`Temporary password reset for ${resetTarget.fullName}.`);
      setResetTarget(null);
      setResetPassword('');
      await loadUsers();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to reset password.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--surface-raised)] p-1 border border-[var(--border)]">
          {(['all', 'student', 'faculty', 'admin'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === r
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {r === 'all' ? 'All' : r === 'student' ? 'Students' : r === 'faculty' ? 'Faculty' : 'Admins'} ({counts[r]})
            </button>
          ))}
        </div>

        <Button type="button" onClick={() => setShowCreate((prev) => !prev)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showCreate ? 'Close Form' : 'Create Portal Account'}</span>
        </Button>
      </div>

      {showCreate && (
        <Card className="p-6">
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                Provision Student, Faculty, or Staff Admin Account
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Only administrators can create accounts. Users must update their temporary password on first sign in.
              </p>
            </div>

            {createError && <ErrorState message={createError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prov-role" className="block text-xs font-medium text-[var(--text)] mb-1">
                  Account Role
                </label>
                <select
                  id="prov-role"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as PortalRole })}
                  className={inputClass}
                >
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="admin">Staff Administrator</option>
                </select>
              </div>

              <div>
                <label htmlFor="prov-name" className="block text-xs font-medium text-[var(--text)] mb-1">
                  Full Name
                </label>
                <input
                  id="prov-name"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Student or faculty full name"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="prov-email" className="block text-xs font-medium text-[var(--text)] mb-1">
                  Login Email
                </label>
                <input
                  id="prov-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="user@saharinstitute.in"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="prov-phone" className="block text-xs font-medium text-[var(--text)] mb-1">
                  Phone Number (Optional)
                </label>
                <input
                  id="prov-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 9876543210"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="prov-pw" className="block text-xs font-medium text-[var(--text)] mb-1">
                  Temporary Password (min 8 chars)
                </label>
                <input
                  id="prov-pw"
                  type="password"
                  required
                  minLength={8}
                  value={form.temporaryPassword}
                  onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })}
                  placeholder="Temporary password"
                  className={inputClass}
                />
              </div>

              {form.role === 'student' && (
                <>
                  <div>
                    <label htmlFor="prov-adm" className="block text-xs font-medium text-[var(--text)] mb-1">
                      Registration / Admission No.
                    </label>
                    <input
                      id="prov-adm"
                      value={form.admissionNumber}
                      onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })}
                      placeholder="Auto-generated if blank"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="prov-program" className="block text-xs font-medium text-[var(--text)] mb-1">
                      Program
                    </label>
                    <select
                      id="prov-program"
                      value={form.program}
                      onChange={(e) => setForm({ ...form, program: e.target.value as 'JEE' | 'NEET' | 'FOUNDATION' })}
                      className={inputClass}
                    >
                      <option value="JEE">IIT-JEE</option>
                      <option value="NEET">NEET-UG</option>
                      <option value="FOUNDATION">Foundation</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="prov-class" className="block text-xs font-medium text-[var(--text)] mb-1">
                      Class / Batch Level
                    </label>
                    <input
                      id="prov-class"
                      value={form.currentClass}
                      onChange={(e) => setForm({ ...form, currentClass: e.target.value })}
                      placeholder="Class 11 / 12 / Dropper"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="prov-guardian" className="block text-xs font-medium text-[var(--text)] mb-1">
                      Parent / Guardian Name
                    </label>
                    <input
                      id="prov-guardian"
                      value={form.guardianName}
                      onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                      placeholder="Optional"
                      className={inputClass}
                    />
                  </div>
                </>
              )}

              {form.role === 'faculty' && (
                <>
                  {unlinkedFaculty.length > 0 && (
                    <div>
                      <label htmlFor="prov-fac-link" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Link Existing Faculty Profile
                      </label>
                      <select
                        id="prov-fac-link"
                        value={form.existingFacultyId}
                        onChange={(e) => setForm({ ...form, existingFacultyId: e.target.value })}
                        className={inputClass}
                      >
                        <option value="">Create New Faculty Record</option>
                        {unlinkedFaculty.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.displayName} ({f.subject})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label htmlFor="prov-fac-code" className="block text-xs font-medium text-[var(--text)] mb-1">
                      Faculty Code
                    </label>
                    <input
                      id="prov-fac-code"
                      value={form.facultyCode}
                      onChange={(e) => setForm({ ...form, facultyCode: e.target.value })}
                      placeholder="Auto-generated if blank"
                      className={inputClass}
                    />
                  </div>
                  {!form.existingFacultyId && (
                    <div>
                      <label htmlFor="prov-fac-subject" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Primary Subject
                      </label>
                      <input
                        id="prov-fac-subject"
                        required
                        value={form.subject}
                        onChange={(e) => setForm({ ...form, subject: e.target.value })}
                        placeholder="Physics / Chemistry / Maths / Biology"
                        className={inputClass}
                      />
                    </div>
                  )}
                </>
              )}

              {form.role === 'admin' && (
                <div>
                  <label htmlFor="prov-adm-role" className="block text-xs font-medium text-[var(--text)] mb-1">
                    Admin Level
                  </label>
                  <select
                    id="prov-adm-role"
                    value={form.adminRole}
                    onChange={(e) => setForm({ ...form, adminRole: e.target.value as 'super_admin' | 'staff_admin' })}
                    className={inputClass}
                  >
                    <option value="staff_admin">Staff Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.mustChangePassword}
                onChange={(e) => setForm({ ...form, mustChangePassword: e.target.checked })}
                className="h-4 w-4 rounded accent-[var(--sun-500)]"
              />
              <span>Require password change on first login</span>
            </label>

            <div className="flex items-center gap-3 pt-1">
              <Button type="submit" disabled={creating} loading={creating}>
                {creating ? 'Creating Account...' : 'Create Account'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {resetTarget && (
        <Card className="p-5">
          <form
            onSubmit={handleResetSubmit}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          >
            <div className="flex-1">
              <p className="text-sm font-semibold text-[var(--text)]">
                Reset Temporary Password for {resetTarget.fullName}
              </p>
              <p className="text-xs text-[var(--text-muted)] mb-2">{resetTarget.email}</p>
              <input
                type="password"
                required
                minLength={8}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="New temporary password (min 8 chars)"
                aria-label="New temporary password"
                className={`${inputClass} max-w-sm`}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={resetBusy || resetPassword.length < 8} loading={resetBusy}>
                {resetBusy ? 'Saving...' : 'Save Reset'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setResetTarget(null);
                  setResetPassword('');
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="p-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Search name, email, reg no. or faculty code"
            ariaLabel="Search portal accounts"
            className="flex-1 max-w-sm"
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void loadUsers()}
            className="self-start sm:self-auto"
          >
            Refresh List
          </Button>
        </div>

        {loadError ? (
          <div className="p-5">
            <ErrorState message={loadError} onRetry={() => void loadUsers()} />
          </div>
        ) : loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-10 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Users className="h-5 w-5" aria-hidden="true" />}
              title="No matching portal accounts"
              description='No portal accounts match the current filter. Click "Create Portal Account" above to add a Student or Faculty user.'
            />
          </div>
        ) : (
          <Table className="rounded-none border-0">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Name &amp; Email</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">ID / Details</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-[var(--surface-raised)]/50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[var(--text)]">{u.fullName}</p>
                    <p className="text-xs text-[var(--text-muted)]">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium capitalize text-[var(--text)]">
                    <Badge tone={u.role === 'admin' ? 'sun' : 'neutral'}>{u.role}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)] font-mono tabular-nums">
                    {u.role === 'student'
                      ? `${u.admissionNumber || '—'} · ${u.program || 'JEE'}`
                      : u.role === 'faculty'
                        ? `${u.facultyCode || '—'} · ${u.subject || 'Faculty'}`
                        : u.adminRole || 'admin'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        tone={u.isActive ? 'success' : 'danger'}
                        icon={
                          u.isActive ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-3 w-3" aria-hidden="true" />
                          )
                        }
                      >
                        {u.isActive ? 'Active' : 'Disabled'}
                      </Badge>
                      {u.mustChangePassword && (
                        <span className="text-[11px] text-[var(--text-muted)]">Temp PW</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setResetTarget(u);
                          setResetPassword('');
                        }}
                        aria-label={`Reset password for ${u.fullName}`}
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset PW</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void toggleActive(u)}
                        aria-label={`${u.isActive ? 'Disable' : 'Activate'} ${u.fullName}`}
                      >
                        {u.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Disable</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Enable</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
