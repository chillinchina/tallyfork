import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CLASSIC_RECIPES_COUNT,
  GENERATED_RECIPES_COUNT,
  RECIPES,
  RECIPE_BY_ID,
  getRecipeAllergens,
  validateRecipes,
} from '../shared/recipes';
import { FORMATS, GENERATED_QUOTAS, GENERATED_RECIPES } from '../shared/recipeGenerator';
import { BASES, HEROES } from '../shared/recipeData';
import { ALLERGENS, APPLIANCES, RECIPE_PICTURES } from '../shared/types';
import { CORE_INGREDIENT_COUNT, INGREDIENTS, INGREDIENT_BY_ID } from '../shared/catalog';
import { DEFAULT_SETTINGS, DEFAULT_STORES, generatePlan, recipeAllowed } from '../shared/planner';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHOTO_DIR = path.resolve(HERE, '..', 'public', 'recipes');

const STOP_WORDS = new Set(
  'the a an and or to in of with for on until into it is are be as at from that this then about over if so you your they their them not but while when once all any more some just very can will should use using used off out up down through each other also than need needs'.split(
    ' ',
  ),
);

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / (a.size + b.size - shared);
}

test('recipe book: 53 classics + 20,000 generated = 20,053 valid recipes', () => {
  assert.equal(CLASSIC_RECIPES_COUNT, 53);
  assert.equal(GENERATED_RECIPES_COUNT, 20_000);
  assert.equal(GENERATED_RECIPES.length, 20_000);
  assert.equal(RECIPES.length, 20_053);
  assert.deepEqual(validateRecipes(), []);

  const ids = new Set(RECIPES.map((recipe) => recipe.id));
  assert.equal(ids.size, RECIPES.length, 'recipe ids must be unique');
  const names = new Set(RECIPES.map((recipe) => recipe.name.toLowerCase()));
  assert.equal(names.size, RECIPES.length, 'recipe names must be unique');

  const classics = RECIPES.slice(0, CLASSIC_RECIPES_COUNT);
  assert.ok(classics.every((recipe) => !recipe.generated), 'first 53 recipes are the hand-written classics');
  assert.ok(RECIPES.slice(CLASSIC_RECIPES_COUNT).every((recipe) => Boolean(recipe.generated)));
  // Classic ids are unchanged, so saved plans from before the recipe box grew still load.
  assert.ok(RECIPE_BY_ID['sheet_pan_lemon_chicken']);
  assert.ok(RECIPE_BY_ID['pb_banana_oats']);

  const byMeal: Record<string, number> = {};
  for (const recipe of GENERATED_RECIPES) byMeal[recipe.mealType] = (byMeal[recipe.mealType] ?? 0) + 1;
  for (const [mealType, quota] of Object.entries(GENERATED_QUOTAS)) {
    assert.equal(byMeal[mealType], quota, `${mealType} should have ${quota} generated recipes`);
  }
});

test('every recipe has a dish-style photo and every photo file exists', () => {
  const used = new Set<string>();
  for (const recipe of RECIPES) {
    assert.ok(recipe.picture, `${recipe.id} needs a picture`);
    assert.ok((RECIPE_PICTURES as readonly string[]).includes(recipe.picture as string), `${recipe.id} has a known picture key`);
    used.add(recipe.picture as string);
  }
  assert.equal(used.size, RECIPE_PICTURES.length, 'all dish styles are used');
  for (const key of RECIPE_PICTURES) {
    const file = path.join(PHOTO_DIR, `${key}.jpg`);
    assert.ok(existsSync(file), `public/recipes/${key}.jpg should exist`);
    assert.ok(statSync(file).size > 15_000, `public/recipes/${key}.jpg should be a real photo`);
  }
  const files = readdirSync(PHOTO_DIR);
  const orphanPhotos = files.filter((name) => name.endsWith('.jpg') && !RECIPE_PICTURES.includes(name.replace(/\.jpg$/, '') as never));
  assert.deepEqual(orphanPhotos, []);
  assert.ok(files.includes('CREDITS.txt'), 'photo credits file is present');
});

