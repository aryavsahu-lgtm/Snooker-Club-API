import React from 'react';
import { signOut } from 'firebase/auth';
import { AlertTriangle, LogOut, RotateCw } from 'lucide-react';
import { auth, type FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'Something went wrong while syncing your floor data.';
    let isQuotaError = false;

    try {
      const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
      if (parsed && typeof parsed.error === 'string') {
        const lower = parsed.error.toLowerCase();
        if (lower.includes('quota exceeded')) {
          isQuotaError = true;
          message =
            'Daily database quota reached. Your free quota resets automatically tomorrow, or you can upgrade your Firebase plan.';
        } else if (lower.includes('permission') || lower.includes('insufficient')) {
          message =
            'Access check failed for your workspace. Reload below, or sign out and sign back in with your verified account.';
        } else {
          message = parsed.error;
        }
      }
    } catch {
      if (message.toLowerCase().includes('quota exceeded')) {
        isQuotaError = true;
      }
    }

    return { hasError: true, message, isQuotaError };
  }

  componentDidCatch(error: Error) {
    console.error('POS ErrorBoundary caught error:', error);
  }

  private handleSignOutAndReload = async () => {
    try {
      await signOut(auth);
    } catch {
      // Proceed to reload even if signOut fails offline
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F9F8F6] text-[#18181B] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
            <div className="h-[3px] w-full bg-[#DC2626]" />
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-base font-bold text-[#18181B]">
                    {this.state.isQuotaError ? 'Daily Cloud Limit Reached' : 'Sync Interrupted'}
                  </h1>
                  <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                    {this.state.message}
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="w-full h-10 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2"
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reload Workspace</span>
                </button>
                <button
                  type="button"
                  onClick={this.handleSignOutAndReload}
                  className="w-full h-10 px-4 text-xs font-medium text-[#3F3F46] bg-[#F9F8F6] hover:bg-[#F3F1EC] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out &amp; Retry</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
