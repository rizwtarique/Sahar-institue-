import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { AdminCaptcha } from '../admin/AdminCaptcha';
import { Button, ErrorState } from '../ui/DawnUI';
import { DawnLoginSplit } from './DawnLoginSplit';
import { portalApi, type LoginSuccessResponse } from '../../lib/portalApi';

interface PortalLoginCardProps {
  role: 'student' | 'faculty';
  onLoginSuccess: (session: LoginSuccessResponse) => void;
  onNavigate: (path: string) => void;
}

export function PortalLoginCard({ role, onLoginSuccess, onNavigate }: PortalLoginCardProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaImage, setCaptchaImage] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const client = role === 'faculty' ? portalApi.faculty : portalApi.student;

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    setCaptchaAnswer('');
    try {
      const challenge = await client.getCaptcha();
      setCaptchaToken(challenge.captchaToken);
      setCaptchaImage(challenge.imageDataUrl);
    } catch {
      setCaptchaToken('');
      setCaptchaImage('');
    } finally {
      setCaptchaLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void loadCaptcha();
  }, [loadCaptcha]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError(`Enter your registered ${role} email and password.`);
      return;
    }
    if (!captchaToken || !captchaAnswer.trim()) {
      setError('Enter the security verification code shown below.');
      return;
    }

    setBusy(true);
    try {
      const res = await client.login({
        email: email.trim(),
        password,
        captchaToken,
        captchaAnswer: captchaAnswer.trim(),
      });
      setPassword('');
      setCaptchaAnswer('');
      onLoginSuccess(res);
    } catch (err) {
      const apiErr = err as Error & { status?: number };
      void loadCaptcha();
      setError(apiErr.message || 'Sign in failed. Check your credentials and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DawnLoginSplit
      portalBadge={role === 'faculty' ? 'Faculty Portal' : 'Student Portal'}
      headline={
        role === 'faculty'
          ? 'Classroom command for assigned mentors.'
          : 'Your daily academic workspace at Sahar.'
      }
      subheadline={
        role === 'faculty'
          ? 'Mark physical attendance, publish study material, review assignments, and manage scheduled tests across your assigned batches.'
          : 'Review your weekly timetable, track attendance, take online CBT tests, verify report cards, and check fee receipts in one place.'
      }
      highlights={
        role === 'faculty'
          ? [
              'Live daily timetable & classroom attendance marking',
              'Batch-scoped study notes & assignment evaluation',
              'CBT exam builder and verified marks submission',
            ]
          : [
              'Real-time batch timetable & subject faculty mentors',
              'Online CBT practice tests with detailed scorecards',
              'QR-verified academic report cards & fee receipts',
            ]
      }
      backLabel={role === 'faculty' ? 'Public Faculty Page' : 'Institute Home'}
      onBack={() => onNavigate(role === 'faculty' ? '/faculty' : '/')}
      switchLabel={role === 'faculty' ? 'Student Login' : 'Faculty Login'}
      onSwitch={() => onNavigate(role === 'faculty' ? '/student/login' : '/faculty/login')}
    >
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[var(--text)] tracking-tight">
          {role === 'faculty' ? 'Faculty Sign In' : 'Student Sign In'}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">
          {role === 'faculty'
            ? 'Access your assigned batches, classroom schedule, attendance, materials, and examinations.'
            : 'Sign in using the credentials issued by SAHAR INSTITUTE administration.'}
        </p>

        {error && (
          <div className="mt-4">
            <ErrorState message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor={`${role}-login-email`}
              className="block text-sm font-medium text-[var(--text)] mb-1.5"
            >
              {role === 'faculty' ? 'Faculty Email' : 'Student Email'}
            </label>
            <input
              id={`${role}-login-email`}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={role === 'faculty' ? 'faculty@saharinstitute.in' : 'student@saharinstitute.in'}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
            />
          </div>

          <div>
            <label
              htmlFor={`${role}-login-password`}
              className="block text-sm font-medium text-[var(--text)] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id={`${role}-login-password`}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-3.5 pr-10 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <AdminCaptcha
            imageDataUrl={captchaImage}
            answer={captchaAnswer}
            loading={captchaLoading}
            onAnswerChange={setCaptchaAnswer}
            onRefresh={() => void loadCaptcha()}
            disabled={busy}
          />

          <Button
            type="submit"
            variant="primary"
            disabled={busy || captchaLoading}
            className="w-full"
          >
            {busy ? 'Signing In...' : role === 'faculty' ? 'Sign In to Faculty Portal' : 'Sign In to Student Portal'}
          </Button>
        </form>
      </div>
    </DawnLoginSplit>
  );
}
