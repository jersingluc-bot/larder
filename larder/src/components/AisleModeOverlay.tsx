import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, Check, LockOpen, Sun, X } from 'lucide-react';
import { AisleCategory, ShoppingListEntry } from '../types/recipe';
import { AISLE_ORDER, formatQuantity } from '../utils/ingredients';

interface AisleModeOverlayProps {
  isOpen: boolean;
  entries: ShoppingListEntry[];
  keepAwake: boolean;
  isPinnedToLockscreen: boolean;
  onToggleKeepAwake: () => void;
  onTogglePinToLockscreen: () => void;
  onToggleItemCheck: (entry: ShoppingListEntry) => void;
  onClose: () => void;
}

export const AisleModeOverlay: React.FC<AisleModeOverlayProps> = ({
  isOpen,
  entries,
  keepAwake,
  isPinnedToLockscreen,
  onToggleKeepAwake,
  onTogglePinToLockscreen,
  onToggleItemCheck,
  onClose,
}) => {
  const [nowText, setNowText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const updateClock = () => {
      const d = new Date();
      setNowText(
        d.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    };
    updateClock();
    const id = setInterval(updateClock, 15000);
    return () => clearInterval(id);
  }, [isOpen]);

  const activeEntries = useMemo(() => entries.filter((e) => !e.checked), [entries]);
  const checkedCount = entries.length - activeEntries.length;

  const groupedActive = useMemo(() => {
    const groups = new Map<AisleCategory, ShoppingListEntry[]>();
    for (const aisle of AISLE_ORDER) {
      groups.set(aisle, []);
    }
    for (const entry of activeEntries) {
      const arr = groups.get(entry.aisle) || [];
      arr.push(entry);
      groups.set(entry.aisle, arr);
    }
    return Array.from(groups.entries()).filter(([, items]) => items.length > 0);
  }, [activeEntries]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1410] text-[#F7F8F6] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="In-Store Lockscreen Shopping View"
    >
      {/* Top Lockscreen-Style Bar */}
      <div className="px-5 pt-5 pb-4 border-b border-white/10 flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-white">
            {nowText}
          </p>
          <p className="mt-0.5 text-xs text-[#A9B5AA] tabular-nums">
            {activeEntries.length} {activeEntries.length === 1 ? 'item' : 'items'} remaining
            {checkedCount > 0 ? ` · ${checkedCount} in basket` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-white cursor-pointer"
          aria-label="Exit Aisle Mode"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Controls Bar */}
      <div className="px-5 py-3 bg-[#161D17] border-b border-white/10 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleKeepAwake}
          className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            keepAwake
              ? 'bg-[#1B5E3F] text-white'
              : 'bg-white/10 text-[#D8E0D8] hover:bg-white/15'
          }`}
        >
          <Sun className="w-4 h-4 shrink-0" />
          <span>{keepAwake ? 'Screen Staying Awake' : 'Keep Screen Awake'}</span>
        </button>

        <button
          type="button"
          onClick={onTogglePinToLockscreen}
          className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            isPinnedToLockscreen
              ? 'bg-[#1B5E3F] text-white'
              : 'bg-white/10 text-[#D8E0D8] hover:bg-white/15'
          }`}
        >
          <BellRing className="w-4 h-4 shrink-0" />
          <span>{isPinnedToLockscreen ? 'Pinned to Lock Screen' : 'Pin Notification'}</span>
        </button>
      </div>

      {/* High-Contrast Grocery Checklist */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {activeEntries.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <LockOpen className="w-9 h-9 mx-auto text-[#A7D7B8]" />
            <p className="font-display text-xl font-bold text-white">All items collected</p>
            <p className="text-sm text-[#A9B5AA]">
              Everything on your shopping list is checked off.
            </p>
          </div>
        ) : (
          groupedActive.map(([aisle, items]) => (
            <div key={aisle} className="space-y-2">
              <div className="px-1 flex items-center justify-between text-xs font-semibold text-[#A7D7B8]">
                <span>{aisle}</span>
                <span className="font-mono tabular-nums">{items.length}</span>
              </div>

              <div className="space-y-2">
                {items.map((entry) => {
                  const qty = [formatQuantity(entry.quantity), entry.unit]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => onToggleItemCheck(entry)}
                      className="w-full min-h-[58px] px-4 py-3 rounded-2xl bg-[#19211B] hover:bg-[#212B23] active:scale-[0.99] border border-white/10 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg border-2 border-[#7E9683] flex items-center justify-center shrink-0 text-transparent">
                          <Check className="w-4 h-4" />
                        </span>
                        <span className="text-base font-medium text-white truncate">
                          {entry.name}
                        </span>
                      </div>
                      {qty && (
                        <span className="font-mono text-sm font-semibold text-[#A7D7B8] tabular-nums shrink-0">
                          {qty}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
