import { useEffect, useState } from 'react';
import { Database, Plus, RefreshCw, RotateCcw, Smartphone, Trash2, X } from 'lucide-react';
import { AtlasSyncStatus } from '../hooks/usePosStore';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ActiveSession,
  CanteenItem,
  ClubSettings,
  Ps5Mode,
  RoundingIncrement,
  Station,
  StationType,
} from '../types/pos';
import { formatINR, getPs5TierRates, PS5_TIERS } from '../utils/billing';

interface SettingsDrawerProps {
  isOpen: boolean;
  stations: Station[];
  activeSessions: Record<string, ActiveSession>;
  canteenMenu: CanteenItem[];
  settings: ClubSettings;
  dbStatus: AtlasSyncStatus;
  onSyncFromAtlas: () => void;
  onClose: () => void;
  onAddStation: (station: Omit<Station, 'id'>) => void;
  onUpdateStation: (stationId: string, patch: Partial<Omit<Station, 'id'>>) => void;
  onRemoveStation: (stationId: string) => boolean;
  onAddCanteenItem: (item: Omit<CanteenItem, 'id'>) => void;
  onUpdateCanteenItem: (itemId: string, patch: Partial<Omit<CanteenItem, 'id'>>) => void;
  onRemoveCanteenItem: (itemId: string) => void;
  onUpdateSettings: (patch: Partial<ClubSettings>) => void;
  onClearTransactions: () => void;
  onResetAllData: () => void;
}

type DrawerTab = 'stations' | 'canteen' | 'club';

