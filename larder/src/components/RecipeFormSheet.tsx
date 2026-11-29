import React, { useEffect, useState } from 'react';
import { BookOpen, Camera, ChefHat, ClipboardPaste, Plus, ScanLine, Trash2, X } from 'lucide-react';
import { AisleCategory, Ingredient, Recipe, RecipeCategory, RecipeOrigin } from '../types/recipe';
import { AISLE_ORDER, inferAisle, parseIngredientLine } from '../utils/ingredients';
import { ScannedRecipeData } from './RecipeScanSheet';

interface RecipeFormSheetProps {
  isOpen: boolean;
  editingRecipe: Recipe | null;
  existingBooks: string[];
  defaultOrigin?: RecipeOrigin;
  scannedData?: ScannedRecipeData | null;
  onOpenRecipeScanner: () => void;
  onClose: () => void;
  onSave: (recipe: Recipe, autoTick: boolean) => void;
}

const CATEGORIES: RecipeCategory[] = ['Dinner', 'Breakfast', 'Lunch', 'Baking', 'Snack'];

interface DraftIngredient {
  id: string;
  name: string;
  quantityStr: string;
  unit: string;
  aisle: AisleCategory;
}

function makeEmptyIngredient(): DraftIngredient {
  return {
    id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    quantityStr: '',
    unit: '',
    aisle: 'Produce',
  };
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 720;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const RecipeFormSheet: React.FC<RecipeFormSheetProps> = ({
  isOpen,
  editingRecipe,
  existingBooks,
  defaultOrigin = 'book',
  scannedData = null,
  onOpenRecipeScanner,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [origin, setOrigin] = useState<RecipeOrigin>('book');
  const [bookTitle, setBookTitle] = useState('');
  const [bookPage, setBookPage] = useState('');
  const [category, setCategory] = useState<RecipeCategory>('Dinner');
  const [prepMinutes, setPrepMinutes] = useState('25');
  const [servings, setServings] = useState('2');
  const [notes, setNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ingredients, setIngredients] = useState<DraftIngredient[]>([makeEmptyIngredient()]);
  const [quickLine, setQuickLine] = useState('');
  const [inputMode, setInputMode] = useState<'rows' | 'paste'>('rows');
  const [pasteText, setPasteText] = useState('');
  const [autoTick, setAutoTick] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setInputMode('rows');
    setPasteText('');
    setQuickLine('');

    if (editingRecipe) {
      setTitle(editingRecipe.title);
      setOrigin(editingRecipe.origin ?? 'invention');
      setBookTitle(editingRecipe.bookTitle || '');
      setBookPage(editingRecipe.bookPage || '');
      setCategory(editingRecipe.category);
      setPrepMinutes(String(editingRecipe.prepMinutes));
      setServings(String(editingRecipe.servings));
      setNotes(editingRecipe.notes || '');
      setImageUrl(editingRecipe.imageUrl || '');
      setAutoTick(false);
      setIngredients(
        editingRecipe.ingredients.length > 0
          ? editingRecipe.ingredients.map((ing) => ({
              id: ing.id,
              name: ing.name,
              quantityStr: ing.quantity !== null ? String(ing.quantity) : '',
              unit: ing.unit,
              aisle: ing.aisle,
            }))
          : [makeEmptyIngredient()]
      );
    } else {
      setTitle('');
      setOrigin(defaultOrigin);
      setBookTitle('');
      setBookPage('');
      setCategory('Dinner');
      setPrepMinutes('25');
      setServings('2');
      setNotes('');
      setImageUrl('');
      setAutoTick(false);
      setIngredients([makeEmptyIngredient()]);
    }
  }, [isOpen, editingRecipe, defaultOrigin]);

  useEffect(() => {
    if (!isOpen || !scannedData) return;
    setTitle(scannedData.title || '');
    setCategory(scannedData.category || 'Dinner');
    setPrepMinutes(String(scannedData.prepMinutes || 25));
    setServings(String(scannedData.servings || 2));
    if (scannedData.bookPage) {
      setOrigin('book');
      setBookPage(scannedData.bookPage);
    }
    if (scannedData.notes) {
      setNotes(scannedData.notes);
    }
    if (scannedData.ingredients.length > 0) {
      setIngredients(
        scannedData.ingredients.map((ing, idx) => ({
          id: `ing-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          name: ing.name,
          quantityStr: ing.quantity !== null ? String(ing.quantity) : '',
          unit: ing.unit,
          aisle: ing.aisle,
        }))
      );
    }
    setInputMode('rows');
  }, [isOpen, scannedData]);

  if (!isOpen) return null;

  const handleQuickAddLine = () => {
    const trimmed = quickLine.trim();
    if (!trimmed) return;
    const p = parseIngredientLine(trimmed);
    if (!p.name) return;
    const newRow: DraftIngredient = {
      id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: p.name,
      quantityStr: p.quantity !== null ? String(Math.round(p.quantity * 100) / 100) : '',
      unit: p.unit,
      aisle: p.aisle,
    };
    setIngredients((prev) => {
      const nonEmpty = prev.filter((item) => item.name.trim() !== '');
      return [...nonEmpty, newRow];
    });
    setQuickLine('');
  };

  const handleParsePaste = () => {
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) return;

    const parsed: DraftIngredient[] = lines.map((line) => {
      const p = parseIngredientLine(line);
      return {
        id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: p.name,
        quantityStr: p.quantity !== null ? String(Math.round(p.quantity * 100) / 100) : '',
        unit: p.unit,
        aisle: p.aisle,
      };
    });

    setIngredients((prev) => {
      const nonEmpty = prev.filter((item) => item.name.trim() !== '');
      return [...nonEmpty, ...parsed];
    });
    setPasteText('');
    setInputMode('rows');
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setImageUrl(compressed);
    } catch {
      setErrorMsg('Could not read selected image.');
    }
  };

  const updateIngredient = (
    id: string,
    patch: Partial<DraftIngredient>,
    autoInferAisle = false
  ) => {
    setIngredients((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, ...patch };
        if (autoInferAisle && patch.name !== undefined) {
          updated.aisle = inferAisle(patch.name);
        }
        return updated;
      })
    );
  };

  const removeIngredient = (id: string) => {
    setIngredients((prev) => {
      if (prev.length <= 1) return [makeEmptyIngredient()];
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Please enter a recipe name.');
      return;
    }

    const validIngredients: Ingredient[] = ingredients
      .map((item) => {
        const name = item.name.trim();
        if (!name) return null;
        const parsedQty = parseFloat(item.quantityStr);
        return {
          id: item.id,
          name,
          quantity: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : null,
          unit: item.unit.trim(),
          aisle: item.aisle,
        };
      })
      .filter((x): x is Ingredient => x !== null);

    if (validIngredients.length === 0) {
      setErrorMsg('Add at least one ingredient so it can be added to your shopping list.');
      return;
    }

    const recipe: Recipe = {
      id: editingRecipe ? editingRecipe.id : `recipe-${Date.now()}`,
      title: cleanTitle,
      origin,
      bookTitle: origin === 'book' ? bookTitle.trim() || undefined : undefined,
      bookPage: origin === 'book' ? bookPage.trim() || undefined : undefined,
      category,
      prepMinutes: Math.max(1, parseInt(prepMinutes, 10) || 20),
      servings: Math.max(1, parseInt(servings, 10) || 2),
      imageUrl: imageUrl || undefined,
      notes: notes.trim() || undefined,
      ingredients: validIngredients,
      createdAt: editingRecipe ? editingRecipe.createdAt : Date.now(),
      isStarter: false,
    };

    onSave(recipe, autoTick);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="recipe-form-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#E2E6E1] overflow-hidden"
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 bg-[#D4DBD3] rounded-full" />
        </div>

        <div className="px-5 py-3.5 border-b border-[#EFF2EE] flex items-center justify-between gap-4">
          <h2 id="recipe-form-title" className="font-display text-xl font-bold text-[#141915]">
            {editingRecipe ? 'Edit Recipe' : 'Add Your Recipe'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5E675F] hover:bg-[#F3F6F3] cursor-pointer"
            aria-label="Close form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FDF2F2] border border-[#F2C6C4] text-sm text-[#8C2F2B] font-medium">
              {errorMsg}
            </div>
          )}

          {!editingRecipe && (
            <button
              type="button"
              onClick={onOpenRecipeScanner}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#EBF3EE] hover:bg-[#DCECE2] border border-[#CFE3D6] text-xs font-semibold text-[#1B5E3F] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ScanLine className="w-4 h-4 shrink-0" />
              <span>Take Photo of Recipe Page to Auto-Fill Ingredients</span>
            </button>
          )}

          {/* Origin Selector: From a Book vs My Invention */}
          <div>
            <span className="block text-xs font-semibold text-[#434B44] mb-1.5">
              Where is this recipe from?
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#EFF2EE] rounded-xl">
              <button
                type="button"
                onClick={() => setOrigin('book')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  origin === 'book'
                    ? 'bg-white text-[#1B5E3F] shadow-xs'
                    : 'text-[#5E675F] hover:text-[#141915]'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>From a Book</span>
              </button>
              <button
                type="button"
                onClick={() => setOrigin('invention')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  origin === 'invention'
                    ? 'bg-white text-[#1B5E3F] shadow-xs'
                    : 'text-[#5E675F] hover:text-[#141915]'
                }`}
              >
                <ChefHat className="w-4 h-4 shrink-0" />
                <span>My Invention</span>
              </button>
            </div>

            {origin === 'book' && (
              <div className="mt-3 space-y-2.5 p-3.5 rounded-xl bg-[#F8FAF8] border border-[#E7ECE6]">
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-8">
                    <label
                      htmlFor="book-title"
                      className="block text-xs font-semibold text-[#434B44] mb-1"
                    >
                      Book Title
                    </label>
                    <input
                      id="book-title"
                      type="text"
                      value={bookTitle}
                      onChange={(e) => setBookTitle(e.target.value)}
                      placeholder="e.g. Salt, Fat, Acid, Heat"
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D7DDD6] bg-white text-sm text-[#141915] placeholder:text-[#8A948B] focus:outline-none focus:border-[#1B5E3F]"
                    />
                  </div>
                  <div className="col-span-4">
                    <label
                      htmlFor="book-page"
                      className="block text-xs font-semibold text-[#434B44] mb-1"
                    >
                      Page #
                    </label>
                    <input
                      id="book-page"
                      type="text"
                      inputMode="numeric"
                      value={bookPage}
                      onChange={(e) => setBookPage(e.target.value)}
                      placeholder="184"
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D7DDD6] bg-white text-sm font-mono tabular-nums text-[#141915] placeholder:text-[#8A948B] focus:outline-none focus:border-[#1B5E3F]"
                    />
                  </div>
                </div>

                {existingBooks.length > 0 && (
                  <div>
                    <span className="block text-[11px] font-medium text-[#5E675F] mb-1.5">
                      Pick from your books:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {existingBooks.map((book) => (
                        <button
                          key={book}
                          type="button"
                          onClick={() => setBookTitle(book)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            bookTitle === book
                              ? 'bg-[#1B5E3F] text-white'
                              : 'bg-white border border-[#DCE2DB] text-[#434B44] hover:bg-[#EDF2EE]'
                          }`}
                        >
                          {book}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="recipe-title" className="block text-xs font-semibold text-[#434B44] mb-1.5">
              Recipe Name
            </label>
            <input
              id="recipe-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                origin === 'book'
                  ? 'e.g. Crispy Roast Chicken with Schmaltz Croutons'
                  : 'e.g. My Sunday Miso Butter Ramen'
              }
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D7DDD6] bg-[#FCFDFC] text-sm text-[#141915] placeholder:text-[#8A948B] focus:outline-none focus:border-[#1B5E3F] focus:ring-2 focus:ring-[#1B5E3F]/15"
              required
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#434B44] mb-1.5">Category</span>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    category === cat
                      ? 'bg-[#1B5E3F] text-white'
                      : 'bg-[#F2F5F2] text-[#434B44] hover:bg-[#E5ECE6]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prep-mins" className="block text-xs font-semibold text-[#434B44] mb-1.5">
                Prep & Cook (min)
              </label>
              <input
                id="prep-mins"
                type="number"
                inputMode="numeric"
                min={1}
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D7DDD6] bg-[#FCFDFC] text-sm font-mono tabular-nums text-[#141915] focus:outline-none focus:border-[#1B5E3F]"
              />
            </div>

            <div>
              <label htmlFor="servings" className="block text-xs font-semibold text-[#434B44] mb-1.5">
                Servings
              </label>
              <input
                id="servings"
                type="number"
                inputMode="numeric"
                min={1}
                value={servings}
                onChange={(e) => setServings(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D7DDD6] bg-[#FCFDFC] text-sm font-mono tabular-nums text-[#141915] focus:outline-none focus:border-[#1B5E3F]"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#434B44] mb-1.5">
              Dish Photo (optional)
            </span>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D7DDD6] bg-[#FCFDFC] hover:bg-[#F3F6F3] text-xs font-semibold text-[#141915] cursor-pointer">
                <Camera className="w-4 h-4 text-[#1B5E3F]" />
                <span>{imageUrl ? 'Change Photo' : 'Snap or Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
              {imageUrl && (
                <div className="flex items-center gap-2">
                  <img
                    src={imageUrl}
                    alt="Recipe preview"
                    className="w-11 h-11 rounded-lg object-cover border border-[#DCE2DB]"
                  />
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="min-h-[44px] px-2.5 text-xs font-medium text-[#8C2F2B] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[#434B44]">Ingredients</span>
              <div className="inline-flex p-0.5 bg-[#EFF2EE] rounded-lg">
                <button
                  type="button"
                  onClick={() => setInputMode('rows')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    inputMode === 'rows'
                      ? 'bg-white text-[#141915] shadow-xs'
                      : 'text-[#5E675F] hover:text-[#141915]'
                  }`}
                >
                  Ingredients
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('paste')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    inputMode === 'paste'
                      ? 'bg-white text-[#141915] shadow-xs'
                      : 'text-[#5E675F] hover:text-[#141915]'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste List</span>
                </button>
              </div>
            </div>

            {inputMode === 'paste' ? (
              <div className="space-y-2.5">
                <textarea
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={'Paste one ingredient per line:\n2 tbsp olive oil\n400g arborio rice\n3 cloves garlic\n250g cremini mushrooms'}
                  className="w-full p-3 rounded-xl border border-[#D7DDD6] bg-[#FCFDFC] text-sm text-[#141915] placeholder:text-[#8A948B] focus:outline-none focus:border-[#1B5E3F]"
                />
                <button
                  type="button"
                  onClick={handleParsePaste}
                  className="w-full min-h-[44px] rounded-xl bg-[#EBF3EE] text-[#1B5E3F] text-sm font-semibold hover:bg-[#DCECE2] transition-colors cursor-pointer"
                >
                  Parse & Add Ingredients
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Fast single-line entry bar for typing straight from a cookbook */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickLine}
                    onChange={(e) => setQuickLine(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAddLine();
                      }
                    }}
                    placeholder="Fast add: e.g. 2 tbsp miso paste"
                    aria-label="Fast add single ingredient line"
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CFE3D6] bg-[#F6FAF7] text-sm text-[#141915] placeholder:text-[#6B7A6E] focus:outline-none focus:border-[#1B5E3F]"
                  />
                  <button
                    type="button"
                    onClick={handleQuickAddLine}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#EBF3EE] text-[#1B5E3F] text-xs font-semibold hover:bg-[#DCECE2] transition-colors shrink-0 cursor-pointer"
                  >
                    Add Line
                  </button>
                </div>

                <div className="space-y-2">
                  {ingredients.map((ing, index) => (
                    <div
                      key={ing.id}
                      className="grid grid-cols-12 gap-1.5 items-center bg-[#F8FAF8] p-2 rounded-xl border border-[#E7ECE6]"
                    >
                      <input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={ing.quantityStr}
                        onChange={(e) => updateIngredient(ing.id, { quantityStr: e.target.value })}
                        placeholder="Qty"
                        aria-label={`Ingredient ${index + 1} quantity`}
                        className="col-span-3 sm:col-span-2 min-h-[42px] px-2.5 rounded-lg border border-[#D7DDD6] bg-white text-xs font-mono tabular-nums text-[#141915] focus:outline-none focus:border-[#1B5E3F]"
                      />
                      <input
                        type="text"
                        value={ing.unit}
                        onChange={(e) => updateIngredient(ing.id, { unit: e.target.value })}
                        placeholder="Unit"
                        aria-label={`Ingredient ${index + 1} unit`}
                        className="col-span-3 sm:col-span-2 min-h-[42px] px-2.5 rounded-lg border border-[#D7DDD6] bg-white text-xs text-[#141915] focus:outline-none focus:border-[#1B5E3F]"
                      />
                      <input
                        type="text"
                        value={ing.name}
                        onChange={(e) => updateIngredient(ing.id, { name: e.target.value }, true)}
                        placeholder="Ingredient name"
                        aria-label={`Ingredient ${index + 1} name`}
                        className="col-span-6 sm:col-span-4 min-h-[42px] px-2.5 rounded-lg border border-[#D7DDD6] bg-white text-xs text-[#141915] focus:outline-none focus:border-[#1B5E3F]"
                      />
                      <select
                        value={ing.aisle}
                        onChange={(e) =>
                          updateIngredient(ing.id, { aisle: e.target.value as AisleCategory })
                        }
                        aria-label={`Ingredient ${index + 1} aisle`}
                        className="col-span-10 sm:col-span-3 min-h-[42px] px-2 rounded-lg border border-[#D7DDD6] bg-white text-xs text-[#434B44] focus:outline-none focus:border-[#1B5E3F]"
                      >
                        {AISLE_ORDER.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removeIngredient(ing.id)}
                        className="col-span-2 sm:col-span-1 min-h-[42px] flex items-center justify-center rounded-lg text-[#707971] hover:text-[#8C2F2B] hover:bg-[#FDF2F2] cursor-pointer"
                        aria-label={`Remove ingredient ${index + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setIngredients((prev) => [...prev, makeEmptyIngredient()])}
                  className="w-full min-h-[44px] rounded-xl border border-dashed border-[#C7D1C6] text-xs font-semibold text-[#1B5E3F] hover:bg-[#F3F7F4] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Blank Row</span>
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="recipe-notes" className="block text-xs font-semibold text-[#434B44] mb-1.5">
              {origin === 'book' ? 'Personal Notes / Tweaks (optional)' : 'Method & Notes (optional)'}
            </label>
            <textarea
              id="recipe-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                origin === 'book'
                  ? 'e.g. Halved the salt, used 200°C fan for 35 mins...'
                  : 'Write your steps, cooking times, or tweaks for next time...'
              }
              className="w-full p-3 rounded-xl border border-[#D7DDD6] bg-[#FCFDFC] text-sm text-[#141915] placeholder:text-[#8A948B] focus:outline-none focus:border-[#1B5E3F]"
            />
          </div>

          {!editingRecipe && (
            <label className="flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-[#DCE5DF] cursor-pointer">
              <input
                type="checkbox"
                checked={autoTick}
                onChange={(e) => setAutoTick(e.target.checked)}
                className="w-5 h-5 accent-[#1B5E3F] rounded"
              />
              <span className="text-sm font-medium text-[#141915]">
                Tick immediately to add ingredients to my shopping list
              </span>
            </label>
          )}
        </div>

        <div className="p-4 sm:p-5 border-t border-[#E6EAE5] bg-[#FAFBFA] flex items-center gap-3 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl border border-[#D7DDD6] bg-white text-sm font-semibold text-[#434B44] hover:bg-[#F3F6F3] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1B5E3F] text-white text-sm font-semibold hover:bg-[#164D33] transition-colors cursor-pointer"
          >
            {editingRecipe ? 'Save Changes' : 'Save Recipe'}
          </button>
        </div>
      </form>
    </div>
  );
};
