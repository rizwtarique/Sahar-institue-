import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { KeyRound, Plus, Search, UserCheck, UserX } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { ManagedUserRecord, PortalRole } from '../../lib/portalTypes';

interface AdminUsersManagerProps {
  token: string;
  onNotify: (msg: string) => void;
}

type RoleFilter = 'all' | 'student' | 'faculty' | 'admin';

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
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F7F3FF] p-1 border border-[#E8E3EF]">
          {(['all', 'student', 'faculty', 'admin'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === r
                  ? 'bg-white text-[#5420B8] shadow-xs'
                  : 'text-[#6B6675] hover:text-[#171321]'
              }`}
            >
              {r === 'all' ? 'All' : r === 'student' ? 'Students' : r === 'faculty' ? 'Faculty' : 'Admins'} ({counts[r]})
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showCreate ? 'Close Form' : 'Create Portal Account'}</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-bold text-[#171321]">
              Provision Student, Faculty, or Staff Admin Account
            </h2>
            <p className="text-xs text-[#6B6675] mt-0.5">
              Only administrators can create accounts. Users must update their temporary password on first sign in.
            </p>
          </div>

          {createError && (
            <div role="alert" className="rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 px-3.5 py-2.5 text-sm text-[#B42318]">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prov-role" className="block text-xs font-medium text-[#171321] mb-1">
                Account Role
              </label>
              <select
                id="prov-role"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as PortalRole })}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
              >
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
                <option value="admin">Staff Administrator</option>
              </select>
            </div>

            <div>
              <label htmlFor="prov-name" className="block text-xs font-medium text-[#171321] mb-1">
                Full Name
              </label>
              <input
                id="prov-name"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Student or faculty full name"
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prov-email" className="block text-xs font-medium text-[#171321] mb-1">
                Login Email
              </label>
              <input
                id="prov-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="user@saharinstitute.in"
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prov-phone" className="block text-xs font-medium text-[#171321] mb-1">
                Phone Number (Optional)
              </label>
              <input
                id="prov-phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 9876543210"
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prov-pw" className="block text-xs font-medium text-[#171321] mb-1">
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
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
              />
            </div>

            {form.role === 'student' && (
              <>
                <div>
                  <label htmlFor="prov-adm" className="block text-xs font-medium text-[#171321] mb-1">
                    Registration / Admission No.
                  </label>
                  <input
                    id="prov-adm"
                    value={form.admissionNumber}
                    onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })}
                    placeholder="Auto-generated if blank"
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prov-program" className="block text-xs font-medium text-[#171321] mb-1">
                    Program
                  </label>
                  <select
                    id="prov-program"
                    value={form.program}
                    onChange={(e) => setForm({ ...form, program: e.target.value as 'JEE' | 'NEET' | 'FOUNDATION' })}
                    className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                  >
                    <option value="JEE">IIT-JEE</option>
                    <option value="NEET">NEET-UG</option>
                    <option value="FOUNDATION">Foundation</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="prov-class" className="block text-xs font-medium text-[#171321] mb-1">
                    Class / Batch Level
                  </label>
                  <input
                    id="prov-class"
                    value={form.currentClass}
                    onChange={(e) => setForm({ ...form, currentClass: e.target.value })}
                    placeholder="Class 11 / 12 / Dropper"
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prov-guardian" className="block text-xs font-medium text-[#171321] mb-1">
                    Parent / Guardian Name
                  </label>
                  <input
                    id="prov-guardian"
                    value={form.guardianName}
                    onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}

            {form.role === 'faculty' && (
              <>
                {unlinkedFaculty.length > 0 && (
                  <div>
                    <label htmlFor="prov-fac-link" className="block text-xs font-medium text-[#171321] mb-1">
                      Link Existing Faculty Profile
                    </label>
                    <select
                      id="prov-fac-link"
                      value={form.existingFacultyId}
                      onChange={(e) => setForm({ ...form, existingFacultyId: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                  <label htmlFor="prov-fac-code" className="block text-xs font-medium text-[#171321] mb-1">
                    Faculty Code
                  </label>
                  <input
                    id="prov-fac-code"
                    value={form.facultyCode}
                    onChange={(e) => setForm({ ...form, facultyCode: e.target.value })}
                    placeholder="Auto-generated if blank"
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                  />
                </div>
                {!form.existingFacultyId && (
                  <div>
                    <label htmlFor="prov-fac-subject" className="block text-xs font-medium text-[#171321] mb-1">
                      Primary Subject
                    </label>
                    <input
                      id="prov-fac-subject"
                      required
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      placeholder="Physics / Chemistry / Maths / Biology"
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </>
            )}

            {form.role === 'admin' && (
              <div>
                <label htmlFor="prov-adm-role" className="block text-xs font-medium text-[#171321] mb-1">
                  Admin Level
                </label>
                <select
                  id="prov-adm-role"
                  value={form.adminRole}
                  onChange={(e) => setForm({ ...form, adminRole: e.target.value as 'super_admin' | 'staff_admin' })}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                >
                  <option value="staff_admin">Staff Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#171321]">
            <input
              type="checkbox"
              checked={form.mustChangePassword}
              onChange={(e) => setForm({ ...form, mustChangePassword: e.target.checked })}
              className="rounded border-[#E8E3EF]"
            />
            <span>Require password change on first login</span>
          </label>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
            >
              {creating ? 'Creating Account...' : 'Create Account'}
            </button>
          </div>
        </form>
      )}

      {resetTarget && (
        <form
          onSubmit={handleResetSubmit}
          className="rounded-xl border border-[#E8E3EF] bg-white p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        >
          <div className="flex-1">
            <p className="text-sm font-semibold text-[#171321]">
              Reset Temporary Password for {resetTarget.fullName}
            </p>
            <p className="text-xs text-[#6B6675] mb-2">{resetTarget.email}</p>
            <input
              type="password"
              required
              minLength={8}
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              placeholder="New temporary password (min 8 chars)"
              aria-label="New temporary password"
              className="w-full max-w-sm rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={resetBusy || resetPassword.length < 8}
              className="px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
            >
              {resetBusy ? 'Saving...' : 'Save Reset'}
            </button>
            <button
              type="button"
              onClick={() => {
                setResetTarget(null);
                setResetPassword('');
              }}
              className="px-3 py-2 rounded-lg border border-[#E8E3EF] text-xs font-medium text-[#6B6675] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
        <div className="p-4 border-b border-[#E8E3EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, reg no. or faculty code"
              aria-label="Search portal accounts"
              className="w-full rounded-lg border border-[#E8E3EF] pl-9 pr-3 py-2 text-sm focus:border-[#5420B8] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="text-xs font-semibold text-[#5420B8] hover:underline self-start sm:self-auto cursor-pointer"
          >
            Refresh List
          </button>
        </div>

        {loadError ? (
          <div className="p-6 text-sm text-[#B42318]">{loadError}</div>
        ) : loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 rounded bg-[#EDE5FF]/50 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B6675]">
            No portal accounts match the current filter. Click &ldquo;Create Portal Account&rdquo; above to add a Student or Faculty user.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8E3EF] bg-[#FAF8FE] text-xs text-[#6B6675]">
                <tr>
                  <th className="px-4 py-3 font-medium">Name &amp; Email</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">ID / Details</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3EF]">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF8FE]/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#171321]">{u.fullName}</p>
                      <p className="text-xs text-[#6B6675]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium capitalize text-[#171321]">
                      {u.role}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B6675] font-mono tabular-nums">
                      {u.role === 'student'
                        ? `${u.admissionNumber || '—'} · ${u.program || 'JEE'}`
                        : u.role === 'faculty'
                          ? `${u.facultyCode || '—'} · ${u.subject || 'Faculty'}`
                          : u.adminRole || 'admin'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={u.isActive ? 'font-semibold text-[#15803D]' : 'font-semibold text-[#B42318]'}>
                        {u.isActive ? 'Active' : 'Disabled'}
                      </span>
                      {u.mustChangePassword && (
                        <span className="text-[#6B6675]"> · Temp Password</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setResetPassword('');
                          }}
                          aria-label={`Reset password for ${u.fullName}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E8E3EF] px-2.5 py-1 text-xs font-medium text-[#171321] hover:bg-[#F7F3FF] cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reset PW</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleActive(u)}
                          aria-label={`${u.isActive ? 'Disable' : 'Activate'} ${u.fullName}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E8E3EF] px-2.5 py-1 text-xs font-medium text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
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
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
