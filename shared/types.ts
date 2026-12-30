// Shared types used by both the browser app and the Node server.

export const ALLERGENS = [
  'milk',
  'eggs',
  'fish',
  'shellfish',
  'tree_nuts',
  'peanuts',
  'gluten',
  'soy',
  'sesame',
] as const;
export type Allergen = (typeof ALLERGENS)[number];
export const ALLERGEN_LABELS: Record<Allergen, string> = {
  milk: 'Milk',
  eggs: 'Eggs',
  fish: 'Fish',
  shellfish: 'Shellfish',
  tree_nuts: 'Tree nuts',
  peanuts: 'Peanuts',
  gluten: 'Gluten',
  soy: 'Soy',
  sesame: 'Sesame',
};

export const DIETS = ['vegetarian', 'vegan', 'pescatarian', 'gluten_free', 'dairy_free', 'high_protein'] as const;
export type Diet = (typeof DIETS)[number];
export const DIET_LABELS: Record<Diet, string> = {
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  pescatarian: 'Pescatarian',
  gluten_free: 'Gluten-free',
  dairy_free: 'Dairy-free',
  high_protein: 'High protein',
};

export const APPLIANCES = [
  'stove',
  'oven',
  'microwave',
  'air_fryer',
  'rice_cooker',
  'slow_cooker',
  'pressure_cooker',
  'blender',
  'toaster_oven',
] as const;
export type Appliance = (typeof APPLIANCES)[number];
export const APPLIANCE_LABELS: Record<Appliance, string> = {
  stove: 'Stove',
  oven: 'Oven',
  microwave: 'Microwave',
  air_fryer: 'Air fryer',
  rice_cooker: 'Rice cooker',
  slow_cooker: 'Slow cooker',
  pressure_cooker: 'Pressure cooker',
  blender: 'Blender',
  toaster_oven: 'Toaster oven',
};

export const CUISINES = [
  'Mexican',
  'Italian',
  'American',
  'Mediterranean',
  'East Asian',
  'South Asian',
  'Thai',
  'Comfort',
] as const;
export type Cuisine = (typeof CUISINES)[number];

export const APPETITES = ['light', 'normal', 'hearty'] as const;
export type Appetite = (typeof APPETITES)[number];
export const APPETITE_LABELS: Record<Appetite, string> = {
  light: 'Light',
  normal: 'Normal',
  hearty: 'Hearty',
};
/** Portion factor for each person at each meal. Normal is one serving. */
export const APPETITE_FACTORS: Record<Appetite, number> = {
  light: 0.75,
  normal: 1,
  hearty: 1.5,
};

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};
export const MEAL_TYPE_ORDER: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export type GrocerySection =
  | 'Produce'
  | 'Meat & Seafood'
  | 'Dairy & Eggs'
  | 'Bakery'
  | 'Pantry'
  | 'Frozen'
  | 'Snacks & Drinks';
export const SECTION_ORDER: GrocerySection[] = [
  'Produce',
  'Meat & Seafood',
  'Dairy & Eggs',
  'Bakery',
  'Pantry',
  'Frozen',
  'Snacks & Drinks',
];

export const INGREDIENT_GROUPS = ['meat', 'fish', 'shellfish', 'dairy', 'egg', 'honey', 'plant'] as const;
export type IngredientGroup = (typeof INGREDIENT_GROUPS)[number];

/** How a price or plan total is sourced: all real data, a mix, or all estimates. */
export type DataMode = 'real' | 'mixed' | 'estimate' | 'live';
export type DealType = 'weekly_ad' | 'digital_coupon' | 'member_price' | 'rollback' | 'price_drop' | 'regular_price';
export const DEAL_TYPE_LABELS: Record<DealType, string> = {
  weekly_ad: 'Weekly ad',
  digital_coupon: 'Digital coupon',
  member_price: 'Member price',
  rollback: 'Rollback',
  price_drop: 'Observed price drop',
  regular_price: 'Regular price',
};

export type PriceSourceKind = 'bls' | 'wholefoods' | 'wegmans' | 'openprices' | 'kroger' | 'estimate';

/** Where one ingredient price comes from, shown next to the price in the app. */
export interface PriceEvidence {
  kind: PriceSourceKind;
  /** Full source name, for example "U.S. BLS average - Eggs". */
  label: string;
  /** Short chip label, for example "BLS avg" or "Estimate". */
  short: string;
  /** How the number was converted to the catalog unit, with a date. */
  detail: string;
  observedAt: string;
  url: string;
  scope: 'national' | 'chain' | 'store';
  estimate: boolean;
}

