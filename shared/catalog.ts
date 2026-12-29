import type { Allergen, Deal, Ingredient, StoreInfo } from './types';
import { INGREDIENT_GROUPS } from './types';
import { STORES } from './stores';
import { buildExtraIngredients } from './catalogExtra';

// ---------------------------------------------------------------------------
// Ingredient catalog — pack sizes and aisle data. Base prices are reference
// estimates only; live public price sources override them in shared/priceEngine.ts.
// ---------------------------------------------------------------------------

type IngredientSeed = Omit<
  Ingredient,
  'basePackLabel' | 'basePackSize' | 'basePrice' | 'extraPacks' | 'allergens' | 'groups'
> &
  Partial<Pick<Ingredient, 'extraPacks' | 'allergens' | 'groups'>>;

function ing(
  id: string,
  name: string,
  section: Ingredient['section'],
  unit: string,
  basePackLabel: string,
  basePackSize: number,
  basePrice: number,
  options: Partial<IngredientSeed> = {},
): Ingredient {
  return {
    id,
    name,
    section,
    unit,
    basePackLabel,
    basePackSize,
    basePrice,
    extraPacks: options.extraPacks ?? [],
    allergens: options.allergens ?? [],
    groups: options.groups ?? ['plant'],
    searchTerm: options.searchTerm,
  };
}

