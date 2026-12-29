// ---------------------------------------------------------------------------
// Building blocks for the generated recipe library: flavor kits, main
// ingredients (heroes), sides and bases, each with the text the recipe writer
// needs to build long, specific instructions.
// Quantities are in the ingredient's canonical unit from shared/catalog.ts and
// are given for 2 servings unless the format says otherwise.
// ---------------------------------------------------------------------------
import type { Cuisine, IngredientGroup, RecipePicture } from './types';
import { EXTRA_BASES, EXTRA_HEROES, EXTRA_LABELS, EXTRA_SIDES, heroAnchorOf } from './recipeExtras';

export type { RecipePicture };

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

export function hash32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Turns 1.5 into "1½" for recipe text. */
export function niceQty(value: number): string {
  const rounded = Math.round(value * 4) / 4;
  const whole = Math.floor(rounded + 1e-9);
  const frac = rounded - whole;
  if (frac < 0.01) return String(whole);
  if (Math.abs(frac - 0.25) < 0.02) return whole ? `${whole}¼` : '¼';
  if (Math.abs(frac - 0.5) < 0.02) return whole ? `${whole}½` : '½';
  if (Math.abs(frac - 0.75) < 0.02) return whole ? `${whole}¾` : '¾';
  return String(rounded);
}

// ---------------------------------------------------------------------------
// Display labels for ingredient ids (used in recipe names)
// ---------------------------------------------------------------------------

export const LABEL: Record<string, string> = {
  bananas: 'Banana',
  apples: 'Apple',
  bell_pepper: 'Bell Peppers',
  spinach: 'Baby Spinach',
  potatoes: 'Potatoes',
  sweet_potatoes: 'Sweet Potatoes',
  onions: 'Onion',
  garlic: 'Garlic',
  lemon: 'Lemon',
  lime: 'Lime',
  avocado: 'Avocado',
  tomatoes: 'Tomatoes',
  cucumber: 'Cucumber',
  zucchini: 'Zucchini',
  broccoli: 'Broccoli',
  green_beans: 'Green Beans',
  asparagus: 'Asparagus',
  carrots: 'Carrots',
  celery: 'Celery',
  mushrooms: 'Mushrooms',
  lettuce: 'Romaine',
  coleslaw_mix: 'Coleslaw Mix',
  scallions: 'Scallions',
  ginger: 'Ginger',
  chicken_thighs: 'Chicken Thighs',
  chicken_breast: 'Chicken Breast',
  ground_turkey: 'Ground Turkey',
  ground_beef: 'Ground Beef',
  beef_stew: 'Beef Stew Meat',
  flank_steak: 'Flank Steak',
  salmon: 'Salmon',
  white_fish: 'Cod',
  shrimp: 'Shrimp',
  tuna: 'Tuna',
  turkey_deli: 'Turkey',
  tofu: 'Tofu',
  eggs: 'Eggs',
  milk: 'Milk',
  greek_yogurt: 'Greek Yogurt',
  cheddar_cheese: 'Cheddar',
  mozzarella: 'Mozzarella',
  cottage_cheese: 'Cottage Cheese',
  cream_cheese: 'Cream Cheese',
  ricotta: 'Ricotta',
  butter: 'Butter',
  bread: 'Bread',
  buns: 'Buns',
  flour_tortillas: 'Flour Tortillas',
  corn_tortillas: 'Corn Tortillas',
  oats: 'Oats',
  rice: 'Rice',
  pasta: 'Penne',
  spaghetti: 'Spaghetti',
  ziti: 'Ziti',
  orzo: 'Orzo',
  couscous: 'Couscous',
  barley: 'Barley',
  black_beans: 'Black Beans',
  chickpeas: 'Chickpeas',
  white_beans: 'White Beans',
  lentils: 'Lentils',
  diced_tomatoes: 'Diced Tomatoes',
  crushed_tomatoes: 'Crushed Tomatoes',
  marinara: 'Marinara',
  tomato_soup: 'Tomato Soup',
  salsa: 'Salsa',
  corn: 'Corn',
  coconut_milk: 'Coconut Milk',
  vegetable_broth: 'Vegetable Broth',
  chicken_broth: 'Chicken Broth',
  beef_broth: 'Beef Broth',
  tomato_paste: 'Tomato Paste',
  peanut_butter: 'Peanut Butter',
  honey: 'Honey',
  soy_sauce: 'Soy Sauce',
  olive_oil: 'Olive Oil',
  mayo: 'Mayonnaise',
  breadcrumbs: 'Breadcrumbs',
  taco_seasoning: 'Taco Seasoning',
  curry_powder: 'Curry Powder',
  paprika: 'Paprika',
  chili_powder: 'Chili Powder',
  dried_oregano: 'Dried Oregano',
  cinnamon: 'Cinnamon',
  red_curry_paste: 'Red Curry Paste',
  pancake_mix: 'Pancake Mix',
  frozen_berries: 'Mixed Berries',
  frozen_peas_carrots: 'Peas & Carrots',
  frozen_stir_fry_veg: 'Stir-Fry Vegetables',
  frozen_butternut_squash: 'Butternut Squash',
  hummus: 'Hummus',
};

// Labels for the generated heroes, sides and bases (shared/recipeExtras.ts).
Object.assign(LABEL, EXTRA_LABELS);

export function labelOf(id: string): string {
  return LABEL[id] ?? id.replace(/_/g, ' ');
}

/** Lower-case version for use in the middle of a sentence. */
export function lowerLabel(id: string): string {
  return labelOf(id).toLowerCase();
}

// ---------------------------------------------------------------------------
// Flavor kits. A kit is a flavor style (sauce, spice blend, dressing or
// topping) that goes with a hero and a side.
// ---------------------------------------------------------------------------

export interface FlavorKit {
  id: string;
  /** Name adjective, for example "Lemon-Oregano". */
  adj: string;
  cuisine: Cuisine;
  /** [ingredientId, qty for 2 servings]. */
  items: Array<[string, number]>;
  /** How to mix the flavor base before it goes in. */
  prep: string;
  /** How the flavor goes into the dish. */
  add: string;
  /** Finishing touch. */
  finish: string;
  tip: string;
  /** cold = can be used without heat (salads, sandwiches, bowls). */
  cold?: boolean;
  /** sweet = fruit / breakfast / snack kits. */
  sweet?: boolean;
}