export function SettingsDrawer({
  isOpen,
  stations,
  activeSessions,
  canteenMenu,
  settings,
  dbStatus,
  onSyncFromAtlas,
  onClose,
  onAddStation,
  onUpdateStation,
  onRemoveStation,
  onAddCanteenItem,
  onUpdateCanteenItem,
  onRemoveCanteenItem,
  onUpdateSettings,
  onClearTransactions,
  onResetAllData,
}: SettingsDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('stations');

  // New Station Form State
  const [newStationType, setNewStationType] = useState<StationType>('snooker');
  const [newStationName, setNewStationName] = useState('');
  const [newStationSubtitle, setNewStationSubtitle] = useState('');
  const [newSnookerRate, setNewSnookerRate] = useState('4');
  const [newPs5Rates, setNewPs5Rates] = useState<Record<Ps5Mode, string>>({
    '1p': '100',
    '2p': '160',
    '3p': '220',
    '4p': '280',
  });

  // New Canteen Item Form State
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<'drinks' | 'snacks'>('snacks');

  // Inline confirm states (no browser window.confirm)
  const [confirmAction, setConfirmAction] = useState<'clear_ledger' | 'reset_defaults' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCreateStation = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newStationName.trim();
    if (!trimmedName) return;

    if (newStationType === 'ps5') {
      const parsed1p = Math.max(10, Number(newPs5Rates['1p']) || 0);
      const parsed2p = Math.max(10, Number(newPs5Rates['2p']) || parsed1p);
      const parsed3p = Math.max(10, Number(newPs5Rates['3p']) || parsed2p);
      const parsed4p = Math.max(10, Number(newPs5Rates['4p']) || parsed3p);
      if (parsed1p <= 0) return;

      onAddStation({
        name: trimmedName,
        subtitle: newStationSubtitle.trim() || undefined,
        type: 'ps5',
        billingUnit: 'hour',
        rate: parsed1p,
        ps5Rates: {
          '1p': parsed1p,
          '2p': parsed2p,
          '3p': parsed3p,
          '4p': parsed4p,
        },
      });
    } else {
      const parsedRate = Math.max(0.5, Number(newSnookerRate) || 0);
      if (parsedRate <= 0) return;

      onAddStation({
        name: trimmedName,
        subtitle: newStationSubtitle.trim() || undefined,
        type: 'snooker',
        billingUnit: 'minute',
        rate: parsedRate,
      });
    }

    setNewStationName('');
    setNewStationSubtitle('');
  };

  const handleCreateCanteenItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newItemName.trim();
    const price = Math.max(1, Math.round(Number(newItemPrice) || 0));
    if (!trimmedName || price <= 0) return;

    onAddCanteenItem({
      name: trimmedName,
      price,
      category: newItemCategory,
    });

    setNewItemName('');
    setNewItemPrice('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      className="no-print fixed inset-0 z-50 flex justify-end bg-[#18181B]/20 backdrop-blur-[2px]"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <aside className="drawer-slide-in relative z-10 w-full sm:w-[400px] sm:max-w-[400px] bg-[#F9F8F6] sm:border-l border-[#EAE8E3] h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 bg-[#FFFFFF] border-b border-[#EAE8E3] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="settings-drawer-title" className="text-base font-semibold text-[#18181B] truncate">
              Settings
            </h2>
            <p className="text-xs text-[#64748B] truncate">
              Stations, rates &amp; canteen menu save automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="h-9 w-9 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] hover:bg-[#F9F8F6] rounded-lg active:scale-[0.97] transition-all shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Tabs */}
        <div className="px-5 py-3 bg-[#FFFFFF] border-b border-[#EAE8E3] shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg">
            {(
              [
                { key: 'stations', label: `Stations (${stations.length})` },
                { key: 'canteen', label: `Menu (${canteenMenu.length})` },
                { key: 'club', label: 'Club' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setConfirmAction(null);
                }}
                className={`h-9 px-2 text-xs font-medium rounded-md transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap tabular-nums ${
                  activeTab === tab.key
                    ? 'bg-[#18181B] text-[#FFFFFF] shadow-2xs'
                    : 'text-[#64748B] hover:text-[#18181B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'stations' && (
            <>
              {/* Add New Station Form */}
              <form
                onSubmit={handleCreateStation}
                className="p-4 bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-3"
              >
                <p className="text-xs font-semibold text-[#111827]">Add Snooker Table or PS5 Bay</p>

                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setNewStationType('snooker');
                      setNewSnookerRate('4');
                    }}
                    className={`h-9 text-xs font-medium rounded-md transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap ${
                      newStationType === 'snooker'
                        ? 'bg-[#FFFFFF] text-[#15803D] shadow-xs'
                        : 'text-[#64748B] hover:text-[#18181B]'
                    }`}
                  >
                    Snooker Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewStationType('ps5')}
                    className={`h-9 text-xs font-medium rounded-md transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap ${
                      newStationType === 'ps5'
                        ? 'bg-[#FFFFFF] text-[#1D4ED8] shadow-xs'
                        : 'text-[#64748B] hover:text-[#18181B]'
                    }`}
                  >
                    PlayStation 5
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                      Station Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newStationName}
                      onChange={(e) => setNewStationName(e.target.value)}
                      placeholder={newStationType === 'snooker' ? 'e.g., Royal Snooker 3' : 'e.g., PS5 Setup 3'}
                      className="w-full px-3 py-2 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                      Subtitle (Optional)
                    </label>
                    <input
                      type="text"
                      value={newStationSubtitle}
                      onChange={(e) => setNewStationSubtitle(e.target.value)}
                      placeholder={newStationType === 'snooker' ? 'e.g., Royal Table' : 'e.g., PlayStation 5'}
                      className="w-full px-3 py-2 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                </div>

                {newStationType === 'ps5' ? (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      {PS5_TIERS.map((tier) => (
                        <div key={tier.key}>
                          <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                            {tier.label} Rate (₹/hr)
                          </label>
                          <input
                            type="number"
                            min="10"
                            step="1"
                            required
                            value={newPs5Rates[tier.key]}
                            onChange={(e) =>
                              setNewPs5Rates((prev) => ({
                                ...prev,
                                [tier.key]: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="submit"
                      className="w-full h-10 px-3 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg active:scale-[0.97] inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Add PS5 Setup</span>
                    </button>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                        Per-Minute Rate (₹/min)
                      </label>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        required
                        value={newSnookerRate}
                        onChange={(e) => setNewSnookerRate(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="submit"
                        className="w-full h-10 px-3 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg active:scale-[0.97] inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Add Table</span>
                      </button>
                    </div>
                  </div>
                )}
              </form>

              {/* Existing Stations List */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#374151]">Configured Stations</p>
                <div className="divide-y divide-[#EAE8E3] border border-[#EAE8E3] rounded-xl overflow-hidden bg-[#FFFFFF]">
                  {stations.map((station) => {
                    const isActive = Boolean(activeSessions[station.id]);
                    return (
                      <div key={station.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className={`text-[11px] font-semibold shrink-0 ${
                                station.type === 'snooker' ? 'text-[#15803D]' : 'text-[#1D4ED8]'
                              }`}
                            >
                              {station.type === 'snooker' ? 'Snooker' : 'PS5'}
                            </span>
                            <input
                              type="text"
                              value={station.name}
                              onChange={(e) =>
                                onUpdateStation(station.id, { name: e.target.value })
                              }
                              aria-label={`Edit name for ${station.name}`}
                              className="font-medium text-sm text-[#111827] bg-transparent border border-transparent hover:border-[#EAE8E3] focus:border-[#1D4ED8] focus:bg-[#F8F9FA] rounded px-1.5 py-0.5 focus:outline-none min-w-0 flex-1"
                            />
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isActive && (
                              <span className="text-[11px] font-medium text-[#D97706]">In use</span>
                            )}
                            <button
                              type="button"
                              disabled={isActive}
                              onClick={() => onRemoveStation(station.id)}
                              title={
                                isActive
                                  ? 'Stop and settle active session before removing station'
                                  : `Remove ${station.name}`
                              }
                              aria-label={`Remove ${station.name}`}
                              className="h-8 w-8 inline-flex items-center justify-center text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-35 disabled:cursor-not-allowed rounded-lg active:scale-[0.97] transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {station.type === 'ps5' ? (
                          <div className="space-y-2">
                            <div>
                              <label className="block text-[10px] text-[#6B7280] mb-0.5">
                                Subtitle
                              </label>
                              <input
                                type="text"
                                value={station.subtitle ?? ''}
                                onChange={(e) =>
                                  onUpdateStation(station.id, { subtitle: e.target.value })
                                }
                                placeholder="Optional note"
                                className="w-full px-2 py-1 text-xs bg-[#F8F9FA] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#1D4ED8]"
                              />
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {PS5_TIERS.map((tier) => {
                                const currentRates = getPs5TierRates(station);
                                return (
                                  <div key={tier.key}>
                                    <label className="block text-[10px] font-medium text-[#6B7280] mb-0.5">
                                      {tier.label} ₹/hr
                                    </label>
                                    <input
                                      type="number"
                                      min="10"
                                      step="1"
                                      value={currentRates[tier.key]}
                                      onChange={(e) => {
                                        const nextVal = Math.max(10, Number(e.target.value) || 0);
                                        const nextRates = {
                                          ...currentRates,
                                          [tier.key]: nextVal,
                                        };
                                        onUpdateStation(station.id, {
                                          rate: nextRates['1p'],
                                          ps5Rates: nextRates,
                                        });
                                      }}
                                      aria-label={`${station.name} ${tier.label} hourly rate`}
                                      className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#1D4ED8]"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] text-[#6B7280] mb-0.5">
                                Subtitle
                              </label>
                              <input
                                type="text"
                                value={station.subtitle ?? ''}
                                onChange={(e) =>
                                  onUpdateStation(station.id, { subtitle: e.target.value })
                                }
                                placeholder="Optional note"
                                className="w-full px-2 py-1 text-xs bg-[#F8F9FA] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#1D4ED8]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-[#6B7280] mb-0.5">
                                Rate ₹/min
                              </label>
                              <input
                                type="number"
                                min="0.5"
                                step="0.5"
                                value={station.rate}
                                onChange={(e) => {
                                  onUpdateStation(station.id, {
                                    rate: Math.max(0.5, Number(e.target.value) || 0),
                                  });
                                }}
                                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#1D4ED8]"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeTab === 'canteen' && (
            <>
              {/* Add New Canteen Item */}
              <form
                onSubmit={handleCreateCanteenItem}
                className="p-4 bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-3"
              >
                <p className="text-xs font-semibold text-[#111827]">Add Canteen Snack or Drink</p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                      Item Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder="e.g., Sandwich"
                      className="w-full px-3 py-2 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                      Price (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={newItemPrice}
                      onChange={(e) => setNewItemPrice(e.target.value)}
                      placeholder="80"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                      Category
                    </label>
                    <select
                      value={newItemCategory}
                      onChange={(e) => setNewItemCategory(e.target.value as 'drinks' | 'snacks')}
                      className="w-full px-2.5 py-2 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    >
                      <option value="drinks">Drinks</option>
                      <option value="snacks">Snacks</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full h-10 px-3 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg active:scale-[0.97] inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Add Menu Item</span>
                </button>
              </form>

              {/* Canteen Menu List */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#374151]">
                  Quick Canteen Items (Shown on Active Cards)
                </p>
                <div className="divide-y divide-[#EAE8E3] border border-[#EAE8E3] rounded-xl overflow-hidden bg-[#FFFFFF]">
                  {canteenMenu.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                    >
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          onUpdateCanteenItem(item.id, { name: e.target.value })
                        }
                        aria-label={`Edit name for ${item.name}`}
                        className="flex-1 min-w-0 text-sm font-medium text-[#111827] bg-transparent border border-transparent hover:border-[#EAE8E3] focus:border-[#1D4ED8] focus:bg-[#F8F9FA] rounded px-1.5 py-1 focus:outline-none"
                      />

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="relative w-24">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-[#6B7280]">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="1"
                            value={item.price}
                            onChange={(e) =>
                              onUpdateCanteenItem(item.id, {
                                price: Math.max(1, Math.round(Number(e.target.value) || 0)),
                              })
                            }
                            aria-label={`Price for ${item.name}`}
                            className="w-full pl-6 pr-2 py-1 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#EAE8E3] rounded text-[#111827] focus:outline-none focus:bg-[#FFFFFF] focus:border-[#1D4ED8]"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveCanteenItem(item.id)}
                          aria-label={`Delete ${item.name}`}
                          className="h-8 w-8 inline-flex items-center justify-center text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg active:scale-[0.97] transition-all"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'club' && (
            <div className="space-y-6">
              {/* Club Identity & Receipt Branding */}
              <div className="space-y-3.5">
                <p className="text-xs font-semibold text-[#374151]">Lounge &amp; Receipt Details</p>

                <div>
                  <label className="block text-xs font-medium text-[#6B7280] mb-1">
                    Lounge Name
                  </label>
                  <input
                    type="text"
                    value={settings.clubName}
                    onChange={(e) => onUpdateSettings({ clubName: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6B7280] mb-1">
                    Receipt Subtitle / Address
                  </label>
                  <input
                    type="text"
                    value={settings.clubSubtitle}
                    onChange={(e) => onUpdateSettings({ clubSubtitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6B7280] mb-1">
                    Receipt Footer Message
                  </label>
                  <input
                    type="text"
                    value={settings.receiptFooter}
                    onChange={(e) => onUpdateSettings({ receiptFooter: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>
              </div>

              {/* Billing Rounding */}
              <div className="pt-5 border-t border-[#EAE8E3]">
                <p className="text-xs font-semibold text-[#374151] mb-1">
                  Time Charge Rounding
                </p>
                <p className="text-xs text-[#6B7280] mb-3">
                  Choose how pro-rata table &amp; console charges are rounded in INR.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {([1, 5, 10] as RoundingIncrement[]).map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      onClick={() => onUpdateSettings({ roundingIncrement: inc })}
                      className={`h-9 px-2.5 text-xs font-medium rounded-lg border transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap tabular-nums ${
                        settings.roundingIncrement === inc
                          ? 'bg-[#18181B] text-[#FFFFFF] border-[#18181B]'
                          : 'bg-[#FFFFFF] text-[#3F3F46] border-[#EAE8E3] hover:bg-[#F9F8F6]'
                      }`}
                    >
                      {inc === 1 ? 'Exact ₹1' : `Nearest ${formatINR(inc)}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* MongoDB Atlas & Data Controls */}
              <div className="pt-5 border-t border-[#EAE8E3] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#374151] inline-flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                    <span>MongoDB Atlas Sync</span>
                  </p>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                      dbStatus.connected
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : dbStatus.configured
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#F3F1EC] text-[#64748B]'
                    }`}
                  >
                    {dbStatus.connected
                      ? 'Connected'
                      : dbStatus.configured
                        ? 'Retrying'
                        : 'Local Only'}
                  </span>
                </div>

                <div className="p-3 bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl space-y-2.5">
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    {dbStatus.connected
                      ? `Live floor, stations, rates, and receipts sync automatically to database "${dbStatus.dbName}".`
                      : dbStatus.message ??
                        'Add MONGODB_URI in AI Studio Settings -> Secrets to sync this POS with your MongoDB Atlas cluster.'}
                  </p>
                  <button
                    type="button"
                    disabled={dbStatus.syncing}
                    onClick={onSyncFromAtlas}
                    className="w-full h-9 px-3 text-xs font-medium text-[#18181B] bg-[#F9F8F6] border border-[#EAE8E3] hover:bg-[#F3F1EC] disabled:opacity-50 rounded-lg active:scale-[0.97] inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[#64748B] shrink-0 ${dbStatus.syncing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{dbStatus.syncing ? 'Checking Atlas...' : 'Sync from MongoDB Atlas'}</span>
                  </button>
                </div>

                {/* Install Standalone App (Free PWA) */}
                <div className="p-3 bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>Install as Mobile / Desktop App</span>
                    </p>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F3F1EC] text-[#3F3F46]">
                      Free PWA
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Add Cue &amp; Console POS to your Android, iPhone, or counter PC home screen as
                    a full-screen app synced live with MongoDB Atlas.
                  </p>
                  <PWAInstallButton variant="card" />
                </div>

                <div className="space-y-2 pt-1">
                  {confirmAction === 'clear_ledger' ? (
                    <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#DC2626]">
                        Clear all settled bills from ledger?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="h-8 px-3 text-xs font-medium text-[#3F3F46] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClearTransactions();
                            setConfirmAction(null);
                          }}
                          className="h-8 px-3 text-xs font-semibold text-[#FFFFFF] bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                        >
                          Confirm Clear
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('clear_ledger')}
                      className="w-full h-10 px-3 text-xs font-medium text-[#DC2626] bg-[#FFFFFF] border border-[#EAE8E3] hover:bg-[#FEF2F2] hover:border-[#FECACA] rounded-lg active:scale-[0.97] inline-flex items-center justify-start transition-all whitespace-nowrap"
                    >
                      Clear Daily Ledger History
                    </button>
                  )}

                  {confirmAction === 'reset_defaults' ? (
                    <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#DC2626]">
                        Stop all timers, empty ledger, and restore default stations?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="h-8 px-3 text-xs font-medium text-[#3F3F46] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onResetAllData();
                            setConfirmAction(null);
                          }}
                          className="h-8 px-3 text-xs font-semibold text-[#FFFFFF] bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                        >
                          Reset All
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('reset_defaults')}
                      className="w-full h-10 px-3 text-xs font-medium text-[#3F3F46] bg-[#FFFFFF] border border-[#EAE8E3] hover:bg-[#F9F8F6] rounded-lg active:scale-[0.97] inline-flex items-center justify-start gap-2 transition-all whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                      <span>Reset Floor &amp; Ledger to Defaults</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