export type DealMode = 'observed' | 'live';

export interface PriceTrend {
  id: string;
  name: string;
  unit: string;
  latestPrice: number;
  latestMonth: string;
  change12mPct: number | null;
  source: string;
  url: string;
}

export interface PriceSourceStatus {
  id: PriceSourceKind | 'ai';
  name: string;
  url: string;
  note: string;
  updatedAt?: string;
  ok: boolean;
  detail?: string;
}

/** Real offer book for the selected stores, built by the price engine. */
export interface PriceBookData {
  fetchedAt: string;
  generatedAt: string;
  offers: Record<string, Record<string, StoreOffer>>;
  deals: Deal[];
  trends: PriceTrend[];
  sources: PriceSourceStatus[];
  coverage: { realOffers: number; estimateOffers: number; totalOffers: number };
}

export type SourceTier = 'official-api' | 'approval' | 'none';
export type FridgeSpace = 'small' | 'medium' | 'large';
export type PricingStrategy = 'auto' | 'single' | 'split';

export interface ListStrategy {
  mode: PricingStrategy;
  singleStoreId?: string;
}

export interface Settings {
  budget: number;
  budgetPeriod: 'week' | 'trip';
  people: number;
  days: number;
  mealsPerDay: number;
  /** How much each person eats at each meal: Light (0.75x), Normal (1x), or Hearty (1.5x). */
  appetite: Appetite;
  appliances: Appliance[];
  fridgeSpace: FridgeSpace;
  diets: Diet[];
  allergies: Allergen[];
  dislikes: string[];
  skill: 1 | 2 | 3;
  maxTime: number; // minutes; 0 means no limit
  cuisines: Cuisine[];
  atHome: string[];
  reuseLeftovers: boolean;
  listStrategy: ListStrategy;
}

export interface StoreInfo {
  id: string;
  name: string;
  shortName: string;
  monogram: string;
  color: string;
  adUrl: string;
  sourceTier: SourceTier;
  sourceLabel: string;
  sourceNote: string;
  sourceUrl: string;
  membership?: string;
  loyalty?: string;
  dealsStyle: 'standard' | 'light' | 'none';
  liveConnector?: boolean;
}

export interface NearbyStore {
  storeId: string;
  distanceMiles: number;
  placeName?: string;
}

export interface NearbyResponse {
  zip: string;
  place?: string;
  state?: string;
  lat?: number;
  lon?: number;
  stores: NearbyStore[];
  source: 'osm' | 'fallback' | 'kroger-api';
  fetchedAt: string;
  message?: string;
}

export interface IngredientPack {
  label: string;
  size: number;
  priceFactor?: number; // relative to the ingredient base price
}

export interface Ingredient {
  id: string;
  name: string;
  section: GrocerySection;
  unit: string;
  basePackLabel: string;
  basePackSize: number;
  basePrice: number;
  extraPacks?: IngredientPack[];
  allergens: Allergen[];
  groups: IngredientGroup[];
  searchTerm?: string;
}

export interface RecipeIngredient {
  ingredientId: string;
  qty: number;
  note?: string;
}

export interface RecipeStep {
  text: string;
  timerSeconds?: number;
  timerLabel?: string;
}

export const RECIPE_PICTURES = [
  // One dedicated photo per generated dish style (63 in all, each named for its style).
  'skillet',
  'sheet_pan',
  'stew',
  'soup',
  'curry',
  'pasta_toss',
  'pasta_bake',
  'casserole',
  'stir_fry',
  'fried_rice',
  'tacos',
  'burrito_bowl',
  'pilaf',
  'risotto',
  'noodle_soup',
  'air_fryer',
  'baked_potato',
  'stuffed_pepper',
  'skewers',
  'foil_pack',
  'meatballs',
  'chili',
  'slow_cooker',
  'pressure_cooker',
  'rice_cooker',
  'microwave',
  'quesadilla',
  'grain_bowl',
  'skillet_pasta',
  'warm_salad',
  'tortilla_pizza',
  'green_salad',
  'grain_salad',
  'pasta_salad',
  'sandwich',
  'wrap',
  'hummus_plate',
  'snack_plate',
  'dinner_board',
  'toast_plate',
  'stovetop_oatmeal',
  'microwave_oatmeal',
  'overnight_oats',
  'baked_oatmeal',
  'yogurt_parfait',
  'yogurt_bowl',
  'cottage_bowl',
  'fruit_bowl',
  'breakfast_smoothie',
  'eggs',
  'omelet',
  'frittata',
  'microwave_eggs',
  'breakfast_hash',
  'hash_eggs',
  'breakfast_burrito',
  'breakfast_sandwich',
  'rice_porridge',
  'baked_eggs',
  'energy_bites',
  'breakfast_sheet_pan',
  'pancakes',
  'french_toast',
  // Photos for hand-written classics that do not match a generated style.
  'savory_porridge',
  'tuna_bean_salad',
  'white_bean_salad',
  'egg_melt',
  'cottage_toast',
  'veggie_fajitas',
  'lemon_chicken_sheet_pan',
  'air_fryer_salmon',
  'air_fryer_shrimp',
  'chicken_fajitas',
  'fish_chips',
  'apple_pb',
  'crispy_chickpeas',
  'nachos',
] as const;
export type RecipePicture = (typeof RECIPE_PICTURES)[number];