export const KITS: FlavorKit[] = [
  // ----- Mexican -----
  {
    id: 'taco_lime',
    adj: 'Smoky Chili-Lime',
    cuisine: 'Mexican',
    items: [
      ['taco_seasoning', 1.5],
      ['chili_powder', 1],
      ['lime', 0.5],
      ['garlic', 1],
      ['olive_oil', 1],
    ],
    prep: 'In a small bowl, stir together the taco seasoning, chili powder, minced garlic, and the juice of half a lime into a thick, fragrant paste.',
    add: 'Add the spice mixture and the olive oil to the pan and stir for 30 seconds, until the spices smell toasted and coat every piece evenly.',
    finish: 'Squeeze the remaining lime half over the top and taste; add a pinch of salt if the flavors need lifting.',
    tip: 'Toasting the spices for even 30 seconds before the liquid goes in deepens the smoky flavor.',
  },
  {
    id: 'salsa_cheddar',
    adj: 'Salsa & Cheddar',
    cuisine: 'Mexican',
    items: [
      ['salsa', 0.5],
      ['cheddar_cheese', 0.25],
      ['chili_powder', 1],
      ['scallions', 0.25],
    ],
    prep: 'Measure the salsa and grate the cheddar so both are ready to go; slice the scallions on a bias and keep the white and green parts together.',
    add: 'Pour the salsa into the pan, stir in the chili powder, and let it bubble for 2 minutes so the raw tomato taste cooks out.',
    finish: 'Sprinkle the grated cheddar and scallions over the top, cover for 1 minute to melt, and serve as soon as the cheese looks glossy.',
    tip: 'Take the pan off the heat before adding the cheese so it melts without turning oily.',
  },
  {
    id: 'chili_tomato',
    adj: 'Smoky Tomato',
    cuisine: 'Mexican',
    items: [
      ['diced_tomatoes', 0.75],
      ['tomato_paste', 1],
      ['chili_powder', 1.5],
      ['paprika', 1],
      ['garlic', 1],
    ],
    prep: 'Open the diced tomatoes and measure the tomato paste, chili powder, paprika, and minced garlic into one small bowl so they are ready to add together.',
    add: 'Add the tomato paste and spices first and stir for 1 minute, then pour in the diced tomatoes with their juices and scrape up anything stuck to the pan.',
    finish: 'Let the sauce cook down until it is thick enough to coat a spoon, then taste and add salt and a pinch of sugar if it tastes sharp.',
    tip: 'Frying the tomato paste for a minute before the tomatoes go in removes the tinny taste.',
  },
  {
    id: 'avocado_lime',
    adj: 'Avocado & Lime',
    cuisine: 'Mexican',
    items: [
      ['avocado', 1],
      ['lime', 1],
      ['scallions', 0.25],
      ['olive_oil', 1],
    ],
    prep: 'Cut the avocado into cubes, squeeze the lime over it right away so it stays green, and slice the scallions.',
    add: 'Fold the avocado, lime juice, scallions, and olive oil into the pan at the very end, off the heat, so the avocado stays firm and creamy.',
    finish: 'Taste, add salt and more lime if you like, and serve right away while the avocado is bright.',
    tip: 'Choose an avocado that gives slightly when you press the stem end; it will hold its shape when folded in.',
    cold: true,
  },
  // ----- Italian -----
  {
    id: 'garlic_tomato',
    adj: 'Garlic-Herb Tomato',
    cuisine: 'Italian',
    items: [
      ['crushed_tomatoes', 0.75],
      ['garlic', 2],
      ['dried_oregano', 1.5],
      ['olive_oil', 2],
    ],
    prep: 'Mince the garlic, open the crushed tomatoes, and measure the oregano into a small pinch bowl.',
    add: 'Pour the crushed tomatoes into the pan with the oregano and a pinch of salt, and scrape the bottom of the pan with a wooden spoon to loosen every browned bit.',
    finish: 'Let the sauce bubble gently until it looks glossy, then drizzle with a little more olive oil and taste for salt.',
    tip: 'Crush a clove of garlic with the flat side of your knife first; it gives up more flavor and browns less.',
  },
  {
    id: 'ricotta_herb',
    adj: 'Creamy Ricotta & Herb',
    cuisine: 'Italian',
    items: [
      ['ricotta', 3],
      ['mozzarella', 0.25],
      ['dried_oregano', 1],
      ['garlic', 1],
      ['olive_oil', 1],
    ],
    prep: 'Mash the ricotta with the minced garlic and oregano in a bowl until it is smooth and spreadable, then set it near the stove.',
    add: 'Drop spoonfuls of the ricotta mixture over the hot food, scatter the mozzarella on top, and cover the pan for 2 minutes so everything melts together.',
    finish: 'Finish with a thread of olive oil and a crack of black pepper, then taste for salt.',
    tip: 'Whole-milk ricotta tastes creamier and melts more evenly than part-skim.',
  },
  {
    id: 'marinara_mozzarella',
    adj: 'Marinara & Mozzarella',
    cuisine: 'Italian',
    items: [
      ['marinara', 6],
      ['mozzarella', 0.4],
      ['dried_oregano', 1],
      ['olive_oil', 1],
    ],
    prep: 'Grate the mozzarella and measure the marinara sauce into a bowl; stir the oregano into the sauce.',
    add: 'Pour the marinara into the pan, bring it to a brisk simmer, and let it cook for 3 minutes so it thickens and loses its raw edge.',
    finish: 'Scatter the mozzarella over the top, cover until it melts, and finish with a drizzle of olive oil.',
    tip: 'Let the marinara simmer before the cheese goes on; a wet sauce makes the topping slide off.',
  },
  // ----- American -----
  {
    id: 'smoky_cheddar',
    adj: 'Smoky Paprika & Cheddar',
    cuisine: 'American',
    items: [
      ['paprika', 1.5],
      ['cheddar_cheese', 0.35],
      ['butter', 1],
      ['garlic', 1],
    ],
    prep: 'Grate the cheddar, mince the garlic, and mix the paprika with a pinch of salt and pepper in a small dish.',
    add: 'Add the butter, garlic, and paprika to the pan and stir for 1 minute until fragrant; do not let the garlic brown.',
    finish: 'Fold in the cheddar off the heat, a handful at a time, until it melts into a smooth, smoky sauce.',
    tip: 'Keep the heat low when the cheese goes in; high heat makes cheddar turn grainy.',
  },
  {
    id: 'honey_butter_herb',
    adj: 'Honey-Butter Herb',
    cuisine: 'American',
    items: [
      ['honey', 0.5],
      ['butter', 1.5],
      ['dried_oregano', 1],
      ['garlic', 1],
    ],
    prep: 'Warm the honey and butter together in a small saucepan over low heat until the butter melts, then stir in the oregano and minced garlic.',
    add: 'Pour the honey butter over the hot food and toss for 1 minute so it coats every piece in a glossy glaze.',
    finish: 'Taste and add a pinch of salt; the salt keeps the honey from tasting flat.',
    tip: 'Add the honey butter at the end, off direct heat, so the honey does not scorch.',
  },
  {
    id: 'creamy_scallion',
    adj: 'Creamy Garlic & Scallion',
    cuisine: 'American',
    items: [
      ['greek_yogurt', 0.35],
      ['scallions', 0.25],
      ['garlic', 1],
      ['lemon', 0.5],
      ['olive_oil', 1],
    ],
    prep: 'Stir the Greek yogurt with the minced garlic, the juice of half a lemon, and half of the sliced scallions.',
    add: 'Take the pan off the heat and swirl in the yogurt sauce so it turns silky without curdling.',
    finish: 'Scatter the remaining scallions on top and add salt and pepper to taste.',
    tip: 'Temper cold yogurt by stirring in a spoonful of the hot pan juices before it goes into the pan.',
    cold: true,
  },
  // ----- Mediterranean -----
  {
    id: 'lemon_oregano',
    adj: 'Lemon-Oregano',
    cuisine: 'Mediterranean',
    items: [
      ['lemon', 1],
      ['dried_oregano', 1.5],
      ['garlic', 2],
      ['olive_oil', 2],
    ],
    prep: 'Zest half the lemon, then juice the whole lemon and mix the juice with the oregano, minced garlic, and olive oil.',
    add: 'Pour the lemon mixture into the pan and toss for 1 minute so the garlic softens and the lemon juice cooks down slightly.',
    finish: 'Scatter the lemon zest over the top, taste, and add salt and pepper.',
    tip: 'Wash the lemon well before zesting, and zest it before juicing for a cleaner grip.',
    cold: true,
  },
  {
    id: 'yogurt_garlic',
    adj: 'Garlic-Herb Yogurt',
    cuisine: 'Mediterranean',
    items: [
      ['greek_yogurt', 0.5],
      ['garlic', 1],
      ['dried_oregano', 1],
      ['lemon', 0.5],
      ['olive_oil', 1],
    ],
    prep: 'Mix the Greek yogurt with the minced garlic, oregano, lemon juice, and a pinch of salt; let it sit while you cook so the garlic mellows.',
    add: 'Spoon the yogurt over the hot food or swirl it in off the heat to make a creamy sauce.',
    finish: 'Drizzle with olive oil and add a last squeeze of lemon before serving.',
    tip: 'Let the yogurt come to room temperature first; cold yogurt can split in a hot pan.',
    cold: true,
  },
  {
    id: 'med_tomato',
    adj: 'Tomato & Oregano-Oil',
    cuisine: 'Mediterranean',
    items: [
      ['tomatoes', 2],
      ['dried_oregano', 1.5],
      ['garlic', 1],
      ['olive_oil', 2],
      ['lemon', 0.5],
    ],
    prep: 'Cut the tomatoes into wedges, mince the garlic, and squeeze the lemon into the olive oil with the oregano.',
    add: 'Add the tomatoes, garlic, and oregano oil to the pan and cook for 3 minutes, crushing a few tomatoes with the spoon to make a quick sauce.',
    finish: 'Finish with the lemon juice and a pinch of salt, and taste before serving.',
    tip: 'Salting the tomatoes as they cook draws out their juice and makes the sauce cling.',
  },
  {
    id: 'roasted_paprika',
    adj: 'Smoky Pepper-Paprika',
    cuisine: 'Mediterranean',
    items: [
      ['paprika', 1.5],
      ['garlic', 1],
      ['lemon', 0.5],
      ['olive_oil', 2],
      ['dried_oregano', 0.5],
    ],
    prep: 'Mix the paprika, oregano, minced garlic, olive oil, and lemon juice into a loose paste.',
    add: 'Spoon the paste over the hot food and stir for 1 minute until it turns a deep red and smells smoky.',
    finish: 'Squeeze over the lemon and taste for salt; a little more olive oil makes it silkier.',
    tip: 'Paprika burns quickly, so keep the heat at medium and keep stirring.',
  },
  // ----- East Asian -----
  {
    id: 'ginger_soy',
    adj: 'Ginger-Soy',
    cuisine: 'East Asian',
    items: [
      ['soy_sauce', 1],
      ['ginger', 0.5],
      ['garlic', 2],
      ['scallions', 0.4],
      ['lemon', 0.5],
    ],
    prep: 'Grate the ginger, mince the garlic, and slice the scallions thin. Whisk them with the soy sauce, lemon juice, and 2 tablespoons of water.',
    add: 'Pour the sauce into the hot pan and let it bubble for 1 to 2 minutes, tossing constantly, until the scallions soften and the sauce reduces to a glossy coat.',
    finish: 'Turn off the heat, taste, and add a squeeze of lemon if the sauce needs brightness.',
    tip: 'Have the sauce whisked before the pan gets hot; ginger and garlic burn in seconds.',
    cold: true,
  },
  {
    id: 'scallion_ginger',
    adj: 'Scallion-Ginger',
    cuisine: 'East Asian',
    items: [
      ['soy_sauce', 0.8],
      ['ginger', 0.75],
      ['scallions', 0.4],
      ['garlic', 2],
      ['olive_oil', 1.5],
    ],
    prep: 'Cut the scallions into thin rounds, keeping the white and green parts separate, and grate the ginger.',
    add: 'Add the ginger, garlic, and white scallion parts to the pan with the soy sauce and toss for 1 minute until fragrant.',
    finish: 'Scatter the green scallion tops over the top right before serving so they stay fresh and crisp.',
    tip: 'The white parts of scallions are milder and sweeter; cook them, and save the green tops for the finish.',
    cold: true,
  },
  {
    id: 'honey_soy',
    adj: 'Honey-Soy Garlic',
    cuisine: 'East Asian',
    items: [
      ['soy_sauce', 0.8],
      ['honey', 0.75],
      ['garlic', 3],
      ['ginger', 0.25],
      ['olive_oil', 1],
    ],
    prep: 'Whisk the soy sauce, honey, minced garlic, grated ginger, and 2 tablespoons of water in a small bowl until the honey dissolves.',
    add: 'Pour the sauce over the food and toss over medium-high heat until it bubbles and thickens into a shiny glaze, 2 to 3 minutes.',
    finish: 'Take the pan off the heat the moment the glaze coats the back of a spoon; taste and add a little more soy if needed.',
    tip: 'If the glaze gets too sticky, loosen it with a tablespoon of warm water.',
  },
  // ----- South Asian -----
  {
    id: 'coconut_curry',
    adj: 'Coconut Curry',
    cuisine: 'South Asian',
    items: [
      ['curry_powder', 2],
      ['coconut_milk', 0.75],
      ['garlic', 2],
      ['ginger', 0.5],
      ['tomato_paste', 1],
    ],
    prep: 'Shake the can of coconut milk well, then whisk it with the curry powder, tomato paste, minced garlic, and grated ginger.',
    add: 'Stir the coconut mixture into the pan and let it come to a gentle simmer, scraping up the browned bits as it loosens.',
    finish: 'Simmer until the sauce thickens enough to coat a spoon, then taste and add salt.',
    tip: 'Shake the coconut milk hard before opening; the cream separates and shaking brings it back together.',
  },
  {
    id: 'spiced_tomato',
    adj: 'Spiced Tomato',
    cuisine: 'South Asian',
    items: [
      ['curry_powder', 1.5],
      ['diced_tomatoes', 0.75],
      ['garlic', 2],
      ['ginger', 0.5],
      ['olive_oil', 1.5],
    ],
    prep: 'Open the diced tomatoes, mince the garlic, and grate the ginger; measure the curry powder into a small dish.',
    add: 'Pour in the tomatoes with their juices, add the curry powder, and scrape the pan well so nothing catches.',
    finish: 'Mash a few tomato pieces with the spoon and simmer until the sauce is thick and the oil starts to shine at the edges.',
    tip: 'Cooking the sauce until the oil separates is the sign the spices are ready.',
  },
  {
    id: 'curry_paprika',
    adj: 'Paprika-Curry',
    cuisine: 'South Asian',
    items: [
      ['curry_powder', 2],
      ['paprika', 1],
      ['tomato_paste', 1.5],
      ['garlic', 2],
      ['olive_oil', 1.5],
    ],
    prep: 'Mix the curry powder, paprika, minced garlic, and tomato paste with 3 tablespoons of water into a smooth paste.',
    add: 'Add the spice paste to the pan and stir for 1 minute over medium heat so it darkens and smells rich.',
    finish: 'Season with salt and a squeeze of lemon if you have one; the acid brightens the spices.',
    tip: 'A splash of water keeps the spice paste from burning while it fries.',
  },
  // ----- Thai -----
  {
    id: 'red_coconut',
    adj: 'Coconut Red Curry',
    cuisine: 'Thai',
    items: [
      ['red_curry_paste', 2],
      ['coconut_milk', 1],
      ['lime', 0.5],
      ['garlic', 1],
      ['ginger', 0.25],
    ],
    prep: 'Scoop the curry paste into a small bowl with the minced garlic and grated ginger so it is ready to fry.',
    add: 'Fry the curry paste in the pan for 30 seconds until it smells fragrant, then pour in the coconut milk and stir until smooth.',
    finish: 'Take the pan off the heat, squeeze in the lime juice, and taste; add salt if needed.',
    tip: 'Fry the curry paste until the oil splits and turns red; that is where the flavor comes from.',
  },
  {
    id: 'peanut_coconut',
    adj: 'Peanut-Coconut',
    cuisine: 'Thai',
    items: [
      ['peanut_butter', 1],
      ['coconut_milk', 0.75],
      ['soy_sauce', 0.5],
      ['lime', 0.5],
      ['garlic', 1],
      ['ginger', 0.25],
    ],
    prep: 'Whisk the peanut butter, coconut milk, soy sauce, minced garlic, and grated ginger together until no lumps remain.',
    add: 'Pour the peanut sauce into the pan and stir gently as it thickens, 3 to 4 minutes.',
    finish: 'Finish with a squeeze of lime and a pinch of salt, then taste for the sweet-salty balance.',
    tip: 'Add a spoonful of hot water if the peanut sauce tightens up too quickly.',
  },
  {
    id: 'lime_chili',
    adj: 'Lime-Chili',
    cuisine: 'Thai',
    items: [
      ['lime', 1],
      ['red_curry_paste', 1],
      ['scallions', 0.3],
      ['garlic', 2],
      ['olive_oil', 1.5],
    ],
    prep: 'Slice the scallions and whisk the lime juice with the curry paste, minced garlic, and olive oil.',
    add: 'Stir the lime-chili mixture into the hot pan for 1 minute so the curry paste cooks and the flavors come together.',
    finish: 'Top with the scallions and taste; add more lime if it needs brightness.',
    tip: 'Curry paste is salty, so taste before you add any extra salt.',
    cold: true,
  },
  // ----- Comfort -----
  {
    id: 'creamy_cheddar',
    adj: 'Creamy Cheddar & Butter',
    cuisine: 'Comfort',
    items: [
      ['cheddar_cheese', 0.4],
      ['butter', 1.5],
      ['milk', 0.25],
      ['garlic', 1],
    ],
    prep: 'Grate the cheddar and warm the milk in the microwave or a small pan until it is steaming but not boiling.',
    add: 'Melt the butter in the pan, add the minced garlic for 30 seconds, then pour in the warm milk.',
    finish: 'Take the pan off the heat and stir in the cheddar a handful at a time until the sauce is smooth and glossy; season with salt and pepper.',
    tip: 'Warm milk and low heat are the secrets to a smooth cheese sauce with no lumps.',
  },
  {
    id: 'tomato_cream',
    adj: 'Tomato-Cream & Oregano',
    cuisine: 'Comfort',
    items: [
      ['crushed_tomatoes', 0.75],
      ['cream_cheese', 2],
      ['dried_oregano', 1],
      ['garlic', 1],
    ],
    prep: 'Cut the cream cheese into cubes so it melts evenly, and open the crushed tomatoes.',
    add: 'Pour the tomatoes into the pan with the oregano and minced garlic, and let them bubble for 3 minutes.',
    finish: 'Drop in the cream cheese cubes and stir until they melt into a rosy, silky sauce; taste and season.',
    tip: 'Let the cream cheese soften at room temperature for 10 minutes before it goes in.',
  },
  {
    id: 'savory_gravy',
    adj: 'Savory Onion-Herb',
    cuisine: 'Comfort',
    items: [
      ['butter', 1.5],
      ['dried_oregano', 1],
      ['garlic', 2],
      ['vegetable_broth', 8],
      ['paprika', 0.5],
    ],
    prep: 'Measure the broth, mince the garlic, and mix the oregano and paprika in a small dish.',
    add: 'Pour in the broth, scraping up every browned bit from the bottom of the pan, and bring it to a simmer.',
    finish: 'Simmer until the sauce reduces by about a third, then whisk in the butter off the heat for a glossy finish.',
    tip: 'Whisking cold butter in at the end makes a pan sauce taste rich without any cream.',
  },
  // ----- Sweet & breakfast kits -----
  {
    id: 'cinnamon_spiced',
    adj: 'Cinnamon-Spiced',
    cuisine: 'American',
    items: [['cinnamon', 0.75]],
    prep: 'Measure the cinnamon into a small cup and have it ready next to the stove.',
    add: 'Sprinkle the cinnamon over the food and stir or toss so it is evenly distributed.',
    finish: 'Taste and add a little more cinnamon or a pinch of salt if you like.',
    tip: 'Cinnamon is sweetest when it is heated briefly, so add it to warm food rather than cold.',
    sweet: true,
  },
  {
    id: 'pb_swirl',
    adj: 'Peanut Butter Swirl',
    cuisine: 'American',
    items: [['peanut_butter', 1]],
    prep: 'Warm the peanut butter for 15 seconds in the microwave so it is loose enough to drizzle.',
    add: 'Swirl the peanut butter over the dish in ribbons.',
    finish: 'Taste and add a small pinch of salt if you want a sweet-salty finish.',
    tip: 'Thin peanut butter with a teaspoon of warm water if it is too stiff to drizzle.',
    sweet: true,
  },
  {
    id: 'honey_drizzle',
    adj: 'Honey-Drizzled',
    cuisine: 'American',
    items: [
      ['honey', 0.5],
      ['cinnamon', 0.25],
    ],
    prep: 'Warm the honey slightly so it pours easily and stir it with the cinnamon.',
    add: 'Drizzle the honey-cinnamon syrup over the dish.',
    finish: 'Let it sit for a minute so the honey soaks in, then taste.',
    tip: 'Measure honey with a lightly oiled spoon so it slides right out.',
    sweet: true,
  },
  {
    id: 'honey_butter',
    adj: 'Honey-Butter',
    cuisine: 'American',
    items: [
      ['honey', 0.4],
      ['butter', 1],
    ],
    prep: 'Melt the butter with the honey in a small pan over low heat.',
    add: 'Pour the honey butter over the hot food and toss.',
    finish: 'Season with a pinch of salt and serve while warm.',
    tip: 'Add a pinch of salt to honey butter; it makes the sweetness taste deeper.',
    sweet: true,
  },
  {
    id: 'butter_cinnamon',
    adj: 'Butter-Cinnamon',
    cuisine: 'American',
    items: [
      ['butter', 1],
      ['cinnamon', 0.5],
      ['honey', 0.3],
    ],
    prep: 'Mash the butter with the cinnamon and honey in a small bowl.',
    add: 'Dot the cinnamon butter over the hot food and let it melt in.',
    finish: 'Taste and add a pinch of salt.',
    tip: 'Soft butter blends with cinnamon more evenly than cold butter.',
    sweet: true,
  },
  {
    id: 'greek_yogurt_swirl',
    adj: 'Greek Yogurt Swirl',
    cuisine: 'Mediterranean',
    items: [['greek_yogurt', 0.35]],
    prep: 'Stir the Greek yogurt until smooth.',
    add: 'Swirl the yogurt into or over the dish.',
    finish: 'Taste and add a pinch of salt.',
    tip: 'Full-fat Greek yogurt stays creamy and does not separate.',
    sweet: true,
    cold: true,
  },
  {
    id: 'cheddar_scallion',
    adj: 'Cheddar & Scallion',
    cuisine: 'American',
    items: [
      ['cheddar_cheese', 0.25],
      ['scallions', 0.25],
      ['butter', 1],
    ],
    prep: 'Grate the cheddar and slice the scallions.',
    add: 'Stir the cheddar and butter in while the food is hot so they melt.',
    finish: 'Top with the scallions and a crack of black pepper.',
    tip: 'Add cheese off the heat; high heat makes it stringy.',
    sweet: true,
  },
  {
    id: 'garlic_herb_oil',
    adj: 'Garlic-Herb Oil',
    cuisine: 'Mediterranean',
    items: [
      ['olive_oil', 1],
      ['dried_oregano', 1],
      ['garlic', 1],
    ],
    prep: 'Mince the garlic and mix it with the olive oil and oregano.',
    add: 'Drizzle the garlic-herb oil over the dish.',
    finish: 'Taste and season with salt and pepper.',
    tip: 'Let the oil sit for 5 minutes before using so the garlic flavors the oil.',
    sweet: true,
  },
  {
    id: 'paprika_breakfast',
    adj: 'Smoky Paprika',
    cuisine: 'American',
    items: [
      ['paprika', 1],
      ['olive_oil', 1],
      ['garlic', 1],
    ],
    prep: 'Mix the paprika, minced garlic, and olive oil in a small bowl.',
    add: 'Toss the paprika oil with the hot food.',
    finish: 'Taste and season with salt and pepper.',
    tip: 'Smoked paprika adds a bacon-like flavor without any meat.',
    sweet: true,
  },
  {
    id: 'salsa_avocado',
    adj: 'Salsa & Avocado',
    cuisine: 'Mexican',
    items: [
      ['salsa', 0.5],
      ['avocado', 1],
      ['lime', 0.5],
    ],
    prep: 'Dice the avocado and toss it with the lime juice.',
    add: 'Spoon the salsa over the dish and scatter the avocado on top.',
    finish: 'Add a pinch of salt and serve right away.',
    tip: 'Add avocado at the end so it stays green and firm.',
    sweet: true,
    cold: true,
  },
  {
    id: 'ricotta_honey',
    adj: 'Ricotta & Honey',
    cuisine: 'Italian',
    items: [
      ['ricotta', 3],
      ['honey', 0.4],
      ['cinnamon', 0.3],
    ],
    prep: 'Whisk the ricotta with the cinnamon until it is light and fluffy.',
    add: 'Dollop the ricotta over the dish and drizzle with honey.',
    finish: 'Finish with a tiny pinch of salt.',
    tip: 'Whipping ricotta with a fork for a minute makes it much creamier.',
    sweet: true,
    cold: true,
  },
  {
    id: 'cream_cheese_scallion',
    adj: 'Cream Cheese & Scallion',
    cuisine: 'American',
    items: [
      ['cream_cheese', 2],
      ['scallions', 0.25],
    ],
    prep: 'Let the cream cheese soften, then mash it with the sliced scallions until smooth.',
    add: 'Spread or dollop the cream cheese mixture over the dish.',
    finish: 'Season with black pepper and taste.',
    tip: 'Soften cream cheese on the counter for 15 minutes rather than in the microwave.',
    cold: true,
  },
  {
    id: 'mayo_herb',
    adj: 'Herb Mayo',
    cuisine: 'American',
    items: [
      ['mayo', 2],
      ['dried_oregano', 0.5],
      ['lemon', 0.5],
    ],
    prep: 'Stir the mayonnaise with the oregano and lemon juice until smooth.',
    add: 'Spread the herb mayo over the dish or toss it in.',
    finish: 'Add black pepper and taste.',
    tip: 'A squeeze of lemon keeps mayonnaise fresh-tasting and makes it easier to spread.',
    cold: true,
  },
  {
    id: 'hummus_lemon',
    adj: 'Hummus & Lemon',
    cuisine: 'Mediterranean',
    items: [
      ['hummus', 0.5],
      ['lemon', 0.5],
      ['olive_oil', 1],
      ['paprika', 0.5],
    ],
    prep: 'Spoon the hummus into a bowl and whisk in the lemon juice and a tablespoon of warm water until it is fluffy.',
    add: 'Spread the hummus over the dish or toss it in.',
    finish: 'Drizzle with olive oil and dust with paprika.',
    tip: 'Whipping hummus with lemon and water makes it lighter and easier to drizzle.',
    cold: true,
  },
  // ----- Extra hot savory kits -----
  {
    id: 'cajun_spice',
    adj: 'Cajun-Spiced',
    cuisine: 'American',
    items: [
      ['paprika', 1.5],
      ['chili_powder', 1],
      ['dried_oregano', 1],
      ['garlic', 1],
      ['olive_oil', 1],
    ],
    prep: 'Mix the paprika, chili powder, oregano, minced garlic, and olive oil in a small bowl into a loose, fragrant paste.',
    add: 'Add the Cajun mixture to the pan and stir for 1 minute so the spices toast and coat every piece in a deep red glaze.',
    finish: 'Taste and add salt, plus a squeeze of lemon or a splash of water if the spices taste too strong.',
    tip: 'Toasting the spice paste in the oil for a full minute is what turns raw spice flavor into something deep and savory.',
  },
  {
    id: 'lemon_butter',
    adj: 'Lemon-Butter',
    cuisine: 'Comfort',
    items: [
      ['butter', 1.5],
      ['lemon', 0.75],
      ['garlic', 1],
      ['dried_oregano', 1],
    ],
    prep: 'Zest half the lemon, then mash the butter with the minced garlic, oregano, and lemon zest until it is soft and speckled with green.',
    add: 'Add the lemon butter, garlic, and oregano to the pan and stir until the butter melts and smells nutty, about 1 minute, then squeeze in the lemon juice.',
    finish: 'Taste and add salt and pepper; a little more lemon juice keeps the butter sauce bright.',
    tip: 'Take the pan off the heat before the butter fully melts if the pan is very hot, so the sauce stays silky instead of splitting.',
  },
  {
    id: 'chili_garlic',
    adj: 'Chili-Garlic',
    cuisine: 'East Asian',
    items: [
      ['garlic', 3],
      ['chili_powder', 1.5],
      ['soy_sauce', 1],
      ['honey', 0.5],
      ['scallions', 0.3],
      ['olive_oil', 1],
    ],
    prep: 'Mince the garlic, slice the scallions, and stir the soy sauce and honey together with the chili powder in a small bowl.',
    add: 'Add the garlic and chili mixture to the pan with the soy-honey sauce and toss for 1 to 2 minutes until the garlic softens and the sauce thickens into a sticky glaze.',
    finish: 'Scatter the sliced scallions over the top, taste, and add a splash of water if the glaze is too thick.',
    tip: 'Keep the garlic moving in the hot oil; it turns bitter in seconds if it is left to brown.',
  },
  {
    id: 'bbq_spice',
    adj: 'Smoky BBQ',
    cuisine: 'American',
    items: [
      ['paprika', 1.5],
      ['chili_powder', 1],
      ['tomato_paste', 1.5],
      ['garlic', 1],
      ['honey', 0.4],
      ['olive_oil', 1],
    ],
    prep: 'Stir the tomato paste, paprika, chili powder, minced garlic, honey, and olive oil together with 2 tablespoons of water until smooth.',
    add: 'Add the barbecue sauce mixture to the pan and stir for 2 minutes so it darkens and turns thick and glossy, coating every piece.',
    finish: 'Taste and add salt and a splash of water if the sauce is thicker than you like.',
    tip: 'The honey helps the sauce caramelize, so keep the heat at medium and stir often near the end.',
  },
  {
    id: 'spinach_ricotta',
    adj: 'Spinach & Ricotta',
    cuisine: 'Italian',
    items: [
      ['ricotta', 3],
      ['spinach', 2],
      ['mozzarella', 0.25],
      ['garlic', 1],
      ['dried_oregano', 1],
    ],
    prep: 'Mash the ricotta with the minced garlic and oregano in a bowl and set it next to the stove.',
    add: 'Stir the spinach into the pan with the garlic and cook for 1 to 2 minutes until it wilts, then drop spoonfuls of the ricotta mixture over the top, scatter with mozzarella, and cover for 2 minutes.',
    finish: 'Stir once so the cheese melts over the vegetables into a creamy sauce, then season with salt and pepper.',
    tip: 'Squeeze the cooked spinach against the side of the pan with a spoon to get rid of extra water before the ricotta goes in.',
  },
];

