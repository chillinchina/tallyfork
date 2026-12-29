// ---------------------------------------------------------------------------
// Catalog-derived recipe building blocks.
//
// The generated catalog holds thousands of real ingredients (produce, meat,
// fish, dairy, pantry staples). This file turns those catalog entries into
// extra heroes (mains), sides and bases for the recipe generator, so the same
// catalog ids show up in real recipes and in the shopping list.
//
// Every item keeps its catalog id, so prices, groups and allergens come from
// the catalog entry itself and the price tag reads "Estimate" like the rest
// of the generated catalog.
// ---------------------------------------------------------------------------
import type { Ingredient } from './types';
import { CORE_INGREDIENT_COUNT, INGREDIENTS } from './catalog';
import type { BaseDef, HeroDef } from './recipeData';
import type { ExtraBase, ExtraHero, ExtraSide } from './recipeExtras';
import { BREAD_NAMES } from './extraSeedsGrocery';
import { PASTA_SHAPES, NOODLE_NAMES, FILLED_PASTA_NAMES } from './extraSeedsPantry';
import { HUMMUS_FLAVORS, EXTRA_FROZEN_PRODUCE, EXTRA_FROZEN_PRODUCE_2 } from './extraSeedsMore';
import { PICKLED_GOODS, FROZEN_PRODUCE } from './extraSeedsProduce';

// ----- Catalog lookup and text helpers -------------------------------------

const NAME_INDEX = new Map<string, Ingredient>();
for (const item of INGREDIENTS) {
  const key = item.name.toLowerCase();
  if (!NAME_INDEX.has(key)) NAME_INDEX.set(key, item);
}

/** Finds a generated catalog ingredient by its exact display name (any case). */
export function catalogIngredient(name: string): Ingredient | undefined {
  return NAME_INDEX.get(name.toLowerCase());
}

const SMALL_WORDS = new Set(['and', 'or', 'with', 'in', 'of', 'the', 'a', 'an', 'on', 'for', 'to']);

/** Title-cases a catalog name while keeping small joining words lowercase. */
export function titleCase(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      if (index > 0 && SMALL_WORDS.has(word.toLowerCase())) return word.toLowerCase();
      return word.replace(/(^|[-–(])([a-z])/g, (_m, lead: string, ch: string) => lead + ch.toUpperCase());
    })
    .join(' ');
}

const lowerFirst = (text: string): string => (text ? text.charAt(0).toLowerCase() + text.slice(1) : text);

const usedIds: Record<'base' | 'side' | 'hero', Set<string>> = { base: new Set(), side: new Set(), hero: new Set() };

function claim(kind: 'base' | 'side' | 'hero', id: string): boolean {
  const set = usedIds[kind];
  if (set.has(id)) return false;
  set.add(id);
  return true;
}

// ----- Small builders -------------------------------------------------------

type HeroInput = Omit<HeroDef, 'brown' | 'brownMin' | 'simmerCue'> &
  Partial<Pick<HeroDef, 'brown' | 'brownMin' | 'simmerCue'>> & { anchor: string };

const hero = (input: HeroInput): ExtraHero => ({ brown: '', brownMin: 0, simmerCue: '', ...input });

const base = (
  item: Ingredient,
  label: string,
  qty: number,
  kind: BaseDef['kind'],
  prep: string,
  anchor: string,
  extra: Partial<ExtraBase> = {},
): ExtraBase => ({ id: item.id, label, qty, kind, prep, anchor, ...extra });

// ----- Bases: pasta, noodles, filled pasta ---------------------------------

const PASTA_SKIP = new Set([
  'lasagna sheets', 'lasagnette', 'cannelloni', 'manicotti', 'pansotti', 'fideo', 'passatelli',
]);
const PASTA_QUICK = new Set([
  'acini di pepe', 'anellini', 'angel hair', 'anelli', 'capelli d\'angelo', 'capellini', 'ditalini', 'risoni',
  'stelline', 'tubetti', 'pennette', 'spaghettini', 'vermicelli', 'corzetti',
]);
const PASTA_HEARTY = new Set([
  'pappardelle', 'tagliatelle', 'fettuccine', 'rigatoni', 'paccheri', 'mezzi rigatoni', 'ziti rigati',
  'ziti tagliati', 'maccheroni', 'mezze maniche', 'cavatappi', 'orecchiette', 'malloreddus', 'cavatelli',
  'gnocchetti sardi', 'trofie', 'strascinati', 'sagnarelli', 'scialatielli', 'pici', 'trenette', 'mafaldine', 'mafalde',
]);
const PASTA_PREFIXES: Array<[string, string]> = [
  ['', ''],
  ['Whole-wheat ', 'Whole-Wheat '],
  ['Gluten-free ', 'Gluten-Free '],
  ['Brown rice ', 'Brown Rice '],
];

function pastaBases(): ExtraBase[] {
  const out: ExtraBase[] = [];
  for (const shape of PASTA_SHAPES) {
    if (PASTA_SKIP.has(shape.toLowerCase())) continue;
    for (const [prefix, display] of PASTA_PREFIXES) {
      const name = `${prefix}${prefix ? lowerFirst(shape) : shape}`;
      const item = catalogIngredient(name);
      if (!item || !claim('base', item.id)) continue;
      const key = shape.toLowerCase();
      const cookMin = PASTA_QUICK.has(key) ? 7 : PASTA_HEARTY.has(key) ? 11 : 10;
      const label = prefix ? titleCase(`${display}${lowerFirst(shape)}`) : titleCase(shape);
      out.push(
        base(item, label, 6, 'pasta', 'Fill a large pot with water and bring it to a rolling boil.', 'pasta', {
          cookMin,
          cookCue: 'it is tender but still has a little bite',
        }),
      );
    }
  }
  for (const name of FILLED_PASTA_NAMES) {
    const item = catalogIngredient(name);
    if (!item || !claim('base', item.id)) continue;
    const gnocchi = /gnocchi/i.test(name);
    out.push(
      base(item, titleCase(name), 8, 'pasta', 'Fill a large pot with water and bring it to a rolling boil.', 'pasta', {
        cookMin: gnocchi ? 3 : 4,
        cookCue: gnocchi ? 'they float to the top' : 'they are tender and float to the surface',
      }),
    );
  }
  return out;
}

const NOODLE_SKIP = /instant|kelp|shirataki|cellophane|glass noodles|crispy chow mein|instant rice/;
const NOODLE_MINUTES: Record<string, number> = {
  'fresh ramen noodles': 3,
  'rice vermicelli': 3,
  'misua noodles': 3,
  'ramen noodles': 4,
  'soba noodles': 4,
  '100% buckwheat soba noodles': 4,
  'rice noodles': 4,
  'flat rice noodles': 4,
  'fine egg noodles': 4,
  'wonton noodles': 4,
  'banh pho noodles': 4,
  'pad thai noodles': 4,
  'ho fun noodles': 4,
  'lai fun noodles': 4,
  'somen noodles': 4,
  'udon noodles': 5,
  'lo mein noodles': 5,
  'somyeon noodles': 5,
  'hand-pulled noodles': 5,
  'yi mein noodles': 5,
  'okinawa soba noodles': 5,
  'sweet potato noodles': 6,
  'egg noodles': 6,
  'kalguksu noodles': 6,
  'knife-cut noodles': 6,
  'wide egg noodles': 7,
  'dried udon noodles': 7,
};

function noodleBases(): ExtraBase[] {
  const out: ExtraBase[] = [];
  for (const name of NOODLE_NAMES) {
    if (NOODLE_SKIP.test(name)) continue;
    const item = catalogIngredient(name);
    if (!item || !claim('base', item.id)) continue;
    out.push(
      base(item, titleCase(name), 6, 'pasta', 'Fill a large pot with water and bring it to a rolling boil.', 'noodles', {
        cookMin: NOODLE_MINUTES[name.toLowerCase()] ?? 5,
        cookCue: 'they are tender',
        noodle: true,
      }),
    );
  }
  return out;
}

// ----- Bases: rice and other grains ----------------------------------------

interface GrainSpec {
  name: string;
  /** 'rice' draws the rice pot text; 'grain' draws the general grain pot text. */
  kind: 'rice' | 'grain';
  cookMin: number;
  waterRatio: number;
  cookCue: string;
  rinse?: boolean;
}

const RICE_CUE = 'the rice is tender and has absorbed the water';

const GRAIN_SPECS: GrainSpec[] = [
  // Rice
  { name: 'Carnaroli rice', kind: 'rice', cookMin: 18, waterRatio: 2.5, cookCue: RICE_CUE, rinse: false },
  { name: 'Vialone nano rice', kind: 'rice', cookMin: 16, waterRatio: 2.5, cookCue: RICE_CUE, rinse: false },
  { name: 'Sushi rice', kind: 'rice', cookMin: 18, waterRatio: 1.25, cookCue: RICE_CUE },
  { name: 'Sticky rice', kind: 'rice', cookMin: 25, waterRatio: 1.5, cookCue: RICE_CUE },
  { name: 'Glutinous rice', kind: 'rice', cookMin: 25, waterRatio: 1.5, cookCue: RICE_CUE },
  { name: 'Short-grain rice', kind: 'rice', cookMin: 16, waterRatio: 1.25, cookCue: RICE_CUE },
  { name: 'Medium-grain rice', kind: 'rice', cookMin: 16, waterRatio: 1.5, cookCue: RICE_CUE },
  { name: 'Extra-long-grain rice', kind: 'rice', cookMin: 16, waterRatio: 1.75, cookCue: RICE_CUE },
  { name: 'Brown basmati rice', kind: 'rice', cookMin: 35, waterRatio: 2, cookCue: RICE_CUE },
  { name: 'Brown jasmine rice', kind: 'rice', cookMin: 35, waterRatio: 2, cookCue: RICE_CUE },
  { name: 'Brown short-grain rice', kind: 'rice', cookMin: 40, waterRatio: 2.25, cookCue: RICE_CUE },
  { name: 'Brown long-grain rice', kind: 'rice', cookMin: 40, waterRatio: 2.25, cookCue: RICE_CUE },
  { name: 'Red cargo rice', kind: 'rice', cookMin: 40, waterRatio: 2.25, cookCue: RICE_CUE },
  { name: 'Black forbidden rice', kind: 'rice', cookMin: 40, waterRatio: 2, cookCue: RICE_CUE },
  { name: 'Wild rice blend', kind: 'rice', cookMin: 40, waterRatio: 2.5, cookCue: RICE_CUE },
  { name: 'Sprouted brown rice', kind: 'rice', cookMin: 25, waterRatio: 2, cookCue: RICE_CUE },
  { name: 'Converted rice', kind: 'rice', cookMin: 20, waterRatio: 2, cookCue: RICE_CUE },
  { name: 'Parboiled rice', kind: 'rice', cookMin: 20, waterRatio: 2, cookCue: RICE_CUE },
  { name: 'Quick-cooking brown rice', kind: 'rice', cookMin: 10, waterRatio: 2, cookCue: RICE_CUE, rinse: false },
  { name: 'Paella rice', kind: 'rice', cookMin: 18, waterRatio: 2.5, cookCue: RICE_CUE, rinse: false },
  { name: 'Bomba rice', kind: 'rice', cookMin: 20, waterRatio: 3, cookCue: RICE_CUE, rinse: false },
  { name: 'Calasparra rice', kind: 'rice', cookMin: 18, waterRatio: 2.5, cookCue: RICE_CUE, rinse: false },
  { name: 'Himalayan red rice', kind: 'rice', cookMin: 40, waterRatio: 2.25, cookCue: RICE_CUE },
  { name: 'Purple rice', kind: 'rice', cookMin: 35, waterRatio: 2, cookCue: RICE_CUE },
  { name: 'Chinese black rice', kind: 'rice', cookMin: 40, waterRatio: 2, cookCue: RICE_CUE },
  { name: 'Thai black sticky rice', kind: 'rice', cookMin: 30, waterRatio: 1.75, cookCue: RICE_CUE },
  // Other grains
  { name: 'White quinoa', kind: 'grain', cookMin: 15, waterRatio: 2, cookCue: 'the quinoa is tender and the little rings have separated' },
  { name: 'Red quinoa', kind: 'grain', cookMin: 15, waterRatio: 2, cookCue: 'the quinoa is tender and the little rings have separated' },
  { name: 'Black quinoa', kind: 'grain', cookMin: 15, waterRatio: 2, cookCue: 'the quinoa is tender and the little rings have separated' },
  { name: 'Tri-color quinoa', kind: 'grain', cookMin: 15, waterRatio: 2, cookCue: 'the quinoa is tender and the little rings have separated' },
  { name: 'Pearled farro', kind: 'grain', cookMin: 25, waterRatio: 2.5, cookCue: 'the farro is tender and pleasantly chewy' },
  { name: 'Whole farro', kind: 'grain', cookMin: 35, waterRatio: 3, cookCue: 'the farro is tender and pleasantly chewy' },
  { name: 'Farro piccolo', kind: 'grain', cookMin: 20, waterRatio: 2.5, cookCue: 'the farro is tender and pleasantly chewy' },
  { name: 'Wheat berries', kind: 'grain', cookMin: 45, waterRatio: 3, cookCue: 'the wheat berries are tender and chewy' },
  { name: 'Spelt berries', kind: 'grain', cookMin: 45, waterRatio: 3, cookCue: 'the spelt is tender and chewy' },
  { name: 'Kamut', kind: 'grain', cookMin: 45, waterRatio: 3, cookCue: 'the kamut is tender and chewy' },
  { name: 'Einkorn', kind: 'grain', cookMin: 25, waterRatio: 2.5, cookCue: 'the einkorn is tender and chewy' },
  { name: 'Freekeh', kind: 'grain', cookMin: 25, waterRatio: 2.5, cookCue: 'the freekeh is tender and chewy' },
  { name: 'Fine bulgur', kind: 'grain', cookMin: 12, waterRatio: 2, cookCue: 'the bulgur is tender and fluffy' },
  { name: 'Medium bulgur', kind: 'grain', cookMin: 15, waterRatio: 2, cookCue: 'the bulgur is tender and fluffy' },
  { name: 'Coarse bulgur', kind: 'grain', cookMin: 20, waterRatio: 2.25, cookCue: 'the bulgur is tender and fluffy' },
  { name: 'Buckwheat groats', kind: 'grain', cookMin: 15, waterRatio: 2, cookCue: 'the groats are tender' },
  { name: 'Kasha', kind: 'grain', cookMin: 15, waterRatio: 2, cookCue: 'the kasha is tender and fluffy' },
  { name: 'Hulled millet', kind: 'grain', cookMin: 20, waterRatio: 2.5, cookCue: 'the millet is tender and fluffy' },
  { name: 'Pearl millet', kind: 'grain', cookMin: 25, waterRatio: 2.5, cookCue: 'the millet is tender' },
  { name: 'Sorghum', kind: 'grain', cookMin: 45, waterRatio: 3, cookCue: 'the sorghum is tender and chewy' },
  { name: 'Amaranth', kind: 'grain', cookMin: 20, waterRatio: 2.5, cookCue: 'the amaranth is tender and creamy' },
  { name: 'Teff', kind: 'grain', cookMin: 15, waterRatio: 3, cookCue: 'the teff is tender and creamy' },
  { name: 'Fonio', kind: 'grain', cookMin: 10, waterRatio: 2, cookCue: 'the fonio is tender and fluffy' },
  { name: 'Quick-cooking barley', kind: 'grain', cookMin: 15, waterRatio: 2.5, cookCue: 'the barley is tender and chewy' },
  { name: 'Polenta', kind: 'grain', cookMin: 20, waterRatio: 4, cookCue: 'the polenta is thick and creamy, stirring often' },
  { name: 'Hominy grits', kind: 'grain', cookMin: 20, waterRatio: 4, cookCue: 'the grits are thick and creamy, stirring often' },
  { name: 'Rye berries', kind: 'grain', cookMin: 45, waterRatio: 3, cookCue: 'the rye berries are tender and chewy' },
  { name: 'Triticale', kind: 'grain', cookMin: 45, waterRatio: 3, cookCue: 'the triticale is tender and chewy' },
  { name: 'Job\'s tears', kind: 'grain', cookMin: 40, waterRatio: 3, cookCue: 'the grains are tender and chewy' },
];