test('every generated dish style has its own dedicated photo', () => {
  const pictureKeys = FORMATS.map((format) => format.picture);
  assert.equal(new Set(pictureKeys).size, FORMATS.length, 'no two dish styles share a photo');
  const formatByKey = new Map(FORMATS.map((format) => [format.key, format]));
  for (const format of FORMATS) {
    assert.equal(format.picture, format.key, `${format.key} uses the photo named for its dish style`);
    assert.ok((RECIPE_PICTURES as readonly string[]).includes(format.picture), `${format.key} uses a listed photo key`);
    assert.ok(existsSync(path.join(PHOTO_DIR, `${format.picture}.jpg`)), `public/recipes/${format.picture}.jpg exists for ${format.key}`);
  }
  // Extra photos (not used by a dish style) belong to hand-written classics.
  const classicPictures = new Set(RECIPES.slice(0, CLASSIC_RECIPES_COUNT).map((recipe) => recipe.picture as string));
  const stylePictures = new Set(pictureKeys as string[]);
  const extraPictures = (RECIPE_PICTURES as readonly string[]).filter((key) => !stylePictures.has(key));
  assert.ok(extraPictures.length > 0, 'classic-only photos are listed');
  for (const key of extraPictures) {
    assert.ok(classicPictures.has(key), `${key} is used by a hand-written classic`);
  }
  // CREDITS.txt lists every photo.
  const credits = readFileSync(path.join(PHOTO_DIR, 'CREDITS.txt'), 'utf8');
  for (const key of RECIPE_PICTURES) {
    assert.ok(new RegExp(`(^|[^a-z_])${key}([^a-z_]|$)`).test(credits), `CREDITS.txt lists ${key}`);
  }
  // Each generated recipe shows the photo of its own dish style.
  for (const recipe of GENERATED_RECIPES) {
    const format = formatByKey.get(recipe.generated?.format ?? '');
    assert.ok(format, `${recipe.id} has a known dish style`);
    assert.equal(recipe.picture, format?.picture, `${recipe.id} uses the photo of its dish style`);
  }
  // Every classic also uses a listed photo.
  for (const recipe of RECIPES.slice(0, CLASSIC_RECIPES_COUNT)) {
    assert.ok((RECIPE_PICTURES as readonly string[]).includes(recipe.picture as string), `${recipe.id} has a listed photo key`);
  }
});

test('generated recipes have long instructions, real catalog ingredients, and full metadata', () => {
  let withTimers = 0;
  for (const recipe of GENERATED_RECIPES) {
    const meta = recipe.generated;
    assert.ok(meta, `${recipe.id} carries its generated recipe info`);
    assert.ok(recipe.steps.length >= 6, `${recipe.id} should have at least 6 steps (has ${recipe.steps.length})`);
    const words = recipe.steps
      .map((step) => step.text)
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;
    assert.ok(words >= 200, `${recipe.id} should have long instructions (has ${words} words)`);
    assert.ok(recipe.description.length >= 20, `${recipe.id} needs a real description`);
    assert.ok(recipe.tip && recipe.tip.length >= 20, `${recipe.id} needs a cooking tip`);
    assert.ok(recipe.ingredients.length >= 3, `${recipe.id} needs at least 3 ingredients`);
    for (const item of recipe.ingredients) {
      assert.ok(INGREDIENT_BY_ID[item.ingredientId], `${recipe.id} uses a catalog ingredient (${item.ingredientId})`);
      assert.ok(item.qty > 0 && Number.isFinite(item.qty), `${recipe.id} has a positive quantity for ${item.ingredientId}`);
    }
    const ingredientIds = recipe.ingredients.map((item) => item.ingredientId);
    assert.equal(new Set(ingredientIds).size, ingredientIds.length, `${recipe.id} lists each ingredient once`);
    assert.ok(recipe.baseServings >= 2, `${recipe.id} serves at least 2`);
    assert.ok(recipe.activeMin > 0 && recipe.totalMin >= recipe.activeMin, `${recipe.id} has sane times`);
    assert.ok([1, 2, 3].includes(recipe.skill));
    assert.ok(recipe.appliances.every((appliance) => APPLIANCES.includes(appliance)));
    assert.ok(ALLERGENS.length > 0);
    if (recipe.steps.some((step) => (step.timerSeconds ?? 0) > 0 && Boolean(step.timerLabel))) withTimers += 1;
  }
  assert.ok(withTimers > 6_000, `most generated recipes should have a built-in timer step (got ${withTimers})`);
  const formats = new Set(GENERATED_RECIPES.map((recipe) => recipe.generated!.format));
  assert.ok(formats.size >= 55, `the book covers many dish styles (got ${formats.size})`);
  const formatKeys = new Set(FORMATS.map((format) => format.key));
  for (const key of formats) assert.ok(formatKeys.has(key), `format ${key} is defined`);
});