/** Extra facts about a generated recipe, used for variety checks and browsing. */
export interface RecipeGeneration {
  format: string;
  hero: string;
  kit: string;
  side: string;
  extraVeg?: string;
  base?: string;
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  mealType: MealType;
  cuisines: Cuisine[];
  appliances: Appliance[];
  skill: 1 | 2 | 3;
  activeMin: number;
  totalMin: number;
  baseServings: number;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  tip?: string;
  leftoverFriendly?: boolean;
  highProtein?: boolean;
  tone?: number;
  /** Photo key: the app shows /recipes/<picture>.jpg for this recipe. */
  picture?: RecipePicture;
  /** Set on generated recipes only. Classic recipes leave it undefined. */
  generated?: RecipeGeneration;
}

export interface PackOption {
  label: string;
  size: number;
  regularPrice: number;
  salePrice: number;
}

export interface DealRequirement {
  membership?: string;
  appCoupon?: boolean;
  appName?: string;
  minQty?: number;
  note?: string;
}

export interface Deal {
  id: string;
  storeId: string;
  ingredientId: string | null;
  productName: string;
  packLabel: string;
  packSize: number;
  unit: string;
  regularPrice: number;
  salePrice: number;
  savings: number;
  savingsPct: number;
  dealType: DealType;
  endDate: string | null;
  lastCheckedAt: string;
  requirements: DealRequirement;
  mode: DealMode;
  weekKey: string;
  source: {
    label: string;
    url?: string;
    kind: 'open-data' | 'official-api' | 'authorized-feed';
  };
  productId?: string;
  productUrl?: string;
  imageUrl?: string;
  note?: string;
}

export interface StoreOffer {
  storeId: string;
  ingredientId: string;
  packs: PackOption[];
  deal: Deal | null;
  evidence?: PriceEvidence;
}

export interface PricedPackLine {
  packLabel: string;
  packageSize: number;
  units: number;
  unitRegularPrice: number;
  unitPrice: number;
  regularTotal: number;
  total: number;
  savings: number;
  dealApplied: boolean;
  minQty?: number;
}

export interface PricedNeed {
  ingredientId: string;
  storeId: string;
  needQty: number;
  unit: string;
  lines: PricedPackLine[];
  total: number;
  regularTotal: number;
  savings: number;
  dealApplied: boolean;
  deal: Deal | null;
  boughtQty: number;
  extraQty: number;
  complete: boolean;
  evidence?: PriceEvidence;
}

export type PriceBasis = 'baseline' | 'chain' | 'store' | 'mixed';

export interface StoreSingleOption {
  storeId: string;
  total: number;
  regularTotal: number;
  savings: number;
  lines: PricedNeed[];
  missing: string[];
  complete: boolean;
  /** baseline = shared US/reference prices, chain = chain-wide prices, store = local shelf observations. */
  basis: PriceBasis;
  /** Number of priced items that use chain- or store-specific prices. */
  specificItems: number;
}

export interface SplitOption {
  pair: [string, string];
  total: number;
  regularTotal: number;
  savings: number;
  lines: PricedNeed[];
  missing: string[];
  storeTotals: Record<string, number>;
  itemCounts: Record<string, number>;
}

export interface ComparisonSelected {
  kind: 'single' | 'split';
  total: number;
  regularTotal: number;
  savings: number;
  lines: PricedNeed[];
  storesUsed: string[];
  single?: StoreSingleOption;
  split?: SplitOption;
}

export interface ComparisonResult {
  strategy: PricingStrategy;
  preferredSingleStoreId?: string;
  singles: StoreSingleOption[];
  bestSingle: StoreSingleOption | null;
  bestSplit: SplitOption | null;
  selected: ComparisonSelected | null;
  autoBest: { kind: 'single' | 'split'; total: number; savings: number; storesUsed: string[] } | null;
  cheapestSingleTotal: number | null;
  cheapestOverallTotal: number | null;
  splitBeatsSingle: boolean;
}

