export type AisleCategory =
  | 'Produce'
  | 'Dairy & Eggs'
  | 'Meat & Seafood'
  | 'Bakery'
  | 'Pantry'
  | 'Spices & Oils'
  | 'Frozen'
  | 'Other';

export type RecipeCategory = 'Dinner' | 'Breakfast' | 'Lunch' | 'Baking' | 'Snack';

export type RecipeOrigin = 'book' | 'invention';

export interface Ingredient {
  id: string;
  name: string;
  quantity: number | null;
  unit: string;
  aisle: AisleCategory;
}

export interface Recipe {
  id: string;
  title: string;
  origin?: RecipeOrigin;
  bookTitle?: string;
  bookPage?: string;
  category: RecipeCategory;
  prepMinutes: number;
  servings: number;
  imageUrl?: string;
  notes?: string;
  ingredients: Ingredient[];
  createdAt: number;
  isStarter?: boolean;
}

export interface ManualShoppingItem {
  id: string;
  name: string;
  quantity: number | null;
  unit: string;
  aisle: AisleCategory;
  checked: boolean;
}

export interface ShoppingListSource {
  recipeId: string;
  recipeTitle: string;
  quantity: number | null;
  unit: string;
}

export interface ShoppingListEntry {
  key: string;
  name: string;
  quantity: number | null;
  unit: string;
  aisle: AisleCategory;
  checked: boolean;
  isManual: boolean;
  manualId?: string;
  sources: ShoppingListSource[];
}

export type TickedRecipesMap = Record<string, number>; // recipeId -> multiplier
