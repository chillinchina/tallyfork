import type { Allergen, GrocerySection, Ingredient, IngredientGroup } from './types';
import {
  CANNED_GOODS,
  DRIED_PRODUCE,
  FRESH_PRODUCE,
  FROZEN_PRODUCE,
  PICKLED_GOODS,
  PRECUT_PRODUCE,
} from './extraSeedsProduce';
import {
  BREAD_NAMES,
  BUTTER_NAMES,
  CANNED_SEAFOOD,
  CHEESE_CRUMBLE,
  CHEESE_HARD,
  CHEESE_SOFT,
  CREAM_NAMES,
  EGG_NAMES,
  FISH_GROUP,
  FLATBREAD_NAMES,
  GAME_GROUP,
  ICE_CREAM_FLAVORS,
  MEAT_GROUPS,
  MILK_NAMES,
  PLANT_MILK_NAMES,
  PLANT_PROTEIN,
  ROLL_NAMES,
  SHELLFISH_GROUP,
  YOGURT_FLAVORS,
  YOGURT_STYLES,
} from './extraSeedsGrocery';
import {
  ASIAN_SAUCES,
  BAKING_MIX_NAMES,
  BBQ_MARINADES,
  BROTH_NAMES,
  CHOCOLATE_NAMES,
  DRESSING_NAMES,
  DRIED_LEGUME_TYPES,
  EXTRACT_NAMES,
  FILLED_PASTA_NAMES,
  FLOUR_NAMES,
  GRAIN_NAMES,
  GROUND_SPICES,
  HOT_SAUCES,
  LATIN_SAUCES,
  LEAVENER_NAMES,
  LEGUME_TYPES,
  MAYO_AIOLI,
  MUSTARDS,
  NOODLE_NAMES,
  OLIVE_OIL_ORIGINS,
  OTHER_OILS,
  PASTA_SAUCES,
  PASTA_SHAPES,
  RELISHES,
  SIMMER_SAUCES,
  SOUP_NAMES,
  SPICE_BLENDS,
  SPICE_EXTRA_NAMES,
  SUGAR_NAMES,
  VINEGAR_NAMES,
  WHOLE_SPICES,
} from './extraSeedsPantry';
import {
  BAR_FLAVORS,
  BAR_FORMS,
  CHIP_BASES,
  CHIP_FLAVORS,
  COFFEE_BLEND_NAMES,
  COFFEE_ORIGINS,
  COFFEE_ROASTS,
  COOKIE_TYPES,
  CRACKER_TYPES,
  DIP_NAMES,
  DRINK_MIX_NAMES,
  FROZEN_BREAKFAST_NAMES,
  FROZEN_DESSERT_NAMES,
  FROZEN_DOUGH_NAMES,
  FROZEN_MEAL_NAMES,
  FROZEN_PIZZA_NAMES,
  FROZEN_POTATO_NAMES,
  FROZEN_SNACK_NAMES,
  FRUIT_SNACK_NAMES,
  GRANOLA_NAMES,
  HONEY_SOURCES,
  JAM_FRUITS,
  JUICE_NAMES,
  MARMALADE_NAMES,
  NUT_BUTTER_NAMES,
  NUT_NAMES,
  POPCORN_NAMES,
  PRETZEL_NAMES,
  SEED_NAMES,
  SODA_NAMES,
  SPARKLING_FLAVORS,
  SYRUP_SWEETENER_NAMES,
  TEA_NAMES,
  TRAIL_MIX_NAMES,
} from './extraSeedsSnacks';
import {
  CANDY_NAMES,
  CEREAL_NAMES,
  CHOCOLATE_COVERED_ITEMS,
  CHOCOLATE_FORMS,
  CHOCOLATE_PERCENTS,
  CREAM_SOUP_NAMES,
  EXTRA_BAR_FORMS,
  EXTRA_CHIP_FLAVORS,
  EXTRA_COFFEE_ORIGINS,
  EXTRA_COOKIE_TYPES,
  EXTRA_CRACKER_TYPES,
  EXTRA_DIP_NAMES,
  EXTRA_FROZEN_BREAKFAST_2,
  EXTRA_FROZEN_DESSERTS_2,
  EXTRA_FROZEN_MEAL_NAMES,
  EXTRA_FROZEN_MEALS_2,
  EXTRA_FROZEN_POTATOES_2,
  EXTRA_FROZEN_PRODUCE,
  EXTRA_FROZEN_PRODUCE_2,
  EXTRA_FROZEN_SNACKS_2,
  EXTRA_HARD_CHEESES,
  EXTRA_ICE_CREAM_FLAVORS,
  EXTRA_PIZZA_TOPPINGS,
  EXTRA_PLANT_MILK_NAMES,
  EXTRA_SALSA_NAMES,
  EXTRA_SOFT_CHEESES,
  EXTRA_TEA_NAMES,
  EXTRA_YOGURT_FLAVORS,
  EXTRA_YOGURT_STYLES,
  FRESH_PRODUCE_EXTRA,
  FROZEN_CUSTARD_FLAVORS,
  HUMMUS_FLAVORS,
  MIX_PACKET_NAMES,
  OATMEAL_NAMES,
  OLIVE_NAMES,
  PESTO_NAMES,
  PICKLE_STYLES,
  PICKLED_VEGETABLES,
  PIZZA_STYLES,
  PIZZA_TOPPINGS,
  SHERBET_FLAVORS,
  SORBET_FLAVORS,
} from './extraSeedsMore';

/** How many ingredients the generator adds on top of the hand-written core catalog. */
export const EXTRA_INGREDIENT_TARGET = 20_000;

export interface CatalogReservations {
  names: Iterable<string>;
  ids: Iterable<string>;
}

interface Spec {
  section: GrocerySection;
  unit: string;
  pack: string;
  size: number;
  price: number;
  groups?: IngredientGroup[];
  allergens?: Allergen[];
  /** Skip keyword-based allergen and group inference (used for blocks with exact seed lists). */
  literal?: boolean;
}

// ---------------------------------------------------------------------------
// Keyword inference: flavors and mixed lists (sauces, soups, frozen meals) get
// the right allergen and diet groups from their own names.
// ---------------------------------------------------------------------------

