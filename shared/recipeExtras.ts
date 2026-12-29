// ---------------------------------------------------------------------------
// Extra recipe building blocks: generated heroes, sides and bases that use
// the generated catalog ingredients from shared/catalogExtra.ts.
//
// Each extra item names an `anchor`: an existing hero, side or base id. A
// dish format that allows the anchor also allows the extra item, so the
// recipe pool grows in a controlled way and the cooking text of that dish
// style fits the new ingredient.
// ---------------------------------------------------------------------------
import type { BaseDef, HeroDef, SideDef } from './recipeData';
import { CATALOG_BASES, CATALOG_HEROES, CATALOG_SIDES } from './recipeExtrasCatalog';

export type ExtraHero = HeroDef & { anchor: string };
export type ExtraSide = SideDef & { anchor: string };
export type ExtraBase = BaseDef & { anchor: string };

type HeroInput = Omit<HeroDef, 'brown' | 'brownMin' | 'simmerCue'> &
  Partial<Pick<HeroDef, 'brown' | 'brownMin' | 'simmerCue'>> & { anchor: string };

const hero = (input: HeroInput): ExtraHero => ({
  brown: '',
  brownMin: 0,
  simmerCue: '',
  ...input,
});

// ----- Poultry -------------------------------------------------------------

const chickenLike = (
  id: string,
  label: string,
  qty: number,
  anchor: string,
  prep: string,
  brown: string,
  brownMin: number,
  simmerCue: string,
  bakeCue: string,
): ExtraHero =>
  hero({
    id,
    label,
    qty,
    anchor,
    protein: true,
    prep,
    brown,
    brownMin,
    simmerCue,
    bakeCue,
  });

// ----- Ground meats --------------------------------------------------------

const groundMeat = (
  id: string,
  label: string,
  anchor: string,
  lower: string,
  minTemp: string,
): ExtraHero =>
  hero({
    id,
    label,
    qty: 0.65,
    anchor,
    protein: true,
    prep: `Remove the ${lower} from its pack, pat it dry, and season with salt and pepper.`,
    brown: `Add the ${lower} and cook, breaking it into small crumbles with a wooden spoon, until no pink remains and the crumbles are lightly browned, 6 to 8 minutes.`,
    brownMin: 7,
    simmerCue: `until the ${lower} is cooked through, 10 to 12 minutes`,
    bakeCue: `until the ${lower} is cooked through with no pink left, about ${minTemp}`,
  });

// ----- Fish and shellfish --------------------------------------------------

const fishFillet = (
  id: string,
  label: string,
  lower: string,
  anchor: string,
  fatty: boolean,
): ExtraHero =>
  hero({
    id,
    label,
    qty: 0.65,
    anchor,
    protein: true,
    prep: `Pat the ${lower} dry, run a finger over them to check for pin bones, and season with salt and pepper.`,
    brown: fatty
      ? `Lay the ${lower} in the pan skin-side down if they have skin, and cook without moving them until the flesh turns opaque and releases easily, 3 to 4 minutes. Flip and cook 2 to 3 minutes more, until just opaque in the center (125 to 135°F).`
      : `Add the ${lower} and cook until the bottom turns golden and the flesh looks opaque halfway up, 3 to 4 minutes, then turn gently and cook 2 to 3 minutes more, until the fish flakes easily.`,
    brownMin: 7,
    simmerCue: fatty
      ? 'until the fish flakes with a fork and is just opaque in the center, 8 to 10 minutes'
      : 'until the fish flakes easily with a fork, 8 to 10 minutes',
    bakeCue: fatty
      ? 'until the fish flakes with a fork and is just opaque in the center, 125 to 135°F'
      : 'until the fish flakes easily with a fork and is opaque all the way through',
  });

// ----- Stews, steaks, tofu, beans, lentils, vegetables ---------------------