function grainBases(): ExtraBase[] {
  const out: ExtraBase[] = [];
  for (const spec of GRAIN_SPECS) {
    const item = catalogIngredient(spec.name);
    if (!item || !claim('base', item.id)) continue;
    const lower = spec.name.toLowerCase();
    const prep = spec.rinse === false
      ? `Measure the ${lower} into a bowl and set it next to the stove.`
      : spec.kind === 'rice'
        ? `Rinse the ${lower} under cool water until the water runs mostly clear, then drain it well.`
        : `Rinse the ${lower} under cool water and drain it well.`;
    out.push(
      base(item, titleCase(spec.name), 1, spec.kind, prep, spec.kind === 'rice' ? 'rice' : 'barley', {
        cookMin: spec.cookMin,
        waterRatio: spec.waterRatio,
        cookCue: spec.cookCue,
      }),
    );
  }
  return out;
}

// ----- Bases: bread, buns, tortillas ---------------------------------------

const BREAD_SKIP = /cornbread|jalapeno|cheese bread|garlic bread|banana bread|zucchini bread|pumpkin bread|cinnamon swirl|english muffin bread|bannock|^matzo$|bagel bread|pizza bianca|cloud bread|cauliflower bread|focaccia|schiacciata/i;

function breadBases(): ExtraBase[] {
  const out: ExtraBase[] = [];
  for (const name of [...BREAD_NAMES, 'Country sourdough', 'San Francisco sourdough', 'Pain de campagne', 'Pain au levain', 'Pane rustica', 'Pugliese']) {
    if (BREAD_SKIP.test(name)) continue;
    const item = catalogIngredient(name);
    if (!item || !claim('base', item.id)) continue;
    const sliced = /bread$|sourdough$|sourdough$|loaf$|challah|ciabatta|baguette/i.test(name);
    out.push(
      base(item, titleCase(name), 4, 'bread', 'Lay the bread slices out so they are ready for the toaster or pan.', 'bread', {
        ...(sliced ? {} : { prep: `Cut the ${name.toLowerCase()} into ½-inch slices and lay them out so they are ready for the toaster or pan.` }),
      }),
    );
  }
  return out;
}

function bunBases(): ExtraBase[] {
  const out: ExtraBase[] = [];
  for (const name of ['Classic burger buns', 'Sesame burger buns', 'Whole wheat burger buns', 'Pretzel buns', 'Onion buns', 'Gluten-free burger buns']) {
    const item = catalogIngredient(name);
    if (!item || !claim('base', item.id)) continue;
    out.push(base(item, titleCase(name), 2, 'bun', 'Split the buns and lay them cut-side up.', 'buns'));
  }
  return out;
}

function tortillaBases(): ExtraBase[] {
  const out: ExtraBase[] = [];
  for (const [name, anchor, qty] of [
    ['Low-carb tortillas', 'flour_tortillas', 4],
    ['Sprouted corn tortillas', 'corn_tortillas', 6],
  ] as Array<[string, string, number]>) {
    const item = catalogIngredient(name);
    if (!item || !claim('base', item.id)) continue;
    out.push(base(item, titleCase(name), qty, 'tortilla', `Count out the ${name.toLowerCase()} and keep them wrapped in a clean towel.`, anchor));
  }
  return out;
}

export const CATALOG_BASES: ExtraBase[] = [
  ...pastaBases(),
  ...noodleBases(),
  ...grainBases(),
  ...breadBases(),
  ...bunBases(),
  ...tortillaBases(),
];

// ----- Sides: fresh produce ------------------------------------------------

const CORE_NAMES = new Set(INGREDIENTS.slice(0, CORE_INGREDIENT_COUNT).map((item) => item.name.toLowerCase()));
const sideLabels = new Set<string>();

const mkSide = (
  item: Ingredient,
  label: string,
  qty: number,
  anchor: string,
  prep: string,
  cook: string,
  cookMin: number,
  extra: Partial<ExtraSide> = {},
): ExtraSide | null => {
  if (!claim('side', item.id)) return null;
  const key = label.toLowerCase();
  if (sideLabels.has(key)) return null;
  sideLabels.add(key);
  return { id: item.id, label, qty, anchor, prep, cook, cookMin, ...extra };
};

/** Catalog quantity for a side: each, lb, oz or bunch, from a small table. */
const sideQty = (item: Ingredient, each: number, lb: number, oz: number, bunch = 1): number => {
  switch (item.unit) {
    case 'each': return each;
    case 'lb': return lb;
    case 'oz': return oz;
    case 'bunch': return bunch;
    default: return 1;
  }
};

const FRESH_PLAIN = INGREDIENTS.slice(CORE_INGREDIENT_COUNT).filter(
  (item) => item.section === 'Produce' && !/^organic /i.test(item.name) && !item.name.includes('’') && !CORE_NAMES.has(item.name.toLowerCase()),
);

// Pre-cut produce and mixes that need their own prep text.
const PRECUT_KINDS: Array<{ match: RegExp; make: (item: Ingredient, lower: string) => ExtraSide | null }> = [
  { match: /^(shredded carrots)$/i, make: (i) => mkSide(i, 'Shredded Carrots', 4, 'carrots', 'Open the shredded carrots and pat them dry.', '', 0, { raw: true }) },
  { match: /^(matchstick carrots|carrot sticks|noodled carrots)$/i, make: (i) => mkSide(i, titleCase(i.name), 4, 'carrots', `Open the ${i.name.toLowerCase()} and pat them dry.`, `Add the ${i.name.toLowerCase()} and cook, stirring now and then, until crisp-tender, 3 to 4 minutes.`, 3, { raw: true }) },
  { match: /^(sliced button mushrooms|sliced cremini mushrooms)$/i, make: (i) => mkSide(i, titleCase(i.name), 8, 'mushrooms', `Open the ${i.name.toLowerCase()} and pat them dry.`, `Add the ${i.name.toLowerCase()} and cook, stirring now and then, until their liquid cooks off and they are golden brown, 4 to 5 minutes.`, 4) },
  { match: /^(riced cauliflower|riced broccoli)$/i, make: (i) => mkSide(i, titleCase(i.name), 4, 'broccoli', `Open the ${i.name.toLowerCase()} and pat it dry.`, `Add the ${i.name.toLowerCase()} and cook, stirring now and then, until tender, 4 to 5 minutes.`, 4) },
  { match: /^(cauliflower florets|broccoli florets|broccoli crowns)$/i, make: (i) => mkSide(i, titleCase(i.name), 6, 'broccoli', `Rinse the ${i.name.toLowerCase()} and pat them dry.`, `Add the ${i.name.toLowerCase()} and cook, stirring now and then, until crisp-tender and lightly charred in spots, 5 to 6 minutes.`, 5) },
  { match: /^(broccoli slaw|shredded red cabbage|shredded green cabbage|tri-color coleslaw mix)$/i, make: (i) => mkSide(i, titleCase(i.name), 3, 'coleslaw_mix', `Open the ${i.name.toLowerCase()} and toss it with your fingers to separate the pieces.`, '', 0, { raw: true }) },
  { match: /^(spiralized zucchini|zucchini noodles)$/i, make: (i) => mkSide(i, titleCase(i.name), 4, 'zucchini', `Open the ${i.name.toLowerCase()} and pat them dry with paper towels.`, `Add the ${i.name.toLowerCase()} and toss for 2 to 3 minutes, just until hot and slightly softened.`, 2, { raw: true }) },
  { match: /^(butternut squash cubes|diced butternut squash|cubed pumpkin)$/i, make: (i) => mkSide(i, titleCase(i.name), 8, 'frozen_butternut_squash', `Open the ${i.name.toLowerCase()} and pat them dry.`, `Add the ${i.name.toLowerCase()} and cook, stirring now and then, until tender and browned at the edges, 6 to 8 minutes.`, 6) },
  { match: /^(chopped kale)$/i, make: (i) => mkSide(i, 'Chopped Kale', 3, 'spinach', 'Open the chopped kale and separate the pieces with your fingers.', 'Add the chopped kale in handfuls and stir until it wilts, 2 to 3 minutes, then season with a pinch of salt.', 2, { raw: true }) },
  { match: /^(chopped romaine lettuce|mixed salad greens|spring mix|spinach and arugula mix|herb salad mix)$/i, make: (i) => mkSide(i, titleCase(i.name), 3, 'lettuce', `Open the ${i.name.toLowerCase()} and empty it into a bowl; pick out any wilted leaves.`, '', 0, { raw: true }) },
  { match: /^(diced celery)$/i, make: (i) => mkSide(i, 'Diced Celery', 4, 'celery', 'Open the diced celery and pat it dry.', 'Add the diced celery and cook, stirring now and then, until crisp-tender, 2 to 3 minutes.', 2, { raw: true }) },
  { match: /^(celery sticks)$/i, make: (i) => mkSide(i, 'Celery Sticks', 4, 'celery', 'Open the celery sticks and pat them dry.', 'Add the celery sticks and cook, stirring now and then, until crisp-tender, 3 to 4 minutes.', 3, { raw: true }) },
  { match: /^(trimmed green beans)$/i, make: (i) => mkSide(i, 'Trimmed Green Beans', 8, 'green_beans', 'Open the trimmed green beans and pat them dry.', 'Add the trimmed green beans and cook, stirring now and then, until crisp-tender and lightly charred in spots, 4 to 5 minutes.', 4) },
  { match: /^(shredded brussels sprouts)$/i, make: (i) => mkSide(i, 'Shredded Brussels Sprouts', 4, 'broccoli', 'Open the shredded Brussels sprouts and separate the pieces.', 'Add the shredded Brussels sprouts and cook, stirring now and then, until tender and lightly charred at the edges, 5 to 6 minutes.', 5) },
  { match: /^(halved brussels sprouts)$/i, make: (i) => mkSide(i, 'Halved Brussels Sprouts', 8, 'broccoli', 'Rinse the halved Brussels sprouts and pat them dry.', 'Add the halved Brussels sprouts in a single layer and cook, turning now and then, until browned and tender, 6 to 8 minutes.', 6) },
  { match: /^(sliced bell peppers|diced bell peppers|red pepper strips|yellow pepper strips|green pepper strips)$/i, make: (i) => mkSide(i, titleCase(i.name), 4, 'bell_pepper', `Open the ${i.name.toLowerCase()} and pat them dry.`, `Add the ${i.name.toLowerCase()} and cook, stirring now and then, until crisp-tender, 4 to 5 minutes.`, 4) },
  { match: /^(cauliflower steaks|broccoli steaks)$/i, make: (i) => mkSide(i, titleCase(i.name), 8, 'broccoli', `Pat the ${i.name.toLowerCase()} dry and season both sides with salt and pepper.`, `Add the ${i.name.toLowerCase()} in a single layer and cook, turning once, until golden and tender, 6 to 8 minutes.`, 7) },
  { match: /^(sliced leeks)$/i, make: (i) => mkSide(i, 'Sliced Leeks', 4, 'frozen_stir_fry_veg', 'Open the sliced leeks and pat them dry.', 'Add the sliced leeks and cook, stirring now and then, until soft and lightly golden, 4 to 5 minutes.', 4) },
  { match: /^(diced fennel)$/i, make: (i) => mkSide(i, 'Diced Fennel', 4, 'frozen_stir_fry_veg', 'Open the diced fennel and pat it dry.', 'Add the diced fennel and cook, stirring now and then, until golden and tender, 5 to 6 minutes.', 5) },
  { match: /^(shredded beets)$/i, make: (i) => mkSide(i, 'Shredded Beets', 4, 'frozen_butternut_squash', 'Open the shredded beets and pat them dry.', 'Add the shredded beets and cook, stirring now and then, until tender, 3 to 4 minutes.', 3, { raw: true }) },
  { match: /^(cucumber slices)$/i, make: (i) => mkSide(i, 'Cucumber Slices', 4, 'cucumber', 'Open the cucumber slices and pat them dry.', '', 0, { raw: true }) },
  { match: /^(radish slices)$/i, make: (i) => mkSide(i, 'Radish Slices', 4, 'cucumber', 'Open the radish slices and pat them dry.', '', 0, { raw: true }) },
  { match: /^(cut okra)$/i, make: (i) => mkSide(i, 'Cut Okra', 4, 'frozen_stir_fry_veg', 'Open the cut okra and pat it dry.', 'Add the cut okra and cook, stirring now and then, until tender and lightly browned, 5 to 6 minutes.', 5) },
];