const CORE_INGREDIENTS: Ingredient[] = [
  // Produce
  ing('bananas', 'Bananas', 'Produce', 'each', '1 bunch (about 5)', 5, 1.89, { searchTerm: 'banana' }),
  ing('apples', 'Apples', 'Produce', 'each', '3 lb bag (about 6)', 6, 4.99, { searchTerm: 'apple' }),
  ing('bell_pepper', 'Bell pepper', 'Produce', 'each', '1 large', 1, 1.25, { searchTerm: 'pepper' }),
  ing('spinach', 'Baby spinach', 'Produce', 'oz', '5 oz bag', 5, 3.29, {
    extraPacks: [{ label: '10 oz bag', size: 10, priceFactor: 1.85 }],
    searchTerm: 'spinach',
  }),
  ing('potatoes', 'Russet potatoes', 'Produce', 'lb', '5 lb bag', 5, 4.99, {
    extraPacks: [{ label: '10 lb bag', size: 10, priceFactor: 1.8 }],
    searchTerm: 'potatoes',
  }),
  ing('sweet_potatoes', 'Sweet potatoes', 'Produce', 'lb', '3 lb bag', 3, 4.49, { searchTerm: 'sweet potato' }),
  ing('onions', 'Yellow onions', 'Produce', 'each', '2 lb bag (about 4)', 4, 2.99, { searchTerm: 'onion' }),
  ing('garlic', 'Garlic', 'Produce', 'clove', '1 head (about 10 cloves)', 10, 0.79, { searchTerm: 'garlic' }),
  ing('lemon', 'Lemon', 'Produce', 'each', '1 each', 1, 0.69, { searchTerm: 'lemon' }),
  ing('lime', 'Lime', 'Produce', 'each', '1 each', 1, 0.5, { searchTerm: 'lime' }),
  ing('avocado', 'Avocado', 'Produce', 'each', '1 each', 1, 1.29, { searchTerm: 'avocado' }),
  ing('tomatoes', 'Tomatoes on the vine', 'Produce', 'each', '1 each', 1, 0.89, { searchTerm: 'tomato' }),
  ing('cucumber', 'Cucumber', 'Produce', 'each', '1 each', 1, 1.19, { searchTerm: 'cucumber' }),
  ing('zucchini', 'Zucchini', 'Produce', 'each', '1 each', 1, 1.19, { searchTerm: 'zucchini' }),
  ing('broccoli', 'Broccoli crowns', 'Produce', 'lb', '1 lb bag', 1, 3.29, { searchTerm: 'broccoli' }),
  ing('green_beans', 'Fresh green beans', 'Produce', 'lb', '1 lb bag', 1, 3.49, { searchTerm: 'green beans' }),
  ing('asparagus', 'Asparagus', 'Produce', 'lb', '1 lb bunch', 1, 4.99, { searchTerm: 'asparagus' }),
  ing('carrots', 'Carrots', 'Produce', 'lb', '2 lb bag', 2, 2.49, { searchTerm: 'carrots' }),
  ing('celery', 'Celery', 'Produce', 'stalk', '1 bunch (about 8 stalks)', 8, 2.49, { searchTerm: 'celery' }),
  ing('mushrooms', 'White mushrooms', 'Produce', 'oz', '8 oz package', 8, 3.49, { searchTerm: 'mushrooms' }),
  ing('lettuce', 'Romaine lettuce', 'Produce', 'head', '1 head', 1, 2.29, { searchTerm: 'lettuce' }),
  ing('coleslaw_mix', 'Coleslaw mix', 'Produce', 'oz', '14 oz bag', 14, 2.99, { searchTerm: 'coleslaw' }),
  ing('scallions', 'Scallions', 'Produce', 'bunch', '1 bunch', 1, 1.29, { searchTerm: 'green onion' }),
  ing('ginger', 'Fresh ginger', 'Produce', 'oz', '1 piece (about 4 oz)', 4, 2.29, { searchTerm: 'ginger' }),

  // Meat & Seafood
  ing('chicken_thighs', 'Boneless chicken thighs', 'Meat & Seafood', 'lb', '2.25 lb pack', 2.25, 7.49, {
    extraPacks: [{ label: '4.5 lb family pack', size: 4.5, priceFactor: 1.82 }],
    groups: ['meat'],
    searchTerm: 'chicken thighs',
  }),
  ing('chicken_breast', 'Boneless chicken breast', 'Meat & Seafood', 'lb', '1.5 lb pack', 1.5, 6.99, {
    extraPacks: [{ label: '3 lb family pack', size: 3, priceFactor: 1.85 }],
    groups: ['meat'],
    searchTerm: 'chicken breast',
  }),
  ing('ground_turkey', 'Ground turkey (93% lean)', 'Meat & Seafood', 'lb', '1.25 lb pack', 1.25, 6.49, {
    groups: ['meat'],
    searchTerm: 'ground turkey',
  }),
  ing('ground_beef', 'Ground beef (85% lean)', 'Meat & Seafood', 'lb', '1 lb pack', 1, 5.99, {
    groups: ['meat'],
    searchTerm: 'ground beef',
  }),
  ing('beef_stew', 'Beef stew meat', 'Meat & Seafood', 'lb', '1.5 lb pack', 1.5, 8.99, {
    groups: ['meat'],
    searchTerm: 'stew beef',
  }),
  ing('flank_steak', 'Flank steak', 'Meat & Seafood', 'lb', '1 lb pack', 1, 9.99, {
    groups: ['meat'],
    searchTerm: 'flank steak',
  }),
  ing('salmon', 'Salmon fillet', 'Meat & Seafood', 'lb', '1 lb fillet', 1, 10.99, {
    allergens: ['fish'],
    groups: ['fish'],
    searchTerm: 'salmon',
  }),
  ing('white_fish', 'Cod fillets', 'Meat & Seafood', 'lb', '1 lb fillets', 1, 8.99, {
    allergens: ['fish'],
    groups: ['fish'],
    searchTerm: 'cod fish',
  }),
  ing('shrimp', 'Raw shrimp, peeled', 'Meat & Seafood', 'lb', '1 lb bag', 1, 8.49, {
    allergens: ['shellfish'],
    groups: ['shellfish'],
    searchTerm: 'shrimp',
  }),
  ing('tuna', 'Canned tuna in water', 'Meat & Seafood', 'can', '5 oz can', 1, 1.79, {
    allergens: ['fish'],
    groups: ['fish'],
    searchTerm: 'canned tuna',
  }),
  ing('turkey_deli', 'Sliced turkey breast', 'Meat & Seafood', 'oz', '9 oz package', 9, 5.49, {
    groups: ['meat'],
    searchTerm: 'deli turkey',
  }),
  ing('tofu', 'Firm tofu', 'Meat & Seafood', 'oz', '14 oz block', 14, 2.49, {
    allergens: ['soy'],
    searchTerm: 'tofu',
  }),

  // Dairy & Eggs
  ing('eggs', 'Large eggs', 'Dairy & Eggs', 'each', '12 ct', 12, 4.49, {
    extraPacks: [{ label: '18 ct', size: 18, priceFactor: 1.38 }],
    allergens: ['eggs'],
    groups: ['egg'],
    searchTerm: 'eggs',
  }),
  ing('milk', 'Whole milk', 'Dairy & Eggs', 'cup', '1 gallon (16 cups)', 16, 3.99, {
    extraPacks: [{ label: 'half gallon (8 cups)', size: 8, priceFactor: 0.58 }],
    allergens: ['milk'],
    groups: ['dairy'],
    searchTerm: 'milk',
  }),
  ing('greek_yogurt', 'Plain Greek yogurt', 'Dairy & Eggs', 'cup', '32 oz tub (about 4 cups)', 4, 5.49, {
    allergens: ['milk'],
    groups: ['dairy'],
    searchTerm: 'greek yogurt',
  }),
  ing('cheddar_cheese', 'Cheddar cheese block', 'Dairy & Eggs', 'cup', '8 oz block (about 2 cups)', 2, 3.49, {
    allergens: ['milk'],
    groups: ['dairy'],
    searchTerm: 'cheddar cheese',
  }),
  ing('mozzarella', 'Mozzarella block', 'Dairy & Eggs', 'cup', '8 oz block (about 2 cups)', 2, 3.49, {
    allergens: ['milk'],
    groups: ['dairy'],
    searchTerm: 'mozzarella',
  }),
  ing('cottage_cheese', 'Cottage cheese', 'Dairy & Eggs', 'cup', '16 oz tub (about 2 cups)', 2, 4.29, {
    allergens: ['milk'],
    groups: ['dairy'],
    searchTerm: 'cottage cheese',
  }),
  ing('cream_cheese', 'Cream cheese', 'Dairy & Eggs', 'oz', '8 oz block', 8, 2.99, {
    allergens: ['milk'],
    groups: ['dairy'],
    searchTerm: 'cream cheese',
  }),
  ing('ricotta', 'Ricotta cheese', 'Dairy & Eggs', 'oz', '15 oz tub', 15, 4.49, {
    allergens: ['milk'],
    groups: ['dairy'],
    searchTerm: 'ricotta',
  }),
  ing('butter', 'Unsalted butter', 'Dairy & Eggs', 'tbsp', '1 lb box (4 sticks, 32 tbsp)', 32, 4.99, {
    allergens: ['milk'],
    groups: ['dairy'],
    searchTerm: 'butter',
  }),

  // Bakery
  ing('bread', 'Whole-wheat sandwich bread', 'Bakery', 'slice', '20 oz loaf (16 slices)', 16, 3.99, {
    allergens: ['gluten'],
    searchTerm: 'bread',
  }),
  ing('buns', 'Burger buns', 'Bakery', 'each', '8 ct buns', 8, 3.99, {
    allergens: ['gluten'],
    searchTerm: 'burger buns',
  }),
  ing('flour_tortillas', 'Soft flour tortillas', 'Bakery', 'each', '10 ct soft tortillas', 10, 3.99, {
    allergens: ['gluten'],
    searchTerm: 'flour tortillas',
  }),
  ing('corn_tortillas', 'Corn tortillas', 'Bakery', 'each', '24 ct corn tortillas', 24, 4.49, {
    searchTerm: 'corn tortillas',
  }),

  // Pantry
  ing('oats', 'Old-fashioned oats', 'Pantry', 'oz', '18 oz canister', 18, 3.49, { searchTerm: 'oats' }),
  ing('rice', 'Long-grain white rice', 'Pantry', 'cup', '2 lb bag (about 5 cups)', 5, 3.49, {
    extraPacks: [{ label: '5 lb bag (about 12.5 cups)', size: 12.5, priceFactor: 2.15 }],
    searchTerm: 'rice',
  }),
  ing('pasta', 'Penne pasta', 'Pantry', 'oz', '16 oz box', 16, 1.99, {
    extraPacks: [{ label: '32 oz box', size: 32, priceFactor: 1.85 }],
    allergens: ['gluten'],
    searchTerm: 'pasta',
  }),
  ing('spaghetti', 'Spaghetti', 'Pantry', 'oz', '16 oz box', 16, 1.79, {
    extraPacks: [{ label: '32 oz box', size: 32, priceFactor: 1.85 }],
    allergens: ['gluten'],
    searchTerm: 'spaghetti',
  }),
  ing('ziti', 'Ziti pasta', 'Pantry', 'oz', '16 oz box', 16, 1.99, {
    allergens: ['gluten'],
    searchTerm: 'ziti',
  }),
  ing('orzo', 'Orzo pasta', 'Pantry', 'oz', '16 oz box', 16, 2.29, {
    allergens: ['gluten'],
    searchTerm: 'orzo',
  }),
  ing('couscous', 'Couscous', 'Pantry', 'oz', '10 oz box', 10, 2.49, {
    allergens: ['gluten'],
    searchTerm: 'couscous',
  }),
  ing('barley', 'Pearl barley', 'Pantry', 'oz', '16 oz bag', 16, 2.79, {
    allergens: ['gluten'],
    searchTerm: 'barley',
  }),
  ing('black_beans', 'Canned black beans', 'Pantry', 'can', '15 oz can', 1, 1.39, { searchTerm: 'black beans' }),
  ing('chickpeas', 'Canned chickpeas', 'Pantry', 'can', '15 oz can', 1, 1.39, { searchTerm: 'chickpeas' }),
  ing('white_beans', 'Canned white beans', 'Pantry', 'can', '15 oz can', 1, 1.49, { searchTerm: 'white beans' }),
  ing('lentils', 'Dry brown lentils', 'Pantry', 'oz', '16 oz bag', 16, 2.49, { searchTerm: 'lentils' }),
  ing('diced_tomatoes', 'Canned diced tomatoes', 'Pantry', 'can', '14.5 oz can', 1, 1.59, { searchTerm: 'diced tomatoes' }),
  ing('crushed_tomatoes', 'Canned crushed tomatoes', 'Pantry', 'can', '15 oz can', 1, 1.79, { searchTerm: 'crushed tomatoes' }),
  ing('marinara', 'Marinara sauce', 'Pantry', 'oz', '24 oz jar', 24, 3.49, { searchTerm: 'marinara' }),
  ing('tomato_soup', 'Tomato soup', 'Pantry', 'can', '10.75 oz can', 1, 1.79, { searchTerm: 'tomato soup' }),
  ing('salsa', 'Chunky salsa', 'Pantry', 'cup', '16 oz jar (about 2 cups)', 2, 3.29, { searchTerm: 'salsa' }),
  ing('corn', 'Canned corn', 'Pantry', 'can', '15 oz can', 1, 1.29, { searchTerm: 'corn' }),
  ing('coconut_milk', 'Canned coconut milk', 'Pantry', 'can', '13.5 oz can', 1, 2.29, { searchTerm: 'coconut milk' }),
  ing('vegetable_broth', 'Vegetable broth', 'Pantry', 'oz', '32 oz carton', 32, 2.79, { searchTerm: 'vegetable broth' }),
  ing('chicken_broth', 'Chicken broth', 'Pantry', 'oz', '32 oz carton', 32, 2.99, { groups: ['meat'], searchTerm: 'chicken broth' }),
  ing('beef_broth', 'Beef broth', 'Pantry', 'oz', '32 oz carton', 32, 3.19, { groups: ['meat'], searchTerm: 'beef broth' }),
  ing('tomato_paste', 'Tomato paste', 'Pantry', 'oz', '6 oz can', 6, 1.09, { searchTerm: 'tomato paste' }),
  ing('peanut_butter', 'Peanut butter', 'Pantry', 'oz', '16 oz jar', 16, 3.99, {
    allergens: ['peanuts'],
    searchTerm: 'peanut butter',
  }),
  ing('honey', 'Honey', 'Pantry', 'oz', '12 oz bottle', 12, 5.49, { groups: ['honey'], searchTerm: 'honey' }),
  ing('soy_sauce', 'Soy sauce', 'Pantry', 'oz', '15 oz bottle', 15, 3.29, {
    allergens: ['soy', 'gluten'],
    searchTerm: 'soy sauce',
  }),
  ing('olive_oil', 'Olive oil', 'Pantry', 'tbsp', '16.9 fl oz bottle (about 33 tbsp)', 33, 8.99, {
    extraPacks: [{ label: '8.5 fl oz bottle (about 16 tbsp)', size: 16, priceFactor: 0.55 }],
    searchTerm: 'olive oil',
  }),
  ing('mayo', 'Mayonnaise', 'Pantry', 'tbsp', '8 oz jar (about 15 tbsp)', 15, 3.49, {
    allergens: ['eggs'],
    groups: ['egg'],
    searchTerm: 'mayonnaise',
  }),
  ing('breadcrumbs', 'Plain breadcrumbs', 'Pantry', 'oz', '15 oz canister', 15, 3.29, {
    allergens: ['gluten'],
    searchTerm: 'breadcrumbs',
  }),
  ing('taco_seasoning', 'Taco seasoning', 'Pantry', 'tsp', '1 oz packet (about 6 tsp)', 6, 1.29, { searchTerm: 'taco seasoning' }),
  ing('curry_powder', 'Curry powder', 'Pantry', 'tsp', '2 oz jar (about 12 tsp)', 12, 4.49, { searchTerm: 'curry powder' }),
  ing('paprika', 'Paprika', 'Pantry', 'tsp', '2 oz jar (about 12 tsp)', 12, 3.99, { searchTerm: 'paprika' }),
  ing('chili_powder', 'Chili powder', 'Pantry', 'tsp', '2.5 oz jar (about 14 tsp)', 14, 3.99, { searchTerm: 'chili powder' }),
  ing('dried_oregano', 'Dried oregano', 'Pantry', 'tsp', '0.75 oz jar (about 9 tsp)', 9, 3.49, { searchTerm: 'oregano' }),
  ing('cinnamon', 'Ground cinnamon', 'Pantry', 'tsp', '2.5 oz jar (about 18 tsp)', 18, 3.99, { searchTerm: 'cinnamon' }),
  // Many Thai red curry pastes contain shrimp paste, so treat the jar as shellfish by default.
  ing('red_curry_paste', 'Red curry paste (check for shrimp paste)', 'Pantry', 'tbsp', '4 oz jar (about 8 tbsp)', 8, 3.49, {
    allergens: ['shellfish'],
    groups: ['shellfish'],
    searchTerm: 'red curry paste',
  }),
  ing('pancake_mix', 'Dry pancake mix', 'Pantry', 'oz', '32 oz box', 32, 4.49, {
    allergens: ['gluten'],
    searchTerm: 'pancake mix',
  }),

  // Frozen
  ing('frozen_berries', 'Frozen mixed berries', 'Frozen', 'lb', '16 oz bag', 1, 4.49, { searchTerm: 'frozen berries' }),
  ing('frozen_peas_carrots', 'Frozen peas & carrots', 'Frozen', 'cup', '16 oz bag (about 3.5 cups)', 3.5, 2.49, { searchTerm: 'frozen peas' }),
  ing('frozen_stir_fry_veg', 'Frozen stir-fry vegetables', 'Frozen', 'lb', '16 oz bag', 1, 3.29, { searchTerm: 'stir fry vegetables' }),
  ing('frozen_butternut_squash', 'Frozen cubed butternut squash', 'Frozen', 'oz', '12 oz bag', 12, 3.29, { searchTerm: 'butternut squash' }),

  // Snacks & Drinks
  ing('hummus', 'Classic hummus', 'Snacks & Drinks', 'cup', '10 oz tub (about 1.25 cups)', 1.25, 3.99, {
    allergens: ['sesame'],
    searchTerm: 'hummus',
  }),
];