const stewMeat = (
  id: string,
  label: string,
  lower: string,
  anchor: string,
  simmerCue: string,
  bakeCue: string,
  brownMin = 10,
): ExtraHero =>
  hero({
    id,
    label,
    qty: 0.8,
    anchor,
    protein: true,
    prep: `Pat the ${lower} dry, trim any large pieces of fat, and season all over with salt and pepper.`,
    brown: `Add half of the ${lower} in a single layer and cook until deeply browned on all sides, 5 to 6 minutes; move to a plate and repeat with the rest.`,
    brownMin,
    simmerCue,
    bakeCue,
  });

const steak = (id: string, label: string, lower: string): ExtraHero =>
  hero({
    id,
    label,
    qty: 0.65,
    anchor: 'flank_steak',
    protein: true,
    prep: `Pat the ${lower} dry and season both sides with salt and pepper.`,
    brown: 'Sear the steak in the hot pan until a deep brown crust forms, 3 to 4 minutes per side for medium-rare (130°F). Rest on a cutting board for 5 minutes, then slice thinly against the grain.',
    brownMin: 8,
    simmerCue: 'until the steak reaches your preferred doneness, 4 to 5 minutes per side',
    bakeCue: 'until the steak reaches 130°F for medium-rare',
  });

const beanHero = (
  id: string,
  label: string,
  lower: string,
  anchor: string,
  creamy: boolean,
): ExtraHero =>
  hero({
    id,
    label,
    qty: 1,
    anchor,
    protein: true,
    prep: `Drain the ${lower} in a colander and rinse ${creamy ? 'gently so they stay whole' : 'well under cool water; shake off the extra water'}.`,
    brown: creamy
      ? `Add the ${lower} and cook, stirring carefully, until hot, 3 to 4 minutes.`
      : `Add the ${lower} and cook, stirring gently, until hot and coated in the oil, 3 to 4 minutes.`,
    brownMin: 3,
    simmerCue: creamy
      ? 'until the beans are hot and creamy, 8 to 10 minutes'
      : 'until the beans are hot and the sauce has thickened slightly, 10 to 12 minutes',
    bakeCue: 'until the beans are hot and bubbling at the edges',
  });

const lentilHero = (id: string, label: string, lower: string, simmerCue: string): ExtraHero =>
  hero({
    id,
    label,
    qty: 6,
    anchor: 'lentils',
    protein: true,
    needsSimmer: true,
    prep: `Rinse the ${lower} in a fine-mesh sieve under cool water and pick out any small stones or debris.`,
    brown: `Add the ${lower} and stir for 1 minute so every lentil is coated in the oil and seasonings.`,
    brownMin: 1,
    simmerCue,
    bakeCue: 'until the lentils are tender and have absorbed most of the liquid',
  });

const rootHero = (
  id: string,
  label: string,
  lower: string,
  anchor: 'potatoes' | 'sweet_potatoes',
  cut: string,
  sweet: boolean,
): ExtraHero =>
  hero({
    id,
    label,
    qty: anchor === 'potatoes' ? 1 : 0.85,
    anchor,
    protein: false,
    prep: `Scrub the ${lower} well${sweet ? ' (peeling is optional)' : ''} and ${cut}.`,
    brown: sweet
      ? `Add the ${lower} in a single layer and cook, turning every 3 to 4 minutes, until browned and tender, 10 to 12 minutes.`
      : `Add the ${lower} in a single layer and cook, turning every 3 to 4 minutes, until golden and a knife slides in easily, 12 to 15 minutes.`,
    brownMin: sweet ? 10 : 12,
    simmerCue: sweet
      ? 'until the sweet potatoes are fork-tender, 12 to 15 minutes'
      : 'until the potatoes are fork-tender, 15 to 18 minutes',
    bakeCue: sweet
      ? 'until the sweet potatoes are fork-tender and caramelized at the edges'
      : 'until the potatoes are fork-tender and golden at the edges',
  });

