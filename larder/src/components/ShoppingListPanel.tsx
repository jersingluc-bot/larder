import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Maximize2,
  Plus,
  RotateCcw,
  ShoppingBasket,
  Trash2,
  X,
} from 'lucide-react';
import { AisleCategory, Recipe, ShoppingListEntry, TickedRecipesMap } from '../types/recipe';
import { AISLE_ORDER, formatQuantity } from '../utils/ingredients';

interface ShoppingListPanelProps {
  entries: ShoppingListEntry[];
  recipes: Recipe[];
  tickedRecipes: TickedRecipesMap;
  isPinnedToLockscreen: boolean;
  lockscreenError: string;
  onTogglePinToLockscreen: () => void;
  onOpenAisleMode: () => void;
  onToggleItemCheck: (entry: ShoppingListEntry) => void;
  onAddManualItem: (rawText: string) => void;
  onRemoveManualItem: (manualId: string) => void;
  onUntickRecipe: (recipeId: string) => void;
  onClearChecked: () => void;
  onResetAllTicked: () => void;
  onOpenScanner: () => void;
}

export const ShoppingListPanel: React.FC<ShoppingListPanelProps> = ({
  entries,
  recipes,
  tickedRecipes,
  isPinnedToLockscreen,
  lockscreenError,
  onTogglePinToLockscreen,
  onOpenAisleMode,
  onToggleItemCheck,
  onAddManualItem,
  onRemoveManualItem,
  onUntickRecipe,
  onClearChecked,
  onResetAllTicked,
  onOpenScanner,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [groupByAisle, setGroupByAisle] = useState(true);
  const [showChecked, setShowChecked] = useState(true);
  const [copied, setCopied] = useState(false);

  const tickedList = useMemo(
    () =>
      recipes
        .filter((r) => (tickedRecipes[r.id] ?? 0) > 0)
        .map((r) => ({ recipe: r, multiplier: tickedRecipes[r.id] })),
    [recipes, tickedRecipes]
  );

  const activeEntries = useMemo(() => entries.filter((e) => !e.checked), [entries]);
  const checkedEntries = useMemo(() => entries.filter((e) => e.checked), [entries]);

  const groupedActive = useMemo(() => {
    const groups = new Map<AisleCategory, ShoppingListEntry[]>();
    for (const aisle of AISLE_ORDER) {
      groups.set(aisle, []);
    }
    for (const entry of activeEntries) {
      const list = groups.get(entry.aisle) || [];
      list.push(entry);
      groups.set(entry.aisle, list);
    }
    return Array.from(groups.entries()).filter(([, items]) => items.length > 0);
  }, [activeEntries]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    onAddManualItem(manualInput.trim());
    setManualInput('');
  };

  const handleCopy = async () => {
    const lines: string[] = [];
    if (groupByAisle) {
      for (const [aisle, items] of groupedActive) {
        lines.push(`${aisle}:`);
        for (const item of items) {
          const qty = [formatQuantity(item.quantity), item.unit].filter(Boolean).join(' ');
          lines.push(`- ${qty ? `${qty} ` : ''}${item.name}`);
        }
        lines.push('');
      }
    } else {
      for (const item of activeEntries) {
        const qty = [formatQuantity(item.quantity), item.unit].filter(Boolean).join(' ');
        lines.push(`- ${qty ? `${qty} ` : ''}${item.name}`);
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n').trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const renderEntryRow = (entry: ShoppingListEntry) => {
    const qtyStr = formatQuantity(entry.quantity);
    const amountLabel = [qtyStr, entry.unit].filter(Boolean).join(' ');
    const sourceText = entry.isManual
      ? 'Added manually'
      : entry.sources.map((s) => s.recipeTitle).join(' · ');

    return (
      <div
        key={entry.key}
        className={`flex items-center gap-1 pr-2 transition-colors ${
          entry.checked ? 'bg-[#FAFBFA]' : 'bg-white hover:bg-[#F8FAF8]'
        }`}
      >
        <button
          type="button"
          onClick={() => onToggleItemCheck(entry)}
          className="flex-1 min-h-[52px] px-3.5 py-2.5 flex items-center gap-3 text-left cursor-pointer"
          aria-pressed={entry.checked}
        >
          <span
            className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-colors shrink-0 ${
              entry.checked
                ? 'bg-[#1B5E3F] border-[#1B5E3F] text-white'
                : 'bg-white border-[#B9C4B8] text-transparent'
            }`}
          >
            <Check className="w-4 h-4 stroke-[2.75]" />
          </span>

          <div className="min-w-0 flex-1">
            <p
              className={`text-sm font-medium leading-snug ${
                entry.checked ? 'line-through text-[#7E887F]' : 'text-[#141915]'
              }`}
            >
              {entry.name}
            </p>
            <p className="text-xs text-[#707971] truncate">{sourceText}</p>
          </div>

          {amountLabel && (
            <span
              className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                entry.checked ? 'text-[#8C968D] line-through' : 'text-[#1B5E3F]'
              }`}
            >
              {amountLabel}
            </span>
          )}
        </button>

        {entry.isManual && entry.manualId && (
          <button
            type="button"
            onClick={() => onRemoveManualItem(entry.manualId!)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#8A948B] hover:text-[#8C2F2B] hover:bg-[#FDF2F2] cursor-pointer"
            aria-label={`Delete ${entry.name}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="Shopping List"
      className="flex flex-col bg-white rounded-2xl border border-[#E2E6E1] overflow-hidden shadow-xs"
    >
      <div className="p-4 sm:p-5 border-b border-[#EFF2EE] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#141915]">Shopping List</h2>
            <p className="mt-0.5 text-xs text-[#5E675F] tabular-nums">
              {activeEntries.length} {activeEntries.length === 1 ? 'item' : 'items'} left
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              {tickedList.length} {tickedList.length === 1 ? 'recipe' : 'recipes'} ticked
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeEntries.length > 0 && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2DB] text-xs font-semibold text-[#141915] hover:bg-[#F3F6F3] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}
            {tickedList.length > 0 && (
              <button
                type="button"
                onClick={onResetAllTicked}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2DB] text-xs font-semibold text-[#5E675F] hover:text-[#141915] hover:bg-[#F3F6F3] transition-colors whitespace-nowrap cursor-pointer"
                title="Untick all recipes"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenScanner}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#EBF3EE] hover:bg-[#DCECE2] border border-[#CFE3D6] text-xs font-semibold text-[#1B5E3F] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Scan Cupboard</span>
          </button>

          <button
            type="button"
            onClick={onTogglePinToLockscreen}
            className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              isPinnedToLockscreen
                ? 'bg-[#1B5E3F] border-[#1B5E3F] text-white hover:bg-[#164D33]'
                : 'bg-[#F8FAF8] border-[#DCE2DB] text-[#141915] hover:bg-[#EFF3EF]'
            }`}
          >
            <BellRing className="w-4 h-4 shrink-0" />
            <span>{isPinnedToLockscreen ? 'Pinned to Lock Screen' : 'Pin to Lock Screen'}</span>
          </button>
        </div>

        {activeEntries.length > 0 && (
          <button
            type="button"
            onClick={onOpenAisleMode}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#141915] hover:bg-[#232B24] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            <span>Open Lockscreen Aisle View (Keep Screen Awake)</span>
          </button>
        )}

        {lockscreenError && (
          <p className="text-xs text-[#8C2F2B] bg-[#FDF2F2] border border-[#F2C6C4] rounded-xl p-2.5 leading-relaxed">
            {lockscreenError}
          </p>
        )}

        <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Quick add item (e.g. 2 avocados, coffee)"
            aria-label="Add extra grocery item"
            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D7DDD6] bg-[#FCFDFC] text-sm text-[#141915] placeholder:text-[#8A948B] focus:outline-none focus:border-[#1B5E3F]"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[#1B5E3F] text-white text-sm font-semibold hover:bg-[#164D33] transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </form>

        {tickedList.length > 0 && (
          <div className="pt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {tickedList.map(({ recipe, multiplier }) => (
              <button
                key={recipe.id}
                type="button"
                onClick={() => onUntickRecipe(recipe.id)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-lg bg-[#EBF3EE] hover:bg-[#DCECE2] text-xs font-medium text-[#1B5E3F] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                title={`Untick ${recipe.title}`}
              >
                <span className="truncate max-w-[160px]">
                  {recipe.title}
                  {multiplier !== 1 ? ` (${multiplier}×)` : ''}
                </span>
                <X className="w-3.5 h-3.5 shrink-0" />
              </button>
            ))}
          </div>
        )}

        {entries.length > 0 && (
          <div className="flex items-center justify-between pt-1">
            <div className="inline-flex p-0.5 bg-[#EFF2EE] rounded-lg">
              <button
                type="button"
                onClick={() => setGroupByAisle(true)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  groupByAisle
                    ? 'bg-white text-[#141915] shadow-xs'
                    : 'text-[#5E675F] hover:text-[#141915]'
                }`}
              >
                By Aisle
              </button>
              <button
                type="button"
                onClick={() => setGroupByAisle(false)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  !groupByAisle
                    ? 'bg-white text-[#141915] shadow-xs'
                    : 'text-[#5E675F] hover:text-[#141915]'
                }`}
              >
                All Items
              </button>
            </div>

            {checkedEntries.length > 0 && (
              <button
                type="button"
                onClick={onClearChecked}
                className="min-h-[36px] px-2.5 text-xs font-semibold text-[#1B5E3F] hover:underline cursor-pointer"
              >
                Clear checked ({checkedEntries.length})
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1">
        {entries.length === 0 ? (
          <div className="py-12 px-6 text-center flex flex-col items-center">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF4F0] text-[#1B5E3F] flex items-center justify-center mb-3">
              <ShoppingBasket className="w-6 h-6" />
            </div>
            <p className="font-display text-base font-semibold text-[#141915]">
              Your shopping list is empty
            </p>
            <p className="mt-1 text-xs text-[#5E675F] max-w-xs leading-relaxed">
              Tick any recipe you plan to cook and all of its ingredients will automatically appear here, sorted by grocery aisle.
            </p>
          </div>
        ) : (
          <div>
            {activeEntries.length === 0 && (
              <div className="py-8 px-6 text-center border-b border-[#EFF2EE]">
                <p className="text-sm font-semibold text-[#1B5E3F]">Everything in your basket</p>
                <p className="mt-1 text-xs text-[#5E675F]">
                  Tap Reset above when you are ready to plan your next cook.
                </p>
              </div>
            )}

            {groupByAisle ? (
              <div className="divide-y divide-[#EFF2EE]">
                {groupedActive.map(([aisle, items]) => (
                  <div key={aisle}>
                    <div className="px-4 py-2 bg-[#F7F9F7] border-b border-[#EFF2EE] flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#434B44]">{aisle}</span>
                      <span className="font-mono text-[11px] text-[#707971] tabular-nums">
                        {items.length}
                      </span>
                    </div>
                    <div className="divide-y divide-[#F2F5F2]">{items.map(renderEntryRow)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-[#F2F5F2]">
                {activeEntries.map(renderEntryRow)}
              </div>
            )}

            {checkedEntries.length > 0 && (
              <div className="border-t border-[#E6EAE5]">
                <button
                  type="button"
                  onClick={() => setShowChecked((v) => !v)}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-[#F5F7F5] flex items-center justify-between text-xs font-semibold text-[#5E675F] hover:text-[#141915] cursor-pointer"
                >
                  <span>Checked Off ({checkedEntries.length})</span>
                  {showChecked ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {showChecked && (
                  <div className="divide-y divide-[#EFF2EE]">{checkedEntries.map(renderEntryRow)}</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
