import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'topbar' | 'card' | 'login';
}

export function PWAInstallButton({ variant = 'topbar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="p-3 bg-[#DCFCE7]/60 border border-[#BBF7D0] rounded-lg text-xs text-[#166534] font-medium flex items-center gap-2">
          <Smartphone className="w-4 h-4 shrink-0 text-[#15803D]" aria-hidden="true" />
          <span>Installed as standalone app on this device.</span>
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  // In TopBar, only show when directly installable on Chromium/Android/Desktop or on iOS Safari
  if (variant === 'topbar' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'topbar' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label="Install App"
          title="Install Cue & Console POS App"
          className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3.5 text-xs sm:text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg active:scale-[0.97] transition-all whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(16,24,40,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#18181B]"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Install App</span>
        </button>
      ) : variant === 'login' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full h-10 px-4 text-xs font-semibold text-[#18181B] bg-[#FFFFFF] hover:bg-[#F3F1EC] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)] whitespace-nowrap"
        >
          <Smartphone className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
          <span>{isInstallable ? 'Install App on This Phone' : 'Add App to Phone Home Screen'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full h-10 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isInstallable ? 'Install App Now' : 'How to Install App on Phone / PC'}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/35 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-[3px] w-full flex" aria-hidden="true">
              <div className="w-1/2 bg-[#15803D]" />
              <div className="w-1/2 bg-[#1D4ED8]" />
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="text-base font-bold text-[#18181B]"
                  >
                    Install Cue &amp; Console POS
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Run full-screen from your home screen with real-time multi-device sync.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="h-8 w-8 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] hover:bg-[#F9F8F6] rounded-lg active:scale-[0.97] transition-all shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-4 space-y-2.5 text-xs text-[#3F3F46] list-decimal pl-4">
                  <li>
                    Open your deployed app URL directly in <strong>Safari</strong>.
                  </li>
                  <li>
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-[#18181B]">
                      <Share className="w-3.5 h-3.5" aria-hidden="true" /> Share
                    </span>{' '}
                    button in Safari&apos;s toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                    <strong>Add</strong>.
                  </li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-2.5 text-xs text-[#3F3F46] list-decimal pl-4">
                  <li>
                    Open your deployed app URL directly in <strong>Chrome</strong> or{' '}
                    <strong>Edge</strong> (outside an embedded preview frame).
                  </li>
                  <li>
                    Tap the browser menu (<strong>⋮</strong>) or the install icon in the address
                    bar.
                  </li>
                  <li>
                    Select <strong>Install app</strong> / <strong>Add to Home screen</strong>.
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full h-10 text-xs font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg active:scale-[0.97] transition-all"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