const mushroomHero = (id: string, label: string, lower: string, trim: string): ExtraHero =>
  hero({
    id,
    label,
    qty: 8,
    anchor: 'mushrooms',
    protein: false,
    prep: `Wipe the ${lower} clean with a damp paper towel, ${trim}, and slice them ${/oyster|maitake/.test(id) ? 'into bite-size pieces' : 'thick'}.`,
    brown: `Add the ${lower} in a single layer and cook without stirring for 3 minutes, then stir and cook 3 to 4 minutes more, until their liquid cooks off and they are golden brown.`,
    brownMin: 6,
    simmerCue: 'until the mushrooms are tender and glossy with sauce, 10 to 12 minutes',
    bakeCue: 'until the mushrooms are tender and browned at the edges',
  });

// ----- Ready-to-eat and cold heroes ----------------------------------------

const readyHero = (
  id: string,
  label: string,
  anchor: string,
  qty: number,
  prep: string,
): ExtraHero =>
  hero({
    id,
    label,
    qty,
    anchor,
    protein: true,
    prep,
    cold: true,
  });

const cheeseHero = (id: string, label: string, qty: number, spread: boolean): ExtraHero =>
  readyHero(
    id,
    label,
    'cheddar_cheese',
    qty,
    spread
      ? `Tear the ${label.toLowerCase()} into bite-size pieces and let it come to room temperature for a few minutes so it softens.`
      : `Grate the ${label.toLowerCase()} on the large holes of a box grater.`,
  );

