import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';

export interface AuthSession {
  token: string;
  username: string;
  fullName?: string;
  role?: 'admin' | 'staff';
  expiresAt: number;
}

interface LoginPageProps {
  clubName: string;
  clubSubtitle: string;
  initialUsername?: string;
  successNotice?: string | null;
  onAuthenticated: (session: AuthSession) => void;
  onGoToCreateAccount: () => void;
}

export function LoginPage({
  clubName,
  clubSubtitle,
  initialUsername = '',
  successNotice = null,
  onAuthenticated,
  onGoToCreateAccount,
}: LoginPageProps) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasAccounts, setHasAccounts] = useState<boolean | null>(null);

  useEffect(() => {
    if (initialUsername) {
      setUsername(initialUsername);
    }
  }, [initialUsername]);

  useEffect(() => {
    let cancelled = false;
    async function checkStatus() {
      try {
        const res = await fetch('/api/auth/status', {
          headers: { Accept: 'application/json' },
        });
        const data = (await res.json()) as { hasAccounts?: boolean };
        if (!cancelled) {
          setHasAccounts(Boolean(data.hasAccounts));
        }
      } catch {
        if (!cancelled) {
          setHasAccounts(true);
        }
      }
    }
    void checkStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Enter both username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmedUser, password }),
      });

      const data = (await res.json()) as {
        token?: string;
        username?: string;
        fullName?: string;
        role?: 'admin' | 'staff';
        expiresAt?: number;
        error?: string;
      };

      if (!res.ok || !data.token || !data.username) {
        setError(data.error ?? 'Invalid username or password.');
        return;
      }

      onAuthenticated({
        token: data.token,
        username: data.username,
        fullName: data.fullName,
        role: data.role,
        expiresAt: data.expiresAt ?? Date.now() + 12 * 60 * 60 * 1000,
      });
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-[#18181B] flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-[400px] card-cascade-in">
        {/* Login Card — Signature Snooker Forest Green 3px top bar */}
        <div className="bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="h-[3px] w-full bg-[#15803D]" aria-hidden="true" />

          <div className="p-6 sm:p-7">
            {/* Brand & Page Context */}
            <div className="mb-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide uppercase text-[#64748B] truncate">
                  {clubName}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DCFCE7] text-[#166534] text-[11px] font-semibold shrink-0">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  <span>Sign In</span>
                </span>
              </div>
              <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#18181B]">
                Welcome back
              </h1>
              <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                {clubSubtitle || 'Sign in to manage Snooker tables and PlayStation 5 sessions.'}
              </p>
            </div>

            {/* Post-Registration Success Notice */}
            {successNotice && (
              <div
                role="status"
                className="mb-4 px-3 py-2.5 text-xs font-medium text-[#166534] bg-[#DCFCE7]/70 border border-[#BBF7D0] rounded-lg flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{successNotice}</span>
              </div>
            )}

            {/* First-Run Guidance Banner when no accounts exist yet */}
            {hasAccounts === false && !successNotice && (
              <div className="mb-4 px-3 py-2.5 text-xs text-[#3F3F46] bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg">
                <span className="font-semibold text-[#18181B]">New terminal?</span> Create your
                first staff account using the button below to unlock the floor dashboard.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Username */}
              <div>
                <label
                  htmlFor="login-username"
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
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="login-password"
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
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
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

              {/* Inline Error */}
              {error && (
                <div
                  role="alert"
                  className="px-3 py-2.5 text-xs font-medium text-[#991B1B] bg-[#FEE2E2]/70 border border-[#FECACA] rounded-lg"
                >
                  {error}
                </div>
              )}

              {/* Primary Sign-In Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 px-4 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] disabled:opacity-55 rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#18181B]"
              >
                <span>{submitting ? 'Signing in...' : 'Sign In to Dashboard'}</span>
                {!submitting && <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
              </button>
            </form>

            {/* Divider & Navigation to Separate Create Account Page */}
            <div className="mt-6 pt-5 border-t border-[#EAE8E3]">
              <p className="text-xs text-[#64748B] text-center mb-2.5">
                Need a staff login for this counter?
              </p>
              <button
                type="button"
                onClick={onGoToCreateAccount}
                className="w-full h-10 px-4 text-xs font-semibold text-[#18181B] bg-[#F9F8F6] hover:bg-[#F3F1EC] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#18181B]"
              >
                <UserPlus className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                <span>Create New Account</span>
              </button>
            </div>
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] text-[#64748B]">
          Counter sessions remain active in memory until you sign out.
        </p>
      </div>
    </div>
  );
}