// ---------------------------------------------------------------------------
// Generated catalog: 20,000 extra grocery items built at module load from the
// compact seed lists in shared/extraSeeds*.ts. These carry estimated prices
// only; shared/priceEngine.ts resolves them as estimates, not real prices.
// ---------------------------------------------------------------------------

const EXTRA_INGREDIENTS: Ingredient[] = buildExtraIngredients({
  names: CORE_INGREDIENTS.map((item) => item.name),
  ids: CORE_INGREDIENTS.map((item) => item.id),
});

/** Full catalog: the hand-written staples plus the generated grocery items. */
export const INGREDIENTS: Ingredient[] = [...CORE_INGREDIENTS, ...EXTRA_INGREDIENTS];

/** Number of hand-written staple ingredients that come before the generated items. */
export const CORE_INGREDIENT_COUNT = CORE_INGREDIENTS.length;

export const INGREDIENT_BY_ID: Record<string, Ingredient> = Object.fromEntries(
  INGREDIENTS.map((i) => [i.id, i]),
);

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

export const DAY_MS = 86_400_000;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function hash32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hashUnit(input: string): number {
  return hash32(input) / 4_294_967_296;
}

export interface WeekInfo {
  weekKey: string;
  weekStart: string;
  weekEnd: string;
  weekEndMs: number;
}