const HAND_HEROES: ExtraHero[] = [
  // Poultry and meat
  chickenLike(
    'chicken_drumsticks',
    'Chicken Drumsticks',
    0.85,
    'chicken_thighs',
    'Pat the chicken drumsticks dry with paper towels, trim any excess fat, and season all over with salt and pepper.',
    'Add the drumsticks in a single layer and cook, turning every 2 to 3 minutes, until browned on all sides and the thickest piece reaches 175°F, 10 to 12 minutes. Move to a plate.',
    10,
    'until the chicken is cooked through and tender, 20 to 25 minutes',
    'until the chicken is cooked through and the juices run clear, 175°F at the bone',
  ),
  chickenLike(
    'chicken_breast_tenders',
    'Chicken Tenders',
    0.75,
    'chicken_breast',
    'Pat the chicken tenders dry, trim any white sinew, and season with salt and pepper.',
    'Add the chicken tenders in a single layer and cook without stirring for 2 minutes, then turn and cook 3 to 4 minutes more, until golden and cooked through (165°F in the thickest part). Move to a plate.',
    6,
    'until the chicken is opaque and cooked through, 8 to 10 minutes',
    'until the chicken is cooked through, 165°F in the thickest part',
  ),
  groundMeat('ground_chicken', 'Ground Chicken', 'ground_turkey', 'ground chicken', '165°F'),
  groundMeat('ground_pork', 'Ground Pork', 'ground_beef', 'ground pork', '160°F'),
  groundMeat('ground_lamb', 'Ground Lamb', 'ground_beef', 'ground lamb', '160°F'),
  groundMeat('ground_bison', 'Ground Bison', 'ground_beef', 'ground bison', '160°F'),
  stewMeat(
    'lamb_stew_meat',
    'Lamb Stew Meat',
    'lamb stew meat',
    'beef_stew',
    'until the lamb is fork-tender, 60 to 75 minutes',
    'until the lamb is fork-tender, about 2 hours',
  ),
  stewMeat(
    'beef_chuck_roast',
    'Beef Chuck Roast',
    'chuck roast, cut into 1½-inch cubes',
    'beef_stew',
    'until the beef is fork-tender, 60 to 75 minutes',
    'until the beef is fork-tender, about 2 hours',
  ),
  steak('beef_sirloin_steak', 'Sirloin Steak', 'sirloin steak'),
  steak('beef_ribeye_steak', 'Ribeye Steak', 'ribeye steak'),

  // Fish and shellfish
  fishFillet('coho_salmon_fillets', 'Coho Salmon Fillets', 'coho salmon fillets', 'salmon', true),
  fishFillet('arctic_char_fillets', 'Arctic Char Fillets', 'arctic char fillets', 'salmon', true),
  fishFillet('rainbow_trout_fillets', 'Rainbow Trout Fillets', 'rainbow trout fillets', 'salmon', true),
  fishFillet('halibut_fillets', 'Halibut Fillets', 'halibut fillets', 'white_fish', false),
  fishFillet('tilapia_fillets', 'Tilapia Fillets', 'tilapia fillets', 'white_fish', false),
  fishFillet('haddock_fillets', 'Haddock Fillets', 'haddock fillets', 'white_fish', false),
  hero({
    id: 'sea_scallops',
    label: 'Sea Scallops',
    qty: 0.6,
    anchor: 'shrimp',
    protein: true,
    prep: 'Pat the sea scallops dry with paper towels, pull off the small side muscle if it is still attached, and season with salt and pepper.',
    brown: 'Add the scallops in a single layer and cook without moving them until a golden crust forms on the bottom, 2 to 3 minutes. Flip and cook 1 to 2 minutes more, until just opaque in the center.',
    brownMin: 5,
    simmerCue: 'until the scallops are opaque and firm, 4 to 5 minutes',
    bakeCue: 'until the scallops are opaque and firm',
  }),

  // Plant proteins
  hero({
    id: 'extra_firm_tofu',
    label: 'Extra-Firm Tofu',
    qty: 10,
    anchor: 'tofu',
    protein: true,
    prep: 'Drain the extra-firm tofu and press it between paper towels for 5 minutes to remove extra water, then cut it into bite-size cubes and toss with a pinch of salt.',
    brown: 'Add the tofu cubes in a single layer and cook, turning every couple of minutes, until golden and crisp on most sides, 7 to 9 minutes. Move to a plate.',
    brownMin: 8,
    simmerCue: 'until the tofu is hot through and has soaked up the sauce, 8 to 10 minutes',
    bakeCue: 'until the tofu is golden at the edges and hot through',
  }),
  hero({
    id: 'tempeh',
    label: 'Tempeh',
    qty: 8,
    anchor: 'tofu',
    protein: true,
    prep: 'Cut the tempeh into bite-size cubes or thin strips and pat them dry.',
    brown: 'Add the tempeh in a single layer and cook, turning every couple of minutes, until golden brown on most sides, 6 to 8 minutes. Move to a plate.',
    brownMin: 7,
    simmerCue: 'until the tempeh is hot through and has soaked up the sauce, 8 to 10 minutes',
    bakeCue: 'until the tempeh is golden at the edges and hot through',
  }),
  hero({
    id: 'paneer_cheese',
    label: 'Paneer',
    qty: 8,
    anchor: 'tofu',
    protein: true,
    prep: 'Cut the paneer into bite-size cubes and pat them dry.',
    brown: 'Add the paneer cubes in a single layer and cook, turning gently, until golden at the edges, 4 to 5 minutes; do not let the cheese melt. Move to a plate.',
    brownMin: 5,
    simmerCue: 'until the paneer is soft and has soaked up the sauce, 6 to 8 minutes',
    bakeCue: 'until the paneer is golden at the edges and hot through',
  }),

  // Beans, lentils, potatoes and mushrooms
  beanHero('canned_pinto_beans', 'Pinto Beans', 'pinto beans', 'black_beans', false),
  beanHero('canned_cannellini_beans', 'Cannellini Beans', 'cannellini beans', 'white_beans', true),
  beanHero('canned_navy_beans', 'Navy Beans', 'navy beans', 'white_beans', true),
  lentilHero('dried_red_lentils', 'Red Lentils', 'red lentils', 'until the lentils are tender and soft, 15 to 20 minutes'),
  lentilHero('dried_green_lentils', 'Green Lentils', 'green lentils', 'until the lentils are tender but not mushy, 20 to 25 minutes'),
  rootHero('yukon_gold_potatoes', 'Yukon Gold Potatoes', 'Yukon Gold potatoes', 'potatoes', 'cut them into even ¾-inch cubes', false),
  rootHero('red_potatoes', 'Red Potatoes', 'red potatoes', 'potatoes', 'cut them into even ¾-inch cubes', false),
  rootHero('jewel_sweet_potatoes', 'Jewel Sweet Potatoes', 'Jewel sweet potatoes', 'sweet_potatoes', 'cut them into even ¾-inch cubes', true),
  mushroomHero('cremini_mushrooms', 'Cremini Mushrooms', 'cremini mushrooms', 'trim the stems'),
  mushroomHero('shiitake_mushrooms', 'Shiitake Mushrooms', 'shiitake mushrooms', 'remove the tough stems'),
  mushroomHero('oyster_mushrooms', 'Oyster Mushrooms', 'oyster mushrooms', 'trim the base'),
  mushroomHero('portobello_mushrooms', 'Portobello Mushrooms', 'portobello mushrooms', 'remove the dark gills with a spoon'),

  // Ready-to-eat proteins for cold dishes
  readyHero(
    'canned_tuna_in_olive_oil',
    'Tuna in Olive Oil',
    'tuna',
    1,
    'Drain the tuna well, pressing gently to remove as much oil as possible, then flake it with a fork.',
  ),
  readyHero(
    'smoked_salmon',
    'Smoked Salmon',
    'tuna',
    0.25,
    'Cut the smoked salmon into bite-size pieces, checking for any pin bones as you go.',
  ),
  readyHero(
    'deli_chicken_breast',
    'Deli Chicken',
    'turkey_deli',
    4,
    'Stack the deli chicken slices and cut them into bite-size strips.',
  ),
  readyHero(
    'deli_roast_beef',
    'Roast Beef',
    'turkey_deli',
    4,
    'Stack the roast beef slices and cut them into bite-size strips.',
  ),
  readyHero(
    'goat_milk_yogurt',
    'Goat-Milk Yogurt',
    'greek_yogurt',
    12,
    'Spoon the goat-milk yogurt into a bowl and stir until smooth and creamy.',
  ),
  readyHero(
    'sheep_milk_yogurt',
    'Sheep-Milk Yogurt',
    'greek_yogurt',
    12,
    'Spoon the sheep-milk yogurt into a bowl and stir until smooth and creamy.',
  ),
  readyHero(
    'low_fat_cottage_cheese',
    'Low-Fat Cottage Cheese',
    'cottage_cheese',
    4,
    'Spoon the low-fat cottage cheese into a bowl and break up any large curds with a fork.',
  ),
  cheeseHero('gouda_cheese', 'Gouda', 2, false),
  cheeseHero('pepper_jack_cheese', 'Pepper Jack', 2, false),
  cheeseHero('swiss_cheese', 'Swiss', 2, false),
  cheeseHero('mozzarella', 'Mozzarella', 0.5, true),
  readyHero(
    'mascarpone',
    'Mascarpone',
    'ricotta',
    5,
    'Spoon the mascarpone into a bowl and stir until smooth and creamy.',
  ),
  readyHero('almond_butter', 'Almond Butter', 'peanut_butter', 2, 'Stir the almond butter well so it spreads easily.'),
  readyHero('sunflower_seed_butter', 'Sunflower Seed Butter', 'peanut_butter', 2, 'Stir the sunflower seed butter well so it spreads easily.'),
  readyHero(
    'roasted_red_pepper_hummus',
    'Roasted Red Pepper Hummus',
    'hummus',
    6,
    'Spoon the roasted red pepper hummus into a shallow bowl and swirl the top with the back of a spoon.',
  ),
  readyHero(
    'garlic_hummus',
    'Garlic Hummus',
    'hummus',
    6,
    'Spoon the garlic hummus into a shallow bowl and swirl the top with the back of a spoon.',
  ),
  readyHero(
    'beet_hummus',
    'Beet Hummus',
    'hummus',
    6,
    'Spoon the beet hummus into a shallow bowl and swirl the top with the back of a spoon.',
  ),
];

