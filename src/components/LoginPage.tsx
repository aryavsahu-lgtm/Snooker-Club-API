import { useEffect, useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginPageProps {
  clubName: string;
  clubSubtitle: string;
  initialEmail?: string;
  successNotice?: string | null;
  onGoToCreateAccount: () => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email address or password.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support for help.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts. Wait a minute and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing. Please try again.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in popup. Allow popups for this site and retry.';
    case 'auth/operation-not-allowed':
      return 'Email & password sign-in is not enabled yet in your project settings. Use Google Sign-In above, or enable Email/Password in Authentication settings.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    default:
      return 'Could not sign in right now. Please try again.';
  }
}

export function LoginPage({
  clubName,
  clubSubtitle,
  initialEmail = '',
  successNotice = null,
  onGoToCreateAccount,
}: LoginPageProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, password);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || googleLoading;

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
                {clubSubtitle || 'Sign in to your private Snooker & PS5 lounge dashboard.'}
              </p>
            </div>

            {/* Post-Registration Success Notice */}
            {successNotice && (
              <div
                role="status"
                className="mb-4 px-3 py-2.5 text-xs font-medium text-[#166534] bg-[#DCFCE7]/70 border border-[#BBF7D0] rounded-lg flex items-start gap-2"
              >
                <CheckCircle2
                  className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{successNotice}</span>
              </div>
            )}

            {/* Instant Google Sign-In */}
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full h-11 px-4 text-sm font-semibold text-[#18181B] bg-[#FFFFFF] hover:bg-[#F9F8F6] disabled:opacity-55 border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#18181B]"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#EAE8E3]" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
                or email
              </span>
              <div className="h-px flex-1 bg-[#EAE8E3]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email */}
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@yourlounge.com"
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
                  className="px-3 py-2.5 text-xs font-medium text-[#991B1B] bg-[#FEE2E2]/70 border border-[#FECACA] rounded-lg leading-relaxed"
                >
                  {error}
                </div>
              )}

              {/* Primary Sign-In Button */}
              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 px-4 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] disabled:opacity-55 rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#18181B]"
              >
                <span>{submitting ? 'Signing in...' : 'Sign In to Dashboard'}</span>
                {!submitting && <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
              </button>
            </form>

            {/* Divider & Navigation to Separate Create Lounge Account Page */}
            <div className="mt-6 pt-5 border-t border-[#EAE8E3]">
              <p className="text-xs text-[#64748B] text-center mb-2.5">
                Setting up a new Snooker club or PS5 lounge?
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={onGoToCreateAccount}
                className="w-full h-10 px-4 text-xs font-semibold text-[#18181B] bg-[#F9F8F6] hover:bg-[#F3F1EC] disabled:opacity-55 border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#18181B]"
              >
                <UserPlus className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                <span>Create Lounge Account</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3">
          <PWAInstallButton variant="login" />
        </div>

        <p className="mt-3 text-center text-[11px] text-[#64748B]">
          Each lounge account has a private, real-time synced floor &amp; daily ledger.
        </p>
      </div>
    </div>
  );
}