export const KIT_BY_ID: Record<string, FlavorKit> = Object.fromEntries(KITS.map((kit) => [kit.id, kit]));

// ---------------------------------------------------------------------------
// Heroes: the main ingredient of a recipe.
// ---------------------------------------------------------------------------

export interface HeroDef {
  id: string;
  label: string;
  /** Canonical-unit quantity for 2 servings. */
  qty: number;
  /** True when the hero is a good protein source. */
  protein: boolean;
  /** Prep sentence (first step). */
  prep: string;
  /** Step body after "Add ..." for browning in a pan. Empty for no-cook heroes. */
  brown: string;
  /** Minutes for the browning step (0 = no browning step). */
  brownMin: number;
  /** Doneness phrase for a simmered dish. */
  simmerCue: string;
  /** Doneness phrase for an oven bake. */
  bakeCue?: string;
  /** True when the hero is already cooked / ready to eat cold. */
  cold?: boolean;
  /** True for dried pulses and legumes that must simmer in liquid to become tender. */
  needsSimmer?: boolean;
  /** Set when the hero is not browned but folded in as a topping. */
  foldIn?: boolean;
  /** Core hero id this generated hero follows (unset on the core heroes). */
  anchor?: string;
}

export const HEROES: Record<string, HeroDef> = {
  chicken_thighs: {
    id: 'chicken_thighs',
    label: 'Chicken Thighs',
    qty: 0.75,
    protein: true,
    prep: 'Pat the chicken thighs dry with paper towels, trim any excess fat, and season both sides with salt and pepper.',
    brown:
      'Add the chicken thighs in a single layer and cook, undisturbed, until the undersides are deep golden brown, 5 to 6 minutes. Flip and cook for 4 to 5 minutes more, until the thickest piece reaches 175°F. Move to a plate.',
    brownMin: 8,
    simmerCue: 'until the chicken is cooked through and tender, 15 to 18 minutes',
    bakeCue: 'until the chicken is cooked through and the juices run clear, 165 to 175°F in the thickest piece',
  },
  chicken_breast: {
    id: 'chicken_breast',
    label: 'Chicken Breast',
    qty: 0.75,
    protein: true,
    prep: 'Pat the chicken breasts dry, slice them into bite-size strips or thin cutlets, and season with salt and pepper.',
    brown:
      'Add the chicken in a single layer and cook without stirring for 3 minutes, then stir and cook 3 to 4 minutes more, until golden and cooked through (165°F in the thickest piece). Move to a plate.',
    brownMin: 7,
    simmerCue: 'until the chicken is opaque and cooked through, 10 to 12 minutes',
    bakeCue: 'until the chicken is cooked through, 165°F in the thickest piece',
  },
  ground_turkey: {
    id: 'ground_turkey',
    label: 'Ground Turkey',
    qty: 0.65,
    protein: true,
    prep: 'Remove the ground turkey from its pack, pat it dry, and season with salt and pepper.',
    brown:
      'Add the turkey and cook, breaking it into small crumbles with a wooden spoon, until no pink remains and the crumbles are lightly browned, 6 to 8 minutes.',
    brownMin: 7,
    simmerCue: 'until the turkey is cooked through, 10 to 12 minutes',
    bakeCue: 'until the turkey is cooked through with no pink left, about 165°F',
  },
  ground_beef: {
    id: 'ground_beef',
    label: 'Ground Beef',
    qty: 0.65,
    protein: true,
    prep: 'Take the ground beef out of the fridge, pat it dry, and season lightly with salt and pepper.',
    brown:
      'Add the beef and cook, breaking it into small crumbles with a wooden spoon, until browned and no pink remains, 6 to 8 minutes. Spoon off excess fat if needed.',
    brownMin: 7,
    simmerCue: 'until the beef is tender and the sauce has thickened, 12 to 15 minutes',
    bakeCue: 'until the beef is cooked through with no pink left',
  },
  beef_stew: {
    id: 'beef_stew',
    label: 'Beef Stew Meat',
    qty: 0.8,
    protein: true,
    prep: 'Pat the beef cubes dry, trim any large pieces of fat, and season all over with salt and pepper.',
    brown:
      'Add half the beef in a single layer and cook until deeply browned on all sides, 5 to 6 minutes; move to a plate and repeat with the rest.',
    brownMin: 10,
    simmerCue: 'until the beef is fork-tender, 60 to 75 minutes',
    bakeCue: 'until the beef is fork-tender, about 2 hours',
  },
  flank_steak: {
    id: 'flank_steak',
    label: 'Flank Steak',
    qty: 0.65,
    protein: true,
    prep: 'Pat the flank steak dry and season both sides with salt and pepper.',
    brown:
      'Sear the steak in the hot pan until a deep brown crust forms, 3 to 4 minutes per side for medium-rare (130°F). Rest on a cutting board for 5 minutes, then slice thinly against the grain.',
    brownMin: 8,
    simmerCue: 'until the steak reaches your preferred doneness, 4 to 5 minutes per side',
    bakeCue: 'until the steak reaches 130°F for medium-rare',
  },
  salmon: {
    id: 'salmon',
    label: 'Salmon',
    qty: 0.65,
    protein: true,
    prep: 'Pat the salmon fillets dry, run a finger over them to check for pin bones, and season with salt and pepper.',
    brown:
      'Lay the salmon in the pan skin-side down if it has skin, and cook without moving it until the flesh turns opaque and releases easily, 3 to 4 minutes. Flip and cook 2 to 3 minutes more, until just opaque in the center (125 to 135°F).',
    brownMin: 7,
    simmerCue: 'until the salmon flakes with a fork and is just opaque in the center, 8 to 10 minutes',
    bakeCue: 'until the salmon flakes with a fork and is just opaque in the center, 125 to 135°F',
  },
  white_fish: {
    id: 'white_fish',
    label: 'Cod',
    qty: 0.65,
    protein: true,
    prep: 'Pat the cod fillets dry, check for pin bones, and season with salt and pepper.',
    brown:
      'Add the cod and cook until the bottom turns golden and the flesh looks opaque halfway up, 3 to 4 minutes, then turn gently and cook 2 to 3 minutes more, until it flakes easily.',
    brownMin: 7,
    simmerCue: 'until the cod flakes easily with a fork, 8 to 10 minutes',
    bakeCue: 'until the cod flakes easily with a fork and is opaque all the way through',
  },
  shrimp: {
    id: 'shrimp',
    label: 'Shrimp',
    qty: 0.65,
    protein: true,
    prep: 'Peel the shrimp if needed, pat them dry, and season with salt and pepper.',
    brown: 'Add the shrimp in a single layer and cook until pink and just curled, 1 to 2 minutes per side; do not overcook.',
    brownMin: 4,
    simmerCue: 'until the shrimp are pink and firm, 4 to 5 minutes',
    bakeCue: 'until the shrimp are pink and firm',
  },
  tuna: {
    id: 'tuna',
    label: 'Tuna',
    qty: 1,
    protein: true,
    prep: 'Drain the tuna well, pressing gently to remove as much liquid as possible, then flake it with a fork.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    cold: true,
  },
  turkey_deli: {
    id: 'turkey_deli',
    label: 'Turkey',
    qty: 4,
    protein: true,
    prep: 'Stack the turkey slices and cut them into bite-size strips.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    cold: true,
  },
  tofu: {
    id: 'tofu',
    label: 'Tofu',
    qty: 10,
    protein: true,
    prep: 'Drain the tofu and press it gently between paper towels for 5 minutes to remove extra water, then cut it into bite-size cubes and toss with a pinch of salt.',
    brown:
      'Add the tofu cubes in a single layer and cook, turning every couple of minutes, until golden and crisp on most sides, 7 to 9 minutes. Move to a plate.',
    brownMin: 8,
    simmerCue: 'until the tofu is hot through and has soaked up the sauce, 8 to 10 minutes',
    bakeCue: 'until the tofu is golden at the edges and hot through',
  },
  eggs: {
    id: 'eggs',
    label: 'Eggs',
    qty: 4,
    protein: true,
    prep: 'Crack the eggs into a bowl, add a pinch of salt and pepper, and whisk until the yolks and whites are fully combined.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    bakeCue: 'until the eggs are just set in the middle',
  },
  black_beans: {
    id: 'black_beans',
    label: 'Black Beans',
    qty: 1,
    protein: true,
    prep: 'Drain the black beans in a colander and rinse well under cool water; shake off the extra water.',
    brown: 'Add the black beans and cook, stirring gently, until hot and coated in the oil, 3 to 4 minutes.',
    brownMin: 3,
    simmerCue: 'until the beans are hot and the sauce has thickened slightly, 10 to 12 minutes',
    bakeCue: 'until the beans are hot and bubbling at the edges',
  },
  chickpeas: {
    id: 'chickpeas',
    label: 'Chickpeas',
    qty: 1,
    protein: true,
    prep: 'Drain the chickpeas and rinse them well; shake dry and pick out any loose skins.',
    brown: 'Add the chickpeas and cook, stirring occasionally, until hot and lightly toasted at the edges, 4 to 5 minutes.',
    brownMin: 4,
    simmerCue: 'until the chickpeas are tender and have taken on the flavor of the sauce, 10 to 12 minutes',
    bakeCue: 'until the chickpeas are hot and lightly crisped at the edges',
  },
  white_beans: {
    id: 'white_beans',
    label: 'White Beans',
    qty: 1,
    protein: true,
    prep: 'Drain the white beans and rinse gently so they stay whole.',
    brown: 'Add the white beans and cook, stirring carefully, until hot, 3 to 4 minutes.',
    brownMin: 3,
    simmerCue: 'until the beans are hot and creamy, 8 to 10 minutes',
    bakeCue: 'until the beans are hot and bubbling at the edges',
  },
  lentils: {
    id: 'lentils',
    label: 'Lentils',
    qty: 6,
    protein: true,
    prep: 'Rinse the lentils in a fine-mesh sieve under cool water and pick out any small stones or debris.',
    brown: 'Add the lentils and stir for 1 minute so every grain is coated in the oil and seasonings.',
    brownMin: 1,
    simmerCue: 'until the lentils are tender but not mushy, 20 to 25 minutes',
    bakeCue: 'until the lentils are tender and have absorbed most of the liquid',
  },
  greek_yogurt: {
    id: 'greek_yogurt',
    label: 'Greek Yogurt',
    qty: 1.5,
    protein: true,
    prep: 'Spoon the Greek yogurt into a bowl and stir until smooth and creamy.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    cold: true,
  },
  cottage_cheese: {
    id: 'cottage_cheese',
    label: 'Cottage Cheese',
    qty: 1,
    protein: true,
    prep: 'Spoon the cottage cheese into a bowl and break up any large curds with a fork.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    cold: true,
  },
  cheddar_cheese: {
    id: 'cheddar_cheese',
    label: 'Cheddar',
    qty: 0.5,
    protein: true,
    prep: 'Grate the cheddar on the large holes of a box grater.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    cold: true,
  },
  ricotta: {
    id: 'ricotta',
    label: 'Ricotta',
    qty: 0.75,
    protein: true,
    prep: 'Spoon the ricotta into a bowl and whisk in a pinch of salt until it is light and creamy.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    cold: true,
  },
  peanut_butter: {
    id: 'peanut_butter',
    label: 'Peanut Butter',
    qty: 2,
    protein: true,
    prep: 'Stir the peanut butter well so it spreads easily.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    cold: true,
  },
  hummus: {
    id: 'hummus',
    label: 'Hummus',
    qty: 0.75,
    protein: true,
    prep: 'Spoon the hummus into a shallow bowl and swirl the top with the back of a spoon.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
    cold: true,
  },
  potatoes: {
    id: 'potatoes',
    label: 'Potatoes',
    qty: 1,
    protein: false,
    prep: 'Scrub the potatoes well (peel them if you like) and cut them into even ¾-inch cubes.',
    brown:
      'Add the potatoes in a single layer and cook, turning every 3 to 4 minutes, until golden and a knife slides in easily, 12 to 15 minutes.',
    brownMin: 12,
    simmerCue: 'until the potatoes are fork-tender, 15 to 18 minutes',
    bakeCue: 'until the potatoes are fork-tender and golden at the edges',
  },
  sweet_potatoes: {
    id: 'sweet_potatoes',
    label: 'Sweet Potatoes',
    qty: 0.85,
    protein: false,
    prep: 'Scrub the sweet potatoes and cut them into even ¾-inch cubes (peeling is optional).',
    brown:
      'Add the sweet potatoes in a single layer and cook, turning every 3 to 4 minutes, until browned and tender, 10 to 12 minutes.',
    brownMin: 10,
    simmerCue: 'until the sweet potatoes are fork-tender, 12 to 15 minutes',
    bakeCue: 'until the sweet potatoes are fork-tender and caramelized at the edges',
  },
  mushrooms: {
    id: 'mushrooms',
    label: 'Mushrooms',
    qty: 8,
    protein: false,
    prep: 'Wipe the mushrooms clean with a damp paper towel, trim the stems, and slice them thick.',
    brown:
      'Add the mushrooms in a single layer and cook without stirring for 3 minutes, then stir and cook 3 to 4 minutes more, until their liquid cooks off and they are golden brown.',
    brownMin: 6,
    simmerCue: 'until the mushrooms are tender and glossy with sauce, 10 to 12 minutes',
    bakeCue: 'until the mushrooms are tender and browned at the edges',
  },
  oats: {
    id: 'oats',
    label: 'Oats',
    qty: 2.5,
    protein: false,
    prep: 'Measure the oats and pick out any stray husks.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
  },
  pancake_mix: {
    id: 'pancake_mix',
    label: 'Pancake Mix',
    qty: 6,
    protein: false,
    prep: 'Measure the pancake mix into a large bowl and make a well in the center.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
  },
  bread: {
    id: 'bread',
    label: 'Bread',
    qty: 4,
    protein: false,
    prep: 'Lay the bread slices on a cutting board and trim the crusts if you like.',
    brown: '',
    brownMin: 0,
    simmerCue: '',
  },
  rice: {
    id: 'rice',
    label: 'Rice',
    qty: 1,
    protein: false,
    prep: 'Rinse the rice under cool water until the water runs mostly clear, then drain it well.',
    brown: '',
    brownMin: 0,
    simmerCue: 'until the rice is tender and has absorbed the liquid, 18 to 20 minutes',
  },
};