const HAND_SIDES: ExtraSide[] = [
  {
    id: 'broccolini',
    label: 'Broccolini',
    anchor: 'broccoli',
    qty: 1,
    prep: 'Trim the broccolini stalks and cut any thick stems in half lengthwise.',
    cook: 'Add the broccolini and cook, turning now and then, until crisp-tender and lightly charred in spots, 4 to 5 minutes.',
    cookMin: 4,
  },
  {
    id: 'cherry_tomatoes',
    label: 'Cherry Tomatoes',
    anchor: 'tomatoes',
    qty: 0.5,
    prep: 'Rinse the cherry tomatoes and cut them in half.',
    cook: 'Add the cherry tomatoes and cook, stirring once or twice, until they blister and release their juices, 2 to 3 minutes.',
    cookMin: 2,
    raw: true,
  },
  {
    id: 'baby_kale',
    label: 'Baby Kale',
    anchor: 'spinach',
    qty: 3,
    prep: 'Remove any tough stems from the baby kale, rinse the leaves, and dry them well.',
    cook: 'Add the baby kale in handfuls and stir until it wilts, 2 to 3 minutes, then season with a pinch of salt.',
    cookMin: 2,
    raw: true,
  },
  {
    id: 'rainbow_carrots',
    label: 'Rainbow Carrots',
    anchor: 'carrots',
    qty: 0.5,
    prep: 'Scrub the rainbow carrots and cut them into thin coins or matchsticks.',
    cook: 'Add the rainbow carrots and cook, stirring now and then, until tender with a little bite left, 5 to 7 minutes.',
    cookMin: 5,
    raw: true,
  },
  {
    id: 'yellow_peaches',
    label: 'Yellow Peaches',
    anchor: 'apples',
    qty: 2,
    prep: 'Halve the peaches, remove the pits, and cut the flesh into bite-size slices.',
    cook: '',
    cookMin: 0,
    raw: true,
  },
];