const FRESH_SKIP = /onions?$|scallions?$|shallots?$|garlic|ginger|chives|basil|cilantro|parsley|mint|dill|tarragon|thyme|rosemary|sage|oregano|marjoram|savory|chervil|lovage|balm|lemongrass|epazote|shiso|curry leaves|pandan|bay leaves|makrut lime leaves|fenugreek leaves|borage|lavender|hyssop|burnet|papalo|culantro|rau ram|society garlic|sweet cicely|pineapple sage|bergamot herb|garlic scapes|ramps|truffles?$|potatoes?$|tomatillos?$|groundcherries|plantains?$|tamarind|buddha|citrons?$|bergamot oranges|seville oranges|jicama|peppadew|mirepoix|soup vegetables|salsa mix|pizza crust|lasagna sheets|sweet potato cubes|diced sweet potatoes|hatch green chiles|chiles?$|jalapeno|serrano|cayenne|habanero|scotch bonnet|ghost peppers|scorpion|reaper|thai |arbol|chipotle|guajillo|pasilla|mulato|rocoto|aji amarillo|piri|cherry peppers|peppadew/i;

/** Builds one side for a fresh produce catalog item, or null when it is not a side vegetable or fruit. */
function freshProduceSide(item: Ingredient): ExtraSide | null {
  const name = item.name;
  const lower = lowerFirst(name);
  for (const kind of PRECUT_KINDS) {
    if (kind.match.test(name)) return kind.make(item, lower);
  }
  if (FRESH_SKIP.test(name)) return null;

  // Mushrooms
  if (/mushrooms?$/i.test(name)) {
    if (/turkey tail|reishi|chaga/i.test(name)) return null;
    const label = titleCase(name);
    let prep: string;
    if (/enoki|beech|shimeji|buna-shimeji/i.test(name)) prep = `Trim the base of the ${lower} and separate them into small pieces.`;
    else if (/oyster|maitake|lion's mane/i.test(name)) prep = `Trim the base of the ${lower} and tear them into bite-size pieces.`;
    else if (/wood ear|cloud ear/i.test(name)) prep = `Trim the tough stems from the ${lower} and tear them into bite-size pieces.`;
    else if (/morel/i.test(name)) prep = `Wipe the ${lower} clean with a damp paper towel, trim the stems, and halve the large ones lengthwise.`;
    else if (/chanterelle|black trumpet/i.test(name)) prep = `Wipe the ${lower} clean with a damp brush, trim the stems, and leave the small ones whole.`;
    else prep = `Wipe the ${lower} clean with a damp paper towel, trim the stems, and slice them thick.`;
    return mkSide(item, label, 8, 'mushrooms', prep, `Add the ${lower} in a single layer and cook without stirring for 3 minutes, then stir and cook 3 to 4 minutes more, until their liquid cooks off and they are golden brown.`, 6);
  }

  // Tomatoes
  if (/tomatoes$/i.test(name)) {
    if (/^cherry tomatoes|^grape tomatoes|^yellow pear tomatoes|^sungold tomatoes|^sweet 100 tomatoes/i.test(name)) {
      return mkSide(item, titleCase(name), 0.5, 'tomatoes', `Rinse the ${lower} and cut them in half.`, `Add the ${lower} and cook, stirring once or twice, until they blister and release their juices, 2 to 3 minutes.`, 2, { raw: true });
    }
    return mkSide(item, titleCase(name), sideQty(item, 3, 0.75, 4), 'tomatoes', `Rinse the ${lower} and cut them into bite-size wedges.`, `Add the ${lower} and cook, stirring once or twice, until they soften and release their juices, 3 to 4 minutes.`, 3, { raw: true });
  }

  // Salad greens
  if (/lettuce|arugula|cress|radicchio|endive|fris[eé]e|mizuna|watercress|purslane|chickweed|ice plant|salad greens|spring mix/i.test(name) && !/sea beans|samphire/i.test(name)) {
    return mkSide(item, titleCase(name), sideQty(item, 1, 0.5, 3), 'lettuce', `Rinse the ${lower} and dry the leaves well; tear any large leaves into bite-size pieces.`, '', 0, { raw: true });
  }

  // Sturdy greens and brassicas
  if (/cabbage|brussels sprouts|^broccoli|cauliflower|kohlrabi|romanesco|rapini|^gai lan|yu choy|broccoli rabe|samphire|sea beans/i.test(name)) {
    let prep = `Trim the ${lower} and cut it into bite-size pieces.`;
    let cook = `Add the ${lower} and cook, stirring now and then, until crisp-tender and lightly charred in spots, 5 to 7 minutes.`;
    let cookMin = 5;
    if (/brussels sprouts/i.test(name)) {
      prep = `Trim the bottoms of the ${lower} and cut any large ones in half.`;
      cook = `Add the ${lower} in a single layer and cook, turning now and then, until browned and tender, 6 to 8 minutes.`;
      cookMin = 6;
    } else if (/cabbage/i.test(name)) {
      prep = `Cut the ${lower} into quarters, trim the core, and slice it into thick shreds.`;
      cook = `Add the ${lower} and cook, stirring now and then, until tender and lightly charred in spots, 6 to 8 minutes.`;
      cookMin = 6;
    } else if (/cauliflower/i.test(name)) {
      prep = `Cut the ${lower} into bite-size florets and rinse them well.`;
      cookMin = 6;
    } else if (/broccoli/i.test(name) && !/broccolini|broccoli rabe|chinese broccoli/i.test(name)) {
      prep = `Cut the ${lower} into bite-size florets, trimming the tough ends, and rinse them well.`;
    } else if (/broccolini|broccoli rabe|rapini|gai lan|yu choy/i.test(name)) {
      prep = `Trim the ends of the ${lower} and cut any thick stems in half lengthwise.`;
      cookMin = 4;
      cook = `Add the ${lower} and cook, turning now and then, until crisp-tender and lightly charred in spots, 4 to 5 minutes.`;
    } else if (/kohlrabi/i.test(name)) {
      prep = `Peel the ${lower}, cut it into thin wedges, and rinse them well.`;
    } else if (/samphire|sea beans/i.test(name)) {
      prep = `Rinse the ${lower} well and trim any woody stems.`;
      cookMin = 3;
      cook = `Add the ${lower} and cook, stirring now and then, until crisp-tender, 3 to 4 minutes.`;
    }
    return mkSide(item, titleCase(name), sideQty(item, 1, 0.75, 6), 'broccoli', prep, cook, cookMin);
  }

  // Leafy tender greens
  if (/kale|collard|mustard greens|turnip greens|beet greens|dandelion|chard|bok choy|tatsoi|choy sum|komatsuna|water spinach|malabar spinach|amaranth greens|callaloo|lamb's quarters|nettles|fiddlehead|sorrel|orach/i.test(name)) {
    const stems = /chard|bok choy|collard|turnip greens|mustard greens|callaloo|amaranth|water spinach|malabar|nettles/i.test(name);
    const prep = /bok choy|tatsoi|choy sum|komatsuna/i.test(name)
      ? `Trim the base of the ${lower}, separate the leaves, and rinse them well.`
      : `Rinse the ${lower} well, shake off the extra water, and trim any tough stems.`;
    return mkSide(item, titleCase(name), sideQty(item, 1, 0.5, 3, 1), 'spinach', prep, `Add the ${lower} in handfuls and stir until it wilts and the stems are tender, ${stems ? '3 to 4' : '2 to 3'} minutes, then season with a pinch of salt.`, stems ? 3 : 2, { raw: true });
  }

  // Sweet and mild peppers
  if (/peppers$/i.test(name) || /chiles$/i.test(name)) {
    if (/bell peppers/i.test(name)) {
      return mkSide(item, titleCase(name), sideQty(item, 3, 0.75, 4), 'bell_pepper', `Rinse the ${lower}, cut off the stem and core, and slice the flesh into bite-size strips.`, `Add the ${lower} and cook, stirring now and then, until crisp-tender and lightly charred in spots, 5 to 7 minutes.`, 5);
    }
    if (/mini sweet peppers/i.test(name)) {
      return mkSide(item, 'Mini Sweet Peppers', sideQty(item, 6, 0.75, 4), 'bell_pepper', 'Rinse the mini sweet peppers, halve them lengthwise, and scoop out the seeds.', 'Add the mini sweet peppers and cook, stirring now and then, until crisp-tender and lightly charred in spots, 5 to 6 minutes.', 5);
    }
    if (/shishito|padron/i.test(name)) {
      return mkSide(item, titleCase(name), sideQty(item, 8, 0.75, 4), 'bell_pepper', `Rinse the ${lower} and pat them dry; leave the stems on.`, `Add the ${lower} in a single layer and cook, turning now and then, until blistered and tender, 5 to 6 minutes.`, 5);
    }
    if (/bell|sweet|pimento|poblano|anaheim|banana peppers|cubanelle|frying|fresno peppers|piri|hungarian wax/i.test(name)) {
      return mkSide(item, titleCase(name), sideQty(item, 3, 0.75, 4), 'bell_pepper', `Rinse the ${lower}, cut off the stem and core, and slice the flesh into bite-size strips.`, `Add the ${lower} and cook, stirring now and then, until crisp-tender and lightly charred in spots, 5 to 7 minutes.`, 5);
    }
    return null;
  }

  // Zucchini and eggplant
  if (/zucchini$/i.test(name)) {
    return mkSide(item, titleCase(name), 2, 'zucchini', `Rinse the ${lower}, trim the ends, and cut it into half-moons.`, `Add the ${lower} and cook, stirring now and then, until golden and tender, 5 to 6 minutes.`, 5);
  }
  if (/eggplants?$/i.test(name)) {
    return mkSide(item, titleCase(name), sideQty(item, 1, 0.75, 6), 'zucchini', `Rinse the ${lower}, trim the stem, and cut it into bite-size cubes.`, `Add the ${lower} in a single layer and cook, turning now and then, until golden and tender, 6 to 8 minutes.`, 6);
  }

  // Winter and summer squash
  if (/squash$|pumpkins?$/i.test(name)) {
    const winter = /butternut|spaghetti|acorn|delicata|kabocha|kuri|ambercup|dumpling|carnival|hubbard|buttercup|banana squash|turban|sugar pumpkins|pie pumpkins|cinderella|fairytale pumpkins|hokkaido|calabaza|gem squash/i.test(name);
    return mkSide(
      item,
      titleCase(name),
      sideQty(item, 1, 0.75, 8),
      'frozen_butternut_squash',
      winter ? `Peel the ${lower} if you like, cut it in half, scoop out the seeds, and cut the flesh into bite-size cubes.` : `Rinse the ${lower}, trim the ends, and cut it into half-moons.`,
      winter ? `Add the ${lower} and cook, stirring now and then, until tender and browned at the edges, 8 to 10 minutes.` : `Add the ${lower} and cook, stirring now and then, until golden and tender, 5 to 6 minutes.`,
      winter ? 8 : 5,
    );
  }

  // Radishes
  if (/radishes$/i.test(name)) {
    return mkSide(item, titleCase(name), sideQty(item, 6, 0.5, 4), 'cucumber', `Rinse the ${lower}, trim the tops and root tips, and cut them into thin rounds.`, '', 0, { raw: true });
  }

  // Carrots
  if (/carrots$/i.test(name)) {
    if (/baby carrots/i.test(name)) {
      return mkSide(item, 'Baby Carrots', 0.75, 'carrots', 'Rinse the baby carrots and pat them dry.', 'Add the baby carrots and cook, stirring now and then, until tender with a little bite left, 6 to 8 minutes.', 6, { raw: true });
    }
    return mkSide(item, titleCase(name), 0.75, 'carrots', `Scrub the ${lower} well and cut them into thin coins.`, `Add the ${lower} and cook, stirring now and then, until tender with a little bite left, 5 to 7 minutes.`, 5, { raw: true });
  }

  // Beans and peas
  if (/beans$|peas$|edamame|soybeans/i.test(name)) {
    if (/edamame/i.test(name)) {
      return mkSide(item, titleCase(name), sideQty(item, 1, 0.75, 4), 'green_beans', `Rinse the ${lower} and pat them dry.`, `Add the ${lower} and cook, stirring now and then, until tender and lightly charred in spots, 5 to 6 minutes.`, 5);
    }
    if (/snap peas|snow peas/i.test(name)) {
      return mkSide(item, titleCase(name), sideQty(item, 1, 0.5, 4), 'green_beans', `Rinse the ${lower} and trim the stem ends.`, `Add the ${lower} and cook, stirring now and then, until crisp-tender and lightly charred in spots, 3 to 4 minutes.`, 3);
    }
    if (/peas$/i.test(name)) {
      return mkSide(item, titleCase(name), sideQty(item, 1, 0.5, 4), 'green_beans', `Shell the ${lower} and rinse them well.`, `Add the ${lower} and cook, stirring now and then, until tender, 4 to 5 minutes.`, 4);
    }
    return mkSide(item, titleCase(name), sideQty(item, 2, 0.75, 4), 'green_beans', `Rinse the ${lower}, trim the stem ends, and cut any long beans in half.`, `Add the ${lower} and cook, stirring now and then, until crisp-tender and lightly charred in spots, 4 to 5 minutes.`, 4);
  }

  // Corn
  if (/corn$/i.test(name)) {
    if (/baby corn/i.test(name)) {
      return mkSide(item, 'Baby Corn', 4, 'corn', 'Drain the baby corn and pat it dry.', 'Add the baby corn and cook, stirring now and then, until lightly golden, 3 to 4 minutes.', 3);
    }
    return mkSide(item, titleCase(name), 2, 'corn', `Husk the ${lower}, pull off the silk, and cut the kernels off the cob.`, `Add the ${lower} and cook, stirring now and then, until tender and lightly charred in spots, 3 to 4 minutes.`, 3, { raw: true });
  }

  // Asparagus, celery, cucumber, okra, leeks and fennel
  if (/asparagus$/i.test(name)) {
    return mkSide(item, titleCase(name), 1, 'asparagus', `Rinse the ${lower} and snap off the woody ends.`, `Add the ${lower} and cook, turning now and then, until crisp-tender and lightly charred, 5 to 6 minutes.`, 5);
  }
  if (/celery/i.test(name)) {
    return mkSide(item, titleCase(name), 1, 'celery', `Separate the ${lower} into ribs, rinse them, and cut them into 1-inch pieces.`, `Add the ${lower} and cook, stirring now and then, until crisp-tender, 3 to 4 minutes.`, 3, { raw: true });
  }
  if (/cucumbers$/i.test(name)) {
    return mkSide(item, titleCase(name), 2, 'cucumber', `Rinse the ${lower} and cut them into thin rounds.`, '', 0, { raw: true });
  }
  if (/^okra$/i.test(name)) {
    return mkSide(item, 'Okra', sideQty(item, 8, 0.5, 4), 'frozen_stir_fry_veg', 'Rinse the okra, trim the stem ends, and cut the pods into thick rounds.', 'Add the okra and cook, stirring now and then, until tender and lightly browned, 5 to 6 minutes.', 5);
  }
  if (/leeks$/i.test(name)) {
    return mkSide(item, titleCase(name), sideQty(item, 2, 0.5, 4), 'frozen_stir_fry_veg', `Trim the root ends and tough green tops from the ${lower}, cut them in half lengthwise, and rinse well to remove any grit; slice into half-moons.`, `Add the ${lower} and cook, stirring now and then, until soft and lightly golden, 4 to 5 minutes.`, 4);
  }
  if (/^fennel$/i.test(name)) {
    return mkSide(item, 'Fennel', 1, 'frozen_stir_fry_veg', 'Trim the fronds and root end from the fennel, cut the bulb in half, and slice it into thin wedges.', 'Add the fennel and cook, stirring now and then, until golden and tender, 6 to 8 minutes.', 6);
  }

  return freshFruitSide(item);
}

/** Builds a fresh fruit side for the catalog item, or null when it is not a fruit. */
function freshFruitSide(item: Ingredient): ExtraSide | null {
  const name = item.name;
  const lower = lowerFirst(name);
  const fruit = (qty: number, family: string, prep: string): ExtraSide | null =>
    mkSide(item, titleCase(name), qty, 'apples', prep, '', 0, { raw: true, family });

  if (/makrut limes/i.test(name)) return null;
  if (/kumquats|calamondins/i.test(name)) return fruit(8, 'citrus', `Rinse the ${lower}, halve them, and flick out the seeds.`);
  if (/mandarins|tangerines|clementines|satsuma|tangelos|minneola/i.test(name)) return fruit(sideQty(item, 3, 0.75, 4), 'citrus', `Peel the ${lower} and pull the segments apart.`);
  if (/lemons|key limes|finger limes|persian limes|bearss limes|yuzu/i.test(name)) return fruit(2, 'citrus', `Rinse the ${lower} and cut them into thin slices or wedges, picking out any seeds.`);
  if (/grapefruits|pomelos|oroblancos/i.test(name)) return fruit(1, 'citrus', `Peel the ${lower} and cut the flesh into bite-size segments, cutting away any thick white pith.`);
  if (/oranges$/i.test(name)) return fruit(2, 'citrus', `Peel the ${lower}, cutting away any thick white pith, and cut the flesh into bite-size segments.`);
  if (/watermelons$/i.test(name)) return fruit(1, 'melon', `Halve the ${lower}, cut the flesh from the rind, and cut it into bite-size cubes.`);
  if (/melons$/i.test(name)) return fruit(1, 'melon', `Halve the ${lower}, scoop out the seeds, and cut the flesh into bite-size cubes.`);
  if (/bananas$/i.test(name)) return fruit(2, 'banana', `Peel the ${lower} and slice them into rounds.`);
  if (/apples$/i.test(name) && !/custard apples|sugar apples|rose apples|water apples|wood apples|java apples|otaheite apples|mammee apples|elephant apples|pineapple/i.test(name)) {
    return fruit(2, 'apple', `Rinse the ${lower}, cut them into quarters, and cut out the cores; cut the flesh into wedges.`);
  }
  if (/pears$/i.test(name) && !/prickly pears|cactus pears|alligator pears|avocado/i.test(name)) {
    return fruit(2, 'pear', `Rinse the ${lower}, cut them into quarters, and cut out the cores; cut the flesh into wedges.`);
  }
  if (/mangoes$/i.test(name)) return fruit(1, 'mango', `Peel the ${lower}, cut the flesh away from the pit, and cut it into bite-size cubes.`);
  if (/pineapples$/i.test(name)) return fruit(1, 'pineapple', `Peel the ${lower}, cut out the eyes, and cut the flesh into bite-size chunks.`);
  if (/papayas$/i.test(name)) return fruit(1, 'papaya', `Halve the ${lower}, scoop out the seeds, peel the flesh, and cut it into bite-size chunks.`);
  if (/peaches$|nectarines$/i.test(name)) return fruit(2, 'peach', `Rinse the ${lower}, halve them, remove the pits, and cut the flesh into wedges.`);
  if (/plums$|pluots$|plumcots$|apriums$/i.test(name)) return fruit(3, 'plum', `Rinse the ${lower}, halve them, and remove the pits; cut the flesh into wedges.`);
  if (/apricots$/i.test(name)) return fruit(3, 'apricot', `Rinse the ${lower}, halve them, remove the pits, and cut the flesh into wedges.`);
  if (/cherries$/i.test(name)) return fruit(0.5, 'cherry', `Rinse the ${lower} and remove the stems and pits.`);
  if (/champagne grapes$/i.test(name)) return fruit(4, 'grape', `Rinse the ${lower} and pull them off the stems.`);
  if (/grapes$/i.test(name)) return fruit(sideQty(item, 1, 0.5, 4), 'grape', `Rinse the ${lower} and pull them off the stems.`);
  if (/strawberries$/i.test(name)) return fruit(sideQty(item, 1, 0.5, 4), 'berry', `Rinse the ${lower}, hull them, and cut any large ones in half.`);
  if (/cape gooseberries/i.test(name)) return fruit(sideQty(item, 1, 0.5, 4), 'berry', `Husk the ${lower}, rinse them, and cut any large ones in half.`);
  if (/currants$/i.test(name)) return fruit(sideQty(item, 1, 0.5, 4), 'berry', `Rinse the ${lower} and strip them from the stems.`);
  if (/gooseberries$/i.test(name)) return fruit(sideQty(item, 1, 0.5, 4), 'berry', `Rinse the ${lower}, trim the stem ends, and cut them in half.`);
  if (/berries$|blueberries$|raspberries$|blackberries$/i.test(name)) return fruit(sideQty(item, 1, 0.5, 4), 'berry', `Rinse the ${lower} gently under cool water, drain them well, and pick out any stems or leaves.`);
  if (/golden berries|sea buckthorn/i.test(name)) return fruit(sideQty(item, 1, 0.5, 4), 'berry', `Rinse the ${lower} and pull off the stems.`);
  if (/kiwis$/i.test(name)) return fruit(2, 'tropical', `Peel the ${lower}, cut them into rounds, and cut each round in half.`);
  if (/pomegranates$/i.test(name)) return fruit(1, 'tropical', `Cut the ${lower} in half, score the skin, and pull out the seeds, discarding the white pith.`);
  if (/persimmons$/i.test(name)) return fruit(2, 'tropical', `Rinse the ${lower}, cut off the leafy top, and cut the flesh into wedges.`);
  if (/passion fruit/i.test(name)) return fruit(3, 'tropical', `Halve the ${lower} and scoop the pulp and seeds into a bowl.`);
  if (/dragon fruit/i.test(name)) return fruit(1, 'tropical', `Halve the ${lower}, peel off the skin, and cut the flesh into bite-size cubes.`);
  if (/star fruit/i.test(name)) return fruit(2, 'tropical', `Rinse the ${lower}, trim the edges, and cut them into thin stars.`);
  if (/rambutans$|lychees$|longans$|mangosteens$/i.test(name)) return fruit(8, 'tropical', `Peel the ${lower} and pull the flesh away from the seeds.`);
  if (/jackfruit|breadfruit/i.test(name)) return fruit(1, 'tropical', `Cut the ${lower} into sections, cut the flesh from the rind, and remove the seeds.`);
  if (/feijoas$/i.test(name)) return fruit(3, 'tropical', `Halve the ${lower} and scoop out the flesh with a spoon, discarding the skins.`);
  if (/guavas$/i.test(name)) return fruit(2, 'tropical', `Rinse the ${lower}, cut them into wedges, and peel them if you like.`);
  if (/loquats$|jujubes$/i.test(name)) return fruit(6, 'tropical', `Peel the ${lower}, cut them in half, and remove the seeds.`);
  if (/tamarillos|lulo fruit|curuba/i.test(name)) return fruit(2, 'tropical', `Halve the ${lower}, scoop out the pulp, and cut it into bite-size pieces.`);
  if (/sapote|sapodilla|cherimoya|custard apples|sweetsop|soursops?|sugar apples|atemoyas/i.test(name)) return fruit(1, 'tropical', `Cut the ${lower} in half, scoop out the seeds, and cut the flesh into bite-size pieces.`);
  return null;
}

// ----- Sides: frozen vegetables, frozen fruit, canned vegetables, pickles --

const FROZEN_FRUIT = /berry|berries|strawberr|blueberr|raspberr|blackberr|cherr|mango|pineapple|peach|banana|dragon fruit|papaya|guava|passion fruit|pomegranate|cranberr|rhubarb|apples|lychee|rambutan|jackfruit|soursop|mixed fruit|tropical/i;
const FROZEN_FRUIT_SKIP = /puree|pulp|pack|smoothie|acai|açaí|acerola|cupuacu|kale blend|avocado|coconut|and bananas|juice|sorbet|gelato|yogurt|topping|pie|tart|muffin|waffle|pancake|sauce|syrup|drink/i;
const FROZEN_VEG_SKIP = /organic|pizza|fries|potato|tater|hash brown|onion|bagel|pretzel|waffle|pancake|monkey|pie|dessert|cake|pastry|cream|yogurt|ice |sorbet|gelato|puree|sauce|entree|meal|bowl|gumbo|soup|stew|seasoning|mirepoix|pearl|gravy|fried rice|rice with|kale blend|with egg|breaded|stuffed|dumpling|pierogi|ravioli|sandwich|wrap|burger|patties|meatball|chicken|beef|pork|fish|shrimp|taco|burrito|enchilada|quesadilla|hot dog|corn dog|mac |lasagna|alaska|fruit|berry|berries|smoothie|acai|mango|pineapple|peach|banana|dragon|papaya|guava|passion|pomegranate|cranberr|rhubarb|apples|lychee|rambutan|jackfruit|soursop|avocado|coconut|cherry|cherries|strawberr|on the cob|garlic/i;

// Only plain, named frozen vegetables and fruit from the seed lists; the wider Frozen
// section holds desserts, meals and organic twins that must not become sides.
const FROZEN_SIDE_SEEDS = [...FROZEN_PRODUCE, ...EXTRA_FROZEN_PRODUCE, ...EXTRA_FROZEN_PRODUCE_2];

function frozenSides(): ExtraSide[] {
  const out: ExtraSide[] = [];
  for (const seedName of FROZEN_SIDE_SEEDS) {
    if (/organic/i.test(seedName)) continue;
    const item = catalogIngredient(seedName);
    if (!item || !/^Frozen /i.test(item.name) || item.name.includes('’')) continue;
    const name = item.name;
    if (FROZEN_FRUIT.test(name) && !FROZEN_FRUIT_SKIP.test(name)) {
      const bare = lowerFirst(name.replace(/^Frozen /i, ''));
      const side = mkSide(
        item,
        titleCase(name),
        sideQty(item, 1, 0.45, 5, 1),
        'frozen_berries',
        `Spoon the frozen ${bare} into a bowl and let them thaw for about 10 minutes before serving; they should still be cold.`,
        '',
        0,
        { raw: true, frozen: true, family: 'frozen_fruit' },
      );
      if (side) out.push(side);
      continue;
    }
    if (FROZEN_VEG_SKIP.test(name)) continue;
    const stripped = name.replace(/^Frozen /i, '').replace(/\s+cuts$/i, ' pieces');
    const label = titleCase(stripped);
    const lower = lowerFirst(stripped);
    const leafy = /spinach|kale|collard|greens|turnip|mustard/i.test(stripped);
    const quick = /noodles|rice$/i.test(stripped);
    const cook = leafy || quick
      ? `Add the ${lower} and cook, stirring now and then, until tender and hot, 4 to 5 minutes.`
      : `Add the ${lower} and cook, stirring now and then, until tender and heated through, 6 to 8 minutes.`;
    const qty = item.unit === 'cup' ? 2 : sideQty(item, 1, 0.75, 8, 1);
    const side = mkSide(
      item,
      label,
      qty,
      'frozen_stir_fry_veg',
      `Pour the frozen ${lower} into a bowl and break up any clumps with your fingers; there is no need to thaw.`,
      cook,
      leafy || quick ? 4 : 6,
      { frozen: true },
    );
    if (side) out.push(side);
  }
  return out;
}

const CANNED_VEG_NAMES = [
  'Canned yellow corn', 'Canned sweet corn', 'Canned green peas', 'Canned sweet peas', 'Canned green beans',
  'Canned cut green beans', 'Canned French-style green beans', 'Canned carrots', 'Canned sliced beets', 'Canned whole beets',
  'Canned sliced mushrooms', 'Canned pieces and stems mushrooms', 'Canned spinach', 'Canned collard greens', 'Canned turnip greens',
  'Canned mustard greens', 'Canned mixed vegetables', 'Canned peas and carrots', 'Canned succotash', 'Canned hominy',
  'Canned water chestnuts', 'Canned bamboo shoots', 'Canned bean sprouts', 'Canned artichoke hearts', 'Canned hearts of palm',
];

function cannedSides(): ExtraSide[] {
  const out: ExtraSide[] = [];
  for (const name of CANNED_VEG_NAMES) {
    const item = catalogIngredient(name);
    if (!item) continue;
    const stripped = name.replace(/^Canned /i, '').replace(/^pieces and stems mushrooms$/i, 'mushroom pieces and stems');
    const label = titleCase(stripped);
    const lower = lowerFirst(stripped);
    let prep = `Drain the ${lower} in a colander and rinse well under cool water.`;
    if (/artichoke hearts/i.test(stripped)) prep = `Drain the ${lower}, rinse them, and cut any large ones in half.`;
    else if (/hearts of palm/i.test(stripped)) prep = `Drain the ${lower}, rinse them, and cut them into bite-size rounds.`;
    else if (/water chestnuts/i.test(stripped)) prep = `Drain the ${lower}, rinse them, and slice them thick.`;
    else if (/bamboo shoots|bean sprouts/i.test(stripped)) prep = `Drain the ${lower} and rinse them well.`;
    else if (/hominy/i.test(stripped)) prep = `Drain the ${lower} and rinse it well.`;
    else if (/mushrooms/i.test(stripped)) prep = `Drain the ${lower} and pat them dry.`;
    else if (/spinach|collard|turnip|mustard/i.test(stripped)) prep = `Drain the ${lower}, pressing gently, and chop it roughly.`;
    else if (/beets/i.test(stripped)) prep = `Drain the ${lower} and cut any large pieces in half.`;
    const cook = /corn/i.test(stripped)
      ? `Add the ${lower} and cook, stirring now and then, until hot and lightly golden in spots, 3 to 4 minutes.`
      : `Add the ${lower} and cook, stirring now and then, until hot, 3 to 4 minutes.`;
    const side = mkSide(item, label, item.unit === 'can' ? 1 : sideQty(item, 1, 0.75, 14, 1), 'frozen_stir_fry_veg', prep, cook, 3);
    if (side) out.push(side);
  }
  return out;
}

const PICKLED_SKIP = new Set(['pickled garlic', 'pickled ginger', 'pickled lemons', 'preserved lemons', 'fermented tomato salsa', 'pickled fiddleheads']);

function pickledSides(): ExtraSide[] {
  const out: ExtraSide[] = [];
  for (const name of PICKLED_GOODS) {
    if (PICKLED_SKIP.has(name.toLowerCase())) continue;
    const item = catalogIngredient(name);
    if (!item) continue;
    const lower = lowerFirst(name);
    const prep = /sauerkraut|kimchi/i.test(name)
      ? `Squeeze the ${lower} dry in a clean kitchen towel.`
      : `Drain the ${lower} and cut any large pieces into bite-size strips.`;
    const qty = item.unit === 'oz' ? 4 : item.unit === 'lb' ? 0.5 : 1;
    const side = mkSide(item, titleCase(name), qty, 'coleslaw_mix', prep, '', 0, { raw: true });
    if (side) out.push(side);
  }
  return out;
}

export const CATALOG_SIDES: ExtraSide[] = [
  ...FRESH_PLAIN.map(freshProduceSide).filter((side): side is ExtraSide => side !== null),
  ...frozenSides(),
  ...cannedSides(),
  ...pickledSides(),
];

// ----- Heroes: small builders ----------------------------------------------

type HeroCore = Pick<ExtraHero, 'qty' | 'protein' | 'prep' | 'brown' | 'brownMin' | 'simmerCue' | 'bakeCue' | 'cold' | 'needsSimmer'>;

const addHero = (out: ExtraHero[], catalogName: string, label: string, anchor: string, core: HeroCore): boolean => {
  const item = catalogIngredient(catalogName);
  if (!item || !claim('hero', item.id)) return false;
  out.push({ id: item.id, label, anchor, ...core });
  return true;
};

const FISH_SIMMER = (fatty: boolean) =>
  fatty ? 'until the fish flakes with a fork and is just opaque in the center, 8 to 10 minutes' : 'until the fish flakes easily with a fork, 8 to 10 minutes';
const FISH_BAKE = (fatty: boolean) =>
  fatty ? 'until the fish flakes with a fork and is just opaque in the center, 125 to 135°F' : 'until the fish flakes easily with a fork and is opaque all the way through';

const fishFilletHero = (out: ExtraHero[], catalogName: string, label: string, anchor: 'white_fish' | 'salmon', fatty: boolean): void => {
  const lower = label.toLowerCase();
  addHero(out, catalogName, label, anchor, {
    qty: 0.65,
    protein: true,
    prep: `Pat the ${lower} dry, run a finger over them to check for pin bones, and season with salt and pepper.`,
    brown: fatty
      ? `Lay the ${lower} in the pan skin-side down if they have skin, and cook without moving them until the flesh turns opaque and releases easily, 3 to 4 minutes. Flip and cook 2 to 3 minutes more, until just opaque in the center (125 to 135°F).`
      : `Add the ${lower} and cook until the bottom turns golden and the flesh looks opaque halfway up, 3 to 4 minutes, then turn gently and cook 2 to 3 minutes more, until the fish flakes easily.`,
    brownMin: 7,
    simmerCue: FISH_SIMMER(fatty),
    bakeCue: FISH_BAKE(fatty),
  });
};

const steakHero = (
  out: ExtraHero[],
  catalogName: string,
  label: string,
  opts: { sear: string; temp: string; doneness: string; brownMin: number; simmerSides?: string; lower?: string },
): void => {
  const lower = (opts.lower ?? label).toLowerCase();
  addHero(out, catalogName, label, 'flank_steak', {
    qty: 0.65,
    protein: true,
    prep: `Pat the ${lower} dry and season both sides with salt and pepper.`,
    brown: `Sear the ${lower} in the hot pan until a deep brown crust forms, ${opts.sear} per side for ${opts.doneness} (${opts.temp}). Rest on a cutting board for 5 minutes, then slice thinly against the grain.`,
    brownMin: opts.brownMin,
    simmerCue: `until the ${lower} reaches ${opts.temp} for ${opts.doneness}, ${opts.simmerSides ?? '4 to 5'} minutes per side`,
    bakeCue: `until the ${lower} reaches ${opts.temp} for ${opts.doneness}`,
  });
};

const braiseHero = (
  out: ExtraHero[],
  catalogName: string,
  label: string,
  opts: { kind: 'cubed' | 'whole'; simmerCue: string; bakeCue: string; qty?: number },
): void => {
  const lower = /^beef /i.test(label) && !/^beef stew/i.test(label) ? label.replace(/^Beef /i, '').toLowerCase() : label.toLowerCase();
  const prep = opts.kind === 'cubed'
    ? `Pat the ${lower} dry, cut it into large chunks if needed, and season all over with salt and pepper.`
    : `Pat the ${lower} dry, trim any large pieces of fat, and season all over with salt and pepper.`;
  addHero(out, catalogName, label, 'beef_stew', {
    qty: opts.qty ?? 0.85,
    protein: true,
    prep,
    brown: `Add half of the ${lower} in a single layer and cook until deeply browned on all sides, 5 to 6 minutes; move to a plate and repeat with the rest.`,
    brownMin: 10,
    simmerCue: opts.simmerCue,
    bakeCue: opts.bakeCue,
  });
};

const groundHero = (out: ExtraHero[], catalogName: string, label: string, anchor: 'ground_beef' | 'ground_turkey', minTemp: string): void => {
  const lower = label.toLowerCase();
  addHero(out, catalogName, label, anchor, {
    qty: 0.65,
    protein: true,
    prep: `Remove the ${lower} from its pack, pat it dry, and season with salt and pepper.`,
    brown: `Add the ${lower} and cook, breaking it into small crumbles with a wooden spoon, until no pink remains and the crumbles are lightly browned, 6 to 8 minutes.`,
    brownMin: 7,
    simmerCue: `until the ${lower} is cooked through, 10 to 12 minutes`,
    bakeCue: `until the ${lower} is cooked through with no pink left, about ${minTemp}`,
  });
};

const linkSausageHero = (out: ExtraHero[], catalogName: string, label: string, anchor = 'sausage'): void => {
  const lower = label.toLowerCase();
  addHero(out, catalogName, label, anchor, {
    qty: 0.65,
    protein: true,
    prep: `Cut the ${lower} into 1-inch rounds and pat them dry.`,
    brown: `Add the ${lower} rounds in a single layer and cook, turning now and then, until browned at the edges and cooked through, 8 to 10 minutes. Move to a plate.`,
    brownMin: 8,
    simmerCue: `until the ${lower} is cooked through and hot, 8 to 10 minutes`,
    bakeCue: `until the ${lower} is browned and cooked through, 160°F`,
  });
};

const crumbleSausageHero = (out: ExtraHero[], catalogName: string, label: string): void => {
  const lower = label.toLowerCase();
  addHero(out, catalogName, label, 'ground_beef', {
    qty: 0.65,
    protein: true,
    prep: `Remove the ${lower} from its casing if it comes in links, crumble it into a bowl, and season with a pinch of black pepper.`,
    brown: `Add the ${lower} and cook, breaking it into small crumbles with a wooden spoon, until cooked through and lightly browned, 6 to 8 minutes.`,
    brownMin: 7,
    simmerCue: 'until the sausage is cooked through, 10 to 12 minutes',
    bakeCue: 'until the sausage is cooked through with no pink left, about 160°F',
  });
};

// ----- Heroes: poultry, meat, fish and shellfish ----------------------------

function meatHeroes(): ExtraHero[] {
  const out: ExtraHero[] = [];

  // Chicken
  addHero(out, 'Chicken leg quarters', 'Chicken Leg Quarters', 'chicken_thighs', {
    qty: 0.85, protein: true,
    prep: 'Pat the chicken leg quarters dry with paper towels, trim any excess fat, and season all over with salt and pepper.',
    brown: 'Add the chicken leg quarters in a single layer and cook, turning every 2 to 3 minutes, until browned on all sides and the thickest piece reaches 175°F, 10 to 12 minutes. Move to a plate.',
    brownMin: 10,
    simmerCue: 'until the chicken is cooked through and tender, 20 to 25 minutes',
    bakeCue: 'until the chicken is cooked through and the juices run clear, 175°F at the bone',
  });
  for (const [name, label, qty] of [
    ['Chicken wings', 'Chicken Wings', 1], ['Chicken wingettes', 'Chicken Wingettes', 1], ['Chicken flats', 'Chicken Flats', 1],
  ] as Array<[string, string, number]>) {
    const lower = label.toLowerCase();
    addHero(out, name, label, 'chicken_thighs', {
      qty, protein: true,
      prep: `Pat the ${lower} dry with paper towels and season all over with salt and pepper.`,
      brown: `Add the ${lower} in a single layer and cook, turning every 2 to 3 minutes, until golden brown on all sides and cooked through, 8 to 10 minutes. Move to a plate.`,
      brownMin: 8,
      simmerCue: 'until the chicken is cooked through and tender, 15 to 20 minutes',
      bakeCue: 'until the chicken is cooked through and crisp at the edges, 175°F',
    });
  }
  addHero(out, 'Bone-in chicken thighs', 'Bone-In Chicken Thighs', 'chicken_thighs', {
    qty: 0.85, protein: true,
    prep: 'Pat the bone-in chicken thighs dry with paper towels, trim any excess fat, and season both sides with salt and pepper.',
    brown: 'Add the chicken thighs in a single layer and cook, undisturbed, until the undersides are deep golden brown, 5 to 6 minutes. Flip and cook for 4 to 5 minutes more, until the thickest piece reaches 175°F. Move to a plate.',
    brownMin: 8,
    simmerCue: 'until the chicken is cooked through and tender, 20 to 25 minutes',
    bakeCue: 'until the chicken is cooked through and the juices run clear, 175°F',
  });
  addHero(out, 'Skinless chicken thighs', 'Skinless Chicken Thighs', 'chicken_thighs', {
    qty: 0.75, protein: true,
    prep: 'Pat the skinless chicken thighs dry with paper towels, trim any excess fat, and season both sides with salt and pepper.',
    brown: 'Add the chicken thighs in a single layer and cook for 4 to 5 minutes per side, until golden and the thickest piece reaches 175°F. Move to a plate.',
    brownMin: 8,
    simmerCue: 'until the chicken is cooked through and tender, 15 to 18 minutes',
    bakeCue: 'until the chicken is cooked through and tender, 175°F',
  });
  addHero(out, 'Chicken breast halves', 'Chicken Breast Halves', 'chicken_breast', {
    qty: 0.75, protein: true,
    prep: 'Pat the chicken breast halves dry, cut each half into bite-size strips or thin cutlets, and season with salt and pepper.',
    brown: 'Add the chicken in a single layer and cook without stirring for 3 minutes, then stir and cook 3 to 4 minutes more, until golden and cooked through (165°F in the thickest piece). Move to a plate.',
    brownMin: 6,
    simmerCue: 'until the chicken is opaque and cooked through, 10 to 12 minutes',
    bakeCue: 'until the chicken is cooked through, 165°F in the thickest part',
  });
  addHero(out, 'Thin-sliced chicken breast', 'Thin-Sliced Chicken Breast', 'chicken_breast', {
    qty: 0.75, protein: true,
    prep: 'Pat the thin-sliced chicken dry and season with salt and pepper.',
    brown: 'Add the thin-sliced chicken in a single layer and cook for 2 to 3 minutes per side, until golden and cooked through (165°F). Move to a plate.',
    brownMin: 5,
    simmerCue: 'until the chicken is opaque and cooked through, 6 to 8 minutes',
    bakeCue: 'until the chicken is cooked through, 165°F',
  });

  // Turkey
  addHero(out, 'Turkey breast', 'Turkey Breast', 'chicken_breast', {
    qty: 0.75, protein: true,
    prep: 'Pat the turkey breast dry, cut it into bite-size strips or thin cutlets, and season with salt and pepper.',
    brown: 'Add the turkey in a single layer and cook without stirring for 3 minutes, then stir and cook 3 to 4 minutes more, until golden and cooked through (165°F in the thickest piece). Move to a plate.',
    brownMin: 7,
    simmerCue: 'until the turkey is cooked through, 10 to 12 minutes',
    bakeCue: 'until the turkey is cooked through, 165°F in the thickest part',
  });
  for (const [name, label] of [['Turkey thighs', 'Turkey Thighs'], ['Turkey drumsticks', 'Turkey Drumsticks'], ['Turkey wings', 'Turkey Wings']] as Array<[string, string]>) {
    const lower = label.toLowerCase();
    addHero(out, name, label, 'chicken_thighs', {
      qty: 0.85, protein: true,
      prep: `Pat the ${lower} dry with paper towels, trim any excess fat, and season all over with salt and pepper.`,
      brown: `Add the ${lower} in a single layer and cook, turning every 2 to 3 minutes, until browned on all sides and the thickest piece reaches 175°F, 10 to 12 minutes. Move to a plate.`,
      brownMin: 10,
      simmerCue: 'until the turkey is cooked through and tender, 20 to 25 minutes',
      bakeCue: 'until the turkey is cooked through and the juices run clear, 175°F at the bone',
    });
  }
  addHero(out, 'Turkey tenderloins', 'Turkey Tenderloins', 'chicken_breast', {
    qty: 0.75, protein: true,
    prep: 'Pat the turkey tenderloins dry and slice them into bite-size medallions.',
    brown: 'Add the turkey tenderloins in a single layer and cook for 2 to 3 minutes per side, until golden and cooked through (165°F). Move to a plate.',
    brownMin: 6,
    simmerCue: 'until the turkey is cooked through, 8 to 10 minutes',
    bakeCue: 'until the turkey is cooked through, 165°F',
  });
  addHero(out, 'Turkey cutlets', 'Turkey Cutlets', 'chicken_breast', {
    qty: 0.75, protein: true,
    prep: 'Pat the turkey cutlets dry and season both sides with salt and pepper.',
    brown: 'Add the turkey cutlets in a single layer and cook for 2 to 3 minutes per side, until golden and cooked through (165°F). Move to a plate.',
    brownMin: 5,
    simmerCue: 'until the turkey is cooked through, 6 to 8 minutes',
    bakeCue: 'until the turkey is cooked through, 165°F',
  });

  // Duck
  addHero(out, 'Duck breast', 'Duck Breast', 'flank_steak', {
    qty: 0.65, protein: true,
    prep: 'Pat the duck breast dry and score the skin in a crosshatch pattern with a sharp knife, cutting through the fat but not the meat; season both sides with salt and pepper.',
    brown: 'Place the duck breast skin-side down in the hot pan and cook until the skin is deep golden and crisp and much of the fat has rendered, 6 to 8 minutes. Flip and cook 2 to 3 minutes more for medium (135°F). Rest on a cutting board for 5 minutes, then slice thinly across the grain.',
    brownMin: 9,
    simmerCue: 'until the duck breast reaches 135°F for medium, 4 to 5 minutes per side',
    bakeCue: 'until the duck breast reaches 135°F for medium',
  });
  addHero(out, 'Duck legs', 'Duck Legs', 'beef_stew', {
    qty: 0.85, protein: true,
    prep: 'Pat the duck legs dry, trim any excess fat, and season all over with salt and pepper.',
    brown: 'Add the duck legs in a single layer and cook until deeply browned on all sides, 8 to 10 minutes. Move to a plate.',
    brownMin: 9,
    simmerCue: 'until the duck is tender and the juices run clear, 45 to 60 minutes',
    bakeCue: 'until the duck is fork-tender, about 1½ hours',
  });

  // Steaks, chops and cutlets
  for (const [name, label, sear, min] of [
    ['Beef strip steak', 'Strip Steak', '3 to 4 minutes', 8], ['Beef tenderloin steak', 'Tenderloin Steak', '3 to 4 minutes', 8],
    ['Beef filet mignon', 'Filet Mignon', '3 to 4 minutes', 8], ['Beef T-bone steak', 'T-Bone Steak', '4 to 5 minutes', 9],
    ['Beef porterhouse steak', 'Porterhouse Steak', '4 to 5 minutes', 9], ['Beef tri-tip', 'Tri-Tip', '4 to 5 minutes', 9],
    ['Beef hanger steak', 'Hanger Steak', '2 to 3 minutes', 6], ['Beef skirt steak', 'Skirt Steak', '2 to 3 minutes', 6],
    ['Beef flap steak', 'Flap Steak', '2 to 3 minutes', 6], ['Beef round steak', 'Round Steak', '3 to 4 minutes', 8],
    ['Beef top round steak', 'Top Round Steak', '3 to 4 minutes', 8],
  ] as Array<[string, string, string, number]>) {
    steakHero(out, name, label, { sear, temp: '130°F', doneness: 'medium-rare', brownMin: min });
  }
  for (const [name, label] of [['Bison ribeye', 'Bison Ribeye'], ['Bison sirloin', 'Bison Sirloin'], ['Venison loin', 'Venison Loin'], ['Venison chops', 'Venison Chops'], ['Elk steak', 'Elk Steak']] as Array<[string, string]>) {
    steakHero(out, name, label, { sear: '3 to 4 minutes', temp: '130°F', doneness: 'medium-rare', brownMin: 8 });
  }
  for (const [name, label, sear, min] of [
    ['Pork chops', 'Pork Chops', '4 to 5 minutes', 9], ['Bone-in pork chops', 'Bone-In Pork Chops', '4 to 5 minutes', 9],
    ['Boneless pork chops', 'Boneless Pork Chops', '3 to 4 minutes', 8], ['Pork rib chops', 'Pork Rib Chops', '4 to 5 minutes', 9],
    ['Pork loin chops', 'Pork Loin Chops', '4 to 5 minutes', 9], ['Pork tenderloin', 'Pork Tenderloin', '4 to 5 minutes', 9],
    ['Pork sirloin', 'Pork Sirloin', '4 to 5 minutes', 9], ['Pork cutlets', 'Pork Cutlets', '2 to 3 minutes', 6],
  ] as Array<[string, string, string, number]>) {
    steakHero(out, name, label, { sear, temp: '145°F', doneness: 'medium', brownMin: min });
  }
  for (const [name, label, sear, min] of [
    ['Lamb loin chops', 'Lamb Loin Chops', '3 to 4 minutes', 7], ['Lamb rib chops', 'Lamb Rib Chops', '3 to 4 minutes', 7],
    ['Lamb shoulder chops', 'Lamb Shoulder Chops', '3 to 4 minutes', 8], ['Lamb sirloin chops', 'Lamb Sirloin Chops', '3 to 4 minutes', 7],
    ['Lamb cutlets', 'Lamb Cutlets', '2 to 3 minutes', 5],
  ] as Array<[string, string, string, number]>) {
    const quick = sear === '2 to 3 minutes';
    steakHero(out, name, label, { sear, temp: '145°F', doneness: 'medium', brownMin: min, simmerSides: quick ? '2 to 3' : '3 to 4' });
  }
  for (const [name, label, sear, min] of [
    ['Veal chop', 'Veal Chop', '3 to 4 minutes', 7], ['Veal scaloppine', 'Veal Scaloppine', '2 to 3 minutes', 5], ['Veal cutlet', 'Veal Cutlet', '2 to 3 minutes', 5],
  ] as Array<[string, string, string, number]>) {
    const quick = sear === '2 to 3 minutes';
    steakHero(out, name, label, { sear, temp: '145°F', doneness: 'medium', brownMin: min, simmerSides: quick ? '2 to 3' : '3 to 4' });
  }

  // Braises and stew meats
  const braiseSpecs: Array<[string, 'cubed' | 'whole', string, string]> = [
    ['Beef round roast', 'cubed', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef sirloin roast', 'cubed', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef rump roast', 'cubed', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef brisket', 'cubed', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef eye of round roast', 'cubed', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef bottom round roast', 'cubed', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef mock tender', 'cubed', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef short ribs', 'whole', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef back ribs', 'whole', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef plate short ribs', 'whole', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef oxtail', 'whole', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Beef shank', 'whole', 'until the beef is fork-tender, 60 to 75 minutes', 'until the beef is fork-tender, about 2 hours'],
    ['Pork shoulder', 'cubed', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Pork butt', 'cubed', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Pork loin roast', 'cubed', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Pork belly', 'cubed', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Pork belly slices', 'whole', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Pork jowl', 'cubed', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Pork spare ribs', 'whole', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Baby back ribs', 'whole', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['St. Louis ribs', 'whole', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Pork shank', 'whole', 'until the pork is fork-tender, 45 to 60 minutes', 'until the pork is fork-tender, about 1½ hours'],
    ['Leg of lamb', 'cubed', 'until the lamb is fork-tender, 60 to 75 minutes', 'until the lamb is fork-tender, about 2 hours'],
    ['Lamb shoulder', 'cubed', 'until the lamb is fork-tender, 60 to 75 minutes', 'until the lamb is fork-tender, about 2 hours'],
    ['Lamb breast', 'cubed', 'until the lamb is fork-tender, 60 to 75 minutes', 'until the lamb is fork-tender, about 2 hours'],
    ['Lamb neck', 'cubed', 'until the lamb is fork-tender, 60 to 75 minutes', 'until the lamb is fork-tender, about 2 hours'],
    ['Lamb shank', 'whole', 'until the lamb is fork-tender, 60 to 75 minutes', 'until the lamb is fork-tender, about 2 hours'],
    ['Veal shoulder', 'cubed', 'until the veal is fork-tender, 45 to 60 minutes', 'until the veal is fork-tender, about 1½ hours'],
    ['Veal breast', 'cubed', 'until the veal is fork-tender, 45 to 60 minutes', 'until the veal is fork-tender, about 1½ hours'],
    ['Veal stew meat', 'cubed', 'until the veal is fork-tender, 45 to 60 minutes', 'until the veal is fork-tender, about 1½ hours'],
    ['Veal shank', 'whole', 'until the veal is fork-tender, 45 to 60 minutes', 'until the veal is fork-tender, about 1½ hours'],
    ['Bison brisket', 'cubed', 'until the meat is fork-tender, 60 to 75 minutes', 'until the meat is fork-tender, about 2 hours'],
    ['Bison stew meat', 'cubed', 'until the meat is fork-tender, 60 to 75 minutes', 'until the meat is fork-tender, about 2 hours'],
    ['Venison stew meat', 'cubed', 'until the meat is fork-tender, 60 to 75 minutes', 'until the meat is fork-tender, about 2 hours'],
    ['Elk stew meat', 'cubed', 'until the meat is fork-tender, 60 to 75 minutes', 'until the meat is fork-tender, about 2 hours'],
  ];
  for (const [name, kind, simmerCue, bakeCue] of braiseSpecs) {
    braiseHero(out, name, titleCase(name), { kind, simmerCue, bakeCue });
  }

  // Ground meats
  for (const name of ['Ground beef 80/20', 'Ground beef 85/15', 'Ground beef 90/10', 'Ground beef 93/7', 'Ground chuck', 'Ground sirloin', 'Ground round']) {
    groundHero(out, name, titleCase(name), 'ground_beef', '160°F');
  }
  for (const name of ['Ground turkey 85/15', 'Ground turkey 93/7', 'Ground turkey 99% fat-free']) {
    groundHero(out, name, titleCase(name), 'ground_turkey', '165°F');
  }
  groundHero(out, 'Ground chicken breast', 'Ground Chicken Breast', 'ground_turkey', '165°F');
  groundHero(out, 'Ground venison', 'Ground Venison', 'ground_beef', '160°F');
  groundHero(out, 'Ground elk', 'Ground Elk', 'ground_beef', '160°F');
  groundHero(out, 'Ground duck', 'Ground Duck', 'ground_turkey', '165°F');

  // Sausages
  for (const [name, label] of [
    ['Breakfast sausage links', 'Breakfast Sausage'], ['Italian sausage links', 'Italian Sausage'], ['Italian turkey sausage', 'Italian Turkey Sausage'],
    ['Chicken sausage', 'Chicken Sausage'], ['Chicken apple sausage', 'Chicken Apple Sausage'], ['Bratwurst', 'Bratwurst'], ['Beer bratwurst', 'Beer Bratwurst'],
    ['Kielbasa', 'Kielbasa'], ['Andouille sausage', 'Andouille Sausage'], ['Merguez sausage', 'Merguez Sausage'], ['Bangers', 'Bangers'],
    ['Cumberland sausage', 'Cumberland Sausage'], ['Polish sausage', 'Polish Sausage'], ['Smoked sausage', 'Smoked Sausage'], ['Boudin sausage', 'Boudin Sausage'],
    ['Plant-based sausage links', 'Plant-Based Sausage'], ['Organic plant-based sausage links', 'Organic Plant-Based Sausage'],
  ] as Array<[string, string]>) {
    linkSausageHero(out, name, label);
  }
  for (const [name, label] of [['Mild Italian sausage', 'Mild Italian Sausage'], ['Hot Italian sausage', 'Hot Italian Sausage'], ['Chorizo', 'Chorizo'], ['Mexican chorizo', 'Mexican Chorizo']] as Array<[string, string]>) {
    crumbleSausageHero(out, name, label);
  }

  // Fish fillets
  const leanFish = [
    'Atlantic cod fillets', 'Pacific cod fillets', 'Alaskan pollock fillets', 'Sea bass fillets', 'Chilean sea bass fillets', 'Black sea bass fillets',
    'Red snapper fillets', 'Yellowtail snapper fillets', 'Mahi fillets', 'Catfish fillets', 'Flounder fillets', 'Sole fillets', 'Dover sole fillets',
    'Lemon sole fillets', 'Grouper fillets', 'Red grouper fillets', 'Black grouper fillets', 'Monkfish fillets', 'Rockfish fillets', 'Perch fillets',
    'Walleye fillets', 'Northern pike fillets', 'Hake fillets', 'Whiting fillets', 'Turbot fillets', 'Branzino fillets', 'Barramundi fillets',
    'Swai fillets', 'Basa fillets', 'Pompano fillets', 'Tilefish fillets', 'Lingcod fillets', 'Ocean perch fillets', 'Orange roughy fillets',
    'Bluefish fillets', 'Amberjack fillets', 'Cobia fillets', 'Plaice fillets',
  ];
  for (const name of leanFish) fishFilletHero(out, name, titleCase(name.replace(/ fillets$/i, '')), 'white_fish', false);
  const fattyFish = [
    'Atlantic salmon fillets', 'Sockeye salmon fillets', 'King salmon fillets', 'Pink salmon fillets', 'Keta salmon fillets', 'Steelhead fillets',
    'Mackerel fillets', 'Spanish mackerel fillets', 'King mackerel fillets', 'Sablefish fillets', 'Black cod fillets',
  ];
  for (const name of fattyFish) fishFilletHero(out, name, titleCase(name.replace(/ fillets$/i, '')), 'salmon', true);
  fishFilletHero(out, 'Mahi mahi fillets', 'Mahi Mahi', 'white_fish', false);

  // Fish steaks
  for (const name of ['Tuna steaks', 'Yellowfin tuna steaks', 'Albacore tuna steaks', 'Bigeye tuna steaks', 'Bluefin tuna steaks', 'Salmon steaks', 'Halibut steaks', 'Swordfish steaks']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'fish_steak', {
      qty: 0.7, protein: true,
      prep: `Pat the ${lower} dry and season both sides with salt and pepper.`,
      brown: `Sear the ${lower} in the hot pan until a golden crust forms on the bottom, 3 to 4 minutes per side for medium-rare (125°F). Move to a plate.`,
      brownMin: 7,
      simmerCue: 'until the fish is opaque and firm, 6 to 8 minutes',
      bakeCue: 'until the fish is opaque and flakes easily',
    });
  }

  // Smoked and pickled fish
  for (const [name, label] of [
    ['Cold-smoked salmon', 'Cold-Smoked Salmon'], ['Hot-smoked salmon', 'Hot-Smoked Salmon'], ['Smoked trout', 'Smoked Trout'], ['Smoked mackerel', 'Smoked Mackerel'],
    ['Smoked whitefish', 'Smoked Whitefish'], ['Smoked sablefish', 'Smoked Sablefish'], ['Smoked sturgeon', 'Smoked Sturgeon'], ['Kippered herring', 'Kippered Herring'],
    ['Pickled herring', 'Pickled Herring'], ['Rollmops herring', 'Rollmops Herring'], ['Gravlax', 'Gravlax'], ['Lox', 'Lox'],
  ] as Array<[string, string]>) {
    const lower = label.toLowerCase();
    const prep = /herring/i.test(label)
      ? `Cut the ${lower} into bite-size pieces.`
      : `Cut the ${lower} into bite-size pieces, checking for any pin bones as you go.`;
    addHero(out, name, label, 'tuna', { qty: 0.25, protein: true, prep, brown: '', brownMin: 0, simmerCue: '', cold: true });
  }

  // Canned seafood
  for (const name of [
    'Canned albacore tuna', 'Canned chunk light tuna', 'Canned solid white tuna', 'Canned yellowfin tuna', 'Canned skipjack tuna', 'Canned tongol tuna',
    'Canned smoked tuna', 'Canned pink salmon', 'Canned red salmon', 'Canned sockeye salmon', 'Canned smoked salmon', 'Canned sardines in water',
    'Canned sardines in olive oil', 'Canned sardines in tomato sauce', 'Canned smoked sardines', 'Canned mackerel in water', 'Canned mackerel in olive oil',
    'Canned smoked mackerel', 'Canned crabmeat', 'Canned lump crabmeat', 'Canned herring', 'Canned trout',
  ]) {
    const stripped = name.replace(/^Canned /i, '');
    const label = /smoked/i.test(stripped) ? titleCase(`Canned ${stripped}`) : titleCase(stripped);
    const lower = name.toLowerCase();
    const prep = /crabmeat/i.test(name)
      ? `Drain the ${lower} well, pressing gently, then pick through it for any bits of shell.`
      : `Drain the ${lower} well, pressing gently to remove as much liquid as possible, then flake it with a fork.`;
    addHero(out, name, label, 'tuna', { qty: 1, protein: true, prep, brown: '', brownMin: 0, simmerCue: '', cold: true });
  }

  // Shellfish
  addHero(out, 'Bay scallops', 'Bay Scallops', 'shrimp', {
    qty: 0.6, protein: true,
    prep: 'Pat the bay scallops dry with paper towels and season with salt and pepper.',
    brown: 'Add the bay scallops in a single layer and cook without moving them until a golden crust forms on the bottom, 1 to 2 minutes. Flip and cook 30 seconds to 1 minute more, until just opaque in the center.',
    brownMin: 4,
    simmerCue: 'until the scallops are opaque and firm, 3 to 4 minutes',
    bakeCue: 'until the scallops are opaque and firm',
  });
  for (const name of ['Black mussels', 'Mediterranean mussels', 'Green-lipped mussels', 'Littleneck clams', 'Cherrystone clams', 'Manila clams', 'Razor clams']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    const prep = /clam/i.test(name)
      ? `Rinse the ${lower} well under cool water, scrub the shells with a stiff brush, and discard any that stay open when tapped.`
      : `Rinse the ${lower} well under cool water, scrub the shells with a stiff brush, and pull off any beards; discard any that stay open when tapped.`;
    addHero(out, name, label, 'steamed_shellfish', {
      qty: 1, protein: true,
      prep,
      brown: `Add the ${lower} to the pot and stir once to coat them in the oil.`,
      brownMin: 1,
      simmerCue: `until most of the ${lower} have opened, 6 to 8 minutes (discard any that stay closed)`,
      bakeCue: 'until most of the shells have opened',
    });
  }
  for (const [name, label, prep] of [
    ['Calamari rings', 'Calamari Rings', 'Pat the calamari rings dry with paper towels and season with salt and pepper.'],
    ['Whole squid', 'Whole Squid', 'Clean the whole squid, cut it into ½-inch rings while keeping the tentacles whole, and pat dry.'],
    ['Baby octopus', 'Baby Octopus', 'Rinse the baby octopus and pat dry; cut any large ones in half through the head.'],
  ] as Array<[string, string, string]>) {
    const lower = label.toLowerCase();
    addHero(out, name, label, 'squid', {
      qty: 0.65, protein: true,
      prep,
      brown: `Add the ${lower} in a single layer and cook, turning once, until golden and just opaque, 2 to 3 minutes; do not overcook or it will turn rubbery. Move to a plate.`,
      brownMin: 3,
      simmerCue: `until the ${lower} is opaque and tender, 3 to 4 minutes`,
      bakeCue: `until the ${lower} is opaque and lightly charred at the edges`,
    });
  }
  return out;
}

// ----- Heroes: plant proteins, legumes, potatoes, mushrooms, eggs --------

function otherHeroes(): ExtraHero[] {
  const out: ExtraHero[] = [];

  // Tofu
  for (const name of ['Medium tofu', 'Organic firm tofu', 'Organic extra-firm tofu', 'Organic medium tofu', 'Smoked tofu', 'Organic smoked tofu', 'Baked tofu', 'Organic baked tofu']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'tofu', {
      qty: 10, protein: true,
      prep: `Pat the ${lower} dry, cut it into bite-size cubes, and toss with a pinch of salt.`,
      brown: `Add the ${lower} in a single layer and cook, turning every couple of minutes, until golden and crisp on most sides, 7 to 9 minutes. Move to a plate.`,
      brownMin: 8,
      simmerCue: 'until the tofu is hot through and has soaked up the sauce, 8 to 10 minutes',
      bakeCue: 'until the tofu is golden at the edges and hot through',
    });
  }

  // Tempeh
  for (const name of ['Smoked tempeh', 'Flax tempeh', 'Organic tempeh', 'Organic smoked tempeh', 'Organic flax tempeh']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'tofu', {
      qty: 8, protein: true,
      prep: `Cut the ${lower} into bite-size cubes or thin strips and pat them dry.`,
      brown: `Add the ${lower} in a single layer and cook, turning every couple of minutes, until golden brown on most sides, 6 to 8 minutes. Move to a plate.`,
      brownMin: 7,
      simmerCue: 'until the tempeh is hot through and has soaked up the sauce, 8 to 10 minutes',
      bakeCue: 'until the tempeh is golden at the edges and hot through',
    });
  }

  // Seitan
  for (const name of ['Seitan', 'Seitan strips', 'Seitan cutlets', 'Organic seitan', 'Organic seitan strips', 'Organic seitan cutlets']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'tofu', {
      qty: 8, protein: true,
      prep: `Pat the ${lower} dry and cut it into bite-size strips if it is not already sliced.`,
      brown: `Add the ${lower} in a single layer and cook, turning every couple of minutes, until golden and crisp at the edges, 6 to 8 minutes. Move to a plate.`,
      brownMin: 7,
      simmerCue: 'until the seitan is hot through and has soaked up the sauce, 8 to 10 minutes',
      bakeCue: 'until the seitan is golden at the edges and hot through',
    });
  }

  // Soy curls
  for (const name of ['Soy curls', 'Organic soy curls']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'tofu', {
      qty: 4, protein: true,
      prep: `Soak the ${lower} in warm water for 10 minutes to rehydrate, then drain and squeeze them dry.`,
      brown: `Add the ${lower} in a single layer and cook, turning every couple of minutes, until golden and crisp at the edges, 6 to 8 minutes. Move to a plate.`,
      brownMin: 7,
      simmerCue: 'until the soy curls are tender and have soaked up the sauce, 8 to 10 minutes',
      bakeCue: 'until the soy curls are golden at the edges and hot through',
    });
  }

  // Plant-based ground and strips
  for (const name of ['Plant-based ground beef', 'Organic plant-based ground beef']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'ground_beef', {
      qty: 0.65, protein: true,
      prep: `Break the ${lower} into small crumbles in a bowl and season with salt and pepper.`,
      brown: `Add the ${lower} and cook, breaking it into small crumbles with a wooden spoon, until browned and heated through, 6 to 8 minutes.`,
      brownMin: 7,
      simmerCue: `until the ${lower} is hot through and simmers in the sauce, 8 to 10 minutes`,
      bakeCue: `until the ${lower} is hot and lightly browned at the edges`,
    });
  }
  for (const name of ['Plant-based chicken strips', 'Organic plant-based chicken strips']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'chicken_breast', {
      qty: 8, protein: true,
      prep: `Pat the ${lower} dry and season with salt and pepper.`,
      brown: `Add the ${lower} in a single layer and cook for 3 minutes, then stir and cook 3 to 4 minutes more, until golden and heated through. Move to a plate.`,
      brownMin: 6,
      simmerCue: `until the ${lower} is hot through, 8 to 10 minutes`,
      bakeCue: 'until golden at the edges and hot through',
    });
  }

  // Canned beans
  const cannedBeans: Array<[string, 'black_beans' | 'white_beans', boolean]> = [
    ['Canned great northern beans', 'white_beans', true], ['Canned lima beans', 'white_beans', true],
    ['Canned baby lima beans', 'white_beans', true], ['Canned butter beans', 'white_beans', true],
    ['Canned dark red kidney beans', 'black_beans', false], ['Canned light red kidney beans', 'black_beans', false],
    ['Canned fava beans', 'black_beans', false], ['Canned cranberry beans', 'black_beans', false],
    ['Canned black-eyed peas', 'black_beans', false], ['Canned pigeon peas', 'black_beans', false],
    ['Canned adzuki beans', 'black_beans', false], ['Canned mung beans', 'black_beans', false],
  ];
  for (const [name, anchor, creamy] of cannedBeans) {
    const label = titleCase(name.replace(/^Canned /i, ''));
    const lower = label.toLowerCase();
    addHero(out, name, label, anchor, {
      qty: 1, protein: true,
      prep: `Drain the ${lower} in a colander and rinse ${creamy ? 'gently so they stay whole' : 'well under cool water; shake off the extra water'}.`,
      brown: creamy
        ? `Add the ${lower} and cook, stirring carefully, until hot, 3 to 4 minutes.`
        : `Add the ${lower} and cook, stirring gently, until hot and coated in the oil, 3 to 4 minutes.`,
      brownMin: 3,
      simmerCue: creamy ? 'until the beans are hot and creamy, 8 to 10 minutes' : 'until the beans are hot and the sauce has thickened slightly, 10 to 12 minutes',
      bakeCue: 'until the beans are hot and bubbling at the edges',
    });
  }

  // Dried lentils, split peas and whole peas
  const pulses = ['red lentils', 'green lentils', 'French green lentils', 'beluga lentils', 'yellow lentils', 'brown lentils', 'split green peas', 'split yellow peas', 'whole yellow peas', 'whole green peas'];
  const pulseTypes: Array<[string, string]> = [];
  for (const pulse of pulses) {
    pulseTypes.push([`Dried ${pulse}`, titleCase(pulse)]);
    pulseTypes.push([`Organic dried ${pulse}`, titleCase(`Organic ${pulse}`)]);
  }
  for (const [name, label] of pulseTypes) {
    const lower = label.toLowerCase();
    const pea = /peas/.test(label);
    const soft = /red lentils|yellow lentils|split .* peas/.test(label);
    const long = /whole .* peas/.test(label);
    const noun = pea ? 'peas' : 'lentils';
    addHero(out, name, label, 'lentils', {
      qty: 6, protein: true, needsSimmer: true,
      prep: `Rinse the ${lower} in a fine-mesh sieve under cool water and pick out any small stones or debris.`,
      brown: `Add the ${lower} and stir for 1 minute so every ${pea ? 'piece' : 'lentil'} is coated in the oil and seasonings.`,
      brownMin: 1,
      simmerCue: soft
        ? `until the ${noun} are tender and soft, 15 to 20 minutes`
        : long
          ? `until the ${noun} are tender but not mushy, 25 to 30 minutes`
          : `until the ${noun} are tender but not mushy, 20 to 25 minutes`,
      bakeCue: `until the ${noun} are tender and have absorbed most of the liquid`,
    });
  }

  // Potato varieties
  for (const name of ['White potatoes', 'Fingerling potatoes', 'Baby potatoes', 'New potatoes', 'Purple potatoes', 'Blue potatoes', 'Petite potatoes', 'Kennebec potatoes', 'Katahdin potatoes', 'Burbank potatoes', 'Rio Grande potatoes', 'Baby gold potatoes', 'Maris Piper potatoes', 'Charlotte potatoes']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    const cut = /fingerling/i.test(name) ? 'cut them in half lengthwise' : /baby|new|petite/i.test(name) ? 'cut any large ones in half' : 'cut them into even ¾-inch cubes';
    addHero(out, name, label, 'potatoes', {
      qty: 1, protein: false,
      prep: `Scrub the ${lower} well and ${cut}.`,
      brown: `Add the ${lower} in a single layer and cook, turning every 3 to 4 minutes, until golden and a knife slides in easily, 12 to 15 minutes.`,
      brownMin: 12,
      simmerCue: 'until the potatoes are fork-tender, 15 to 18 minutes',
      bakeCue: 'until the potatoes are fork-tender and golden at the edges',
    });
  }
  for (const name of ['Garnet sweet potatoes', 'Beauregard sweet potatoes', 'Hannah sweet potatoes', 'Japanese sweet potatoes', 'Murasaki sweet potatoes', 'Stokes Purple sweet potatoes', 'White sweet potatoes', 'Orange sweet potatoes']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'sweet_potatoes', {
      qty: 0.85, protein: false,
      prep: `Scrub the ${lower} and cut them into even ¾-inch cubes (peeling is optional).`,
      brown: `Add the ${lower} in a single layer and cook, turning every 3 to 4 minutes, until browned and tender, 10 to 12 minutes.`,
      brownMin: 10,
      simmerCue: 'until the sweet potatoes are fork-tender, 12 to 15 minutes',
      bakeCue: 'until the sweet potatoes are fork-tender and caramelized at the edges',
    });
  }

  // Mushroom varieties (the catalog mushroom items are also sides)
  const mushroomIdsAlready = new Set(['cremini_mushrooms', 'shiitake_mushrooms', 'oyster_mushrooms', 'portobello_mushrooms']);
  for (const item of FRESH_PLAIN) {
    if (!/mushrooms?$/i.test(item.name) || /turkey tail|reishi|chaga/i.test(item.name) || mushroomIdsAlready.has(item.id)) continue;
    const label = titleCase(item.name);
    const lower = label.toLowerCase();
    let prep: string;
    if (/enoki|beech|shimeji|buna-shimeji/i.test(item.name)) prep = `Trim the base of the ${lower} and separate them into small pieces.`;
    else if (/oyster|maitake|lion's mane/i.test(item.name)) prep = `Trim the base of the ${lower} and tear them into bite-size pieces.`;
    else if (/wood ear|cloud ear/i.test(item.name)) prep = `Trim the tough stems from the ${lower} and tear them into bite-size pieces.`;
    else if (/morel/i.test(item.name)) prep = `Wipe the ${lower} clean with a damp paper towel, trim the stems, and halve the large ones lengthwise.`;
    else if (/chanterelle|black trumpet/i.test(item.name)) prep = `Wipe the ${lower} clean with a damp brush, trim the stems, and leave the small ones whole.`;
    else prep = `Wipe the ${lower} clean with a damp paper towel, trim the stems, and slice them thick.`;
    addHero(out, item.name, label, 'mushrooms', {
      qty: 8, protein: false,
      prep,
      brown: `Add the ${lower} in a single layer and cook without stirring for 3 minutes, then stir and cook 3 to 4 minutes more, until their liquid cooks off and they are golden brown.`,
      brownMin: 6,
      simmerCue: 'until the mushrooms are tender and glossy with sauce, 10 to 12 minutes',
      bakeCue: 'until the mushrooms are tender and browned at the edges',
    });
  }

  // Eggs
  for (const name of ['Cage-free eggs', 'Organic eggs', 'Pasture-raised eggs', 'Free-range eggs', 'Brown eggs', 'White eggs', 'Extra-large eggs', 'Jumbo eggs', 'Duck eggs', 'Quail eggs', 'Goose eggs', 'Pasteurized eggs', 'Omega-3 eggs']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    addHero(out, name, label, 'eggs', {
      qty: /quail/i.test(name) ? 8 : 4, protein: true,
      prep: `Crack the ${lower} into a bowl, add a pinch of salt and pepper, and whisk until the yolks and whites are fully combined.`,
      brown: '', brownMin: 0, simmerCue: '',
    });
  }

  return out;
}

