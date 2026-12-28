import { RefreshCw, ShieldCheck } from 'lucide-react';

interface AdminCaptchaProps {
  imageDataUrl: string;
  answer: string;
  loading: boolean;
  onAnswerChange: (value: string) => void;
  onRefresh: () => void;
  disabled?: boolean;
}

export function AdminCaptcha({
  imageDataUrl,
  answer,
  loading,
  onAnswerChange,
  onRefresh,
  disabled,
}: AdminCaptchaProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label
          htmlFor="admin-captcha"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#171321]"
        >
          <ShieldCheck className="h-4 w-4 text-[#5420B8]" aria-hidden="true" />
          <span>Security Verification</span>
        </label>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || disabled}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#5420B8] hover:text-[#6D28D9] disabled:opacity-50 cursor-pointer"
          aria-label="Refresh security code"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>New code</span>
        </button>
      </div>

      <div className="rounded-lg border border-[#E8E3EF] bg-[#FAF8FE] p-2.5 space-y-2.5">
        <div className="flex items-center justify-center min-h-[56px] rounded-md bg-[#F7F3FF] overflow-hidden">
          {imageDataUrl && !loading ? (
            <img
              src={imageDataUrl}
              alt="Security verification code"
              width={200}
              height={56}
              className="h-14 w-[200px] select-none pointer-events-none"
              draggable={false}
            />
          ) : (
            <span className="text-xs text-[#6B6675]">Loading code...</span>
          )}
        </div>

        <input
          id="admin-captcha"
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={8}
          value={answer}
          onChange={(e) => onAnswerChange(e.target.value.toUpperCase())}
          placeholder="6-character code"
          disabled={disabled}
          className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3.5 py-2 text-sm font-mono tracking-wider sm:tracking-widest uppercase focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
        />
      </div>
    </div>
  );
}