test('generated recipes do not repeat the same dish, base, and flavor', () => {
  const dishBaseFlavor = new Set<string>();
  const dishBaseVeg = new Set<string>();
  const strictFormats = new Set(FORMATS.filter((format) => format.strictVariety).map((format) => format.key));
  assert.ok(strictFormats.size >= 20);
  for (const recipe of GENERATED_RECIPES) {
    const { format, hero, kit, side, extraVeg } = recipe.generated!;
    const dishKey = `${format}|${hero}|${kit}`;
    assert.ok(!dishBaseFlavor.has(dishKey), `duplicate dish+base+flavor: ${dishKey}`);
    dishBaseFlavor.add(dishKey);
    if (strictFormats.has(format)) {
      // The vegetable or fruit of a dish: `side` for veg-side styles (oats, yogurt, salads),
      // `extraVeg` for base-side styles (sandwich, wrap, toast).
      const veg = extraVeg ?? side;
      const vegKey = `${format}|${hero}|${veg}`;
      assert.ok(!dishBaseVeg.has(vegKey), `duplicate dish+base+vegetable (for example yogurt with apples vs bananas): ${vegKey}`);
      dishBaseVeg.add(vegKey);
    }
  }
  // Within one dish style and base, no two generated recipes share the exact same ingredient list.
  const signatures = new Set<string>();
  for (const recipe of GENERATED_RECIPES) {
    const { format, hero } = recipe.generated!;
    const signature = `${format}|${hero}|${recipe.ingredients
      .map((item) => item.ingredientId)
      .sort()
      .join(',')}`;
    assert.ok(!signatures.has(signature), `${recipe.id} repeats the ingredient list of another recipe of the same style`);
    signatures.add(signature);
  }
});

test('similar dish styles stay clearly different in their instructions', () => {
  const strictFormats = new Set(FORMATS.filter((format) => format.strictVariety).map((format) => format.key));
  const groups = new Map<string, Array<{ id: string; words: Set<string> }>>();
  for (const recipe of GENERATED_RECIPES) {
    const { format, hero } = recipe.generated!;
    if (!strictFormats.has(format)) continue;
    const key = `${format}|${hero}`;
    const bucket = groups.get(key) ?? [];
    bucket.push({ id: recipe.id, words: tokens(recipe.steps.map((step) => step.text).join(' ')) });
    groups.set(key, bucket);
  }
  let pairs = 0;
  let max = 0;
  let maxPair = '';
  for (const bucket of groups.values()) {
    for (let i = 0; i < bucket.length; i += 1) {
      for (let j = i + 1; j < bucket.length; j += 1) {
        const value = jaccard(bucket[i].words, bucket[j].words);
        pairs += 1;
        if (value > max) {
          max = value;
          maxPair = `${bucket[i].id} <> ${bucket[j].id}`;
        }
      }
    }
  }
  assert.ok(pairs >= 500, `expected plenty of same-style comparisons (got ${pairs})`);
  assert.ok(max < 0.92, `instructions should differ between same-style recipes (max overlap ${max.toFixed(3)}: ${maxPair})`);
});

test('generated recipes honor hard filters like appliances, diet, and allergies', () => {
  const noApplianceVegan = {
    ...DEFAULT_SETTINGS,
    appliances: [],
    diets: ['vegan' as const, 'gluten_free' as const],
    atHome: [],
  };
  const allowed = RECIPES.filter((recipe) => recipeAllowed(recipe, noApplianceVegan));
  assert.ok(allowed.length > 20, 'no-cook vegan gluten-free recipes exist');
  assert.ok(allowed.every((recipe) => recipe.appliances.length === 0));

  const peanutFree = { ...DEFAULT_SETTINGS, allergies: ['peanuts' as const], atHome: [] };
  const peanutRecipes = RECIPES.filter((recipe) => recipe.ingredients.some((item) => item.ingredientId === 'peanut_butter'));
  assert.ok(peanutRecipes.length > 100, 'peanut butter recipes exist in the box');
  for (const recipe of peanutRecipes) {
    assert.equal(recipeAllowed(recipe, peanutFree), false, `${recipe.id} must be blocked for a peanut allergy`);
  }
});

