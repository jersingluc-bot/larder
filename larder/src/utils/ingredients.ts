import {
  AisleCategory,
  Ingredient,
  ManualShoppingItem,
  Recipe,
  ShoppingListEntry,
  TickedRecipesMap,
} from '../types/recipe';

export const AISLE_ORDER: AisleCategory[] = [
  'Produce',
  'Dairy & Eggs',
  'Meat & Seafood',
  'Bakery',
  'Pantry',
  'Spices & Oils',
  'Frozen',
  'Other',
];

const AISLE_KEYWORDS: Array<{ aisle: AisleCategory; words: string[] }> = [
  {
    aisle: 'Produce',
    words: [
      'garlic',
      'onion',
      'shallot',
      'lemon',
      'lime',
      'parsley',
      'cilantro',
      'basil',
      'thyme',
      'rosemary',
      'asparagus',
      'pepper',
      'bell pepper',
      'tomato',
      'tomatoes',
      'blueberry',
      'blueberries',
      'blackberry',
      'blackberries',
      'strawberry',
      'strawberries',
      'avocado',
      'spinach',
      'kale',
      'lettuce',
      'broccoli',
      'carrot',
      'potato',
      'ginger',
      'mushroom',
      'zucchini',
      'cucumber',
      'apple',
      'banana',
      'scallion',
      'chive',
    ],
  },
  {
    aisle: 'Dairy & Eggs',
    words: [
      'egg',
      'eggs',
      'milk',
      'butter',
      'cheese',
      'parmesan',
      'feta',
      'mozzarella',
      'cheddar',
      'yogurt',
      'cream',
      'creme',
      'ricotta',
      'sour cream',
    ],
  },
  {
    aisle: 'Meat & Seafood',
    words: [
      'salmon',
      'chicken',
      'beef',
      'pork',
      'turkey',
      'shrimp',
      'prawn',
      'tuna',
      'cod',
      'bacon',
      'sausage',
      'steak',
      'lamb',
      'tofu',
    ],
  },
  {
    aisle: 'Bakery',
    words: [
      'sourdough',
      'bread',
      'baguette',
      'bun',
      'buns',
      'roll',
      'tortilla',
      'pita',
      'brioche',
      'croissant',
      'bagel',
    ],
  },
  {
    aisle: 'Spices & Oils',
    words: [
      'olive oil',
      'oil',
      'vinegar',
      'chili flakes',
      'red pepper flakes',
      'cumin',
      'paprika',
      'turmeric',
      'cinnamon',
      'oregano',
      'salt',
      'black pepper',
      'peppercorn',
      'soy sauce',
      'tamari',
      'vanilla',
      'nutmeg',
      'curry',
    ],
  },
  {
    aisle: 'Frozen',
    words: ['frozen', 'ice cream', 'edamame', 'peas', 'sorbet'],
  },
  {
    aisle: 'Pantry',
    words: [
      'spaghetti',
      'pasta',
      'noodle',
      'rice',
      'quinoa',
      'oats',
      'oat',
      'chia',
      'flour',
      'sugar',
      'honey',
      'maple',
      'crushed tomato',
      'canned',
      'beans',
      'chickpea',
      'lentil',
      'broth',
      'stock',
      'coconut milk',
      'peanut butter',
      'almond',
      'walnut',
      'coffee',
      'tea',
      'baking powder',
      'yeast',
    ],
  },
];

export function inferAisle(name: string): AisleCategory {
  const lower = name.toLowerCase().trim();
  for (const group of AISLE_KEYWORDS) {
    if (group.words.some((w) => lower.includes(w))) {
      return group.aisle;
    }
  }
  return 'Other';
}

