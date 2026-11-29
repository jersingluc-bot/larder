import React, { useState } from 'react';
import { BookOpen, Check, ChefHat, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Recipe } from '../types/recipe';
import { formatQuantity } from '../utils/ingredients';

interface RecipeDetailSheetProps {
  recipe: Recipe | null;
  multiplier: number;
  onClose: () => void;
  onToggleTick: (recipeId: string) => void;
  onChangeMultiplier: (recipeId: string, delta: number) => void;
  onEdit: (recipe: Recipe) => void;
  onDelete: (recipeId: string) => void;
}

export const RecipeDetailSheet: React.FC<RecipeDetailSheetProps> = ({
  recipe,
  multiplier,
  onClose,
  onToggleTick,
  onChangeMultiplier,
  onEdit,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [imgError, setImgError] = useState(false);

  if (!recipe) return null;

  const isTicked = multiplier > 0;
  const activeScale = isTicked ? multiplier : 1;
  const isBook = recipe.origin === 'book';
  const originText = isBook
    ? recipe.bookTitle
      ? `From ${recipe.bookTitle}${recipe.bookPage ? `, p. ${recipe.bookPage}` : ''}`
      : 'From a Cookbook'
    : 'My Invention';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="recipe-detail-title"
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#E2E6E1] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center bg-white">
          <div className="w-10 h-1.5 bg-[#D4DBD3] rounded-full" />
        </div>

        <div className="relative h-44 sm:h-52 bg-[#EDF1EC] shrink-0 overflow-hidden">
          {recipe.imageUrl && !imgError ? (
            <img
              src={recipe.imageUrl}
              alt={recipe.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#EEF3EE] to-[#E2EAE3] text-[#3E5847]">
              {isBook ? (
                <BookOpen className="w-10 h-10 opacity-70" />
              ) : (
                <ChefHat className="w-10 h-10 opacity-70" />
              )}
              <span className="text-xs font-semibold opacity-80">{originText}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/90 backdrop-blur-sm text-[#141915] shadow-sm hover:bg-white cursor-pointer"
            aria-label="Close recipe details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#5E675F]">
              <span className="text-[#1B5E3F] font-semibold">{originText}</span>
              <span aria-hidden="true">·</span>
              <span>{recipe.category}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{recipe.prepMinutes} min</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {Math.round(recipe.servings * activeScale * 10) / 10} servings
              </span>
            </div>
            <h2
              id="recipe-detail-title"
              className="mt-1.5 font-display text-2xl font-bold text-[#141915] leading-tight"
            >
              {recipe.title}
            </h2>
          </div>

          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#EFF2EE]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(recipe);
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE2DB] text-sm font-medium text-[#141915] hover:bg-[#F4F6F4] transition-colors cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
                <span>Edit</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE2DB] text-sm font-medium text-[#8C2F2B] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(recipe.id);
                      onClose();
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#B33A35] text-white text-sm font-semibold hover:bg-[#992E29] transition-colors cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] px-3 py-2 rounded-xl text-sm font-medium text-[#5E675F] hover:bg-[#F3F6F3] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#141915]">
                Ingredients ({recipe.ingredients.length})
              </h3>
              {isTicked && (
                <span className="text-xs font-medium text-[#1B5E3F]">
                  Synced to shopping list ({multiplier}×)
                </span>
              )}
            </div>

            <ul className="mt-3 divide-y divide-[#F0F3EF]">
              {recipe.ingredients.map((ing) => {
                const scaled = ing.quantity !== null ? ing.quantity * activeScale : null;
                const qtyStr = formatQuantity(scaled);
                return (
                  <li
                    key={ing.id}
                    className="py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                          isTicked
                            ? 'bg-[#EBF3EE] text-[#1B5E3F]'
                            : 'bg-[#F3F5F2] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </span>
                      <span className="text-[#141915] font-medium truncate">{ing.name}</span>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-2">
                      {(qtyStr || ing.unit) && (
                        <span className="font-mono text-xs font-medium text-[#1B5E3F] tabular-nums">
                          {[qtyStr, ing.unit].filter(Boolean).join(' ')}
                        </span>
                      )}
                      <span className="text-xs text-[#707971] hidden sm:inline">
                        · {ing.aisle}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {recipe.notes && (
            <div className="pt-2 border-t border-[#EFF2EE]">
              <h3 className="text-sm font-semibold text-[#141915]">Cooking Notes</h3>
              <p className="mt-2 text-sm text-[#434B44] leading-relaxed whitespace-pre-line">
                {recipe.notes}
              </p>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 border-t border-[#E6EAE5] bg-[#FAFBFA] flex items-center gap-3 pb-safe">
          {isTicked && (
            <div className="flex items-center bg-[#EBF3EE] rounded-xl border border-[#CFE3D6] shrink-0">
              <button
                type="button"
                onClick={() => onChangeMultiplier(recipe.id, -0.5)}
                className="min-h-[48px] min-w-[44px] flex items-center justify-center text-[#1B5E3F] hover:bg-[#DCECE2] rounded-l-xl cursor-pointer"
                aria-label="Decrease batch size"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono text-sm font-semibold text-[#1B5E3F] tabular-nums">
                {multiplier}×
              </span>
              <button
                type="button"
                onClick={() => onChangeMultiplier(recipe.id, 0.5)}
                className="min-h-[48px] min-w-[44px] flex items-center justify-center text-[#1B5E3F] hover:bg-[#DCECE2] rounded-r-xl cursor-pointer"
                aria-label="Increase batch size"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onToggleTick(recipe.id)}
            className={`flex-1 min-h-[48px] px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              isTicked
                ? 'bg-[#141915] text-white hover:bg-[#262E27]'
                : 'bg-[#1B5E3F] text-white hover:bg-[#164D33]'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{isTicked ? 'Remove from Shopping List' : 'Tick to Add Ingredients to List'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
