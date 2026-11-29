import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Camera, ChefHat, Plus, Search, ShoppingBasket, X } from 'lucide-react';
import { AisleModeOverlay } from './components/AisleModeOverlay';
import { CupboardScannerSheet } from './components/CupboardScannerSheet';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RecipeCard } from './components/RecipeCard';
import { RecipeDetailSheet } from './components/RecipeDetailSheet';
import { RecipeFormSheet } from './components/RecipeFormSheet';
import { RecipeScanSheet, ScannedRecipeData } from './components/RecipeScanSheet';
import { ShoppingListPanel } from './components/ShoppingListPanel';
import { STARTER_RECIPES } from './data/starterRecipes';
import { useLockscreenList } from './hooks/useLockscreenList';
import {
  ManualShoppingItem,
  Recipe,
  RecipeOrigin,
  ShoppingListEntry,
  TickedRecipesMap,
} from './types/recipe';
import { buildShoppingList, parseIngredientLine } from './utils/ingredients';

const STORAGE_KEYS = {
  recipes: 'larder_recipes_v1',
  ticked: 'larder_ticked_v1',
  checked: 'larder_checked_v1',
  manual: 'larder_manual_v1',
} as const;

type FilterTab = 'All' | 'From Books' | 'My Inventions' | 'Ticked';
const FILTER_TABS: FilterTab[] = ['All', 'From Books', 'My Inventions', 'Ticked'];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [recipes, setRecipes] = useState<Recipe[]>(() =>
    loadJson<Recipe[]>(STORAGE_KEYS.recipes, STARTER_RECIPES)
  );
  const [tickedRecipes, setTickedRecipes] = useState<TickedRecipesMap>(() =>
    loadJson<TickedRecipesMap>(STORAGE_KEYS.ticked, {})
  );
  const [checkedKeys, setCheckedKeys] = useState<Record<string, boolean>>(() =>
    loadJson<Record<string, boolean>>(STORAGE_KEYS.checked, {})
  );
  const [manualItems, setManualItems] = useState<ManualShoppingItem[]>(() =>
    loadJson<ManualShoppingItem[]>(STORAGE_KEYS.manual, [])
  );

  const [mobileTab, setMobileTab] = useState<'recipes' | 'list'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'list') return 'list';
    }
    return 'recipes';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterTab>('All');
  const [selectedBook, setSelectedBook] = useState<string>('ALL');
  const [detailRecipeId, setDetailRecipeId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [aisleModeOpen, setAisleModeOpen] = useState(false);
  const [recipeScannerOpen, setRecipeScannerOpen] = useState(false);
  const [scannedRecipeData, setScannedRecipeData] = useState<ScannedRecipeData | null>(null);
  const [formDefaultOrigin, setFormDefaultOrigin] = useState<RecipeOrigin>('book');
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [toast, setToast] = useState<{ message: string; showViewList: boolean } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.recipes, JSON.stringify(recipes));
    } catch {
      // Ignore storage quota errors
    }
  }, [recipes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ticked, JSON.stringify(tickedRecipes));
    } catch {
      // Ignore storage errors
    }
  }, [tickedRecipes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.checked, JSON.stringify(checkedKeys));
    } catch {
      // Ignore storage errors
    }
  }, [checkedKeys]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.manual, JSON.stringify(manualItems));
    } catch {
      // Ignore storage errors
    }
  }, [manualItems]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const shoppingEntries = useMemo(
    () => buildShoppingList(recipes, tickedRecipes, checkedKeys, manualItems),
    [recipes, tickedRecipes, checkedKeys, manualItems]
  );

  const remainingCount = useMemo(
    () => shoppingEntries.filter((e) => !e.checked).length,
    [shoppingEntries]
  );

  const tickedCount = useMemo(
    () => Object.values(tickedRecipes).filter((v) => v > 0).length,
    [tickedRecipes]
  );

  const existingBooks = useMemo(() => {
    const set = new Set<string>();
    for (const r of recipes) {
      if (r.origin === 'book' && r.bookTitle?.trim()) {
        set.add(r.bookTitle.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [recipes]);

  const hasStarterRecipes = useMemo(
    () => recipes.some((r) => r.isStarter || r.id.startsWith('starter-')),
    [recipes]
  );

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipes.filter((recipe) => {
      const origin = recipe.origin ?? 'invention';
      if (activeFilter === 'Ticked' && !(tickedRecipes[recipe.id] > 0)) {
        return false;
      }
      if (activeFilter === 'From Books' && origin !== 'book') {
        return false;
      }
      if (activeFilter === 'My Inventions' && origin !== 'invention') {
        return false;
      }
      if (
        (activeFilter === 'From Books' || activeFilter === 'All') &&
        selectedBook !== 'ALL' &&
        recipe.bookTitle?.trim() !== selectedBook
      ) {
        return false;
      }
      if (!q) return true;
      const inTitle = recipe.title.toLowerCase().includes(q);
      const inBook = recipe.bookTitle?.toLowerCase().includes(q) ?? false;
      const inIngredients = recipe.ingredients.some((i) => i.name.toLowerCase().includes(q));
      return inTitle || inBook || inIngredients;
    });
  }, [recipes, activeFilter, selectedBook, searchQuery, tickedRecipes]);

  const detailRecipe = useMemo(
    () => recipes.find((r) => r.id === detailRecipeId) || null,
    [recipes, detailRecipeId]
  );

  const handleToggleTick = (recipeId: string) => {
    const target = recipes.find((r) => r.id === recipeId);
    setTickedRecipes((prev) => {
      const next = { ...prev };
      if (next[recipeId] && next[recipeId] > 0) {
        delete next[recipeId];
        if (target) {
          setToast({
            message: `Removed ${target.title} from shopping list`,
            showViewList: false,
          });
        }
      } else {
        next[recipeId] = 1;
        if (target) {
          setToast({
            message: `Added ${target.ingredients.length} ingredients from ${target.title}`,
            showViewList: true,
          });
        }
      }
      return next;
    });
  };

  const handleChangeMultiplier = (recipeId: string, delta: number) => {
    setTickedRecipes((prev) => {
      const current = prev[recipeId] ?? 1;
      const nextVal = Math.round((current + delta) * 10) / 10;
      if (nextVal <= 0) {
        const copy = { ...prev };
        delete copy[recipeId];
        return copy;
      }
      return { ...prev, [recipeId]: Math.min(10, nextVal) };
    });
  };

  const handleSaveRecipe = (saved: Recipe, autoTick: boolean) => {
    setRecipes((prev) => {
      const exists = prev.some((r) => r.id === saved.id);
      if (exists) {
        return prev.map((r) => (r.id === saved.id ? saved : r));
      }
      return [saved, ...prev];
    });
    if (autoTick) {
      setTickedRecipes((prev) => ({ ...prev, [saved.id]: 1 }));
      setToast({
        message: `Saved ${saved.title} & added ${saved.ingredients.length} ingredients`,
        showViewList: true,
      });
    } else {
      setToast({
        message: `Saved ${saved.title}`,
        showViewList: false,
      });
    }
    setEditingRecipe(null);
  };

  const handleDeleteRecipe = (recipeId: string) => {
    setRecipes((prev) => prev.filter((r) => r.id !== recipeId));
    setTickedRecipes((prev) => {
      const next = { ...prev };
      delete next[recipeId];
      return next;
    });
  };

  const handleClearStarterRecipes = () => {
    const starterIds = new Set(
      recipes.filter((r) => r.isStarter || r.id.startsWith('starter-')).map((r) => r.id)
    );
    setRecipes((prev) => prev.filter((r) => !starterIds.has(r.id)));
    setTickedRecipes((prev) => {
      const next = { ...prev };
      for (const id of starterIds) {
        delete next[id];
      }
      return next;
    });
    setSelectedBook('ALL');
    setToast({
      message: 'Cleared sample recipes — ready for your own collection',
      showViewList: false,
    });
  };

  const handleToggleItemCheck = (entry: ShoppingListEntry) => {
    if (entry.isManual && entry.manualId) {
      setManualItems((prev) =>
        prev.map((item) =>
          item.id === entry.manualId ? { ...item, checked: !item.checked } : item
        )
      );
    } else {
      setCheckedKeys((prev) => ({
        ...prev,
        [entry.key]: !prev[entry.key],
      }));
    }
  };

  const handleAddManualItem = (rawText: string) => {
    const parsed = parseIngredientLine(rawText);
    if (!parsed.name) return;
    const item: ManualShoppingItem = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: parsed.name,
      quantity: parsed.quantity,
      unit: parsed.unit,
      aisle: parsed.aisle,
      checked: false,
    };
    setManualItems((prev) => [...prev, item]);
  };

  const handleRemoveManualItem = (manualId: string) => {
    setManualItems((prev) => prev.filter((i) => i.id !== manualId));
  };

  const handleClearChecked = () => {
    setManualItems((prev) => prev.filter((i) => !i.checked));
    setCheckedKeys({});
  };

  const handleResetAllTicked = () => {
    setTickedRecipes({});
    setCheckedKeys({});
  };

  const handleMarkItemsInCupboard = (keys: string[]) => {
    if (keys.length === 0) return;
    const keySet = new Set(keys);
    setCheckedKeys((prev) => {
      const next = { ...prev };
      for (const k of keys) {
        if (!k.startsWith('manual::')) {
          next[k] = true;
        }
      }
      return next;
    });
    setManualItems((prev) =>
      prev.map((item) =>
        keySet.has(`manual::${item.id}`) ? { ...item, checked: true } : item
      )
    );
  };

  const handleRestoreItemToList = (key: string) => {
    if (key.startsWith('manual::')) {
      const manualId = key.slice('manual::'.length);
      setManualItems((prev) =>
        prev.map((item) => (item.id === manualId ? { ...item, checked: false } : item))
      );
    } else {
      setCheckedKeys((prev) => ({ ...prev, [key]: false }));
    }
  };

  const activeEntries = useMemo(
    () => shoppingEntries.filter((e) => !e.checked),
    [shoppingEntries]
  );

  const {
    isPinned: isPinnedToLockscreen,
    pinError: lockscreenError,
    keepAwake,
    togglePinToLockscreen,
    toggleKeepAwake,
  } = useLockscreenList(activeEntries);

  const handleOpenAisleMode = () => {
    setAisleModeOpen(true);
    if (!keepAwake) {
      toggleKeepAwake();
    }
  };

  const handleCloseAisleMode = () => {
    setAisleModeOpen(false);
    if (keepAwake) {
      toggleKeepAwake();
    }
  };

  const openNewRecipeModal = (origin: RecipeOrigin = 'book') => {
    setEditingRecipe(null);
    setScannedRecipeData(null);
    setFormDefaultOrigin(origin);
    setFormOpen(true);
  };

  const handleOpenRecipeScannerFromHome = () => {
    setEditingRecipe(null);
    setScannedRecipeData(null);
    setFormDefaultOrigin('book');
    setRecipeScannerOpen(true);
  };

  const handleRecipeExtracted = (data: ScannedRecipeData) => {
    setRecipeScannerOpen(false);
    setScannedRecipeData(data);
    setFormOpen(true);
    setToast({
      message: `Extracted ${data.ingredients.length} ingredients — review & save`,
      showViewList: false,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F6] text-[#141915]">
      {/* Compact Top App Bar (52px) */}
      <header className="sticky top-0 z-30 h-[52px] bg-white/90 backdrop-blur-md border-b border-[#E2E6E1]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setMobileTab('recipes');
            }}
            className="font-display text-xl font-bold tracking-tight text-[#141915] whitespace-nowrap shrink-0"
          >
            Larder
          </a>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => openNewRecipeModal(activeFilter === 'My Inventions' ? 'invention' : 'book')}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#1B5E3F] text-white text-sm font-semibold hover:bg-[#164D33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Recipe</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Recipes Column */}
          <section
            aria-label="Your Recipe Collection"
            className={`lg:col-span-7 xl:col-span-8 space-y-5 ${
              mobileTab === 'recipes' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#141915] leading-tight">
                  Your Cookbook & Inventions
                </h1>
                <p className="mt-1 text-sm text-[#5E675F]">
                  Save dishes from your cookbooks or your own creations, then tick to build your shopping list.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs font-medium text-[#5E675F] tabular-nums">
                  {recipes.length} saved · {tickedCount} ticked
                </span>
                {hasStarterRecipes && (
                  <button
                    type="button"
                    onClick={handleClearStarterRecipes}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#5E675F] hover:text-[#141915] hover:bg-[#EAEFEA] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Clear samples
                  </button>
                )}
              </div>
            </div>

            {/* Quick Add Entry Cards for Books, Inventions & Camera Scan */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleOpenRecipeScannerFromHome}
                className="min-h-[54px] px-3.5 py-3 rounded-2xl bg-[#EBF3EE] border border-[#CFE3D6] hover:bg-[#DCECE2] flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#1B5E3F] text-white flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#141915] truncate">Scan Recipe Page</p>
                  <p className="text-[11px] text-[#3E5847] truncate">Pull ingredients by photo</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openNewRecipeModal('book')}
                className="min-h-[54px] px-3.5 py-3 rounded-2xl bg-white border border-[#DCE2DB] hover:border-[#1B5E3F] hover:bg-[#F8FBF9] flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#EBF3EE] text-[#1B5E3F] flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#141915] truncate">Add from Book</p>
                  <p className="text-[11px] text-[#5E675F] truncate">Save title & page #</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openNewRecipeModal('invention')}
                className="min-h-[54px] px-3.5 py-3 rounded-2xl bg-white border border-[#DCE2DB] hover:border-[#1B5E3F] hover:bg-[#F8FBF9] flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#EBF3EE] text-[#1B5E3F] flex items-center justify-center shrink-0">
                  <ChefHat className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#141915] truncate">Add Invention</p>
                  <p className="text-[11px] text-[#5E675F] truncate">Your own creation</p>
                </div>
              </button>
            </div>

            {/* Search & Origin Filter Bar */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#707971] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search recipe, book title, or ingredient..."
                    aria-label="Search recipes, books, or ingredients"
                    className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl border border-[#DCE2DB] bg-white text-sm text-[#141915] placeholder:text-[#8A948B] focus:outline-none focus:border-[#1B5E3F]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#707971] hover:text-[#141915] cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {existingBooks.length > 0 && activeFilter !== 'My Inventions' && (
                  <select
                    value={selectedBook}
                    onChange={(e) => setSelectedBook(e.target.value)}
                    aria-label="Filter by cookbook"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE2DB] bg-white text-sm font-medium text-[#141915] focus:outline-none focus:border-[#1B5E3F]"
                  >
                    <option value="ALL">All Books ({existingBooks.length})</option>
                    {existingBooks.map((book) => (
                      <option key={book} value={book}>
                        {book}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {FILTER_TABS.map((tab) => {
                  const isActive = activeFilter === tab;
                  const label = tab === 'Ticked' && tickedCount > 0 ? `Ticked (${tickedCount})` : tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setActiveFilter(tab);
                        if (tab === 'My Inventions') setSelectedBook('ALL');
                      }}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#141915] text-white'
                          : 'bg-white border border-[#E2E6E1] text-[#434B44] hover:bg-[#F1F4F1]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recipe Grid */}
            {filteredRecipes.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E6E1] p-8 text-center">
                <p className="font-display text-lg font-semibold text-[#141915]">
                  {recipes.length === 0 ? 'Your recipe book is empty' : 'No matching recipes'}
                </p>
                <p className="mt-1 text-sm text-[#5E675F] max-w-md mx-auto">
                  {recipes.length === 0
                    ? 'Add a favourite recipe from one of your cookbooks or record your own invention to get started.'
                    : activeFilter === 'Ticked'
                      ? 'You have not ticked any recipes yet. Switch to All to pick dishes to cook.'
                      : 'Try another search term or add a new recipe.'}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {(searchQuery || activeFilter !== 'All' || selectedBook !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveFilter('All');
                        setSelectedBook('ALL');
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[#DCE2DB] text-sm font-semibold text-[#141915] hover:bg-[#F3F6F3] cursor-pointer"
                    >
                      Show All Recipes
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openNewRecipeModal('book')}
                    className="min-h-[44px] px-4 rounded-xl bg-[#1B5E3F] text-white text-sm font-semibold hover:bg-[#164D33] cursor-pointer"
                  >
                    Add from Book
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewRecipeModal('invention')}
                    className="min-h-[44px] px-4 rounded-xl border border-[#1B5E3F] text-[#1B5E3F] text-sm font-semibold hover:bg-[#EBF3EE] cursor-pointer"
                  >
                    Add Invention
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredRecipes.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    multiplier={tickedRecipes[recipe.id] ?? 0}
                    onToggleTick={handleToggleTick}
                    onChangeMultiplier={handleChangeMultiplier}
                    onOpenDetail={(r) => setDetailRecipeId(r.id)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Shopping List Column */}
          <div
            className={`lg:col-span-5 xl:col-span-4 lg:sticky lg:top-[72px] ${
              mobileTab === 'list' ? 'block' : 'hidden lg:block'
            }`}
          >
            <ShoppingListPanel
              entries={shoppingEntries}
              recipes={recipes}
              tickedRecipes={tickedRecipes}
              isPinnedToLockscreen={isPinnedToLockscreen}
              lockscreenError={lockscreenError}
              onTogglePinToLockscreen={togglePinToLockscreen}
              onOpenAisleMode={handleOpenAisleMode}
              onToggleItemCheck={handleToggleItemCheck}
              onAddManualItem={handleAddManualItem}
              onRemoveManualItem={handleRemoveManualItem}
              onUntickRecipe={handleToggleTick}
              onClearChecked={handleClearChecked}
              onResetAllTicked={handleResetAllTicked}
              onOpenScanner={() => setScannerOpen(true)}
            />
          </div>
        </div>
      </main>

      {/* Non-intrusive Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-[68px] lg:bottom-5 right-4 left-4 sm:left-auto sm:max-w-sm z-40 flex items-center justify-between gap-3 rounded-xl bg-[#141915] text-white px-4 py-3 shadow-lg"
        >
          <span className="text-xs font-medium leading-snug">{toast.message}</span>
          {toast.showViewList && mobileTab !== 'list' && (
            <button
              type="button"
              onClick={() => {
                setMobileTab('list');
                setToast(null);
              }}
              className="lg:hidden min-h-[36px] px-2.5 rounded-lg bg-[#1B5E3F] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              View List
            </button>
          )}
        </div>
      )}

      {/* Mobile Bottom Tab Bar (56px, thumb-zone optimized) */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[56px] bg-white/95 backdrop-blur-md border-t border-[#E2E6E1] pb-safe"
      >
        <div className="grid grid-cols-3 h-full max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setMobileTab('recipes')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              mobileTab === 'recipes' ? 'text-[#1B5E3F]' : 'text-[#5E675F]'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span>Recipes</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('list')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              mobileTab === 'list' ? 'text-[#1B5E3F]' : 'text-[#5E675F]'
            }`}
          >
            <div className="relative">
              <ShoppingBasket className="w-5 h-5" />
              {remainingCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1B5E3F] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {remainingCount}
                </span>
              )}
            </div>
            <span>Shopping List</span>
          </button>

          <button
            type="button"
            onClick={() => openNewRecipeModal(activeFilter === 'My Inventions' ? 'invention' : 'book')}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#141915] hover:text-[#1B5E3F] transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5 text-[#1B5E3F]" />
            <span>Add Recipe</span>
          </button>
        </div>
      </nav>

      {/* Sheets / Modals */}
      <RecipeDetailSheet
        recipe={detailRecipe}
        multiplier={detailRecipe ? tickedRecipes[detailRecipe.id] ?? 0 : 0}
        onClose={() => setDetailRecipeId(null)}
        onToggleTick={handleToggleTick}
        onChangeMultiplier={handleChangeMultiplier}
        onEdit={(r) => {
          setEditingRecipe(r);
          setFormOpen(true);
        }}
        onDelete={handleDeleteRecipe}
      />

      <RecipeFormSheet
        isOpen={formOpen}
        editingRecipe={editingRecipe}
        existingBooks={existingBooks}
        defaultOrigin={formDefaultOrigin}
        scannedData={scannedRecipeData}
        onOpenRecipeScanner={() => setRecipeScannerOpen(true)}
        onClose={() => {
          setFormOpen(false);
          setEditingRecipe(null);
          setScannedRecipeData(null);
        }}
        onSave={handleSaveRecipe}
      />

      <RecipeScanSheet
        isOpen={recipeScannerOpen}
        onClose={() => setRecipeScannerOpen(false)}
        onExtracted={handleRecipeExtracted}
      />

      <CupboardScannerSheet
        isOpen={scannerOpen}
        activeEntries={activeEntries}
        onClose={() => setScannerOpen(false)}
        onMarkItemsInCupboard={handleMarkItemsInCupboard}
        onRestoreItemToList={handleRestoreItemToList}
      />

      <AisleModeOverlay
        isOpen={aisleModeOpen}
        entries={shoppingEntries}
        keepAwake={keepAwake}
        isPinnedToLockscreen={isPinnedToLockscreen}
        onToggleKeepAwake={toggleKeepAwake}
        onTogglePinToLockscreen={togglePinToLockscreen}
        onToggleItemCheck={handleToggleItemCheck}
        onClose={handleCloseAisleMode}
      />

      <OfflineIndicator />
    </div>
  );
}