/** Weekly deals run Monday through Sunday (UTC), so a demo always has active deals. */
export function getWeekInfo(now: Date): WeekInfo {
  const day = now.getUTCDay(); // 0 = Sunday
  const daysUntilSunday = (7 - day) % 7;
  const endOfDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilSunday, 23, 59, 59, 999),
  );
  const startOfDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilSunday - 6, 0, 0, 0, 0),
  );
  return {
    weekKey: startOfDay.toISOString().slice(0, 10),
    weekStart: startOfDay.toISOString(),
    weekEnd: endOfDay.toISOString(),
    weekEndMs: endOfDay.getTime(),
  };
}

export function isDealActive(deal: Deal, now: Date): boolean {
  if (!deal.endDate) return true; // live sources may not publish an end date
  const end = new Date(deal.endDate).getTime();
  return Number.isFinite(end) && end > now.getTime();
}

export function normalizeSearch(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function searchIngredients(query: string): Ingredient[] {
  const q = normalizeSearch(query);
  if (!q) return [];
  const tokens = q.split(' ').filter(Boolean);
  return INGREDIENTS.filter((ingredient) => {
    const haystack = `${ingredient.name} ${ingredient.searchTerm ?? ''} ${ingredient.section}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

/** Used by tests and UI guards: make sure group metadata is valid for every ingredient. */
export function validateIngredientGroups(): string[] {
  const allowed = new Set(INGREDIENT_GROUPS);
  const groupAllergens: Partial<Record<string, Allergen>> = {
    fish: 'fish',
    shellfish: 'shellfish',
    dairy: 'milk',
    egg: 'eggs',
  };
  const errors: string[] = [];
  for (const ingredient of INGREDIENTS) {
    for (const group of ingredient.groups) {
      if (!allowed.has(group)) errors.push(`${ingredient.id} has unknown group ${group}`);
      const required = groupAllergens[group];
      if (required && !ingredient.allergens.includes(required)) {
        errors.push(`${ingredient.id} is in group ${group} but is missing allergen ${required}`);
      }
    }
    if (ingredient.groups.includes('plant') && ingredient.groups.some((group) => group !== 'plant')) {
      errors.push(`${ingredient.id} is marked plant plus an animal group`);
    }
  }
  return errors;
}

export const ALL_STORES: StoreInfo[] = STORES;