export interface PlanSlot {
  id: string;
  day: number;
  mealType: MealType;
  recipeId: string | null;
  kind: 'cook' | 'leftover';
  leftoverFromSlotId?: string;
  coversLeftoverSlotId?: string;
}

export interface MealPlan {
  slots: PlanSlot[];
  seed: number;
  generatedAt: string;
}

export interface PlanIssue {
  code: 'no_option' | 'empty_library' | 'no_store' | 'over_budget' | 'no_pricing';
  slotId?: string;
  mealType?: MealType;
  message: string;
}

export interface RecipeBatch {
  recipeId: string;
  slots: PlanSlot[];
  totalServings: number;
  batches: number;
  costPerServing: number;
  totalEstimatedCost: number;
}

export interface SlotView {
  slot: PlanSlot;
  recipe: Recipe | null;
  estCost: number;
  timeMin: number;
  activeMin: number;
  dealIngredientIds: string[];
  isLeftover: boolean;
  leftoverSourceName?: string;
  leftoverTargetName?: string;
}

export interface DaySummary {
  day: number;
  slots: SlotView[];
  cost: number;
  timeMin: number;
}

export interface GroceryItemView {
  key: string;
  ingredientId: string;
  name: string;
  section: GrocerySection;
  unit: string;
  needQty: number;
  boughtQty: number;
  extraQty: number;
  packages: PricedPackLine[];
  total: number;
  regularTotal: number;
  savings: number;
  dealApplied: boolean;
  deal: Deal | null;
  evidence: PriceEvidence;
}

export interface GroceryStoreGroup {
  storeId: string;
  sections: Array<{ section: GrocerySection; items: GroceryItemView[] }>;
  total: number;
  regularTotal: number;
  savings: number;
}

export interface BudgetStatus {
  budget: number;
  priced: boolean; // false when no store option can price the whole list
  total: number;
  difference: number; // budget minus total; negative when over
  over: boolean;
  shortfall: number;
  closestOption: number;
  autoCheapest: number | null;
  autoCheapestKind: 'single' | 'split' | null;
}

export interface PlanEvaluation {
  slots: SlotView[];
  days: DaySummary[];
  batches: RecipeBatch[];
  needs: Array<{ ingredientId: string; qty: number; unit: string }>;
  atHomeUsed: string[];
  grocery: GroceryStoreGroup[];
  comparison: ComparisonResult;
  total: number;
  regularTotal: number;
  totalSaved: number;
  dealsUsed: number;
  budget: BudgetStatus;
  totalTimeMin: number;
  activeTimeMin: number;
  leftoverCount: number;
  cookedMeals: number;
  mealCount: number;
  issues: PlanIssue[];
  lastCheckedAt: string;
  dataMode: DataMode;
  priceBasis: {
    realItems: number;
    estimateItems: number;
    totalItems: number;
    realCost: number;
    estimateCost: number;
  };
}

export interface SwapCandidate {
  recipe: Recipe;
  costPerServing: number;
  timeMin: number;
  dealIngredientIds: string[];
  extraMeals: number; // cooked lunch added when a leftover link is broken
  projectedTotal?: number;
}

export interface ShareItem {
  name: string;
  packageText: string;
  needText: string;
  total: number;
  regularTotal: number;
  dealText?: string;
  checked: boolean;
}

export interface ShareSection {
  name: string;
  items: ShareItem[];
}

export interface ShareStore {
  storeId: string;
  name: string;
  monogram: string;
  color: string;
  total: number;
  sections: ShareSection[];
}

export interface SharePayload {
  title: string;
  subtitle: string;
  total: number;
  saved: number;
  budgetText: string;
  dataMode: DataMode;
  checkedCount: number;
  itemCount: number;
  stores: ShareStore[];
  safetyNote: string;
  sharedAt: string;
}

export interface ShareRecord extends SharePayload {
  id: string;
  createdAt: string;
}

export interface KrogerLiveResult {
  configured: boolean;
  zip: string;
  stores: Array<{ locationId: string; name: string; address: string }>;
  products: Deal[];
  fetchedAt: string;
  message?: string;
}

export interface SourcesStatus {
  priceUpdatedAt: string;
  priceGeneratedAt: string;
  priceCoverage: { realIngredients: number; estimatedIngredients: number; totalIngredients: number };
  priceSources: PriceSourceStatus[];
  krogerConfigured: boolean;
  aiConfigured: boolean;
  aiChefName?: string;
  lastCheckedAt: string;
}
