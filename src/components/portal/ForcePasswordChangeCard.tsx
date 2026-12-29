import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { Button, ErrorState, ToastBanner } from '../ui/DawnUI';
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
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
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
    <div className="max-w-lg w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7 shadow-xs">
      <div className="flex items-center gap-2 text-[var(--accent-text)] mb-2">
        <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="text-xs font-semibold uppercase tracking-[0.12em]">
          {forced ? 'First-Login Security Step' : 'Account Password'}
        </span>
      </div>

      <h2 className="font-display text-xl font-bold text-[var(--text)]">
        {forced ? 'Set Your Personal Password' : 'Update Portal Password'}
      </h2>
      <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">
        {forced
          ? `Signed in as ${email}. Replace your administrator-issued temporary password before opening your ${role} dashboard.`
          : `Change the sign-in password for ${email}.`}
      </p>

      {error && (
        <div className="mt-4">
          <ErrorState message={error} />
        </div>
      )}

      {doneMsg && (
        <div className="mt-4">
          <ToastBanner message={doneMsg} tone="success" />
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="portal-current-pw" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            {forced ? 'Temporary Password' : 'Current Password'}
          </label>
          <div className="relative">
            <input
              id="portal-current-pw"
              type={showCurrent ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-3.5 pr-10 py-2.5 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((p) => !p)}
              aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {showCurrent ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="portal-new-pw" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            New Password (min 8 characters)
          </label>
          <div className="relative">
            <input
              id="portal-new-pw"
              type={showNew ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-3.5 pr-10 py-2.5 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              aria-label={showNew ? 'Hide new password' : 'Show new password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {showNew ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="portal-confirm-pw" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            Confirm New Password
          </label>
          <div className="relative">
            <input
              id="portal-confirm-pw"
              type={showConfirm ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-3.5 pr-10 py-2.5 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((p) => !p)}
              aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {showConfirm ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Updating...' : forced ? 'Save Password & Enter Portal' : 'Update Password'}
          </Button>

          {forced && onLogout && (
            <Button type="button" variant="outline" onClick={onLogout}>
              Sign Out
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
