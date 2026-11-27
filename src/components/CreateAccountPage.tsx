import { useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Eye,
  EyeOff,
  Lock,
  User,
  UserPlus,
} from 'lucide-react';

interface CreateAccountPageProps {
  clubName: string;
  onAccountCreated: (created: { username: string; fullName: string }) => void;
  onBackToLogin: () => void;
}

export function CreateAccountPage({
  clubName,
  onAccountCreated,
  onBackToLogin,
}: CreateAccountPageProps) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordLongEnough = password.length >= 6;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedUser = username.trim();

    if (trimmedName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]{2,40}$/.test(trimmedUser)) {
      setError(
        'Username must be 2–40 characters using letters, numbers, dots, underscores, or hyphens.',
      );
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: trimmedName,
          username: trimmedUser,
          password,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        username?: string;
        fullName?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.username) {
        setError(data.error ?? 'Could not create account. Please try again.');
        return;
      }

      onAccountCreated({
        username: data.username,
        fullName: data.fullName ?? trimmedName,
      });
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-[#18181B] flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-[420px] card-cascade-in">
        {/* Top Back Navigation */}
        <div className="mb-3">
          <button
            type="button"
            onClick={onBackToLogin}
            className="h-9 px-3 text-xs font-semibold text-[#52525B] hover:text-[#18181B] bg-[#FFFFFF] border border-[#EAE8E3] hover:bg-[#F3F1EC] rounded-lg active:scale-[0.97] transition-all inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Sign In</span>
          </button>
        </div>

        {/* Create Account Card — Signature PS5 Royal Blue 3px top bar */}
        <div className="bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="h-[3px] w-full bg-[#1D4ED8]" aria-hidden="true" />

          <div className="p-6 sm:p-7">
            {/* Header */}
            <div className="mb-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide uppercase text-[#64748B] truncate">
                  {clubName}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DBEAFE] text-[#1D4ED8] text-[11px] font-semibold shrink-0">
                  <UserPlus className="w-3 h-3" aria-hidden="true" />
                  <span>New Account</span>
                </span>
              </div>
              <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#18181B]">
                Create Staff Account
              </h1>
              <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                Register a counter operator profile to sign in and manage tables, PS5 stations, and
                daily receipts.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Full Name */}
              <div>
                <label
                  htmlFor="register-fullname"
                  className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <BadgeCheck
                    className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="register-fullname"
                    type="text"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={60}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                  />
                </div>
              </div>

              {/* Username */}
              <div>
                <label
                  htmlFor="register-username"
                  className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="register-username"
                    type="text"
                    autoComplete="username"
                    required
                    minLength={2}
                    maxLength={40}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin or rahul_pos"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                  />
                </div>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Letters, numbers, dots, underscores, or hyphens only.
                </p>
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="register-password"
                  className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full h-10 pl-9 pr-10 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="h-8 w-8 absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] rounded-lg active:scale-[0.97] transition-all"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label
                  htmlFor="register-confirm-password"
                  className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="register-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                  />
                </div>
              </div>

              {/* Compact Password Checklist */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                <span
                  className={`inline-flex items-center gap-1 ${
                    passwordLongEnough ? 'text-[#15803D] font-medium' : ''
                  }`}
                >
                  <Check
                    className={`w-3 h-3 ${passwordLongEnough ? 'opacity-100' : 'opacity-35'}`}
                    aria-hidden="true"
                  />
                  <span>6+ characters</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 ${
                    passwordsMatch ? 'text-[#15803D] font-medium' : ''
                  }`}
                >
                  <Check
                    className={`w-3 h-3 ${passwordsMatch ? 'opacity-100' : 'opacity-35'}`}
                    aria-hidden="true"
                  />
                  <span>Passwords match</span>
                </span>
              </div>

              {/* Inline Error */}
              {error && (
                <div
                  role="alert"
                  className="px-3 py-2.5 text-xs font-medium text-[#991B1B] bg-[#FEE2E2]/70 border border-[#FECACA] rounded-lg"
                >
                  {error}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 px-4 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] disabled:opacity-55 rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#18181B]"
              >
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
              </button>
            </form>

            {/* Footer Switch to Sign In */}
            <div className="mt-6 pt-5 border-t border-[#EAE8E3] flex items-center justify-between gap-3">
              <span className="text-xs text-[#64748B]">Already registered?</span>
              <button
                type="button"
                onClick={onBackToLogin}
                className="h-9 px-3.5 text-xs font-semibold text-[#18181B] bg-[#F9F8F6] hover:bg-[#F3F1EC] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all whitespace-nowrap"
              >
                Sign In Instead
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