// ----- Heroes: ready-to-eat cheeses, dairy, dips, spreads and deli -------

function readyHeroes(): ExtraHero[] {
  const out: ExtraHero[] = [];
  const add = (name: string, label: string, anchor: string, qty: number, prep: string): void => {
    addHero(out, name, label, anchor, { qty, protein: true, prep, brown: '', brownMin: 0, simmerCue: '', cold: true });
  };

  // Hard cheeses (grated into the dish)
  for (const name of [
    'Mild cheddar cheese', 'Sharp cheddar cheese', 'Extra-sharp cheddar cheese', 'Aged cheddar cheese', 'White cheddar cheese',
    'Smoked cheddar cheese', 'Colby Jack cheese', 'Monterey Jack cheese', 'Smoked gouda cheese', 'Aged gouda cheese',
    'Gruyere cheese', 'Jarlsberg cheese', 'Havarti cheese', 'Dill havarti cheese', 'Provolone cheese', 'Smoked provolone cheese',
    'Fontina cheese', 'Asiago cheese', 'Parmesan cheese', 'Manchego cheese',
  ]) {
    const label = titleCase(name.replace(/ cheese$/i, ''));
    add(name, label, 'cheddar_cheese', 2, `Grate the ${label.toLowerCase()} on the large holes of a box grater.`);
  }

  // Soft, crumbly and creamy cheeses
  const crumbly = ['Feta', 'Bulgarian feta', 'Blue cheese', 'Gorgonzola', 'Roquefort', 'Stilton', 'Goat cheese', 'Aged goat cheese', 'Cotija', 'Queso fresco'];
  const creamy = ['Whole-milk ricotta', 'Part-skim ricotta', 'Quark', 'Fromage blanc'];
  const soft = ['Brie', 'Camembert', 'Burrata', 'Buffalo mozzarella'];
  for (const name of crumbly) {
    const label = titleCase(name);
    add(name, label, 'cheddar_cheese', 3, `Crumble the ${label.toLowerCase()} into a bowl and let it come to room temperature for a few minutes so it softens.`);
  }
  for (const name of creamy) {
    const label = titleCase(name);
    add(name, label, 'cheddar_cheese', 3, `Spoon the ${label.toLowerCase()} into a bowl and stir until smooth and creamy.`);
  }
  for (const name of soft) {
    const label = titleCase(name);
    const verb = /burrata|mozzarella/i.test(name) ? 'Tear' : 'Cut';
    add(name, label, 'cheddar_cheese', 3, `${verb} the ${label.toLowerCase()} into bite-size pieces and let it come to room temperature for a few minutes so it softens.`);
  }

  // Plain yogurts (the flavored yogurts stay in the catalog only)
  for (const name of [
    'Organic whole-milk yogurt', 'Organic low-fat yogurt', 'Coconut-milk yogurt', 'Cashew-milk yogurt', 'Low-fat Greek yogurt',
    'Nonfat Greek yogurt', 'Whole-milk Greek yogurt', 'Organic low-fat Greek yogurt', 'Organic nonfat Greek yogurt',
  ]) {
    const label = titleCase(name);
    add(name, label, 'greek_yogurt', 12, `Spoon the ${label.toLowerCase()} into a bowl and stir until smooth and creamy.`);
  }

  // Cottage cheese
  for (const name of ['Nonfat cottage cheese', 'Organic cottage cheese', '4% cottage cheese', '2% cottage cheese', '1% cottage cheese', 'Large-curd cottage cheese', 'Small-curd cottage cheese', 'Whipped cottage cheese']) {
    const label = titleCase(name);
    const lower = label.toLowerCase();
    const prep = /whipped/i.test(name)
      ? `Spoon the ${lower} into a bowl and stir until smooth.`
      : `Spoon the ${lower} into a bowl and break up any large curds with a fork.`;
    add(name, label, 'cottage_cheese', 8, prep);
  }

  // Hummus flavors
  const hummusSkip = new Set(['roasted red pepper hummus', 'garlic hummus', 'beet hummus']);
  for (const flavor of HUMMUS_FLAVORS) {
    const name = `${flavor} hummus`;
    if (hummusSkip.has(name.toLowerCase())) continue;
    const label = titleCase(name);
    add(name, label, 'hummus', 6, `Spoon the ${label.toLowerCase()} into a shallow bowl and swirl the top with the back of a spoon.`);
  }

  // Nut butters
  for (const name of [
    'Creamy peanut butter', 'Crunchy peanut butter', 'Natural peanut butter', 'No-stir peanut butter', 'Reduced-fat peanut butter',
    'Crunchy almond butter', 'Raw almond butter', 'Cashew butter', 'Pecan butter', 'Pistachio butter', 'Walnut butter', 'Macadamia butter',
    'Cinnamon almond butter', 'Honey peanut butter',
  ]) {
    const label = titleCase(name);
    add(name, label, 'peanut_butter', 2, `Stir the ${label.toLowerCase()} well so it spreads easily.`);
  }

  // Deli meats
  for (const name of [
    'Deli smoked turkey', 'Deli honey ham', 'Deli Black Forest ham', 'Deli Virginia ham', 'Deli salami', 'Deli mortadella', 'Deli pepperoni',
    'Deli prosciutto', 'Deli bologna', 'Deli corned beef', 'Deli pastrami', 'Deli smoked chicken', 'Deli roasted turkey breast',
    'Deli capicola', 'Deli sopressata',
  ]) {
    const label = titleCase(name);
    add(name, label, 'turkey_deli', 4, `Stack the ${label.toLowerCase()} slices and cut them into bite-size strips.`);
  }

  return out;
}

export const CATALOG_HEROES: ExtraHero[] = [...meatHeroes(), ...otherHeroes(), ...readyHeroes()];