const pastaBase = (id: string, label: string): ExtraBase => ({
  id,
  label,
  qty: 6,
  kind: 'pasta',
  prep: 'Fill a large pot with water and bring it to a rolling boil.',
  anchor: 'pasta',
});

const riceBase = (id: string, label: string, extra: Partial<ExtraBase> = {}): ExtraBase => ({
  id,
  label,
  qty: 1,
  kind: 'rice',
  prep: 'Rinse the rice under cool water until the water runs mostly clear, then drain it well.',
  anchor: 'rice',
  ...extra,
});

const breadBase = (id: string, label: string): ExtraBase => ({
  id,
  label,
  qty: 4,
  kind: 'bread',
  prep: 'Lay the bread slices out so they are ready for the toaster or pan.',
  anchor: 'bread',
});

const tortillaBase = (id: string, label: string): ExtraBase => ({
  id,
  label,
  qty: 4,
  kind: 'tortilla',
  prep: 'Count out the tortillas and keep them wrapped in a clean towel.',
  anchor: 'flour_tortillas',
});

const HAND_BASES: ExtraBase[] = [
  pastaBase('bucatini', 'Bucatini'),
  pastaBase('rigatoni', 'Rigatoni'),
  pastaBase('fettuccine', 'Fettuccine'),
  pastaBase('tagliatelle', 'Tagliatelle'),
  pastaBase('linguine', 'Linguine'),
  pastaBase('fusilli', 'Fusilli'),
  pastaBase('farfalle', 'Farfalle'),
  pastaBase('rotini', 'Rotini'),
  pastaBase('gemelli', 'Gemelli'),
  pastaBase('orecchiette', 'Orecchiette'),
  pastaBase('cavatappi', 'Cavatappi'),
  pastaBase('campanelle', 'Campanelle'),
  pastaBase('pappardelle', 'Pappardelle'),
  pastaBase('conchiglie', 'Conchiglie'),
  riceBase('basmati_rice', 'Basmati Rice'),
  riceBase('jasmine_rice', 'Jasmine Rice'),
  riceBase('arborio_rice', 'Arborio Rice', { cookMin: 18, waterRatio: 2.5, cookCue: 'the rice is tender and creamy at the edges' }),
  riceBase('wild_rice', 'Wild Rice', { cookMin: 40, waterRatio: 3, cookCue: 'the grains split open and are tender and chewy' }),
  riceBase('red_rice', 'Red Rice', { cookMin: 30, waterRatio: 2.25 }),
  {
    id: 'hulled_barley',
    label: 'Hulled Barley',
    anchor: 'barley',
    qty: 0.7,
    kind: 'barley',
    prep: 'Rinse the barley under cool water and drain it well.',
  },
  breadBase('sourdough_bread', 'Sourdough Bread'),
  breadBase('whole_wheat_bread', 'Whole Wheat Bread'),
  breadBase('multigrain_bread', 'Multigrain Bread'),
  breadBase('rye_bread', 'Rye Bread'),
  breadBase('pumpernickel_bread', 'Pumpernickel Bread'),
  breadBase('seeded_rye_bread', 'Seeded Rye Bread'),
  {
    id: 'brioche_buns',
    label: 'Brioche Buns',
    anchor: 'buns',
    qty: 2,
    kind: 'bun',
    prep: 'Split the buns and lay them cut-side up.',
  },
  {
    id: 'potato_buns',
    label: 'Potato Buns',
    anchor: 'buns',
    qty: 2,
    kind: 'bun',
    prep: 'Split the buns and lay them cut-side up.',
  },
  tortillaBase('whole_wheat_tortillas', 'Whole Wheat Tortillas'),
  tortillaBase('spinach_tortillas', 'Spinach Tortillas'),
  tortillaBase('tomato_basil_tortillas', 'Tomato Basil Tortillas'),
  tortillaBase('almond_flour_tortillas', 'Almond Flour Tortillas'),
];