// Generated heroes from shared/recipeExtras.ts join the core list.
for (const extra of EXTRA_HEROES) HEROES[extra.id] = extra;

// ---------------------------------------------------------------------------
// Sides: vegetables, fruit and other partners that go with the hero.
// ---------------------------------------------------------------------------

export interface SideDef {
  id: string;
  label: string;
  /** Canonical-unit quantity for 2 servings. */
  qty: number;
  /** Prep sentence. */
  prep: string;
  /** Cook sentence body used after "Add ...". Empty for raw sides. */
  cook: string;
  /** Minutes for the cook step (0 = no cook step). */
  cookMin: number;
  /** True when this side is eaten raw (salads, sandwiches, bowls). */
  raw?: boolean;
  /** True when the side is a frozen product that goes straight into the pan. */
  frozen?: boolean;
  /** Fruit family for sides (apple, pear, citrus, melon, berry and so on). */
  family?: string;
  /** Core side id this generated side follows (unset on the core sides). */
  anchor?: string;
}

export const SIDES: Record<string, SideDef> = {
  spinach: {
    id: 'spinach',
    label: 'Baby Spinach',
    qty: 3,
    prep: 'Rinse the spinach and shake it dry; remove any long stems.',
    cook: 'Add the spinach in handfuls and stir until it wilts, about 1 to 2 minutes, then season with a pinch of salt.',
    cookMin: 2,
    raw: true,
  },
  bell_pepper: {
    id: 'bell_pepper',
    label: 'Bell Peppers',
    qty: 1,
    prep: 'Core and seed the bell pepper, then slice it into thin strips.',
    cook: 'Add the bell pepper and cook, stirring now and then, until crisp-tender and lightly charred in spots, 4 to 5 minutes.',
    cookMin: 4,
    raw: true,
  },
  tomatoes: {
    id: 'tomatoes',
    label: 'Tomatoes',
    qty: 2,
    prep: 'Cut the tomatoes into bite-size wedges and set them in a bowl.',
    cook: 'Add the tomatoes and cook, stirring once or twice, until they soften and release their juices, 3 to 4 minutes.',
    cookMin: 3,
    raw: true,
  },
  zucchini: {
    id: 'zucchini',
    label: 'Zucchini',
    qty: 1,
    prep: 'Trim the zucchini and cut it into half-moons about ¼ inch thick.',
    cook: 'Add the zucchini and cook, turning once, until golden on one side and just tender, 4 to 5 minutes.',
    cookMin: 4,
  },
  broccoli: {
    id: 'broccoli',
    label: 'Broccoli',
    qty: 0.6,
    prep: 'Cut the broccoli crowns into small, even florets and rinse them well.',
    cook: 'Add the broccoli and cook, stirring occasionally, until crisp-tender and bright green, 4 to 6 minutes.',
    cookMin: 5,
  },
  green_beans: {
    id: 'green_beans',
    label: 'Green Beans',
    qty: 0.5,
    prep: 'Trim the stem ends of the green beans and cut any long ones in half.',
    cook: 'Add the green beans and cook, stirring occasionally, until crisp-tender and bright green, 5 to 6 minutes.',
    cookMin: 5,
  },
  asparagus: {
    id: 'asparagus',
    label: 'Asparagus',
    qty: 0.5,
    prep: 'Snap off the woody ends of the asparagus and cut the spears into 1½-inch lengths.',
    cook: 'Add the asparagus and cook, stirring gently, until crisp-tender and bright green, 4 to 5 minutes.',
    cookMin: 4,
  },
  carrots: {
    id: 'carrots',
    label: 'Carrots',
    qty: 0.5,
    prep: 'Peel the carrots and cut them into thin coins or matchsticks.',
    cook: 'Add the carrots and cook, stirring now and then, until tender with a little bite left, 5 to 7 minutes.',
    cookMin: 5,
  },
  celery: {
    id: 'celery',
    label: 'Celery',
    qty: 2,
    prep: 'Wash the celery and slice it into ¼-inch pieces.',
    cook: 'Add the celery and cook, stirring now and then, until softened, 4 to 5 minutes.',
    cookMin: 4,
  },
  mushrooms: {
    id: 'mushrooms',
    label: 'Mushrooms',
    qty: 4,
    prep: 'Wipe the mushrooms clean with a damp paper towel and slice them.',
    cook: 'Add the mushrooms and cook, stirring only after they start to brown, until their liquid cooks off and they turn golden, 6 to 7 minutes.',
    cookMin: 6,
  },
  lettuce: {
    id: 'lettuce',
    label: 'Romaine',
    qty: 0.5,
    prep: 'Tear the romaine into bite-size pieces, wash them, and dry them well in a salad spinner or with a clean towel.',
    cook: '',
    cookMin: 0,
    raw: true,
  },
  coleslaw_mix: {
    id: 'coleslaw_mix',
    label: 'Coleslaw Mix',
    qty: 5,
    prep: 'Open the coleslaw mix and pick out any bruised pieces.',
    cook: '',
    cookMin: 0,
    raw: true,
  },
  corn: {
    id: 'corn',
    label: 'Corn',
    qty: 0.5,
    prep: 'Drain the corn and rinse it quickly.',
    cook: 'Add the corn and cook, stirring now and then, until hot, 2 to 3 minutes.',
    cookMin: 2,
    raw: true,
  },
  frozen_peas_carrots: {
    id: 'frozen_peas_carrots',
    label: 'Peas & Carrots',
    qty: 0.75,
    prep: 'Keep the peas and carrots frozen until the pan is ready; there is no need to thaw them.',
    cook: 'Add the frozen peas and carrots and cook, stirring now and then, until hot and bright, 4 to 5 minutes.',
    cookMin: 4,
    frozen: true,
  },
  frozen_stir_fry_veg: {
    id: 'frozen_stir_fry_veg',
    label: 'Stir-Fry Vegetables',
    qty: 0.5,
    prep: 'Keep the stir-fry vegetables frozen until they go into the hot pan.',
    cook: 'Add the frozen stir-fry vegetables and cook, stirring often, until crisp-tender and any ice has cooked off, 5 to 7 minutes.',
    cookMin: 6,
    frozen: true,
  },
  frozen_butternut_squash: {
    id: 'frozen_butternut_squash',
    label: 'Butternut Squash',
    qty: 6,
    prep: 'Keep the squash frozen; if the cubes are large, cut them in half while still firm.',
    cook: 'Add the butternut squash and cook, stirring now and then, until tender and browned at the edges, 8 to 10 minutes.',
    cookMin: 9,
    frozen: true,
  },
  cucumber: {
    id: 'cucumber',
    label: 'Cucumber',
    qty: 0.5,
    prep: 'Cut the cucumber in half lengthwise, then slice it into thin half-moons.',
    cook: '',
    cookMin: 0,
    raw: true,
  },
  avocado: {
    id: 'avocado',
    label: 'Avocado',
    qty: 1,
    prep: 'Cut the avocado in half, remove the pit, score the flesh, and scoop it out with a spoon.',
    cook: '',
    cookMin: 0,
    raw: true,
  },
  potatoes: {
    id: 'potatoes',
    label: 'Potatoes',
    qty: 0.75,
    prep: 'Scrub the potatoes and cut them into ¾-inch cubes.',
    cook: 'Add the potatoes and cook, turning every 3 to 4 minutes, until golden and tender, 12 to 15 minutes.',
    cookMin: 12,
  },
  sweet_potatoes: {
    id: 'sweet_potatoes',
    label: 'Sweet Potatoes',
    qty: 0.6,
    prep: 'Scrub the sweet potatoes and cut them into ¾-inch cubes.',
    cook: 'Add the sweet potatoes and cook, turning every 3 to 4 minutes, until browned and fork-tender, 10 to 12 minutes.',
    cookMin: 10,
  },
  bananas: {
    id: 'bananas',
    label: 'Banana',
    qty: 1,
    prep: 'Peel the banana and slice it into coins.',
    cook: '',
    cookMin: 0,
    raw: true,
  },
  apples: {
    id: 'apples',
    label: 'Apple',
    qty: 1,
    prep: 'Core the apple and cut it into bite-size pieces; peeling is optional.',
    cook: '',
    cookMin: 0,
    raw: true,
  },
  frozen_berries: {
    id: 'frozen_berries',
    label: 'Mixed Berries',
    qty: 0.4,
    prep: 'Measure the frozen berries; there is no need to thaw them unless you want them soft.',
    cook: '',
    cookMin: 0,
    raw: true,
  },
};

