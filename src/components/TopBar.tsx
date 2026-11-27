import { LogOut, Settings } from 'lucide-react';
import { ActiveNavView } from '../types/pos';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  clubName: string;
  activeView: ActiveNavView;
  onChangeView: (view: ActiveNavView) => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export function TopBar({
  clubName,
  activeView,
  onChangeView,
  onOpenSettings,
  onLogout,
}: TopBarProps) {
  return (
    <header className="no-print sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#EAE8E3]">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('floor')}
          className="text-base sm:text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap truncate max-w-[120px] sm:max-w-none shrink h-10 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] rounded-lg"
        >
          {clubName}
        </button>

        {/* Zone 2: Clean typographic navigation links */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-3.5 sm:gap-8 h-full shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangeView('floor')}
            className={`relative h-full inline-flex items-center text-[13px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] ${
              activeView === 'floor'
                ? 'text-[#18181B]'
                : 'text-[#64748B] hover:text-[#18181B]'
            }`}
          >
            Floor
            {activeView === 'floor' && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#18181B]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeView('ledger')}
            className={`relative h-full inline-flex items-center text-[13px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] ${
              activeView === 'ledger'
                ? 'text-[#18181B]'
                : 'text-[#64748B] hover:text-[#18181B]'
            }`}
          >
            <span className="hidden sm:inline">Daily&nbsp;</span>Ledger
            {activeView === 'ledger' && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#18181B]"
              />
            )}
          </button>
        </nav>

        {/* Zone 3: Install App, Settings & Sign Out */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton variant="topbar" />
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-2.5 sm:px-4 text-xs sm:text-sm font-medium text-[#18181B] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg hover:bg-[#F9F8F6] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]"
          >
            <Settings className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3.5 text-xs sm:text-sm font-medium text-[#64748B] hover:text-[#18181B] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg hover:bg-[#F9F8F6] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