/** Hand-written items win; catalog items fill in the rest without duplicate ids. */
function mergeById<T extends { id: string }>(base: T[], extra: T[]): T[] {
  const seen = new Set(base.map((item) => item.id));
  const out = [...base];
  for (const item of extra) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export const EXTRA_HEROES: ExtraHero[] = mergeById(HAND_HEROES, CATALOG_HEROES);
export const EXTRA_SIDES: ExtraSide[] = mergeById(HAND_SIDES, CATALOG_SIDES);
export const EXTRA_BASES: ExtraBase[] = mergeById(HAND_BASES, CATALOG_BASES);

const anchorsOf = (items: Array<{ id: string; anchor: string }>): Record<string, string> =>
  Object.fromEntries(items.map((item) => [item.id, item.anchor]));

const heroAnchors = anchorsOf(EXTRA_HEROES);
const sideAnchors = anchorsOf(EXTRA_SIDES);
const baseAnchors = anchorsOf(EXTRA_BASES);

export const heroAnchorOf = (id: string): string => heroAnchors[id] ?? id;
export const sideAnchorOf = (id: string): string => sideAnchors[id] ?? id;
export const baseAnchorOf = (id: string): string => baseAnchors[id] ?? id;

const groupByAnchor = (items: Array<{ id: string; anchor: string }>): Record<string, string[]> => {
  const map: Record<string, string[]> = {};
  for (const item of items) {
    (map[item.anchor] ??= []).push(item.id);
  }
  return map;
};

export const EXTRA_HEROES_BY_ANCHOR = groupByAnchor(EXTRA_HEROES);
export const EXTRA_SIDES_BY_ANCHOR = groupByAnchor(EXTRA_SIDES);
export const EXTRA_BASES_BY_ANCHOR = groupByAnchor(EXTRA_BASES);

/** Display labels for every extra hero, side and base id. */
export const EXTRA_LABELS: Record<string, string> = Object.fromEntries(
  [...EXTRA_HEROES, ...EXTRA_SIDES, ...EXTRA_BASES].map((item) => [item.id, item.label]),
);

/** Expands a list of core ids with the extra items anchored to each one. */
export function expandAnchored(ids: string[], byAnchor: Record<string, string[]>): string[] {
  const out: string[] = [];
  for (const id of ids) {
    out.push(id);
    const extras = byAnchor[id];
    if (extras) out.push(...extras);
  }
  return out;
}