// Generated sides from shared/recipeExtras.ts join the core list.
for (const extra of EXTRA_SIDES) SIDES[extra.id] = extra;

// ---------------------------------------------------------------------------
// Bases: starches that anchor bowls, bakes, pasta dishes and plates.
// ---------------------------------------------------------------------------

export type BaseKind = 'rice' | 'pasta' | 'orzo' | 'couscous' | 'barley' | 'grain' | 'potato' | 'sweet_potato' | 'bread' | 'bun' | 'tortilla';

export interface BaseDef {
  id: string;
  label: string;
  /** Canonical-unit quantity for 2 servings. */
  qty: number;
  kind: BaseKind;
  /** Short line for a 1-line prep, if any. */
  prep: string;
  /** Cook time in minutes when the base needs its own (pasta shapes, noodles, rice, grains). */
  cookMin?: number;
  /** Cups of water per cup of dry rice or grain. */
  waterRatio?: number;
  /** Doneness phrase after "until" for rice and grains (e.g. "the quinoa is tender"). */
  cookCue?: string;
  /** True for noodle bases cooked in broth or boiling water, not tossed like pasta shapes. */
  noodle?: boolean;
  /** Core base id this generated base follows (unset on the core bases). */
  anchor?: string;
}

export const BASES: Record<string, BaseDef> = {
  rice: {
    id: 'rice',
    label: 'Rice',
    qty: 1,
    kind: 'rice',
    prep: 'Rinse the rice under cool water until the water runs mostly clear, then drain it well.',
  },
  pasta: { id: 'pasta', label: 'Penne', qty: 6, kind: 'pasta', prep: 'Fill a large pot with water and bring it to a rolling boil.' },
  spaghetti: { id: 'spaghetti', label: 'Spaghetti', qty: 6, kind: 'pasta', prep: 'Fill a large pot with water and bring it to a rolling boil.' },
  ziti: { id: 'ziti', label: 'Ziti', qty: 6, kind: 'pasta', prep: 'Fill a large pot with water and bring it to a rolling boil.' },
  orzo: { id: 'orzo', label: 'Orzo', qty: 5, kind: 'orzo', prep: 'Measure the orzo into a bowl and set it next to the stove.' },
  couscous: { id: 'couscous', label: 'Couscous', qty: 5, kind: 'couscous', prep: 'Measure the couscous into a heatproof bowl.' },
  barley: { id: 'barley', label: 'Barley', qty: 5, kind: 'barley', prep: 'Rinse the barley under cool water and drain it well.' },
  potatoes: { id: 'potatoes', label: 'Potatoes', qty: 1, kind: 'potato', prep: 'Scrub the potatoes and cut them into even ¾-inch cubes.' },
  sweet_potatoes: { id: 'sweet_potatoes', label: 'Sweet Potatoes', qty: 0.85, kind: 'sweet_potato', prep: 'Scrub the sweet potatoes and cut them into even ¾-inch cubes.' },
  bread: { id: 'bread', label: 'Toast', qty: 4, kind: 'bread', prep: 'Lay the bread slices out so they are ready for the toaster or pan.' },
  buns: { id: 'buns', label: 'Buns', qty: 2, kind: 'bun', prep: 'Split the buns and lay them cut-side up.' },
  flour_tortillas: { id: 'flour_tortillas', label: 'Flour Tortillas', qty: 4, kind: 'tortilla', prep: 'Count out the flour tortillas and keep them wrapped in a clean towel.' },
  corn_tortillas: { id: 'corn_tortillas', label: 'Corn Tortillas', qty: 6, kind: 'tortilla', prep: 'Count out the corn tortillas and keep them wrapped in a clean towel.' },
};