test('a kitchen with no appliances still gets a varied week of no-cook dinners', () => {
  const noAppliance = {
    ...DEFAULT_SETTINGS,
    appliances: [],
    mealsPerDay: 1,
    days: 7,
    skill: 3 as const,
    maxTime: 0,
    atHome: [],
  };
  const noCookDinners = RECIPES.filter((recipe) => recipe.mealType === 'dinner' && recipeAllowed(recipe, noAppliance));
  assert.ok(noCookDinners.length >= 15, `expected plenty of no-cook dinners (got ${noCookDinners.length})`);
  assert.ok(noCookDinners.every((recipe) => recipe.appliances.length === 0));

  const plan = generatePlan(noAppliance, DEFAULT_STORES, 20261227, new Date('2026-12-27T12:00:00Z'));
  const dinnerIds = plan.slots
    .filter((slot) => slot.kind === 'cook' && slot.mealType === 'dinner' && slot.recipeId)
    .map((slot) => slot.recipeId as string);
  assert.equal(dinnerIds.length, 7, 'the no-appliance week has a dinner every night');
  const distinct = new Set(dinnerIds);
  assert.ok(distinct.size >= 5, `no-appliance week should rotate its dinners (got ${distinct.size} distinct)`);
  for (const id of distinct) {
    assert.ok(RECIPE_BY_ID[id], `${id} is a real recipe`);
    assert.equal(RECIPE_BY_ID[id].appliances.length, 0, `${id} should need no appliances`);
  }
});