const SAFE_PHRASES: Array<[RegExp, string]> = [
  [/\bchicken of the woods\b/g, ' '],
  [/\bbeefsteak\b/g, ' '],
  [/\blamb's quarters\b/g, ' '],
  [/\bhot dog buns?\b/g, ' '],
  [/\beggplant\b/g, ' '],
  [/\boyster mushrooms?\b/g, ' '],
  [/\boyster crackers?\b/g, ' '],
  [/\bcoconut (milk|cream|nectar|sugar|water)\b/g, ' '],
  [/\b(almond|oat|soy|rice|cashew|hemp|pea|macadamia|flax)[- ](milk|cream)\b/g, ' '],
  [/\b(peanut|almond|cashew|pecan|pistachio|walnut|macadamia|hazelnut|brazil nut|tiger nut|sunflower seed|sunflower|apple|cocoa|shea) butter\b/g, ' '],
  [/\bfruit butter\b/g, ' '],
  [/\bbutter (beans?|lettuce|cup squash)\b/g, ' '],
  [/\bbutternut\b/g, ' '],
  [/\bcream of tartar\b/g, ' '],
  [/\bcream soda\b/g, ' '],
  [/\bhoney gold\b/g, ' '],
  [/\bhoney ?crisp\b/g, ' '],
  [/\bhoney ?dew\b/g, ' '],
  [/\bhoney ?bush\b/g, ' '],
  [/\bhoney ?suckle\b/g, ' '],
  [/\bhoneyberries\b/g, ' '],
  [/\brice noodles\b/g, ' '],
  [/\brice vermicelli\b/g, ' '],
  [/\bglass noodles\b/g, ' '],
  [/\bsweet potato noodles\b/g, ' '],
  [/\bkelp noodles\b/g, ' '],
  [/\bshirataki noodles\b/g, ' '],
  [/\bcellophane noodles\b/g, ' '],
  [/\brice crackers\b/g, ' '],
  [/\brice cakes?\b/g, ' '],
  [/\bcorn cakes?\b/g, ' '],
  [/\bcorn (chips|tortillas?)\b/g, ' '],
  [/\btortilla chips\b/g, ' '],
  [/\btostada shells?\b/g, ' '],
  [/\btaco shells?\b/g, ' '],
  [/\bpopcorn\b/g, ' '],
  [/\btamales?\b/g, ' '],
  [/\barepas?\b/g, ' '],
  [/\bpupusas?\b/g, ' '],
  [/\bcorn dogs?\b/g, ' '],
  [/\bcornbread\b/g, ' '],
  [/\bcornmeal\b/g, ' '],
  [/\bcornstarch\b/g, ' '],
];

const MEAT_WORDS =
  /\b(chicken|turkey|beef|pork|bacon|hams?|lamb|veal|duck|goose|bison|venison|elk|sausages?|pepperoni|salami|prosciutto|pancetta|guanciale|mortadella|capicola|bresaola|pastrami|meatballs?|meatloaf|steaks?|oxtail|schnitzel|liverwurst|braunschweiger|bologna|frankfurters?|kielbasa|chorizo|bratwurst|bangers|boudin|merguez|speck|corned beef|hot dogs?|jerky|ribs|brisket|ribeye|sirloin|tenderloin|tri-tip|pancetta|pulled pork|carnitas|barbacoa)\b/;
const FISH_WORDS =
  /\b(fish|salmon|tuna|cod|haddock|halibut|pollock|tilapia|trout|steelhead|arctic char|branzino|snapper|mahi|swordfish|mackerel|sardines?|anchovies?|anchovy|herring|whitefish|sablefish|sturgeon|gravlax|lox|catfish|flounder|sole|grouper|monkfish|rockfish|perch|walleye|pike|hake|whiting|turbot|barramundi|swai|basa|pompano|tilefish|bluefish|amberjack|cobia|plaice|dorade|yellowtail|worcestershire|fish sauce|paella)\b/;
const SHELLFISH_WORDS =
  /\b(shrimp|prawns?|crab|lobster|clams?|mussels?|oysters?|scallops?|squid|calamari|octopus|crawfish|crayfish|langoustine|shellfish)\b/;
const DAIRY_WORDS =
  /\b(cheddar|cheeses?|creamed|parmesan|parmigiano|mozzarella|ricotta|provolone|gouda|gruyere|brie|camembert|feta|halloumi|paneer|mascarpone|burrata|fontina|havarti|manchego|pecorino|asiago|romano|muenster|colby|monterey jack|pepper jack|sour cream|yogurt|skyr|kefir|butter|buttermilk|quark|neufchatel|fromage|creme fraiche|crema|clotted cream|double cream|whipping cream|heavy cream|half-and-half|ice cream|gelato|cheesecake|mac and cheese|macaroni and cheese|alfredo|carbonara|queso|nacho cheese|cream|milk|white chocolate)\b/;
const EGG_WORDS = /\b(eggs?|mayonnaise|mayo|aioli|meringues?|custard|eggnog|frittata|quiche|omelet|omelette)\b/;
const HONEY_WORDS = /\bhoney\b/;
const PEANUT_WORDS = /\bpeanuts?\b/;
const TREE_NUT_WORDS =
  /\b(almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|macadamias?|brazil nuts?|pine nuts?|praline|marzipan|frangipane|nuts?)\b/;
const SESAME_WORDS = /\b(sesame|tahini|benne)\b/;
const SOY_WORDS =
  /\b(soy|soya|soybeans?|tofu|tempeh|edamame|miso|tamari|teriyaki|hoisin|gochujang|doenjang|ssamjang|doubanjiang|soy curls|textured vegetable protein)\b/;

const GLUTEN_FREE_PHRASES: RegExp[] = [
  /\bgluten[- ]free\b/g,
  /\balmond flour tortillas?\b/g,
  /\brice noodles\b/g,
  /\brice vermicelli\b/g,
  /\bflat rice noodles\b/g,
  /\bglass noodles\b/g,
  /\bsweet potato noodles\b/g,
  /\bkelp noodles\b/g,
  /\bshirataki noodles\b/g,
  /\b100% buckwheat soba noodles\b/g,
  /\brice crackers\b/g,
  /\bbrown rice crackers\b/g,
  /\bquinoa crackers\b/g,
  /\brice cakes?\b/g,
  /\bcorn cakes?\b/g,
  /\bpopcorn\b/g,
  /\btortilla chips\b/g,
  /\b(corn|white corn|yellow corn|blue corn) tortillas?\b/g,
  /\btostada shells?\b/g,
  /\b(yellow|white|blue) taco shells?\b/g,
  /\btamales?\b/g,
  /\barepas?\b/g,
  /\bpupusas?\b/g,
  /\bmasa harina\b/g,
  /\bcornstarch\b/g,
  /\bcorn flour\b/g,
  /\bcornbread\b/g,
  /\bcornmeal\b/g,
  /\bcorn dogs?\b/g,
  /\b(rice|almond|coconut|cassava|chickpea|potato|tapioca|buckwheat|millet|sorghum|teff|quinoa|amaranth|chestnut|hemp|peanut|mesquite|tigernut|banana|plantain|arrowroot) (flour|meal|starch)\b/g,
  /\b(potato|chickpea|lentil|quinoa|cassava|taro|plantain|sweet potato|beet|kale|veggie|okra|green bean|bean|rice|yuca|parsnip) chips\b/g,
  /\b(soba|udon|ramen)? ?(rice|glass|sweet potato|kelp|shirataki) noodles?\b/g,
];

const GLUTEN_WORDS =
  /\b(wheat|barley|rye|spelt|kamut|einkorn|triticale|bulgur|farro|freekeh|seitan|panko|breadcrumbs?|bread|breads|bagels?|buns?|rolls?|baguette|ciabatta|focaccia|challah|brioche|croissants?|pita|naan|roti|paratha|lavash|matzo|matzah|tortillas?|wraps?|wonton|dumplings?|gyoza|potstickers?|bao|egg rolls?|spring rolls?|samosas?|empanadas?|pastry|pastries|phyllo|filo|puff pastry|pie crusts?|pie dough|pizza|pastas?|spaghetti|penne|rigatoni|fusilli|rotini|farfalle|linguine|fettuccine|tagliatelle|macaroni|lasagna|lasagne|ravioli|tortellini|gnocchi|couscous|orzo|noodles?|ramen|udon|lo mein|chow mein|soba|crackers?|cookies?|pretzels?|granola|cereals?|cakes?|cupcakes?|muffins?|brownies?|blondies?|donuts?|doughnuts?|scones?|biscuits?|biscotti|waffles?|pancakes?|crepes?|croutons?|stuffing|malt|malted|graham|cornbread|corn dogs?|fish sticks|breaded|cordon bleu|kiev|stroganoff|teriyaki|hoisin|soy sauce|brown gravy|roux|saltines|seitan)\b/;

function inferTags(name: string): { groups: IngredientGroup[]; allergens: Allergen[] } {
  const groups = new Set<IngredientGroup>();
  const allergens = new Set<Allergen>();
  let text = ` ${name.toLowerCase()} `;
  const original = text;
  for (const [pattern, replacement] of SAFE_PHRASES) text = text.replace(pattern, replacement);
  const plantBased = /^(plant-based|veggie)\b/i.test(name);
  if (!plantBased) {
    if (MEAT_WORDS.test(text)) groups.add('meat');
    if (FISH_WORDS.test(text)) {
      groups.add('fish');
      allergens.add('fish');
    }
    if (SHELLFISH_WORDS.test(text)) {
      groups.add('shellfish');
      allergens.add('shellfish');
    }
  }
  if (DAIRY_WORDS.test(text)) {
    groups.add('dairy');
    allergens.add('milk');
  }
  if (EGG_WORDS.test(text)) {
    groups.add('egg');
    allergens.add('eggs');
  }
  if (HONEY_WORDS.test(text)) groups.add('honey');
  // Allergen checks run on the full name: stripping "peanut butter" or "soy milk" as a
  // dairy-safe phrase must never hide the nut or soy allergen.
  if (PEANUT_WORDS.test(original)) allergens.add('peanuts');
  // Bambara nuts are legumes, not tree nuts; every other bare "nut" name is tagged.
  if (TREE_NUT_WORDS.test(original.replace(/\bbambara nuts?\b/g, ' '))) allergens.add('tree_nuts');
  if (/\bhummus\b/.test(original) || SESAME_WORDS.test(original)) allergens.add('sesame');
  if (SOY_WORDS.test(original)) allergens.add('soy');
  let glutenText = original;
  for (const pattern of GLUTEN_FREE_PHRASES) glutenText = glutenText.replace(pattern, ' ');
  if (!/gluten[- ]free/.test(original) && GLUTEN_WORDS.test(glutenText)) allergens.add('gluten');
  for (const group of groups) {
    if (group !== 'plant') {
      return { groups: [...groups], allergens: [...allergens] };
    }
  }
  return { groups: ['plant'], allergens: [...allergens] };
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || 'ingredient';
}

const lowerFirst = (text: string): string => (text ? text.charAt(0).toLowerCase() + text.slice(1) : text);

/** First words that stay capitalized inside a name, such as place or cuisine names. */
const PROPER_FIRST =
  /^(Thai|Korean|Cajun|Creole|French|Italian|Greek|Mexican|Cuban|Hatch|Pico|Salsa|Guacamole|Queso|Nacho|Wasabi|Teriyaki|Sriracha|Gochujang|Tandoori|Vindaloo|Masala|Bruschetta|Marinara|Pesto|Tzatziki|Carolina|Nashville|Margherita|Hawaiian|New England|Earl Grey)\b/;

function prefixName(prefix: string, name: string, preserve = false): string {
  if (preserve || PROPER_FIRST.test(name)) return `${prefix} ${name}`;
  return `${prefix} ${lowerFirst(name)}`;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

class CatalogBuilder {
  readonly items: Ingredient[] = [];
  private readonly names: Set<string>;
  private readonly ids: Set<string>;

  constructor(reserved: CatalogReservations) {
    this.names = new Set([...reserved.names].map((name) => name.trim().toLowerCase()));
    this.ids = new Set(reserved.ids);
  }

  get full(): boolean {
    return this.items.length >= EXTRA_INGREDIENT_TARGET;
  }

  add(name: string, spec: Spec): void {
    if (this.full) return;
    let clean = name.replace(/\s+/g, ' ').trim();
    // Collapse doubled words from list joins ("American cheese cheese") and echoed flavors
    // ("Coconut coconut-milk yogurt"), while keeping real doubled names like "Mahi Mahi".
    for (let pass = 0; pass < 3; pass += 1) {
      const next = clean
        .replace(/\b(mahi|mahi-mahi)\s+\1\b/gi, '$1')
        .replace(/\b([A-Za-z]+)\s+\1(-[A-Za-z]+)/gi, '$1$2')
        .replace(/\b([A-Za-z]+)\s+\1\b/gi, '$1');
      if (next === clean) break;
      clean = next;
    }
    if (!clean || /\?|\bTODO\b/.test(clean)) return;
    const nameKey = clean.toLowerCase();
    if (this.names.has(nameKey)) return;
    const baseId = slugify(clean);
    let id = baseId;
    let suffix = 2;
    while (this.ids.has(id)) {
      id = `${baseId}_${suffix}`;
      suffix += 1;
    }
    const inferred = inferTags(clean);
    // `literal` overrides the food group (plant-based cheese stays plant), but nut, sesame,
    // soy and gluten allergens always come from the name so they can never be dropped.
    const groups = new Set<IngredientGroup>(spec.literal ? spec.groups ?? ['plant'] : spec.groups ?? inferred.groups);
    const inferredAllergens = spec.literal
      ? inferred.allergens.filter((allergen) => allergen === 'peanuts' || allergen === 'tree_nuts' || allergen === 'sesame' || allergen === 'soy' || allergen === 'gluten')
      : inferred.allergens;
    const allergens = new Set<Allergen>([...(spec.allergens ?? []), ...inferredAllergens]);
    if (groups.size === 0) groups.add('plant');
    if (groups.has('dairy')) allergens.add('milk');
    if (groups.has('egg')) allergens.add('eggs');
    if (groups.has('fish')) allergens.add('fish');
    if (groups.has('shellfish')) allergens.add('shellfish');
    if (groups.has('plant') && [...groups].some((group) => group !== 'plant')) groups.delete('plant');
    this.names.add(nameKey);
    this.ids.add(id);
    this.items.push({
      id,
      name: clean,
      section: spec.section,
      unit: spec.unit,
      basePackLabel: spec.pack,
      basePackSize: spec.size,
      basePrice: round2(spec.price),
      extraPacks: [],
      allergens: [...allergens],
      groups: [...groups],
      searchTerm: undefined,
    });
  }

  addAll(names: string[], spec: Spec): void {
    for (const name of names) this.add(name, spec);
  }

  addOrganic(names: string[], spec: Spec, factor = 1.3, preserve = false): void {
    for (const name of names) {
      if (/^Organic\b/i.test(name)) continue;
      this.add(prefixName('Organic', name, preserve), {
        ...spec,
        price: round2(spec.price * factor),
      });
    }
  }

  /** Adds each name and then its organic version. */
  addPair(names: string[], spec: Spec, factor = 1.3, preserve = false): void {
    this.addAll(names, spec);
    this.addOrganic(names, spec, factor, preserve);
  }
}

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

export function buildExtraIngredients(reserved: CatalogReservations): Ingredient[] {
  const b = new CatalogBuilder(reserved);

  // ----- Produce ----------------------------------------------------------
  for (const group of [...FRESH_PRODUCE, ...FRESH_PRODUCE_EXTRA]) {
    b.addPair(group.names, {
      section: 'Produce',
      unit: group.unit,
      pack: group.pack,
      size: group.size,
      price: group.price,
    }, 1.3, true);
  }
  const frozenProduceSpec: Spec = { section: 'Frozen', unit: 'lb', pack: '16 oz bag', size: 1, price: 3.49 };
  for (const name of [...FROZEN_PRODUCE, ...EXTRA_FROZEN_PRODUCE, ...EXTRA_FROZEN_PRODUCE_2]) {
    b.add(name, frozenProduceSpec);
    const organic = name.startsWith('Frozen ') ? `Frozen organic ${name.slice(7)}` : prefixName('Frozen organic', name);
    b.add(organic, { ...frozenProduceSpec, price: 4.59 });
  }
  b.addAll(PRECUT_PRODUCE, {
    section: 'Produce', unit: 'oz', pack: '8 oz bag', size: 8, price: 3.49,
    groups: ['plant'], allergens: [], literal: true,
  });

  const cannedSpec = (name: string): Spec => {
    if (name.startsWith('Jarred')) return { section: 'Pantry', unit: 'oz', pack: '12 oz jar', size: 12, price: 4.49 };
    if (name.startsWith('Carton')) return { section: 'Pantry', unit: 'oz', pack: '32 oz carton', size: 32, price: 2.99 };
    return { section: 'Pantry', unit: 'can', pack: '15 oz can', size: 1, price: 1.99 };
  };
  for (const name of CANNED_GOODS) {
    const spec = cannedSpec(name);
    b.add(name, spec);
    if (!/^(Carton|Jarred)\b/.test(name) && !/no-salt-added|low-sodium|unsweetened|in water|in juice/i.test(name)) {
      b.add(`Canned organic ${name.replace(/^Canned /, '')}`, { ...spec, price: round2(spec.price * 1.3) });
    }
  }
  b.addPair(DRIED_PRODUCE, { section: 'Pantry', unit: 'oz', pack: '8 oz bag', size: 8, price: 4.99 });
  b.addPair(PICKLED_GOODS, { section: 'Pantry', unit: 'oz', pack: '16 oz jar', size: 16, price: 3.99 });
  for (const style of PICKLE_STYLES) {
    for (const veg of PICKLED_VEGETABLES) {
      b.add(`${style} ${veg}`, { section: 'Pantry', unit: 'oz', pack: '16 oz jar', size: 16, price: 4.29 });
    }
  }
  b.addPair(OLIVE_NAMES, { section: 'Pantry', unit: 'oz', pack: '10 oz jar', size: 10, price: 5.49 });

  // ----- Meat, poultry, seafood, plant proteins ---------------------------
  for (const group of MEAT_GROUPS) {
    b.addPair(group.names, {
      section: 'Meat & Seafood',
      unit: group.unit,
      pack: group.pack,
      size: group.size,
      price: group.price,
      groups: ['meat'],
    }, 1.35);
  }
  b.addAll(GAME_GROUP.names, {
    section: 'Meat & Seafood',
    unit: GAME_GROUP.unit,
    pack: GAME_GROUP.pack,
    size: GAME_GROUP.size,
    price: GAME_GROUP.price,
    groups: ['meat'],
  });
  b.addAll(FISH_GROUP.names, {
    section: 'Meat & Seafood',
    unit: FISH_GROUP.unit,
    pack: FISH_GROUP.pack,
    size: FISH_GROUP.size,
    price: FISH_GROUP.price,
    groups: ['fish'],
    allergens: ['fish'],
  });
  b.addAll(CANNED_SEAFOOD.names, {
    section: 'Pantry',
    unit: CANNED_SEAFOOD.unit,
    pack: CANNED_SEAFOOD.pack,
    size: CANNED_SEAFOOD.size,
    price: CANNED_SEAFOOD.price,
  });
  b.addAll(SHELLFISH_GROUP.names, {
    section: 'Meat & Seafood',
    unit: SHELLFISH_GROUP.unit,
    pack: SHELLFISH_GROUP.pack,
    size: SHELLFISH_GROUP.size,
    price: SHELLFISH_GROUP.price,
    groups: ['shellfish'],
    allergens: ['shellfish'],
  });
  b.addPair(PLANT_PROTEIN.names, {
    section: 'Meat & Seafood',
    unit: PLANT_PROTEIN.unit,
    pack: PLANT_PROTEIN.pack,
    size: PLANT_PROTEIN.size,
    price: PLANT_PROTEIN.price,
  }, 1.3);

  // ----- Dairy & eggs -----------------------------------------------------
  const hardCheeseForms = (cheese: string): void => {
    b.add(`${cheese} cheese`, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '8 oz block', size: 8, price: 5.99,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
    b.add(`Organic ${lowerFirst(cheese)} cheese`, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '8 oz block', size: 8, price: 7.79,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
    b.add(`Shredded ${lowerFirst(cheese)} cheese`, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '8 oz bag', size: 8, price: 6.49,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
    b.add(`Sliced ${lowerFirst(cheese)} cheese`, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '8 oz package', size: 8, price: 6.49,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
    b.add(`Organic shredded ${lowerFirst(cheese)} cheese`, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '8 oz bag', size: 8, price: 8.29,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
    b.add(`Organic sliced ${lowerFirst(cheese)} cheese`, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '8 oz package', size: 8, price: 8.29,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
  };
  for (const cheese of [...CHEESE_HARD, ...EXTRA_HARD_CHEESES]) hardCheeseForms(cheese);
  for (const cheese of [...CHEESE_SOFT, ...EXTRA_SOFT_CHEESES]) {
    b.add(cheese, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '8 oz package', size: 8, price: 6.99,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
    b.add(`Organic ${lowerFirst(cheese)}`, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '8 oz package', size: 8, price: 9.09,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
  }
  for (const cheese of CHEESE_CRUMBLE) {
    b.add(`Crumbled ${lowerFirst(cheese)}`, {
      section: 'Dairy & Eggs', unit: 'oz', pack: '6 oz package', size: 6, price: 5.49,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
  }
  const kefirNames = [
    'Plain kefir', 'Low-fat plain kefir', 'Organic plain kefir', 'Strawberry kefir', 'Blueberry kefir',
    'Vanilla kefir', 'Peach kefir', 'Mango kefir', 'Raspberry kefir', 'Cherry kefir', 'Lemon kefir',
    'Goat milk kefir',
  ];
  b.addAll(kefirNames, { section: 'Dairy & Eggs', unit: 'cup', pack: '32 oz bottle (about 4 cups)', size: 4, price: 4.99 });
  const cottageNames = [
    'Cottage cheese', 'Low-fat cottage cheese', 'Nonfat cottage cheese', 'Organic cottage cheese', 'Chive cottage cheese',
    'Dill cottage cheese', 'Pepper cottage cheese', 'Pineapple cottage cheese', 'Peach cottage cheese', 'Whipped cottage cheese',
    '4% cottage cheese', '2% cottage cheese', '1% cottage cheese', 'Large-curd cottage cheese', 'Small-curd cottage cheese',
  ];
  b.addAll(cottageNames, { section: 'Dairy & Eggs', unit: 'oz', pack: '16 oz tub', size: 16, price: 4.49 });
  const creamCheeseNames = [
    'Whipped cream cheese', 'Reduced-fat cream cheese', 'Fat-free cream cheese', 'Organic cream cheese', 'Chive cream cheese',
    'Everything bagel cream cheese', 'Blueberry cream cheese', 'Honey walnut cream cheese', 'Jalapeno cream cheese', 'Olive cream cheese',
    'Pimento cream cheese', 'Smoked salmon cream cheese', 'Garlic herb cream cheese', 'Brown sugar cinnamon cream cheese', 'Maple cream cheese',
    'Pumpkin cream cheese', 'Veggie cream cheese', 'Lox cream cheese',
  ];
  b.addAll(creamCheeseNames, { section: 'Dairy & Eggs', unit: 'tbsp', pack: '8 oz tub (about 16 tbsp)', size: 16, price: 4.49 });
  for (const style of YOGURT_STYLES) {
    const plant = style === 'plant-based yogurt';
    const organic = style === 'organic Greek yogurt';
    for (const flavor of YOGURT_FLAVORS) {
      const name = flavor === 'Plain' ? style : `${flavor} ${style}`;
      b.add(name, {
        section: 'Dairy & Eggs',
        unit: 'oz',
        pack: '5.3 oz cup',
        size: 5.3,
        price: organic ? 2.29 : plant ? 2.49 : 1.79,
        ...(plant ? { groups: ['plant'], allergens: [], literal: true } : { groups: ['dairy'], allergens: ['milk'] }),
      });
    }
  }
  const extraYogurtStyles = [
    ...EXTRA_YOGURT_STYLES,
    { style: 'low-fat Greek yogurt', price: 2.09 },
    { style: 'nonfat Greek yogurt', price: 2.09 },
    { style: 'whole-milk Greek yogurt', price: 2.29 },
    { style: 'organic low-fat Greek yogurt', price: 2.59 },
    { style: 'organic nonfat Greek yogurt', price: 2.59 },
  ];
  for (const style of extraYogurtStyles) {
    const plainName = style.style.charAt(0).toUpperCase() + style.style.slice(1);
    for (const flavor of [...YOGURT_FLAVORS, ...EXTRA_YOGURT_FLAVORS]) {
      const name = flavor === 'Plain' ? plainName : `${flavor} ${style.style}`;
      b.add(name, {
        section: 'Dairy & Eggs',
        unit: 'oz',
        pack: '5.3 oz cup',
        size: 5.3,
        price: style.plant ? 2.49 : 2.79,
        ...(style.plant ? { groups: ['plant'], allergens: [], literal: true } : { groups: ['dairy'], allergens: ['milk'] }),
      });
    }
  }
  for (const milk of MILK_NAMES) {
    b.add(milk, { section: 'Dairy & Eggs', unit: 'cup', pack: 'half gallon (8 cups)', size: 8, price: 3.49 });
    if (!/milk$/.test(milk) || /2% milk|1% milk|whole milk|skim milk/.test(milk)) {
      b.add(prefixName('Organic', milk), {
        section: 'Dairy & Eggs', unit: 'cup', pack: 'half gallon (8 cups)', size: 8, price: 4.49,
      });
    }
  }
  b.addAll(CREAM_NAMES, { section: 'Dairy & Eggs', unit: 'cup', pack: '16 oz tub (about 2 cups)', size: 2, price: 3.99 });
  b.addAll(BUTTER_NAMES, { section: 'Dairy & Eggs', unit: 'tbsp', pack: '1 lb box (32 tbsp)', size: 32, price: 5.99 });
  b.addAll(EGG_NAMES, { section: 'Dairy & Eggs', unit: 'each', pack: '12 ct', size: 12, price: 4.99 });
  b.addAll([...PLANT_MILK_NAMES, ...EXTRA_PLANT_MILK_NAMES], {
    section: 'Dairy & Eggs', unit: 'cup', pack: 'half gallon (8 cups)', size: 8, price: 3.99,
  });

  // ----- Bakery -----------------------------------------------------------
  b.addPair(BREAD_NAMES, { section: 'Bakery', unit: 'slice', pack: '24 oz loaf (about 16 slices)', size: 16, price: 5.49 }, 1.3, true);
  b.addPair(ROLL_NAMES, { section: 'Bakery', unit: 'each', pack: '6 ct pack', size: 6, price: 4.99 }, 1.3, true);
  for (const item of FLATBREAD_NAMES) {
    const bulky = /wrappers|dough|crusts|shells|pastry|dough$/i.test(item);
    const pack = bulky ? '1 lb package' : '10 ct pack';
    const size = bulky ? 1 : 10;
    const price = bulky ? 4.99 : 4.29;
    b.add(item, { section: 'Bakery', unit: 'each', pack, size, price });
    b.add(prefixName('Organic', item, true), { section: 'Bakery', unit: 'each', pack, size, price: round2(price * 1.3) });
  }

  // ----- Pasta, noodles, grains, legumes ----------------------------------
  const pastaKinds: Array<{ prefix: string; price: number; gluten: boolean }> = [
    { prefix: '', price: 2.29, gluten: true },
    { prefix: 'Whole-wheat ', price: 2.99, gluten: true },
    { prefix: 'Gluten-free ', price: 3.99, gluten: false },
    { prefix: 'Chickpea ', price: 3.49, gluten: false },
    { prefix: 'Red lentil ', price: 3.49, gluten: false },
    { prefix: 'Brown rice ', price: 3.49, gluten: false },
  ];
  for (const shape of PASTA_SHAPES) {
    for (const kind of pastaKinds) {
      const name = `${kind.prefix}${kind.prefix ? lowerFirst(shape) : shape}`;
      b.add(name, {
        section: 'Pantry', unit: 'oz', pack: '16 oz box', size: 16, price: kind.price,
        groups: ['plant'], allergens: kind.gluten ? ['gluten'] : [], literal: true,
      });
    }
  }
  b.addAll(NOODLE_NAMES, { section: 'Pantry', unit: 'oz', pack: '12 oz package', size: 12, price: 3.49 });
  b.addAll(FILLED_PASTA_NAMES, { section: 'Pantry', unit: 'oz', pack: '20 oz package', size: 20, price: 7.99 });
  b.addPair(GRAIN_NAMES, { section: 'Pantry', unit: 'cup', pack: '2 lb bag (about 5 cups)', size: 5, price: 4.29 });

  for (const legume of LEGUME_TYPES) {
    b.add(`Dried ${legume}`, { section: 'Pantry', unit: 'oz', pack: '16 oz bag', size: 16, price: 2.99 });
    b.add(`Organic dried ${legume}`, { section: 'Pantry', unit: 'oz', pack: '16 oz bag', size: 16, price: 3.89 });
    b.add(`Canned ${legume}`, { section: 'Pantry', unit: 'can', pack: '15 oz can', size: 1, price: 1.59 });
    b.add(`Organic canned ${legume}`, { section: 'Pantry', unit: 'can', pack: '15 oz can', size: 1, price: 2.09 });
    b.add(`No-salt-added canned ${legume}`, { section: 'Pantry', unit: 'can', pack: '15 oz can', size: 1, price: 1.49 });
  }
  for (const legume of DRIED_LEGUME_TYPES) {
    b.add(`Dried ${legume}`, { section: 'Pantry', unit: 'oz', pack: '16 oz bag', size: 16, price: 3.29 });
    b.add(`Organic dried ${legume}`, { section: 'Pantry', unit: 'oz', pack: '16 oz bag', size: 16, price: 4.29 });
  }

  // ----- Spices, oils, vinegars, dressings, sauces, broths, soups ---------
  for (const spice of GROUND_SPICES) {
    b.add(`Ground ${spice}`, { section: 'Pantry', unit: 'tsp', pack: '2 oz jar (about 12 tsp)', size: 12, price: 4.29 });
    b.add(`Organic ground ${spice}`, { section: 'Pantry', unit: 'tsp', pack: '2 oz jar (about 12 tsp)', size: 12, price: 5.59 });
  }
  b.addPair(WHOLE_SPICES, { section: 'Pantry', unit: 'tsp', pack: '2 oz jar (about 12 tsp)', size: 12, price: 4.99 });
  b.addPair(SPICE_EXTRA_NAMES, { section: 'Pantry', unit: 'tsp', pack: '2 oz jar (about 12 tsp)', size: 12, price: 4.49 });
  b.addPair(SPICE_BLENDS, { section: 'Pantry', unit: 'tsp', pack: '2 oz jar (about 12 tsp)', size: 12, price: 4.29 });

  for (const origin of OLIVE_OIL_ORIGINS) {
    b.add(`${origin} olive oil`, { section: 'Pantry', unit: 'tbsp', pack: '16.9 fl oz bottle (about 33 tbsp)', size: 33, price: 9.49 });
    b.add(`${origin} extra-virgin olive oil`, { section: 'Pantry', unit: 'tbsp', pack: '16.9 fl oz bottle (about 33 tbsp)', size: 33, price: 11.49 });
  }
  b.addPair(OTHER_OILS, { section: 'Pantry', unit: 'tbsp', pack: '16.9 fl oz bottle (about 33 tbsp)', size: 33, price: 8.99 });
  b.addPair(VINEGAR_NAMES, { section: 'Pantry', unit: 'tbsp', pack: '16.9 fl oz bottle (about 33 tbsp)', size: 33, price: 4.49 });
  b.addPair(DRESSING_NAMES, { section: 'Pantry', unit: 'tbsp', pack: '16 oz bottle (about 32 tbsp)', size: 32, price: 4.49 });

  const sauceSpecs = {
    asian: { section: 'Pantry' as GrocerySection, unit: 'tbsp', pack: '12 fl oz bottle (about 24 tbsp)', size: 24, price: 4.99 },
    latin: { section: 'Pantry' as GrocerySection, unit: 'tbsp', pack: '12 oz jar (about 24 tbsp)', size: 24, price: 4.49 },
    mustard: { section: 'Pantry' as GrocerySection, unit: 'tsp', pack: '8 oz jar (about 48 tsp)', size: 48, price: 3.29 },
    mayo: { section: 'Pantry' as GrocerySection, unit: 'tbsp', pack: '12 oz jar (about 24 tbsp)', size: 24, price: 4.99 },
    bbq: { section: 'Pantry' as GrocerySection, unit: 'tbsp', pack: '12 fl oz bottle (about 24 tbsp)', size: 24, price: 4.49 },
    simmer: { section: 'Pantry' as GrocerySection, unit: 'tbsp', pack: '12 oz jar (about 24 tbsp)', size: 24, price: 5.49 },
  };
  b.addPair(PASTA_SAUCES, { section: 'Pantry', unit: 'oz', pack: '24 oz jar', size: 24, price: 5.49 });
  b.addPair(ASIAN_SAUCES, sauceSpecs.asian);
  b.addPair(LATIN_SAUCES, sauceSpecs.latin);
  b.addPair(HOT_SAUCES, { section: 'Pantry', unit: 'tsp', pack: '5 oz bottle (about 30 tsp)', size: 30, price: 4.99 });
  b.addPair(MUSTARDS, sauceSpecs.mustard);
  b.addPair(MAYO_AIOLI, sauceSpecs.mayo);
  b.addPair(RELISHES, { section: 'Pantry', unit: 'tbsp', pack: '9 oz jar (about 18 tbsp)', size: 18, price: 4.49 });
  b.addPair(BBQ_MARINADES, sauceSpecs.bbq);
  b.addPair(SIMMER_SAUCES, sauceSpecs.simmer);
  b.addAll(EXTRA_SALSA_NAMES, { section: 'Pantry', unit: 'oz', pack: '16 oz jar', size: 16, price: 4.49 });
  const pestoSpec: Spec = { section: 'Pantry', unit: 'tbsp', pack: '6.5 oz jar (about 13 tbsp)', size: 13, price: 5.49 };
  b.addPair(PESTO_NAMES, pestoSpec);
  b.addAll(HUMMUS_FLAVORS, { section: 'Snacks & Drinks', unit: 'oz', pack: '10 oz tub', size: 10, price: 4.99 });
  for (const flavor of HUMMUS_FLAVORS.slice(0, 16)) {
    b.add(prefixName('Organic', flavor), { section: 'Snacks & Drinks', unit: 'oz', pack: '10 oz tub', size: 10, price: 6.49 });
  }

  const brothSpec = (name: string): Spec => {
    if (/cubes?$/i.test(name)) return { section: 'Pantry', unit: 'each', pack: '2.5 oz box (about 12 cubes)', size: 12, price: 3.49 };
    if (/powder|packets|base$/i.test(name)) return { section: 'Pantry', unit: 'tsp', pack: '2 oz jar (about 12 tsp)', size: 12, price: 5.49 };
    if (/concentrate|paste|broth$/i.test(name) && !/stock$/.test(name)) {
      return { section: 'Pantry', unit: 'tsp', pack: '4 oz jar (about 8 tbsp)', size: 8, price: 4.99 };
    }
    return { section: 'Pantry', unit: 'cup', pack: '32 oz carton (about 4 cups)', size: 4, price: 3.99 };
  };
  for (const broth of BROTH_NAMES) {
    const spec = brothSpec(broth);
    b.add(broth, spec);
    b.add(prefixName('Organic', broth), { ...spec, price: round2(spec.price * 1.3) });
  }
  const soupSpec: Spec = { section: 'Pantry', unit: 'can', pack: '18.5 oz can', size: 1, price: 3.29 };
  const allSoups = [...SOUP_NAMES, ...CREAM_SOUP_NAMES];
  b.addPair(allSoups, soupSpec, 1.3, true);
  for (const soup of allSoups) {
    b.add(prefixName('Low-sodium', soup), { ...soupSpec, price: 3.49 });
  }
  b.addPair(CEREAL_NAMES, { section: 'Pantry', unit: 'oz', pack: '18 oz box', size: 18, price: 4.99 });
  b.addPair(OATMEAL_NAMES, { section: 'Pantry', unit: 'oz', pack: '12 oz box', size: 12, price: 4.29 });
  b.addPair(MIX_PACKET_NAMES, { section: 'Pantry', unit: 'packet', pack: '1 oz packet', size: 1, price: 1.99 });

  // ----- Baking -----------------------------------------------------------
  b.addPair(FLOUR_NAMES, { section: 'Pantry', unit: 'cup', pack: '5 lb bag (about 18 cups)', size: 18, price: 5.49 });
  const sugarSpec: Spec = { section: 'Pantry', unit: 'cup', pack: '2 lb bag (about 4 cups)', size: 4, price: 4.29 };
  b.addPair(SUGAR_NAMES, sugarSpec);
  const chocolateSpec: Spec = { section: 'Pantry', unit: 'oz', pack: '10 oz package', size: 10, price: 4.99 };
  b.addPair(CHOCOLATE_NAMES, chocolateSpec);
  const extractSpec: Spec = { section: 'Pantry', unit: 'tsp', pack: '2 fl oz bottle (about 12 tsp)', size: 12, price: 5.49 };
  b.addPair(EXTRACT_NAMES, extractSpec);
  b.addAll(LEAVENER_NAMES, { section: 'Pantry', unit: 'tsp', pack: '4 oz container (about 24 tsp)', size: 24, price: 3.79 });
  const bakingMixSpec: Spec = { section: 'Pantry', unit: 'oz', pack: '15.25 oz box', size: 15.25, price: 3.49 };
  b.addPair(BAKING_MIX_NAMES, bakingMixSpec);

  // ----- Nuts, seeds, spreads, sweeteners ---------------------------------
  b.addPair(NUT_NAMES, { section: 'Pantry', unit: 'oz', pack: '16 oz bag', size: 16, price: 7.99 });
  b.addPair(SEED_NAMES, { section: 'Pantry', unit: 'oz', pack: '12 oz bag', size: 12, price: 5.99 });
  b.addPair(NUT_BUTTER_NAMES, { section: 'Pantry', unit: 'tbsp', pack: '16 oz jar (about 30 tbsp)', size: 30, price: 5.49 });
  for (const source of HONEY_SOURCES) {
    const capSource = source.charAt(0).toUpperCase() + source.slice(1);
    b.add(`${capSource} honey`, { section: 'Pantry', unit: 'oz', pack: '12 oz jar', size: 12, price: 8.49 });
    b.add(`Raw ${source} honey`, { section: 'Pantry', unit: 'oz', pack: '12 oz jar', size: 12, price: 10.49 });
    b.add(`Organic ${source} honey`, { section: 'Pantry', unit: 'oz', pack: '12 oz jar', size: 12, price: 11.49 });
  }
  for (const fruit of JAM_FRUITS) {
    b.add(`${fruit} jam`, { section: 'Pantry', unit: 'tbsp', pack: '12 oz jar (about 20 tbsp)', size: 20, price: 4.49 });
    b.add(`${fruit} jelly`, { section: 'Pantry', unit: 'tbsp', pack: '12 oz jar (about 20 tbsp)', size: 20, price: 4.29 });
    b.add(`${fruit} preserves`, { section: 'Pantry', unit: 'tbsp', pack: '12 oz jar (about 20 tbsp)', size: 20, price: 4.99 });
    b.add(`${fruit} fruit spread`, { section: 'Pantry', unit: 'tbsp', pack: '12 oz jar (about 20 tbsp)', size: 20, price: 4.79 });
    b.add(`${fruit} fruit butter`, { section: 'Pantry', unit: 'tbsp', pack: '12 oz jar (about 20 tbsp)', size: 20, price: 4.59 });
  }
  b.addAll(MARMALADE_NAMES, { section: 'Pantry', unit: 'tbsp', pack: '12 oz jar (about 20 tbsp)', size: 20, price: 4.99 });
  b.addAll(SYRUP_SWEETENER_NAMES, { section: 'Pantry', unit: 'tbsp', pack: '12 fl oz bottle (about 24 tbsp)', size: 24, price: 6.99 });

  // ----- Frozen foods -----------------------------------------------------
  const allIceCreamFlavors = [...ICE_CREAM_FLAVORS, ...EXTRA_ICE_CREAM_FLAVORS];
  const iceCreamStyles: Array<{ make: (flavor: string) => string; price: number; plant?: boolean }> = [
    { make: (flavor) => `${flavor} ice cream`, price: 5.49 },
    { make: (flavor) => `${flavor} gelato`, price: 6.49 },
    { make: (flavor) => `${flavor} frozen yogurt`, price: 5.49 },
    { make: (flavor) => `Organic ${lowerFirst(flavor)} ice cream`, price: 7.49 },
    { make: (flavor) => `${flavor} dairy-free frozen dessert`, price: 6.99, plant: true },
  ];
  for (const style of iceCreamStyles) {
    for (const flavor of allIceCreamFlavors) {
      b.add(style.make(flavor), {
        section: 'Frozen', unit: 'cup', pack: '1 pint (2 cups)', size: 2, price: style.price,
        ...(style.plant ? { groups: ['plant'], allergens: [], literal: true } : { groups: ['dairy'], allergens: ['milk'], literal: true }),
      });
    }
  }
  for (const flavor of SORBET_FLAVORS) {
    b.add(`${flavor} sorbet`, {
      section: 'Frozen', unit: 'cup', pack: '1 pint (2 cups)', size: 2, price: 5.99,
      groups: ['plant'], allergens: [], literal: true,
    });
  }
  for (const flavor of SHERBET_FLAVORS) {
    b.add(`${flavor} sherbet`, {
      section: 'Frozen', unit: 'cup', pack: '1 pint (2 cups)', size: 2, price: 5.49,
      groups: ['dairy'], allergens: ['milk'], literal: true,
    });
  }
  for (const flavor of FROZEN_CUSTARD_FLAVORS) {
    b.add(`${flavor} frozen custard`, {
      section: 'Frozen', unit: 'cup', pack: '1 pint (2 cups)', size: 2, price: 6.29,
      groups: ['dairy', 'egg'], allergens: ['milk', 'eggs'], literal: true,
    });
  }
  b.addPair([...FROZEN_MEAL_NAMES, ...EXTRA_FROZEN_MEAL_NAMES, ...EXTRA_FROZEN_MEALS_2], { section: 'Frozen', unit: 'each', pack: '10 oz box', size: 1, price: 4.99 });
  b.addPair(FROZEN_PIZZA_NAMES, { section: 'Frozen', unit: 'each', pack: '1 pizza', size: 1, price: 6.99 });
  const pizzaStyles = [
    ...PIZZA_STYLES,
    { make: (topping: string) => `Frozen deep dish ${topping.toLowerCase()} pizza`, price: 7.99 },
  ];
  for (const style of pizzaStyles) {
    for (const topping of [...PIZZA_TOPPINGS, ...EXTRA_PIZZA_TOPPINGS]) {
      b.add(style.make(topping), { section: 'Frozen', unit: 'each', pack: '1 pizza', size: 1, price: style.price });
    }
  }
  b.addPair([...FROZEN_SNACK_NAMES, ...EXTRA_FROZEN_SNACKS_2], { section: 'Frozen', unit: 'oz', pack: '16 oz bag', size: 16, price: 6.49 });
  b.addPair([...FROZEN_BREAKFAST_NAMES, ...EXTRA_FROZEN_BREAKFAST_2], { section: 'Frozen', unit: 'each', pack: '10 oz box', size: 1, price: 4.99 });
  b.addPair([...FROZEN_POTATO_NAMES, ...EXTRA_FROZEN_POTATOES_2], { section: 'Frozen', unit: 'oz', pack: '32 oz bag', size: 32, price: 5.49 });
  b.addPair(FROZEN_DOUGH_NAMES, { section: 'Frozen', unit: 'each', pack: '2 ct pack', size: 2, price: 5.49 });
  b.addPair([...FROZEN_DESSERT_NAMES, ...EXTRA_FROZEN_DESSERTS_2], { section: 'Frozen', unit: 'each', pack: '6 ct box', size: 6, price: 5.99 });

  // ----- Snacks & Drinks --------------------------------------------------
  const snack = { section: 'Snacks & Drinks' as GrocerySection };
  b.addAll(POPCORN_NAMES, { ...snack, unit: 'oz', pack: '8 oz bag', size: 8, price: 4.29 });
  b.addAll(PRETZEL_NAMES, { ...snack, unit: 'oz', pack: '8 oz bag', size: 8, price: 3.99 });
  b.addPair(TRAIL_MIX_NAMES, { ...snack, unit: 'oz', pack: '10 oz bag', size: 10, price: 7.49 });
  b.addPair([...DIP_NAMES, ...EXTRA_DIP_NAMES], { ...snack, unit: 'oz', pack: '10 oz tub', size: 10, price: 4.99 });
  b.addAll(FRUIT_SNACK_NAMES, { ...snack, unit: 'oz', pack: '4 oz box', size: 4, price: 3.49 });
  b.addPair(GRANOLA_NAMES, { ...snack, unit: 'oz', pack: '12 oz bag', size: 12, price: 5.49 });
  for (const form of [...BAR_FORMS, ...EXTRA_BAR_FORMS]) {
    for (const flavor of BAR_FLAVORS) {
      b.add(`${flavor} ${form}`, { ...snack, unit: 'each', pack: '6 ct box', size: 6, price: 5.99 });
      b.add(prefixName('Organic', `${flavor} ${form}`), { ...snack, unit: 'each', pack: '6 ct box', size: 6, price: 7.49 });
      if (/granola|snack|breakfast/.test(form)) {
        b.add(prefixName('Gluten-free', `${flavor} ${form}`), { ...snack, unit: 'each', pack: '6 ct box', size: 6, price: 7.29 });
      }
    }
  }
  const cookieTypes = [...COOKIE_TYPES, ...EXTRA_COOKIE_TYPES];
  for (const type of cookieTypes) {
    b.add(type, { ...snack, unit: 'oz', pack: '10 oz package', size: 10, price: 4.99 });
    b.add(prefixName('Organic', type), { ...snack, unit: 'oz', pack: '10 oz package', size: 10, price: 6.49 });
    b.add(prefixName('Gluten-free', type), { ...snack, unit: 'oz', pack: '8 oz package', size: 8, price: 6.99 });
  }
  for (const type of COOKIE_TYPES) {
    b.add(prefixName('Soft-baked', type), { ...snack, unit: 'oz', pack: '8 oz package', size: 8, price: 4.99 });
    b.add(prefixName('Bite-size', type), { ...snack, unit: 'oz', pack: '8 oz package', size: 8, price: 4.99 });
  }
  const crackerTypes = [...CRACKER_TYPES, ...EXTRA_CRACKER_TYPES];
  for (const type of crackerTypes) {
    b.add(type, { ...snack, unit: 'oz', pack: '8 oz box', size: 8, price: 4.29 });
    b.add(prefixName('Organic', type), { ...snack, unit: 'oz', pack: '8 oz box', size: 8, price: 5.59 });
    b.add(prefixName('Gluten-free', type), { ...snack, unit: 'oz', pack: '6 oz box', size: 6, price: 5.99 });
    b.add(prefixName('Reduced-fat', type), { ...snack, unit: 'oz', pack: '8 oz box', size: 8, price: 4.29 });
  }
  for (const type of CRACKER_TYPES.slice(0, 30)) {
    b.add(prefixName('Whole-grain', type), { ...snack, unit: 'oz', pack: '8 oz box', size: 8, price: 4.49 });
  }
  for (const percent of CHOCOLATE_PERCENTS) {
    for (const form of CHOCOLATE_FORMS) {
      b.add(`${percent} ${form}`, { ...snack, unit: 'oz', pack: '3.5 oz bar', size: 3.5, price: form === 'baking bar' ? 4.49 : 3.99 });
    }
  }
  for (const cover of ['Milk chocolate-covered', 'Dark chocolate-covered', 'White chocolate-covered']) {
    for (const item of CHOCOLATE_COVERED_ITEMS) {
      b.add(`${cover} ${item}`, { ...snack, unit: 'oz', pack: '8 oz bag', size: 8, price: 5.49 });
    }
  }
  b.addAll(CANDY_NAMES, { ...snack, unit: 'oz', pack: '8 oz bag', size: 8, price: 4.49 });
  b.addAll(SODA_NAMES, { ...snack, unit: 'can', pack: '12 fl oz can', size: 1, price: 1.49 });
  for (const soda of SODA_NAMES) {
    if (!/diet|zero|sugar-free|organic/i.test(soda)) {
      b.add(prefixName('Organic', soda), { ...snack, unit: 'can', pack: '12 fl oz can', size: 1, price: 1.99 });
    }
  }
  for (const flavor of SPARKLING_FLAVORS) {
    b.add(`${flavor} sparkling water`, { ...snack, unit: 'can', pack: '12 fl oz can', size: 1, price: 1.29 });
    b.add(`${flavor} seltzer water`, { ...snack, unit: 'can', pack: '12 fl oz can', size: 1, price: 1.19 });
  }
  b.addPair(JUICE_NAMES, { ...snack, unit: 'fl oz', pack: '52 fl oz bottle', size: 52, price: 4.99 });
  const teaNames = [...TEA_NAMES, ...EXTRA_TEA_NAMES];
  b.addAll(teaNames, { ...snack, unit: 'each', pack: '20 ct box', size: 20, price: 4.99 });
  b.addOrganic(teaNames, { ...snack, unit: 'each', pack: '20 ct box', size: 20, price: 4.99 }, 1.3, true);
  const decafTeas = TEA_NAMES.filter(
    (name) => !/decaf|chamomile|peppermint|rooibos|herbal|hibiscus|lavender|verbena|mint|turmeric|milk|ginger|chai|vanilla|honey|caramel|chocolate/i.test(name),
  );
  for (const name of decafTeas) {
    b.add(prefixName('Decaf', name, true), { ...snack, unit: 'each', pack: '20 ct box', size: 20, price: 4.99 });
  }
  b.addOrganic(decafTeas.map((name) => prefixName('Decaf', name, true)), { ...snack, unit: 'each', pack: '20 ct box', size: 20, price: 4.99 });
  for (const origin of [...COFFEE_ORIGINS, ...EXTRA_COFFEE_ORIGINS]) {
    for (const roast of COFFEE_ROASTS) {
      b.add(`${origin} ${roast} coffee`, { ...snack, unit: 'oz', pack: '12 oz bag', size: 12, price: 12.99 });
      b.add(`Organic ${origin} ${roast} coffee`, { ...snack, unit: 'oz', pack: '12 oz bag', size: 12, price: 15.49 });
    }
  }
  b.addAll(COFFEE_BLEND_NAMES, { ...snack, unit: 'oz', pack: '12 oz bag', size: 12, price: 10.99 });
  b.addAll(DRINK_MIX_NAMES, { ...snack, unit: 'oz', pack: '8 oz canister', size: 8, price: 5.49 });

  // Chips are the largest chip matrix: plain for every flavor and base, then
  // organic for the potato, tortilla and vegetable bases. Kept last so the
  // catalog cap trims only the most repetitive items.
  const chipFlavors = [...CHIP_FLAVORS, ...EXTRA_CHIP_FLAVORS];
  const chipSpec = { ...snack, unit: 'oz', pack: '8 oz bag', size: 8, price: 4.29 };
  for (const base of CHIP_BASES) {
    for (const flavor of chipFlavors) {
      b.add(`${flavor} ${base}`, chipSpec);
    }
  }
  for (const base of CHIP_BASES.slice(0, 16)) {
    for (const flavor of chipFlavors) {
      b.add(prefixName('Organic', `${flavor} ${base}`), { ...chipSpec, price: 5.59 });
    }
  }

  return b.items;
}
