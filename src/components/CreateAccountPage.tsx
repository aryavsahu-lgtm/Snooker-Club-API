import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  UserPlus,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

interface CreateAccountPageProps {
  defaultClubName: string;
  onClubNameChosen: (clubName: string) => void;
  onBackToLogin: () => void;
}

function mapSignupError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Go back to Sign In instead.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-up was cancelled before finishing. Please try again.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-up popup. Allow popups for this site and retry.';
    case 'auth/operation-not-allowed':
      return 'Email & password sign-up is not enabled yet in your project settings. Use Google Sign-Up above, or enable Email/Password in Authentication settings.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    default:
      return 'Could not create your account right now. Please try again.';
  }
}

export function CreateAccountPage({
  defaultClubName,
  onClubNameChosen,
  onBackToLogin,
}: CreateAccountPageProps) {
  const [clubName, setClubName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordLongEnough = password.length >= 6;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleGoogleSignUp = async () => {
    setError(null);
    const trimmedClub = clubName.trim();
    if (trimmedClub) {
      onClubNameChosen(trimmedClub);
    }
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapSignupError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedClub = clubName.trim();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedClub.length < 2) {
      setError('Enter your Snooker club or gaming lounge name (at least 2 characters).');
      return;
    }
    if (trimmedName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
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

    onClubNameChosen(trimmedClub);
    setSubmitting(true);
    try {
      const credential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      await updateProfile(credential.user, { displayName: trimmedName });
      try {
        await sendEmailVerification(credential.user);
      } catch {
        // Verification prompt screen allows resending if initial email dispatch fails
      }
    } catch (err) {
      setError(mapSignupError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || googleLoading;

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
            <div className="mb-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide uppercase text-[#64748B] truncate">
                  {defaultClubName}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DBEAFE] text-[#1D4ED8] text-[11px] font-semibold shrink-0">
                  <UserPlus className="w-3 h-3" aria-hidden="true" />
                  <span>New Lounge</span>
                </span>
              </div>
              <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#18181B]">
                Create Lounge Account
              </h1>
              <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                Get your own private POS workspace pre-loaded with Snooker tables, PS5 stations,
                and canteen menu items.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Club / Lounge Name */}
              <div>
                <label
                  htmlFor="register-clubname"
                  className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
                >
                  Club / Lounge Name
                </label>
                <div className="relative">
                  <Building2
                    className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="register-clubname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
                    placeholder="e.g. Royal Cue & PS5 Lounge"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                  />
                </div>
              </div>

              {/* Instant Google Sign-Up (uses the Lounge Name above if entered) */}
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignUp}
                className="w-full h-10 px-4 text-xs font-semibold text-[#18181B] bg-[#FFFFFF] hover:bg-[#F9F8F6] disabled:opacity-55 border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#18181B]"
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
                <span>{googleLoading ? 'Setting up with Google...' : 'Continue with Google'}</span>
              </button>

              <div className="flex items-center gap-3 py-0.5">
                <div className="h-px flex-1 bg-[#EAE8E3]" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
                  or create with email
                </span>
                <div className="h-px flex-1 bg-[#EAE8E3]" />
              </div>

              {/* Owner Full Name */}
              <div>
                <label
                  htmlFor="register-fullname"
                  className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
                >
                  Your Name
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
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                  />
                </div>
              </div>

              {/* Email */}
              <div>
                <label
                  htmlFor="register-email"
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
                    id="register-email"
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
                  className="px-3 py-2.5 text-xs font-medium text-[#991B1B] bg-[#FEE2E2]/70 border border-[#FECACA] rounded-lg leading-relaxed"
                >
                  {error}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 px-4 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] disabled:opacity-55 rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#18181B]"
              >
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? 'Creating lounge...' : 'Create Lounge Account'}</span>
              </button>
            </form>

            {/* Footer Switch to Sign In */}
            <div className="mt-6 pt-5 border-t border-[#EAE8E3] flex items-center justify-between gap-3">
              <span className="text-xs text-[#64748B]">Already have a lounge account?</span>
              <button
                type="button"
                disabled={busy}
                onClick={onBackToLogin}
                className="h-9 px-3.5 text-xs font-semibold text-[#18181B] bg-[#F9F8F6] hover:bg-[#F3F1EC] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all whitespace-nowrap"
              >
                Sign In
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