test('new recipes keep honest allergens and clean step text', () => {
  // Reference prices and macros are not the only safety data: an allergy filter only works
  // when every ingredient that names a nut, sesame or soy actually carries that allergen.
  const gouda = INGREDIENT_BY_ID['gouda_cheese'];
  assert.ok(gouda && gouda.allergens.includes('milk'));
  const halibut = INGREDIENT_BY_ID['halibut_fillets'];
  assert.ok(halibut && halibut.allergens.includes('fish'));
  assert.ok(INGREDIENTS.some((ingredient) => ingredient.id === 'almond_butter' && ingredient.allergens.includes('tree_nuts')));

  let almondButterRecipes = 0;
  let hummusRecipes = 0;
  const badText: string[] = [];
  const simmerFormats = new Set(['stew', 'soup', 'curry', 'chili', 'pilaf', 'slow_cooker', 'pressure_cooker', 'rice_cooker']);
  const needsSimmerIds = new Set(Object.values(HEROES).filter((hero) => hero.needsSimmer).map((hero) => hero.id));
  for (const recipe of RECIPES.slice(CLASSIC_RECIPES_COUNT)) {
    const ids = recipe.ingredients.map((item) => item.ingredientId);
    const allergens = getRecipeAllergens(recipe);
    if (ids.includes('almond_butter')) {
      almondButterRecipes += 1;
      assert.ok(allergens.includes('tree_nuts'), `${recipe.id} uses almond butter but hides tree nuts`);
    }
    if (ids.some((id) => id.includes('hummus'))) {
      hummusRecipes += 1;
      assert.ok(allergens.includes('sesame'), `${recipe.id} uses hummus but hides sesame`);
    }
    if (badText.length < 3) {
      const text = recipe.steps.map((step) => step.text).join(' ');
      if (/until until|when until/i.test(text)) badText.push(recipe.id);
      // Bread-base sandwiches must not talk about bun halves.
      if (/sandwich/i.test(recipe.generated?.format ?? '') && /(sourdough|rye|whole wheat|multigrain|pumpernickel|seeded rye) bread/.test(text) && text.includes('bun half')) badText.push(recipe.id);
      if (/the (baby Kale|cherry Tomatoes|rainbow Carrots|yellow Peaches|Baby Spinach)\b/.test(text)) badText.push(recipe.id);
      if (/risotto/i.test(recipe.name) && /\b(basmati|jasmine|wild rice|red rice)\b/i.test(text)) badText.push(recipe.id);
      // Catalog names title-cased once must not turn "Cox's" into "Cox'S" or leak organic twins.
      if (/\w'S\b/.test(`${recipe.name} ${text}`)) badText.push(recipe.id);
      if (/\bFrozen organic\b/i.test(`${recipe.name} ${text}`)) badText.push(recipe.id);
      // Lowercased meat labels must not keep a capital letter mid-sentence ("merguez Sausage").
      if (/\b[a-z]+ (?:Sausage|Beef|Roast|Steak|Chops|Breast|Thighs|Drumsticks|Tenderloin|Brisket|Cutlets|Fillet|Fillets|Shank|Belly)\b/.test(text)) badText.push(recipe.id);
      // Recipe names must not repeat a word, including a hyphenated tail ("Lemon-Butter Butter Beans").
      const nameWords = recipe.name
        .toLowerCase()
        .split(/\s+/)
        .map((word) => word.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
        .filter((word) => word.length > 0);
      for (let i = 0; i + 1 < nameWords.length; i += 1) {
        const a = nameWords[i];
        const b = nameWords[i + 1];
        if (a === b || (a.includes('-') && a.endsWith(`-${b}`)) || (b.includes('-') && b.startsWith(`${a}-`))) {
          badText.push(recipe.id);
          break;
        }
      }
      // Noodle bases belong in noodle soup, not in pasta formats that say "al dente" and "drain the pasta".
      const format = recipe.generated?.format ?? '';
      const baseDef = recipe.generated?.base ? BASES[recipe.generated.base] : undefined;
      if (baseDef?.noodle && !format.includes('noodle_soup')) badText.push(recipe.id);
      if (baseDef?.noodle && /\b(al dente|drain the pasta|twirl the pasta|the pasta is (tender|done)|pasta does not stick)\b/i.test(text)) badText.push(recipe.id);
      // Dried pulses need liquid and a long simmer, never a dry pan or a cold sandwich.
      if (recipe.generated && needsSimmerIds.has(recipe.generated.hero) && !simmerFormats.has(format)) badText.push(recipe.id);
      // Fractional cup amounts take a singular unit ("½ cup of milk", not "½ cups of milk").
      if (/(?:^|[^0-9½¼¾⅓⅔])(?:½|¼|¾|⅓|⅔|1)\s+cups\b/.test(text)) badText.push(recipe.id);
    }
  }
  assert.deepEqual(badText, [], 'generated step text has no doubled cues, case slips, or wrong base wording');
  assert.ok(almondButterRecipes >= 3, 'almond butter recipes exist and carry the tree-nut allergen');
  assert.ok(hummusRecipes >= 30, 'hummus recipes exist and carry the sesame allergen');
});

test('catalog ingredients appear in generated recipes as mains, sides, and bases', () => {
  const generatedIds = new Set(INGREDIENTS.slice(CORE_INGREDIENT_COUNT).map((item) => item.id));
  const usedAsHero = new Set<string>();
  const usedAsSide = new Set<string>();
  const usedAsBase = new Set<string>();
  const usedAnywhere = new Set<string>();
  for (const recipe of RECIPES.slice(CLASSIC_RECIPES_COUNT)) {
    const meta = recipe.generated!;
    if (generatedIds.has(meta.hero)) usedAsHero.add(meta.hero);
    // Base-side styles keep the vegetable in extraVeg and the base in side; veg-side styles keep the side in side.
    const sideId = meta.extraVeg ?? meta.side;
    if (generatedIds.has(sideId)) usedAsSide.add(sideId);
    if (meta.base && generatedIds.has(meta.base)) usedAsBase.add(meta.base);
    for (const item of recipe.ingredients) {
      if (generatedIds.has(item.ingredientId)) usedAnywhere.add(item.ingredientId);
    }
  }
  assert.ok(usedAsHero.size >= 400, `generated catalog items should be mains in many recipes (got ${usedAsHero.size})`);
  assert.ok(usedAsSide.size >= 700, `generated catalog items should be sides in many recipes (got ${usedAsSide.size})`);
  assert.ok(usedAsBase.size >= 400, `generated catalog items should be bases in many recipes (got ${usedAsBase.size})`);
  assert.ok(usedAnywhere.size >= 1500, `many generated catalog items should show up in recipe ingredient lists (got ${usedAnywhere.size})`);
  // Every catalog-based recipe line keeps its catalog id, so its price tag, group, and allergens stay catalog data.
  for (const id of [...usedAsHero, ...usedAsSide, ...usedAsBase]) {
    assert.ok(INGREDIENT_BY_ID[id], `${id} must be a catalog ingredient`);
  }
});
