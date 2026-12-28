import { useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';

interface ForcePasswordChangeCardProps {
  role: 'student' | 'faculty';
  token: string | null;
  email: string;
  forced: boolean;
  onSuccess: (freshToken: string) => void;
  onLogout?: () => void;
}

export function ForcePasswordChangeCard({
  role,
  token,
  email,
  forced,
  onSuccess,
  onLogout,
}: ForcePasswordChangeCardProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [doneMsg, setDoneMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setDoneMsg('');

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Choose a new password that differs from your temporary password.');
      return;
    }

    setBusy(true);
    try {
      const client = role === 'faculty' ? portalApi.faculty : portalApi.student;
      const res = await client.changePassword(token, {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setDoneMsg('Password updated successfully.');
      onSuccess(res.token);
    } catch (err) {
      setError((err as Error).message || 'Unable to update password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg rounded-2xl border border-[#E8E3EF] bg-white p-6 sm:p-7">
      <div className="flex items-center gap-2.5 text-[#5420B8] mb-2">
        <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="text-xs font-semibold">
          {forced ? 'First-Login Security Step' : 'Account Password'}
        </span>
      </div>

      <h2 className="font-display text-xl font-bold text-[#171321]">
        {forced ? 'Set Your Personal Password' : 'Update Portal Password'}
      </h2>
      <p className="mt-1.5 text-sm text-[#6B6675] leading-relaxed">
        {forced
          ? `Signed in as ${email}. Replace your administrator-issued temporary password before opening your ${role} dashboard.`
          : `Change the sign-in password for ${email}.`}
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 px-3.5 py-2.5 text-sm text-[#B42318]"
        >
          {error}
        </div>
      )}

      {doneMsg && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-[#15803D]/30 bg-[#15803D]/5 px-3.5 py-2.5 text-sm text-[#15803D]"
        >
          {doneMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="portal-current-pw" className="block text-sm font-medium text-[#171321] mb-1.5">
            {forced ? 'Temporary Password' : 'Current Password'}
          </label>
          <input
            id="portal-current-pw"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
        </div>

        <div>
          <label htmlFor="portal-new-pw" className="block text-sm font-medium text-[#171321] mb-1.5">
            New Password (min 8 characters)
          </label>
          <input
            id="portal-new-pw"
            type="password"
            required
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
        </div>

        <div>
          <label htmlFor="portal-confirm-pw" className="block text-sm font-medium text-[#171321] mb-1.5">
            Confirm New Password
          </label>
          <input
            id="portal-confirm-pw"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busy ? 'Updating...' : forced ? 'Save Password & Enter Portal' : 'Update Password'}
          </button>

          {forced && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2.5 rounded-lg border border-[#E8E3EF] text-sm font-medium text-[#6B6675] hover:text-[#171321] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