// Generated bases from shared/recipeExtras.ts join the core list.
for (const extra of EXTRA_BASES) BASES[extra.id] = extra;

export const BROTH_BY_CUISINE: Partial<Record<Cuisine, string>> = {
  Italian: 'vegetable_broth',
  Mediterranean: 'vegetable_broth',
  American: 'vegetable_broth',
  Comfort: 'vegetable_broth',
  Mexican: 'vegetable_broth',
  'South Asian': 'vegetable_broth',
  Thai: 'vegetable_broth',
  'East Asian': 'vegetable_broth',
};

/** Groups used in cooking text: which heroes get a "cook through" sentence. */
export function isAnimalProtein(hero: HeroDef): boolean {
  const anchor = heroAnchorOf(hero.id);
  return (
    anchor === 'chicken_thighs' ||
    anchor === 'chicken_breast' ||
    anchor === 'ground_turkey' ||
    anchor === 'ground_beef' ||
    anchor === 'beef_stew' ||
    anchor === 'flank_steak' ||
    anchor === 'salmon' ||
    anchor === 'white_fish' ||
    anchor === 'shrimp'
  );
}

export const FISH_HEROES = new Set(['salmon', 'white_fish', 'shrimp']);
export const READY_HEROES = new Set(['tuna', 'turkey_deli', 'greek_yogurt', 'cottage_cheese', 'cheddar_cheese', 'ricotta', 'peanut_butter', 'hummus']);
export type { IngredientGroup };