const UNICODE_FRACTIONS: Record<string, number> = {
  '½': 0.5,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 0.25,
  '¾': 0.75,
  '⅕': 0.2,
  '⅖': 0.4,
  '⅗': 0.6,
  '⅘': 0.8,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

const KNOWN_UNITS = new Set([
  'g',
  'gram',
  'grams',
  'kg',
  'oz',
  'lb',
  'lbs',
  'ml',
  'l',
  'liter',
  'liters',
  'tsp',
  'teaspoon',
  'teaspoons',
  'tbsp',
  'tablespoon',
  'tablespoons',
  'cup',
  'cups',
  'clove',
  'cloves',
  'can',
  'cans',
  'bunch',
  'bunches',
  'slice',
  'slices',
  'fillet',
  'fillets',
  'piece',
  'pieces',
  'pcs',
  'pinch',
  'handful',
  'sprig',
  'sprigs',
  'jar',
  'jars',
  'pack',
  'packs',
  'head',
  'heads',
  'stalk',
  'stalks',
  'large',
  'medium',
  'small',
]);

export function normalizeUnit(raw: string): string {
  const u = raw.toLowerCase().trim().replace(/\.$/, '');
  if (!u) return '';
  const map: Record<string, string> = {
    gram: 'g',
    grams: 'g',
    teaspoon: 'tsp',
    teaspoons: 'tsp',
    tablespoon: 'tbsp',
    tablespoons: 'tbsp',
    cup: 'cups',
    clove: 'cloves',
    can: 'cans',
    slice: 'slices',
    fillet: 'fillets',
    piece: 'pcs',
    pieces: 'pcs',
    lb: 'lbs',
    liter: 'l',
    liters: 'l',
    sprig: 'sprigs',
    stalk: 'stalks',
    bunch: 'bunches',
    head: 'heads',
    jar: 'jars',
    pack: 'packs',
  };
  return map[u] ?? u;
}

function parseNumericToken(token: string): number | null {
  if (UNICODE_FRACTIONS[token] !== undefined) {
    return UNICODE_FRACTIONS[token];
  }
  const mixedUnicode = token.match(/^(\d+)([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])$/);
  if (mixedUnicode) {
    return parseInt(mixedUnicode[1], 10) + UNICODE_FRACTIONS[mixedUnicode[2]];
  }
  if (/^\d+\/\d+$/.test(token)) {
    const [num, den] = token.split('/').map(Number);
    return den !== 0 ? num / den : null;
  }
  if (/^\d+(\.\d+)?$/.test(token)) {
    return parseFloat(token);
  }
  return null;
}

export function parseIngredientLine(rawLine: string): Omit<Ingredient, 'id'> {
  let line = rawLine.trim().replace(/^[-*•□☐✓✔]\s*/, '').trim();
  if (!line) {
    return { name: '', quantity: null, unit: '', aisle: 'Other' };
  }

  // Separate attached units like "400g" or "250ml" or "2L"
  line = line.replace(/^(\d+(?:\.\d+)?)\s*(g|kg|ml|l|oz|lb|lbs)\b/i, '$1 $2');

  const tokens = line.split(/\s+/);
  let idx = 0;
  let quantity: number | null = null;

  const firstNum = parseNumericToken(tokens[0]);
  if (firstNum !== null) {
    quantity = firstNum;
    idx = 1;
    // Handle mixed fraction like "1 1/2"
    if (tokens[1] && parseNumericToken(tokens[1]) !== null && (tokens[1].includes('/') || UNICODE_FRACTIONS[tokens[1]] !== undefined)) {
      quantity += parseNumericToken(tokens[1])!;
      idx = 2;
    }
  }

  let unit = '';
  if (idx < tokens.length) {
    const candidate = tokens[idx].toLowerCase().replace(/[,.;:]+$/, '');
    if (KNOWN_UNITS.has(candidate)) {
      unit = normalizeUnit(candidate);
      idx += 1;
    }
  }

  const rawName = tokens.slice(idx).join(' ').trim() || line;
  const cleanName = rawName.charAt(0).toUpperCase() + rawName.slice(1);

  return {
    name: cleanName,
    quantity,
    unit,
    aisle: inferAisle(cleanName),
  };
}

export function formatQuantity(qty: number | null): string {
  if (qty === null || Number.isNaN(qty)) return '';
  const rounded = Math.round(qty * 100) / 100;
  const whole = Math.floor(rounded);
  const frac = rounded - whole;

  const fracMap: Array<[number, string]> = [
    [0.25, '1/4'],
    [0.33, '1/3'],
    [0.5, '1/2'],
    [0.67, '2/3'],
    [0.75, '3/4'],
  ];

  for (const [val, label] of fracMap) {
    if (Math.abs(frac - val) < 0.04) {
      return whole > 0 ? `${whole} ${label}` : label;
    }
  }

  if (Math.abs(frac) < 0.01) {
    return String(whole);
  }
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, '');
}

export function buildShoppingList(
  recipes: Recipe[],
  tickedRecipes: TickedRecipesMap,
  checkedKeys: Record<string, boolean>,
  manualItems: ManualShoppingItem[]
): ShoppingListEntry[] {
  const map = new Map<string, ShoppingListEntry>();

  for (const recipe of recipes) {
    const multiplier = tickedRecipes[recipe.id];
    if (!multiplier || multiplier <= 0) continue;

    for (const ing of recipe.ingredients) {
      const normalizedName = ing.name.trim().toLowerCase();
      if (!normalizedName) continue;
      const normUnit = normalizeUnit(ing.unit);
      const key = `recipe::${normalizedName}::${normUnit}`;
      const scaledQty = ing.quantity !== null ? ing.quantity * multiplier : null;

      const existing = map.get(key);
      if (existing) {
        if (existing.quantity !== null && scaledQty !== null) {
          existing.quantity += scaledQty;
        } else if (scaledQty !== null) {
          existing.quantity = scaledQty;
        }
        existing.sources.push({
          recipeId: recipe.id,
          recipeTitle: recipe.title,
          quantity: scaledQty,
          unit: normUnit,
        });
      } else {
        map.set(key, {
          key,
          name: ing.name.trim(),
          quantity: scaledQty,
          unit: normUnit,
          aisle: ing.aisle || inferAisle(ing.name),
          checked: !!checkedKeys[key],
          isManual: false,
          sources: [
            {
              recipeId: recipe.id,
              recipeTitle: recipe.title,
              quantity: scaledQty,
              unit: normUnit,
            },
          ],
        });
      }
    }
  }

  const entries = Array.from(map.values());

  for (const item of manualItems) {
    entries.push({
      key: `manual::${item.id}`,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      aisle: item.aisle,
      checked: item.checked,
      isManual: true,
      manualId: item.id,
      sources: [],
    });
  }

  entries.sort((a, b) => {
    const aisleDiff = AISLE_ORDER.indexOf(a.aisle) - AISLE_ORDER.indexOf(b.aisle);
    if (aisleDiff !== 0) return aisleDiff;
    return a.name.localeCompare(b.name);
  });

  return entries;
}
