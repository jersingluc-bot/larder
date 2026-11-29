import React, { useState } from 'react';
import { BookOpen, Check, ChefHat, Minus, Plus } from 'lucide-react';
import { Recipe } from '../types/recipe';

interface RecipeCardProps {
  recipe: Recipe;
  multiplier: number; // 0 if not ticked, > 0 if ticked
  onToggleTick: (recipeId: string) => void;
  onChangeMultiplier: (recipeId: string, delta: number) => void;
  onOpenDetail: (recipe: Recipe) => void;
}

export const RecipeCard: React.FC<RecipeCardProps> = ({
  recipe,
  multiplier,
  onToggleTick,
  onChangeMultiplier,
  onOpenDetail,
}) => {
  const [imgError, setImgError] = useState(false);
  const isTicked = multiplier > 0;
  const isBook = recipe.origin === 'book';

  const sourceLabel = isBook
    ? recipe.bookTitle
      ? `${recipe.bookTitle}${recipe.bookPage ? ` · p. ${recipe.bookPage}` : ''}`
      : 'Cookbook'
    : 'My Invention';

  return (
    <article
      className={`group flex flex-col bg-white rounded-2xl border transition-all duration-150 overflow-hidden ${
        isTicked
          ? 'border-[#1B5E3F] ring-1 ring-[#1B5E3F]/20 shadow-sm'
          : 'border-[#E2E6E1] hover:border-[#C5CEC4] hover:shadow-sm'
      }`}
    >
      <button
        type="button"
        onClick={() => onOpenDetail(recipe)}
        className="text-left focus-visible:outline-2 focus-visible:outline-[#1B5E3F] focus-visible:outline-offset-[-2px] cursor-pointer flex-1 flex flex-col"
      >
        <div className="relative aspect-[4/3] w-full bg-[#EDF1EC] overflow-hidden">
          {recipe.imageUrl && !imgError ? (
            <img
              src={recipe.imageUrl}
              alt={recipe.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#EEF3EE] to-[#E2EAE3] text-[#3E5847] p-5 text-center">
              {isBook ? (
                <BookOpen className="w-8 h-8 opacity-70" />
              ) : (
                <ChefHat className="w-8 h-8 opacity-70" />
              )}
              <span className="text-xs font-semibold tracking-wide opacity-85 line-clamp-1 max-w-full">
                {sourceLabel}
              </span>
            </div>
          )}
        </div>

        <div className="p-4 pb-3 flex-1 flex flex-col">
          <div className="flex items-center gap-1.5 text-xs text-[#5E675F] font-medium min-w-0">
            <span className="truncate">{sourceLabel}</span>
            <span aria-hidden="true" className="shrink-0">·</span>
            <span className="tabular-nums shrink-0">{recipe.prepMinutes} min</span>
            <span aria-hidden="true" className="shrink-0">·</span>
            <span className="tabular-nums shrink-0">{recipe.ingredients.length} items</span>
          </div>

          <h3 className="mt-1.5 font-display text-lg font-semibold text-[#141915] leading-snug line-clamp-2">
            {recipe.title}
          </h3>
        </div>
      </button>

      <div className="px-4 py-3 border-t border-[#EFF2EE] flex items-center gap-2 bg-[#FCFDFC]">
        <button
          type="button"
          onClick={() => onToggleTick(recipe.id)}
          aria-pressed={isTicked}
          className={`flex-1 min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer active:scale-[0.98] ${
            isTicked
              ? 'bg-[#1B5E3F] text-white hover:bg-[#164D33]'
              : 'bg-[#F2F5F2] text-[#141915] hover:bg-[#E5ECE6]'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
              isTicked
                ? 'bg-white/20 border-white/40 text-white'
                : 'bg-white border-[#B9C4B8] text-transparent'
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.75]" />
          </span>
          <span>{isTicked ? 'Added to list' : 'Tick to make'}</span>
        </button>

        {isTicked && (
          <div
            className="flex items-center bg-[#EBF3EE] rounded-xl border border-[#CFE3D6] shrink-0"
            aria-label="Adjust batch multiplier"
          >
            <button
              type="button"
              onClick={() => onChangeMultiplier(recipe.id, -0.5)}
              className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#1B5E3F] hover:bg-[#DCECE2] rounded-l-xl transition-colors cursor-pointer"
              aria-label="Decrease batch size"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="px-1.5 font-mono text-xs font-semibold text-[#1B5E3F] tabular-nums min-w-[2.25rem] text-center">
              {multiplier}×
            </span>
            <button
              type="button"
              onClick={() => onChangeMultiplier(recipe.id, 0.5)}
              className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#1B5E3F] hover:bg-[#DCECE2] rounded-r-xl transition-colors cursor-pointer"
              aria-label="Increase batch size"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
};
