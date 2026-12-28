import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AdminCaptcha } from '../admin/AdminCaptcha';
import { BrandMark } from '../ui/Primitives';
import { portalApi, type LoginSuccessResponse } from '../../lib/portalApi';

interface PortalLoginCardProps {
  role: 'student' | 'faculty';
  onLoginSuccess: (session: LoginSuccessResponse) => void;
  onNavigate: (path: string) => void;
}

export function PortalLoginCard({ role, onLoginSuccess, onNavigate }: PortalLoginCardProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <div className="min-h-[calc(100vh-4rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md rounded-2xl border border-[#E8E3EF] bg-white p-7 sm:p-8 shadow-xs">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-7 w-7" />
            <span className="font-display text-base font-extrabold text-[#171321]">
              {role === 'faculty' ? 'Faculty Portal' : 'Student Portal'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(role === 'faculty' ? '/faculty' : '/')}
            className="text-xs font-medium text-[#5420B8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {role === 'faculty' ? 'Public Faculty Page' : 'Institute Home'}
          </button>
        </div>

        <h1 className="font-display text-2xl font-bold text-[#171321]">
          {role === 'faculty' ? 'Faculty Sign In' : 'Student Sign In'}
        </h1>
        <p className="mt-1.5 text-sm text-[#6B6675] leading-relaxed">
          {role === 'faculty'
            ? 'Access your assigned batches, classroom schedule, attendance, materials, and examinations.'
            : 'Sign in using the credentials issued by SAHAR INSTITUTE administration.'}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 px-3.5 py-2.5 text-sm text-[#B42318]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor={`${role}-login-email`}
              className="block text-sm font-medium text-[#171321] mb-1.5"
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
              className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
            />
          </div>

          <div>
            <label
              htmlFor={`${role}-login-password`}
              className="block text-sm font-medium text-[#171321] mb-1.5"
            >
              Password
            </label>
            <input
              id={`${role}-login-password`}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
            />
          </div>

          <AdminCaptcha
            imageDataUrl={captchaImage}
            answer={captchaAnswer}
            loading={captchaLoading}
            onAnswerChange={setCaptchaAnswer}
            onRefresh={() => void loadCaptcha()}
            disabled={busy}
          />

          <button
            type="submit"
            disabled={busy || captchaLoading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {busy ? 'Signing In...' : role === 'faculty' ? 'Sign In to Faculty Portal' : 'Sign In to Student Portal'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#E8E3EF] flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-xs text-[#6B6675]">
          <span>Accounts created by admin only.</span>
          <button
            type="button"
            onClick={() => onNavigate(role === 'faculty' ? '/admin/login' : '/faculty/login')}
            className="font-semibold text-[#5420B8] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            {role === 'faculty' ? 'Admin Login' : 'Faculty Login'}
          </button>
        </div>
      </div>
    </div>
  );
}
