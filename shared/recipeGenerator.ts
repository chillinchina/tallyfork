// ---------------------------------------------------------------------------
// Procedural recipe library.
//
// Every recipe here is written by this file from original building blocks in
// shared/recipeData.ts: a dish format (templates, phase list, appliances), a
// main ingredient (hero), a flavor kit and a side or base. Nothing is copied
// from any other website; names, instructions and tips are composed fresh.
//
// Selection is deterministic: the pool of valid combinations is shuffled with a
// fixed seed and scanned once, and a combination is accepted only when its
// meal type has no other recipe with the same (format, hero, kit) or the same
// (format, kit, side). That rule is what stops near-twins like "yogurt with
// apples" and "yogurt with bananas".
// ---------------------------------------------------------------------------
import type { Appliance, Cuisine, MealType, Recipe, RecipeIngredient, RecipePicture, RecipeStep } from './types';
import {
  BASES,
  HEROES,
  KITS,
  KIT_BY_ID,
  LABEL,
  READY_HEROES,
  SIDES,
  hash32,
  isAnimalProtein,
  labelOf,
  lowerLabel,
  mulberry32,
  niceQty,
  round3,
  type BaseDef,
  type FlavorKit,
  type HeroDef,
  type SideDef,
} from './recipeData';
import {
  EXTRA_BASES_BY_ANCHOR,
  EXTRA_HEROES_BY_ANCHOR,
  EXTRA_SIDES_BY_ANCHOR,
  baseAnchorOf,
  expandAnchored,
  heroAnchorOf,
  sideAnchorOf,
} from './recipeExtras';

// ---------------------------------------------------------------------------
// Formats
// ---------------------------------------------------------------------------

export type PhaseKey =
  | 'prep'
  | 'kitPrep'
  | 'tossHero'
  | 'preheatOven'
  | 'preheatAirFryer'
  | 'lineSheetPan'
  | 'spreadPan'
  | 'aromatics'
  | 'brown'
  | 'addVeg'
  | 'butterPan'
  | 'kitAdd'
  | 'liquid'
  | 'simmer'
  | 'bake'
  | 'slowCook'
  | 'pressureCook'
  | 'airFry'
  | 'riceCooker'
  | 'microwave'
  | 'rest'
  | 'cookBase'
  | 'combine'
  | 'mash'
  | 'finish'
  | 'serve'
  | 'store'
  | 'skewer'
  | 'foilPack'
  | 'shapeBalls'
  | 'mixFilling'
  | 'stuffPepper'
  | 'bakePotato'
  | 'fillPotato'
  | 'toastBread'
  | 'warmTortillas'
  | 'panToast'
  | 'quesadillaFill'
  | 'whiskDressing'
  | 'tossSalad'
  | 'assembleSandwich'
  | 'assembleWrap'
  | 'assembleTacos'
  | 'assembleToast'
  | 'plateHummus'
  | 'snackPlate'
  | 'pourEggs'
  | 'pourEggsOmelet'
  | 'frittataBake'
  | 'microwaveEggs'
  | 'mixBatter'
  | 'soakBread'
  | 'griddle'
  | 'simmerOats'
  | 'overnightSoak'
  | 'bakeOats'
  | 'layerYogurt'
  | 'blend'
  | 'mixBowl'
  | 'mixBake'
  | 'addBase'
  | 'simmerRice'
  | 'searBalls'
  | 'assembleSlow'
  | 'microBowl'
  | 'skilletVeg'
  | 'assemblePizza'
  | 'combineSalad'
  | 'microOats'
  | 'fryEggs'
  | 'assembleBurrito'
  | 'mixBites'
  | 'simmerPorridge'
  | 'bakedEggs';

export interface FormatDef {
  key: string;
  /** Picture key for the finished dish. */
  picture: RecipePicture;
  mealTypes: MealType[];
  appliances: Appliance[];
  skill: 1 | 2 | 3;
  /** Servings the ingredient quantities are written for (default 2). */
  baseServings?: number;
  /** Hands-on minutes. */
  activeMin: number;
  /** Unattended minutes on top of activeMin. */
  extraMin: number;
  leftoverFriendly: boolean;
  phases: PhaseKey[];
  /** Hero ids allowed (undefined = all heroes). */
  heroes?: string[];
  kits: string[];
  sideRole: 'veg' | 'base';
  /** Allowed vegetables when sideRole is 'veg'. */
  sides?: string[];
  /** Allowed bases when sideRole is 'base'. */
  bases?: string[];
  /** Allowed extra vegetables when sideRole is 'base'. */
  vegs?: string[];
  /** Extra ingredients: [id, qty per 2 servings (canonical unit)]. */
  fixed?: Array<[string, number]>;
  /** Liquid added by the 'liquid' phase: [id, qty per 2 servings]. */
  liquid?: [string, number];
  /** Oven temperature, °F. */
  temp?: number;
  /** Baking minutes. */
  bakeMin?: number;
  /** Main cooking vessel for stove formats. */
  vessel?: 'skillet' | 'pot' | 'saucepan' | 'wok' | 'dutch oven' | 'griddle' | 'baking dish';
  /** True for dishes that need no heat at all. */
  noCook?: boolean;
  /** Also require a unique (format, hero, veg) for simple assembly dishes (salads, bowls, toast). */
  strictVariety?: boolean;
  /** Extra prep sentence for special vessels or ingredients (bell peppers, foil, etc.). */
  prepExtra?: string;
  /** Extra note for the cook-base step (e.g. cool the grains first). */
  chilled?: boolean;
  /** Base finished together with the hero in the pan ('toss') or plated under it ('plate'). */
  baseStyle?: 'toss' | 'plate';
  /** Compose the recipe name. */
  name: (n: NameParts) => string;
  /** Description template. Placeholders: {adj} {hero} {side} {veg} {base} {format}. */
  desc: string;
  /** Serving sentence template. Placeholders as in desc. */
  serve: string;
  /** Optional compatibility rule between hero and kit. */
  ok?: (hero: HeroDef, kit: FlavorKit, sideId: string) => boolean;
  /** Optional hero-specific total-time add-on (minutes). */
  heroExtraMin?: (heroId: string) => number;
}

export interface NameParts {
  adj: string;
  hero: string;
  side: string;
  veg: string;
  base: string;
}

// ---------------------------------------------------------------------------
// Cooking context: everything a phase writer needs
// ---------------------------------------------------------------------------

export interface CookCtx {
  format: FormatDef;
  mealType: MealType;
  heroId: string;
  kitId: string;
  sideId: string;
  extraVegId?: string;
  baseId?: string;
  hero: HeroDef;
  kit: FlavorKit;
  /** Set when sideRole is 'veg'. */
  side: SideDef | null;
  /** Set when sideRole is 'base'. */
  base: BaseDef | null;
  /** The vegetable cooked with the dish (the side, or the extra veg for base formats). */
  veg: SideDef | null;
  scale: number;
  servings: number;
  rnd: (salt: string, n: number) => number;
}

interface StepSpec {
  text: string;
  timerSeconds?: number;
  timerLabel?: string;
}

const one = (text: string, timerMin?: number, timerLabel?: string): StepSpec[] => [
  timerMin ? { text, timerSeconds: Math.round(timerMin * 60), timerLabel } : { text },
];

const trimDot = (s: string) => s.replace(/\s*[.!]+\s*$/, '');
const firstLower = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** The main vessel word for a stove format. */
function panWord(c: CookCtx): string {
  const v = c.format.vessel ?? 'skillet';
  if (v === 'pot' || v === 'dutch oven') return 'pot';
  return 'pan';
}

function sideLabel(c: CookCtx): string {
  return c.side ? c.side.label : c.base ? c.base.label : '';
}

function sideLower(c: CookCtx): string {
  if (c.side) return lowerLabel(c.side.id);
  if (c.base) return lowerLabel(c.base.id);
  return '';
}

function vegLabel(c: CookCtx): string {
  return c.veg ? c.veg.label : '';
}

function vegLower(c: CookCtx): string {
  return c.veg ? lowerLabel(c.veg.id) : '';
}

/** "1½ cups of vegetable broth" style text for a canonical-unit quantity. */
function liquidText(id: string, qty: number): string {
  const label = lowerLabel(id);
  if (id === 'vegetable_broth') {
    const cups = qty / 8;
    return `${niceQty(cups)} cup${cups > 1 ? 's' : ''} of ${label}`;
  }
  if (id === 'milk') return `${niceQty(qty)} cup${qty > 1 ? 's' : ''} of ${label}`;
  return `${niceQty(qty)} ${label}`;
}

function heroShort(c: CookCtx): string {
  return lowerLabel(c.heroId);
}

/** Hero cooking cues start with "until"; drop it where the sentence already says when/until. */
function cleanCue(cue: string): string {
  return cue.replace(/^until\s+/i, '').replace(/\.$/, '');
}

function isRawSide(c: CookCtx): boolean {
  // A side is raw only when it has no cooking step; raw sides with a real cook
  // sentence (spinach, tomatoes, corn) still cook in stove and oven formats.
  return !!c.veg && (c.veg.cookMin <= 0 || !c.veg.cook);
}

// ---------------------------------------------------------------------------
// Phase writers: stove and oven formats
// ---------------------------------------------------------------------------

type PhaseWriter = (c: CookCtx) => StepSpec[] | null;

function addWriters(extra: Partial<Record<PhaseKey, PhaseWriter>>): void {
  Object.assign(writers, extra);
}

const writers: Partial<Record<PhaseKey, PhaseWriter>> = {
  prep: (c) => {
    const f = c.format;
    const parts: string[] = [];
    const opener = f.noCook
      ? 'This dish comes together with no stove or oven, so clear a cutting board and set out a big bowl before you start.'
      : f.phases.includes('preheatOven') && f.temp
        ? `Read the recipe through once, then turn on the oven (see below) and get everything out on the counter so the cooking goes smoothly.`
        : 'Read the recipe through once, then set out a cutting board and get the fresh ingredients ready before the heat goes on.';
    parts.push(opener);
    if (f.key !== 'baked_potato') parts.push(c.hero.prep);
    if (f.prepExtra) parts.push(f.prepExtra);
    if (c.veg) parts.push(c.veg.prep);
    // Base formats: prep the base here, except when cookBase handles it.
    if (c.base && !f.noCook) parts.push(c.base.prep);
    parts.push(
      f.noCook
        ? 'Keep the bowl and the cut ingredients close together; you will be tossing everything into one bowl, and it is easier when nothing has to be hunted down.'
        : 'Put everything within arm\u2019s reach of the stove so nothing overcooks while you look for the next ingredient. Measure the spices and sauce ingredients out into small bowls now rather than mid-simmer.',
    );
    return one(parts.join(' '));
  },

  kitPrep: (c) => {
    const f = c.format;
    let tail = ' Set it next to the stove so it is ready when the pan is.';
    if (f.noCook) tail = ' Keep the bowl close to your cutting board so it is ready for tossing.';
    else if (f.phases.includes('tossHero')) tail = ' Set the bowl aside while you toss the main ingredient.';
    else if (f.phases.includes('foilPack')) tail = ' Set it aside; it goes over the main ingredient in a moment.';
    else if (f.phases.includes('assembleSandwich') || f.phases.includes('assembleWrap') || f.phases.includes('assembleTacos') || f.phases.includes('assembleToast') || f.phases.includes('plateHummus') || f.phases.includes('layerYogurt') || f.phases.includes('snackPlate')) tail = ' Set it beside your cutting board so it is ready for assembling.';
    const already = /next to the stove|near the stove|beside the stove/i.test(c.kit.prep);
    return one(`${c.kit.prep}${already ? '' : tail}`);
  },

  tossHero: (c) => {
    const f = c.format;
    const oil = c.kit.items.some(([id]) => id === 'olive_oil') ? '' : ' and 1 tablespoon of olive oil';
    let rest = ' Let it sit for 5 minutes while the oven heats so the seasoning sinks in.';
    if (f.phases.includes('preheatAirFryer')) rest = ' Let it sit for 5 minutes while the air fryer heats so the seasoning sinks in.';
    if (f.key === 'skewers') rest = ' Let it sit for 5 minutes while you heat the oven; the salt will season the pieces all the way through.';
    if (f.key === 'sheet_pan_salmon' || f.key === 'sheet_pan') rest = ' Let it sit while the oven finishes heating so the seasoning sinks in.';
    return one(
      `Add the ${heroShort(c)} to the bowl with the seasoning${oil} and toss with your hands or a pair of tongs until every piece is evenly coated.${rest}`,
    );
  },

  preheatOven: (c) => {
    const f = c.format;
    const temp = f.temp ?? 400;
    let text = `Position a rack in the middle of the oven and heat the oven to ${temp}°F.`;
    if (f.vessel === 'baking dish') {
      text += ' Lightly grease a 9-by-13-inch baking dish with a little oil or nonstick spray and set it aside.';
    }
    if (f.key === 'casserole' || f.key === 'rice_bake') {
      text += ' Keep the baking dish covered with foil while the oven heats.';
    }
    return one(text);
  },

  preheatAirFryer: (c) => {
    const temp = c.format.temp ?? 400;
    return one(
      `Heat the air fryer to ${temp}°F and let it run empty for 3 minutes so the basket is fully hot before any food goes in. If your air fryer has a preheat button, use it now.`,
    );
  },

  lineSheetPan: () => one('Line a large rimmed sheet pan with parchment paper, or brush it lightly with oil, so nothing sticks and cleanup takes a minute. If you have a second pan, use it: crowding the pieces causes them to steam instead of brown.'),

  spreadPan: (c) => {
    const hasVeg = !!c.veg;
    const text = hasVeg
      ? `Spread the ${heroShort(c)} and the ${vegLower(c)} on the sheet pan in a single layer, leaving a little space between the pieces. Drizzle the vegetables with a little olive oil, season with salt and pepper, and toss with your hands so everything is coated.`
      : `Spread the ${heroShort(c)} on the sheet pan in a single layer, leaving a little space between the pieces so they roast instead of steam.`;
    return one(text);
  },

  aromatics: (c) => {
    const f = c.format;
    const v = f.vessel ?? 'skillet';
    const place = v === 'pot' ? 'a large heavy pot' : v === 'dutch oven' ? 'a heavy Dutch oven' : v === 'wok' ? 'a large wok or deep skillet' : v === 'saucepan' ? 'a medium saucepan' : 'a large skillet';
    return one(
      `Place ${place} over medium heat and add the olive oil. When the oil shimmers, add the diced onion with a pinch of salt and cook, stirring now and then, until it is soft and translucent, 4 to 5 minutes. Add the garlic and cook for 30 seconds more, just until it smells fragrant and has not started to brown.`,
      4.5,
      'Soften the onion',
    );
  },

  brown: (c) => {
    if (c.hero.brownMin <= 0 || !c.hero.brown) return null;
    const hasAromatics = c.format.phases.includes('aromatics');
    if (heroAnchorOf(c.heroId) === 'flank_steak') {
      const steakLead = hasAromatics ? `Push the onion to one side of the ${panWord(c)} and raise the heat to medium-high.` : 'Set a large skillet over medium heat and add a drizzle of olive oil, then raise the heat to medium-high.';
      const steakTail = c.format.phases.includes('kitAdd')
        ? ` Transfer the sliced ${heroShort(c)} to a plate and tent it loosely with foil while you finish the rest of the dish; you will add it back at the end so it stays tender and pink in the middle.`
        : ` Transfer the sliced ${heroShort(c)} to a plate and tent it loosely with foil while you finish the vegetables; serve the ${heroShort(c)} on top so it stays tender and pink in the middle.`;
      return one(`${steakLead} ${c.hero.brown}${steakTail}`, c.hero.brownMin, 'Cook the steak');
    }
    const lead = hasAromatics
      ? `Push the onion to one side of the ${panWord(c)} and raise the heat to medium-high.`
      : 'Set a large skillet over medium heat and add a drizzle of olive oil. When it shimmers, raise the heat to medium-high.';
    const tail = isAnimalProtein(c.hero) || heroAnchorOf(c.heroId) === 'tofu' ? ' (If the pieces brown only unevenly, work in two batches so the pan stays hot.)' : '';
    return one(`${lead} ${c.hero.brown}${tail}`, c.hero.brownMin, `Cook the ${heroShort(c)}`);
  },

  addVeg: (c) => {
    if (!c.veg) return null;
    const v = c.veg;
    if (isRawSide(c)) return null;
    return one(
      `Now for the vegetables. ${v.cook} Season with a pinch of salt and pepper while it cooks. If the ${panWord(c)} looks dry, add another splash of olive oil so nothing scorches.`,
      Math.max(1, v.cookMin),
      `Cook the ${lowerLabel(c.veg!.id)}`,
    );
  },

  butterPan: (c) => {
    const v = c.format.vessel ?? 'skillet';
    if (v === 'griddle') {
      return one('Set a large griddle or heavy skillet over medium heat and add a small knob of the butter, swirling it around so the surface is lightly coated.', 1, 'Heat the griddle');
    }
    const pan = c.format.key === 'frittata' ? 'a 10-inch oven-safe skillet' : 'a large nonstick skillet';
    return one(
      `Put the butter in ${pan} over medium heat and swirl the pan until it melts and foams gently, about 1 minute. Do not let it brown.`,
      1,
      'Melt the butter',
    );
  },

  kitAdd: (c) => {
    const f = c.format;
    if (f.noCook || f.phases.includes('whiskDressing') || f.phases.includes('assembleSandwich') || f.phases.includes('layerYogurt') || f.phases.includes('snackPlate')) return null;
    let tail = ` Stir well so the flavor is spread evenly through the ${f.key.includes('microwave') ? 'bowl' : panWord(c)}.`;
    if (heroAnchorOf(c.heroId) === 'flank_steak') tail += ` Return the sliced ${heroShort(c)} and any juices on the plate to the pan and toss for 30 seconds, just to warm it through and coat it in the sauce.`;
    if (f.key === 'meatballs') tail = ' Return the browned meatballs to the pan along with any juices on the plate, spoon the sauce over them, and stir gently.';
    return one(`${c.kit.add}${tail}`);
  },

  liquid: (c) => {
    if (!c.format.liquid) return null;
    const [id, qty] = c.format.liquid;
    const pw = panWord(c);
    const amount = liquidText(id, qty * c.scale);
    return one(
      `Pour the ${amount} into the ${pw} and scrape the bottom with a wooden spoon to loosen any browned bits. Add a pinch of salt and a few grinds of black pepper, raise the heat, and bring the liquid to a gentle boil.`,
    );
  },

  simmer: (c) => {
    const pw = panWord(c);
    const cue = c.hero.simmerCue || 'until everything is tender and the flavors have come together';
    // The simmer time comes from the cue text, so use the lower bound for the timer.
    const m = /(\d+)/.exec(cue);
    const minutes = m ? Number(m[1]) : 15;
    const lid = pw === 'pot' ? 'Cover the pot partly with a lid' : 'Cover the pan partly with a lid';
    return one(
      `${lid} and keep the liquid at a gentle simmer, stirring now and then and scraping the bottom so nothing sticks. Cook ${cue}. If the sauce gets too thick before the food is done, add a splash of water to loosen it.`,
      minutes,
      'Simmer',
    );
  },

  bake: (c) => {
    const f = c.format;
    const temp = f.temp ?? 400;
    const minutes = f.bakeMin ?? 25;
    const cue = c.hero.bakeCue ? cleanCue(c.hero.bakeCue) : (c.veg ? 'the vegetables are tender and the edges are golden' : 'the top is golden and the dish is bubbling at the edges');
    if (f.key === 'skewers') {
      return one(
        `Slide the sheet pan into the oven and roast for ${minutes} minutes, turning the skewers once halfway through with tongs so they color evenly. They are done when ${cue} and the edges are lightly charred. If you like extra char, run the pan under the broiler for the last 2 minutes, watching closely.`,
        minutes,
        'Roast the skewers',
      );
    }
    if (f.key === 'foil_pack') {
      return one(
        `Put the foil packs on a sheet pan and bake for ${minutes} minutes, rotating the pan once halfway through. The packs are done when they have puffed up with steam and ${cue}.`,
        minutes,
        'Bake the foil packs',
      );
    }
    if (f.key === 'sheet_pan') {
      return one(
        `Slide the sheet pan into the oven and roast for ${minutes} minutes, pulling the pan out once halfway through to turn the ${heroShort(c)} and vegetables with a spatula. Everything is ready when ${cue} and the edges are crisp and browned.`,
        minutes,
        'Roast',
      );
    }
    return one(
      `Move the dish to the oven and bake, uncovered, until ${cue}, about ${minutes} minutes. Rotate the dish once halfway through if your oven bakes unevenly.`,
      minutes,
      'Bake',
    );
  },

  slowCook: (c) => {
    const cue = c.hero.simmerCue
      ? trimDot(c.hero.simmerCue).replace(/^until\s+/i, '').replace(/,\s*\d+ to \d+ minutes$/i, '')
      : 'everything is tender';
    return one(
      `Cover the slow cooker with the lid and cook on LOW for 6 hours or on HIGH for 3 hours, until ${cue}. Try not to lift the lid during the last hour; every time you do, the cooker loses heat and the cooking time stretches.`,
      360,
      'Slow cook',
    );
  },

  pressureCook: (c) => {
    const cue = c.hero.simmerCue ? trimDot(c.hero.simmerCue) : 'everything is tender';
    return one(
      `Lock the lid and bring the cooker to high pressure over high heat. Once the valve rattles or the indicator rises, lower the heat just enough to keep it at pressure and cook for 10 minutes. Take the pot off the heat and let the pressure come down naturally for 10 minutes before releasing any remaining steam, then open the lid away from you.`,
      10,
      'Pressure cook',
    );
  },

  airFry: (c) => {
    const minutes = c.format.bakeMin ?? 18;
    const cue = c.hero.bakeCue ? cleanCue(c.hero.bakeCue) : (c.veg ? 'the vegetables are tender and browned at the edges' : 'everything is golden and crisp at the edges');
    return one(
      `Toss the ${c.veg ? vegLower(c) : 'vegetables'} in the same bowl as the ${heroShort(c)} so they pick up the seasoning, then put the ${heroShort(c)}${c.veg ? ` and the ${vegLower(c)}` : ''} in the air fryer basket in a single layer; if your basket is small, cook in two batches so the pieces crisp instead of steaming. Slide the basket in and cook for ${minutes} minutes, pulling it out every 5 minutes to shake everything around. They are done when ${cue}.`,
      minutes,
      'Air fry',
    );
  },

  riceCooker: (c) => {
    const b = c.base!;
    const cups = b.qty * c.scale;
    return one(
      `Add the ${heroShort(c)}, the ${b.label.toLowerCase()}, ${niceQty(cups * 1.6)} cups of water, a pinch of salt, and the ${vegLower(c)} to the rice cooker pot. Pour in the flavor mixture and stir once so everything is spread evenly and nothing clumps. Close the lid, press the cook button, and let the cooker do the work. When it switches to the warm setting, leave the lid on for 5 minutes more so the rice finishes steaming.`,
      25,
      'Rice cooker cycle',
    );
  },

  microwave: (c) => {
    const minutes = c.format.bakeMin ?? 7;
    return one(
      `Scrape everything into a large microwave-safe bowl and cover it loosely with a microwave-safe plate. Microwave on high for ${minutes} minutes, stopping halfway to stir and scrape the sides, until ${c.hero.simmerCue ? trimDot(c.hero.simmerCue) : 'everything is hot and the flavors have blended'}. Let it stand, covered, for 2 minutes before serving: the trapped steam finishes the cooking.`,
      minutes,
      'Microwave',
    );
  },

  rest: (c) => {
    if (c.format.key === 'frittata') return one('Take the skillet out of the oven and let the frittata rest for 5 minutes. It will settle and firm up as it cools, which makes it much easier to slice cleanly.', 5, 'Rest');
    return one('Take the dish out of the oven and let it rest for 5 minutes. This gives the juices time to settle back into the food and makes the portions easier to serve.', 5, 'Rest');
  },
};

// ---------------------------------------------------------------------------
// Phase writers: bases, assembly, finishing
// ---------------------------------------------------------------------------

addWriters({
  cookBase: (c: CookCtx): StepSpec[] | null => {
    const b = c.base;
    if (!b) return null;
    const cups = b.qty * c.scale;
    const chilled = c.format.chilled
      ? ` Spread the cooked ${b.label.toLowerCase()} out on a plate or sheet pan and let it cool for 10 minutes before it goes into the bowl, so it does not wilt the fresh vegetables.`
      : '';
    const cupWord = (n: number) => `${niceQty(n)} cup${Math.abs(n - 1) < 0.01 ? '' : 's'}`;
    switch (b.kind) {
      case 'rice':
      case 'grain': {
        if (b.kind === 'rice' && b.cookMin === undefined && !b.cookCue) {
          return one(
            `Start the rice now so it is ready when the rest of the dish is. Combine the rice, ${cupWord(cups * 1.5)} of water, and a pinch of salt in a medium saucepan. Bring it to a boil over high heat, then cover, reduce the heat to the lowest setting, and cook until the water is absorbed and the rice is tender, 15 minutes. Take the pot off the heat and let it stand, covered, for 5 minutes, then fluff it with a fork.${chilled}`,
            15,
            'Simmer the rice',
          );
        }
        const lower = b.label.toLowerCase();
        const minutes = b.cookMin ?? (b.kind === 'grain' ? 25 : 18);
        const ratio = b.waterRatio ?? (b.kind === 'grain' ? 2.5 : 1.75);
        const cue = b.cookCue ?? (b.kind === 'grain' ? 'the grains are tender and have absorbed the water' : 'the rice is tender and has absorbed the water');
        return one(
          `Start the ${lower} now so it is ready when the rest of the dish is. Combine the ${lower}, ${cupWord(cups * ratio)} of water, and a pinch of salt in a medium saucepan. Bring it to a boil over high heat, then cover, reduce the heat to the lowest setting, and cook until ${cue}, ${minutes} minutes. Take the pot off the heat and let it stand, covered, for 5 minutes, then fluff it with a fork.${chilled}`,
          minutes,
          b.kind === 'grain' ? 'Simmer the grains' : 'Simmer the rice',
        );
      }
      case 'pasta': {
        const pastaMin = b.cookMin ?? (b.id === 'spaghetti' ? 9 : 11);
        const cue = b.cookCue ?? 'it is al dente';
        return one(
          `Bring a large pot of well-salted water to a rolling boil. Add the ${b.label.toLowerCase()} and cook, stirring once or twice so it does not stick, until ${cue}, ${pastaMin} minutes. Before draining, scoop out ½ cup of the cloudy pasta water and set it aside; its starch helps the sauce cling. Drain the pasta and return it to the pot.${chilled}`,
          pastaMin,
          `Cook the ${b.label.toLowerCase()}`,
        );
      }
      case 'orzo':
        return one(
          `Combine the orzo, ${cupWord(cups * 2)} of water, and a pinch of salt in a saucepan over medium-high heat. Bring it to a boil, then lower the heat and simmer uncovered, stirring now and then, until the orzo is tender and most of the liquid is absorbed, 9 minutes. Drain off any extra liquid.${chilled}`,
          9,
          'Cook the orzo',
        );
      case 'couscous':
        return one(
          `Pour ${cupWord(cups)} of boiling water over the couscous in a heatproof bowl, add a pinch of salt and a small drizzle of olive oil, and cover the bowl with a plate. Let it stand until the couscous is tender and fluffy, 5 minutes, then fluff it with a fork.${chilled}`,
          5,
          'Steam the couscous',
        );
      case 'barley':
        return one(
          `Combine the barley, ${cupWord(cups * 2.5)} of water, and a pinch of salt in a saucepan. Bring it to a boil, then cover, lower the heat, and simmer until the barley is tender and pleasantly chewy, 25 minutes. Drain any extra liquid and fluff with a fork.${chilled}`,
          25,
          'Simmer the barley',
        );
      case 'potato':
      case 'sweet_potato':
        return one(
          `Put the ${b.label.toLowerCase()} in a pot, cover them with cold salted water by 1 inch, and bring to a boil over high heat. Cook until a knife slides in with no resistance, about 10 minutes, then drain well and let them steam dry in the colander for a minute.${chilled}`,
          10,
          `Boil the ${b.label.toLowerCase()}`,
        );
      case 'bread':
        return one(`Toast the bread until golden and crisp, 2 minutes, then cut each slice in half on a diagonal so it is easier to eat.${chilled}`, 2, 'Toast the bread');
      case 'bun':
        return one('Split the buns and toast them cut-side down in a dry skillet or toaster oven until golden at the edges, about 1 minute, then set them aside.', 1, 'Toast the buns');
      case 'tortilla':
        return null;
      default:
        return null;
    }
  },

  combine: (c) => {
    const f = c.format;
    const b = c.base!;
    const base = b.label.toLowerCase();
    const veg = c.veg ? ` and the ${vegLower(c)}` : '';
    if (f.key === 'meatballs') {
      return one(
        `Spoon the drained ${base} onto ${c.servings} plates or wide bowls. Set the meatballs back into the sauce in the pan, spoon the sauce over the noodles, and add a little of the reserved pasta water if the sauce is thicker than you like.`,
      );
    }
    if (f.baseStyle === 'toss') {
      return one(
        `Add the cooked ${base} to the ${panWord(c)} with the ${heroShort(c)}${veg}. If the pan looks dry, add a splash of the reserved cooking water (or plain water). Toss over medium heat for 1 minute so every piece is coated in the sauce, then take the pan off the heat.`,
      );
    }
    let text = `Spoon the ${base} into ${c.servings} wide bowls or plates, spreading it into an even layer so every bite gets some. Spoon the ${heroShort(c)}${veg} over the ${base}, then pour any sauce left in the ${panWord(c)} over each portion.`;
    if (f.phases.includes('skewer')) {
      text = `Spread the ${base} on a large platter or divide it among ${c.servings} plates. Slide the hot pieces off each skewer onto the ${base}, spoon any pan juices over the top, and let everyone help themselves.`;
    }
    if (c.mealType === 'lunch') {
      text += ' If you are packing one portion for lunch, pack the base and the topping in separate containers so it does not go soggy.';
    }
    return one(text);
  },

  mash: (c) => one(`Use the back of a spoon to make a shallow well in the top of each potato, then ${firstLower(c.kit.add)} Let it melt in for a minute or two.`),

  finish: (c) => {
    if (c.format.key === 'baked_potato') return one(`${c.kit.add} ${c.kit.finish}`);
    const assembled = ['assembleTacos', 'assembleWrap', 'assembleSandwich', 'assembleToast', 'layerYogurt', 'plateHummus', 'snackPlate'].some((k) => c.format.phases.includes(k as PhaseKey));
    let text = assembled ? c.kit.finish.replace(/^Take the (pan|pot) off the heat, /, '') : c.kit.finish;
    // Cold dishes never touch a burner, so drop any leftover heat instruction.
    if (c.format.noCook) text = text.replace(/^(Turn off the heat|Take the (pan|pot) off the heat|Remove from the heat),\s*/i, '');
    return one(text.charAt(0).toUpperCase() + text.slice(1));
  },

  serve: (c) => {
    const f = c.format;
    const p: NameParts = {
      adj: c.kit.adj,
      hero: lowerLabel(c.heroId),
      side: sideLower(c),
      veg: c.veg ? vegLower(c) : 'vegetables',
      base: c.base ? lowerLabel(c.base.id) : '',
    };
    let text = f.serve
      .replace(/\{adj\}/g, p.adj)
      .replace(/\{hero\}/g, p.hero)
      .replace(/\{side\}/g, p.side)
      .replace(/\{veg\}/g, p.veg)
      .replace(/\{base\}/g, p.base)
      .replace(/\{n\}/g, String(c.servings));
    if (c.mealType === 'lunch' && !f.noCook) {
      text += ' Packed for lunch? Let the portion cool for 10 minutes before closing the lid, and reheat until steaming hot.';
    }
    return one(text);
  },

  store: (c) => {
    const f = c.format;
    if (f.noCook) {
      return one('Store leftovers in an airtight container in the fridge for up to 3 days. Keep any dressing separate and toss again just before eating so everything stays crisp.');
    }
    if (!f.leftoverFriendly) {
      return one('This dish is at its best the day it is made. If you do have leftovers, cool them within 2 hours, refrigerate them in a covered container, and reheat until steaming hot all the way through.');
    }
    const days = f.mealTypes.includes('breakfast') ? 3 : 4;
    return one(`Let leftovers cool to room temperature within 2 hours, then store them in an airtight container in the fridge for up to ${days} days. Reheat in a covered pan on the stove or in the microwave, stirring once, until steaming hot all the way through.`);
  },

  skewer: (c) => {
    const anchor = heroAnchorOf(c.heroId);
    const words = anchor === 'tofu' || anchor === 'chicken_breast' || anchor === 'flank_steak' ? 'cubes' : anchor === 'shrimp' ? 'pieces' : 'chunks';
    return one(`Drain the skewers if they were soaking. Thread the ${heroShort(c)} ${words} and the ${vegLower(c)} onto the skewers, alternating them so each skewer looks generous, and lay them on the lined sheet pan. Discard any marinade left in the bowl.`);
  },

  foilPack: (c) => {
    const v = c.veg!;
    return one(
      `Tear off ${c.servings > 2 ? 'four' : 'two'} large sheets of heavy-duty foil and place the ${heroShort(c)} in the center of each one. Divide the ${vegLower(c)} among the packs and spoon the flavor mixture over the top, dividing it evenly. Drizzle with the olive oil and season with salt and pepper. Bring the long sides of each sheet together, fold them over twice, then fold in the short ends so the pack is sealed tightly and leaves room inside for steam to circulate.`,
    );
  },

  shapeBalls: (c) => {
    const anchor = heroAnchorOf(c.heroId);
    const shape = anchor === 'white_fish' || anchor === 'salmon' ? 'cakes' : 'balls';
    const mix = anchor === 'black_beans' || anchor === 'chickpeas' || anchor === 'white_beans' || anchor === 'lentils' || anchor === 'tofu' ? `Mash about half of the ${heroShort(c)} with the back of a fork so the mixture holds together, then fold in the rest. ` : '';
    return one(
      `${mix}Add the egg and the oats to the bowl with the ${heroShort(c)} and the seasoning, and mix with your hands until it just comes together; do not overwork it or the ${shape} will turn out dense. With damp hands, roll the mixture into ${shape} about the size of a golf ball, setting them on a plate as you go. You should get about ${Math.max(8, Math.round(10 * c.scale))} ${shape}.`,
    );
  },

  mixFilling: (c) => {
    const b = c.base!;
    return one(
      `In a large bowl, combine the cooked ${heroShort(c)}, the ${b.label.toLowerCase()}, and the vegetables. Add half of the seasoning mixture and toss gently with a spoon until everything is evenly mixed. Taste a spoonful and add salt and pepper as needed; the filling should be well seasoned because the peppers themselves are not salted.`,
    );
  },

  stuffPepper: (c) => {
    const b = c.base!;
    return one(
      `Stand the pepper halves cut-side up in the baking dish and spoon the filling into each one, mounding it gently and pressing it down with the back of the spoon. Pour a splash of water into the bottom of the dish, cover the dish with foil, and bake for 25 minutes. Then remove the foil, spoon the rest of the sauce mixture over the tops, and bake uncovered for 10 minutes more, until the peppers are tender and the filling is hot all the way through.`,
      25,
      'Bake the stuffed peppers',
    );
  },

  bakePotato: (c) => {
    const temp = c.format.temp ?? 425;
    return one(
      `Prick each potato all over with a fork, rub it with the olive oil, and sprinkle with salt. Put them directly on the middle rack of the oven (with a sheet of foil on the rack below to catch any drips) and bake until a knife slides in easily, 45 to 55 minutes. Turn the potatoes once halfway through with tongs; they are done when the skin is crisp and the inside feels soft when pressed.`,
      Math.round(c.format.bakeMin ?? 50),
      'Bake the potatoes',
    );
  },

  fillPotato: (c) => one(`Hold each potato with a clean towel and cut a deep slit along the top, then push the two ends inward so the potato opens up like a book. Fluff the inside with a fork and add a pinch of salt and a few grinds of black pepper. Divide the vegetables between the potatoes, piling them into the opening and pressing them in gently.`),

  toastBread: (c) => one(`Toast the bread slices in a toaster or toaster oven until golden and crisp, 2 to 3 minutes, then lay them on a board. They should be dry enough to hold the toppings without going soggy.`, 2, 'Toast the bread'),

  warmTortillas: (c) => one(`Warm the tortillas in a dry skillet over medium-high heat for about 30 seconds on each side, or wrap the stack in foil and warm it in a 350°F oven for 8 minutes. Stack them on a plate and cover with a clean kitchen towel so they stay soft and pliable.`),

  panToast: (c) => one(`Wipe the skillet clean, set it over medium heat, and cook the ${c.format.key === 'quesadilla' ? 'quesadilla' : 'sandwich'} until the underside is golden and crisp and the filling is hot, 2 to 3 minutes. Flip carefully with a spatula and cook for 2 to 3 minutes more on the second side. Pressing lightly with the spatula helps the filling melt into the bread.`, 2.5, 'Toast in the pan'),

  quesadillaFill: (c) => {
    const tortilla = c.base ? c.base.label.toLowerCase() : 'tortillas';
    const veg = c.veg;
    const rawVeg = veg && isRawSide(c) ? `Scatter the ${vegLower(c)} over one half of each tortilla first, leaving a ½-inch border so nothing spills out. ` : '';
    const hotTail = veg && !isRawSide(c) ? ` and the vegetables` : '';
    return one(`Lay the ${tortilla} flat on the cutting board. ${rawVeg}Spoon the hot ${heroShort(c)}${hotTail} and sauce from the pan over one half of each tortilla, dividing it evenly. Fold the empty half over the filling and press gently with your hand so it stays closed.`);
  },
});

// ---------------------------------------------------------------------------
// Phase writers: salads, sandwiches, breakfast and snacks
// ---------------------------------------------------------------------------

addWriters({
  tossSalad: (c) => {
    const dressingNote = c.format.phases.includes('whiskDressing') ? 'Scrape the dressing over the top' : 'Pour the dressing over the top';
    return one(
      `Put the ${vegLower(c)} in a large bowl and add the ${heroShort(c)}. ${dressingNote}, season with a pinch of salt and a few grinds of black pepper, and toss with tongs or two spoons until every piece is evenly coated. Let the salad sit for 2 minutes so the greens soften slightly and the flavors wake up, then toss once more just before serving; the leaves should look glossy but not weighed down. If it seems dry, add another drizzle of olive oil, not more dressing.`,
    );
  },

  assembleSandwich: (c) => {
    const isBread = !c.base || c.base.kind === 'bread';
    const breadWord = isBread ? 'bread slices' : c.base ? c.base.label.toLowerCase() : 'bread';
    const spread = c.kit.sweet ? c.kit.add : `Spread a generous spoonful of the dressing mixture over each ${isBread ? 'slice' : 'bun half'}, right to the edges.`;
    return one(
      `Lay the ${breadWord} out on the cutting board. ${spread} Pile the ${heroShort(c)} on half of the ${isBread ? 'slices' : 'bun halves'} in an even layer, top with the ${c.veg ? vegLower(c) : 'vegetables'}, and season with a pinch of salt and a few grinds of black pepper. Close each sandwich and press gently with the palm of your hand so it holds together. If the bread is very soft, wrap the sandwich tightly in parchment or foil for 5 minutes before cutting; it will hold its shape much better. Cut in half on a diagonal so the layers show.`,
    );
  },

  assembleWrap: (c) => {
    const tortilla = c.base ? c.base.label.toLowerCase() : 'tortillas';
    return one(
      `If the ${tortilla} are stiff, lay them between two clean towels that are slightly damp for 5 minutes so they soften and roll without cracking; there is no need to heat them. Lay each tortilla flat and spoon a spoonful of the dressing mixture down the lower third, leaving a 2-inch border on each side. Pile the ${heroShort(c)} and the ${vegLower(c)} on top in a neat line, then fold in the two sides and roll the tortilla away from you, tucking the filling in tightly as you go. Cut each wrap in half on a diagonal.`,
    );
  },

  assembleTacos: (c) => {
    return one(
      `Lay the warm tortillas flat on a board and divide the filling among them, spooning it down the center of each one and leaving the edges clear so they fold without tearing. Add a spoonful of any sauce left in the pan, then a pinch of salt and a squeeze of lime if you have one. Fold one side of each tortilla over the filling, press gently, and serve right away while the tortillas are still soft and warm.`,
    );
  },

  assembleToast: (c) => {
    let spread = `Spoon the ${heroShort(c)} over the warm toast`;
    const anchor = heroAnchorOf(c.heroId);
    if (anchor === 'avocado') spread = `Mash the ${heroShort(c)} onto the toast with the back of a fork, leaving it a little chunky and spreading it right to the edges`;
    else if (['peanut_butter', 'hummus', 'ricotta', 'cream_cheese', 'cheddar_cheese', 'cottage_cheese'].includes(anchor)) spread = `Spread the ${heroShort(c)} thickly over the warm toast`;
    const fruit = ['bananas', 'apples', 'frozen_berries'];
    const topping = c.veg ? vegLower(c) : 'topping';
    const toppingAnchor = c.veg ? sideAnchorOf(c.veg.id) : '';
    const press = toppingAnchor && fruit.includes(toppingAnchor) ? ' and pressing them in gently so they stick' : '';
    const season = toppingAnchor && !fruit.includes(toppingAnchor) ? ' Finish with a pinch of flaky salt and a few grinds of black pepper.' : ' Finish with a tiny pinch of salt to make the sweetness sing.';
    const flavor = c.kit.sweet ? ` ${c.kit.add}` : ' Spoon a little of the dressing over the toast first.';
    return one(
      `Lay the toast on a plate.${flavor} ${spread}, right to the edges so every bite gets some. Arrange the ${topping} on top in an even layer, overlapping the pieces slightly${press}.${season}`,
    );
  },

  plateHummus: (c) => {
    return one(
      `Spoon the hummus into the middle of a wide, shallow bowl and use the back of a spoon to spread it into a thick circle, leaving a small well in the center. Pile the ${vegLower(c)} around the edge of the bowl in separate little piles, so each bite can be dipped and mixed, and set the bowl in the middle of the table. Drizzle the dressing over the hummus in a thin stream so it pools in the well, and sprinkle with a pinch of flaky salt and a dusting of paprika.`,
    );
  },

  snackPlate: (c) => {
    if (c.format.key === 'dinner_board') {
      return one(
        `Set out a large board or platter with a couple of small bowls. Pile the ${heroShort(c)} in one corner, arrange the ${vegLower(c)} in little groups around the edge, and spoon the dressing into a small bowl in the center for dipping. Leave a gap for a handful of crackers or a few slices of toast if you have them. Keep the wet ingredients separate until serving so the ${vegLower(c)} stays crisp and nothing goes soft.`,
      );
    }
    return one(
      `Choose a plate or a divided lunch box with a few small sections. Put the ${heroShort(c)} in one section, the ${vegLower(c)} in another, and leave a little space for a small handful of crackers or a few slices of toast if you have them. Spoon the dressing into a small cup for dipping or drizzle it over the ${heroShort(c)} right before eating. Keep the components separate until serving so the ${vegLower(c)} stays crisp and nothing goes soft.`,
    );
  },

  pourEggs: (c) =>
    one(
      `Reduce the heat to medium-low and pour the beaten eggs over the vegetables in the pan. Let them sit for 20 seconds, then push the set egg slowly from the edge toward the center with a spatula, tilting the pan so the runny egg flows into the gaps. Keep folding gently until the eggs are set but still soft and glossy, 2 to 3 minutes. Take the pan off the heat right away: eggs keep cooking in a hot pan, so pull them a little early for the creamiest texture.`,
      2,
      'Scramble the eggs',
    ),

  pourEggsOmelet: () =>
    one(
      `Pour the beaten eggs evenly over the vegetables in the skillet. Let them set for 30 seconds without touching, then run a spatula around the edge and tilt the pan so the runny egg flows underneath. Cook until the top is almost set but still a little glossy, 2 to 3 minutes. Slide the spatula under one side and fold the omelet in half, then slide it onto a warm plate.`,
      2,
      'Cook the omelet',
    ),

  frittataBake: (c) =>
    one(
      `Pour the beaten eggs evenly over the vegetables in the oven-safe skillet, then add the flavoring: ${firstLower(c.kit.add)} Move the skillet to the oven and bake until the eggs are just set in the middle and puffed at the edges, 16 to 18 minutes. The center should wobble only slightly when you nudge the pan; it will finish setting as it rests.`,
      18,
      'Bake the frittata',
    ),

  microwaveEggs: (c) =>
    one(
      `Lightly grease a microwave-safe bowl large enough to hold everything with a little butter or oil. Add the ${vegLower(c)} and microwave on high for 1 minute to soften. Pour in the beaten eggs, add a pinch of salt and pepper, and stir with a fork. Microwave on high for 30 seconds, stir, and repeat, 2 to 3 minutes in total, until the eggs are just set and still a little soft. Let the bowl stand for 1 minute before adding the toppings; the leftover heat finishes them without turning them rubbery.`,
      2,
      'Microwave the eggs',
    ),

  mixBatter: (c) =>
    one(
      `In a large bowl, whisk the pancake mix, the ${c.format.liquid ? liquidText(c.format.liquid[0], c.format.liquid[1] * c.scale) : 'milk'}, and the eggs until just combined; a few small lumps are fine and actually make softer pancakes. Fold in the ${sideLower(c)} and the flavoring: ${firstLower(c.kit.add)} Do not overmix. Let the batter rest for 5 minutes so the flour hydrates and the pancakes turn out tender. Add a splash more milk if the batter seems stiff; it should pour slowly from a spoon.`,
    ),

  soakBread: (c) =>
    one(
      `Whisk the eggs, the ${c.format.liquid ? liquidText(c.format.liquid[0], c.format.liquid[1] * c.scale) : 'milk'}, the flavoring, and a pinch of salt in a shallow dish until completely smooth. Lay the bread slices in the dish and let them soak for 20 seconds, then turn and soak for 20 seconds more, until they are saturated but not falling apart.`,
    ),

  griddle: (c) =>
    one(
      c.format.key === 'pancakes'
        ? `Set a large griddle or heavy skillet over medium heat and melt a little of the butter, swirling it to coat the surface. When a drop of water flicked onto the pan sizzles and skitters, the pan is ready. Pour the batter in ¼-cup rounds, leaving 2 inches between them, and cook until bubbles cover the surface and the edges look dry, 2 to 3 minutes. Flip once with a thin spatula and cook until golden brown on the second side, 1 to 2 minutes more. Repeat with the remaining batter, adding a little butter as needed, and keep the finished pancakes warm on a plate under a clean towel.`
        : `Set a large griddle or heavy skillet over medium heat and melt half of the butter, swirling it to coat the surface. Lift each slice of bread out of the egg mixture, letting the excess drip back into the dish, and lay it in the pan. Cook until the underside is deep golden brown, 2 to 3 minutes, then flip with a spatula and cook for 2 minutes more, until the second side is golden and the custard in the center is set. Repeat with the remaining slices, adding the rest of the butter, and keep the finished toast warm on a plate in a low oven.`,
      2,
      c.format.key === 'pancakes' ? 'Cook the pancakes' : 'Cook the toast',
    ),

  simmerOats: (c) =>
    one(
      `Combine the oats, ${niceQty(1.5 * c.scale)} cups of water, and a pinch of salt in a small saucepan over medium-high heat. Bring it to a gentle boil, then lower the heat so it simmers steadily and cook, stirring often and scraping the bottom, until the oats are creamy and have absorbed most of the liquid, 5 to 6 minutes. If it gets too thick before the oats are tender, add a splash more water. Stir in the ${sideLower(c)}, then add the flavoring: ${firstLower(c.kit.add)}`,
      5,
      'Simmer the oats',
    ),

  overnightSoak: (c) =>
    one(
      `Stir the oats, the ${sideLower(c)} (reserve a few pieces for the top), a pinch of salt, and the flavor mixture together in a jar or a bowl with a lid. Pour in ${niceQty(1.25 * c.scale)} cups of water and stir until no dry oats sit at the bottom. Cover and refrigerate for at least 6 hours, or overnight, until the oats are soft and have drunk up most of the liquid. In the morning, stir well and loosen with a splash of water if it is thicker than you like, then add the finishing touch: ${firstLower(c.kit.add)}`,
    ),

  bakeOats: (c) =>
    one(
      `In a large bowl, stir together the oats, the ${sideLower(c)}, the flavor mixture, and a pinch of salt. Pour in ${niceQty(1.75 * c.scale)} cups of water and stir until everything is evenly combined. Scrape the mixture into the greased baking dish, spread it level, and bake until the top is golden, the center is set, and the edges pull away slightly from the dish, 28 to 32 minutes. Let it cool for a few minutes before serving; the oatmeal will firm up as it sits.`,
      30,
      'Bake the oatmeal',
    ),

  layerYogurt: (c) =>
    one(
      `Spoon a third of the yogurt into the bottom of ${c.servings > 2 ? c.servings + ' glasses or jars' : 'two glasses or jars'}, then add a layer of the ${sideLower(c)}. Repeat the layers until the yogurt and fruit are used up, finishing with fruit on top. ${c.kit.add} If you are making these ahead, leave the topping off, cover the jars, and refrigerate for up to 2 days; add the fruit and topping just before eating so nothing turns soft or soggy.`,
    ),

  blend: (c) =>
    one(
      `Put the ${heroShort(c)}, the ${sideLower(c)}, the ${c.format.liquid ? liquidText(c.format.liquid[0], c.format.liquid[1] * c.scale) : 'milk'}, and the flavoring into the blender. Secure the lid and blend on high for 45 to 60 seconds, until completely smooth and creamy, stopping once to scrape down the sides with a spatula if needed. If it is too thick to pour, add water one tablespoon at a time while the blender runs on low. Taste and add a pinch of salt or a little more sweetener if it needs it.`,
      1,
      'Blend the smoothie',
    ),

  mixBowl: (c) => {
    const flavor = c.kit.sweet
      ? `then finish with the flavoring: ${firstLower(c.kit.add)} Let the bowl sit for 2 minutes so the fruit softens and releases a little juice.`
      : 'then spoon the dressing over the top and let it run down the sides in streaks.';
    return one(
      `Spoon the ${heroShort(c)} into a wide bowl and smooth the top with the back of a spoon. Add the ${sideLower(c)} in an even layer, ${flavor} Serve right away, while everything is cool and fresh.`,
    );
  },
});

// ---------------------------------------------------------------------------
// Phase writers: bakes, grains and one-pot formats
// ---------------------------------------------------------------------------

addWriters({
  mixBake: (c) => {
    const b = c.base!;
    return one(
      `Add the cooked ${b.label.toLowerCase()} to the ${panWord(c)} with the ${heroShort(c)}${c.veg ? ` and the ${vegLower(c)}` : ''} and toss until everything is evenly coated in the sauce. Scrape the mixture into the greased baking dish, spread it level with the back of a spoon, and pour over any sauce left in the pan. Wipe the rim of the dish with a damp paper towel so the sauce does not burn in the oven.`,
    );
  },

  addBase: (c) => {
    const b = c.base!;
    const f = c.format;
    if (f.key === 'risotto') {
      return one(`Add the rice to the ${panWord(c)} and stir for 1 minute until the grains are glossy and lightly toasted at the edges. Toasting the rice first keeps the grains separate and gives the finished risotto a deeper, nuttier flavor.`);
    }
    if (f.key === 'skillet_pasta') {
      return one(`Add the ${b.label.toLowerCase()} to the ${panWord(c)} and stir for 1 minute so every piece is coated in the oil and seasonings. Spread it into an even layer and let it toast lightly before the liquid goes in; this keeps the pasta from turning gluey.`);
    }
    if (f.key === 'noodle_soup') {
      return one(`Add the ${b.label.toLowerCase()} to the simmering broth and stir gently so the pieces separate and do not stick together. Keep the broth at a gentle simmer from here on.`);
    }
    return one(`Stir the ${b.label.toLowerCase()} into the ${panWord(c)} and cook for 1 minute so every piece is coated in the oil and seasonings and toasts lightly. Stirring constantly keeps the grains from catching on the bottom.`);
  },

  simmerRice: (c) => {
    const b = c.base!;
    const f = c.format;
    const pw = panWord(c);
    if (f.key === 'noodle_soup' && (b.kind === 'pasta' || b.kind === 'orzo')) {
      const minutes = b.cookMin ?? 10;
      const noodle = Boolean(b.noodle);
      const what = noodle ? 'noodles' : 'pasta';
      const cue = b.cookCue ?? (noodle ? 'they are tender' : 'the pasta is tender');
      return one(`Simmer gently, stirring now and then so the ${what} do not stick, until ${cue}, ${Math.max(2, minutes - 1)} to ${minutes + 1} minutes. If the broth gets too low before the ${what} ${noodle ? 'are' : 'is'} done, add another cup of water.`, minutes, 'Simmer the noodles');
    }
    switch (b.kind) {
      case 'pasta': {
        const minutes = b.cookMin ?? 11;
        const cue = b.cookCue ?? 'the pasta is tender and has absorbed most of the liquid';
        return one(`Simmer uncovered over medium-low heat, stirring often and scraping the bottom so the pasta does not stick, until ${cue}, ${Math.max(2, minutes - 1)} to ${minutes + 1} minutes. If the ${pw} looks dry before the pasta is done, add another splash of water.`, minutes, 'Simmer the pasta');
      }
      case 'orzo':
        return one(`Keep the ${pw} at a gentle simmer and cook uncovered, stirring often, until the orzo is tender and creamy and has absorbed most of the liquid, 9 to 10 minutes. Add a splash of water if it starts to stick.`, 9, 'Simmer the orzo');
      case 'couscous':
        return one(`Stir the couscous into the ${pw}, put the lid on, and take the pot off the heat. Let it stand until the couscous is tender and has absorbed the liquid, 5 minutes, then fluff it with a fork.`, 5, 'Steam the couscous');
      case 'barley':
      case 'grain': {
        const minutes = b.cookMin ?? 25;
        const cue = b.kind === 'barley' && b.cookMin === undefined ? 'the barley is tender and chewy and the liquid is mostly absorbed' : b.cookCue ?? 'the grains are tender and the liquid is mostly absorbed';
        return one(`Bring the ${pw} back to a boil, then cover, lower the heat, and simmer gently until ${cue}, about ${minutes} minutes. Check halfway through and add a splash of water if it looks dry. Let it stand, covered, for 5 minutes before serving.`, minutes, b.kind === 'barley' && b.cookMin === undefined ? 'Simmer the barley' : 'Simmer the grains');
      }
      case 'rice': {
        if (b.cookMin === undefined && !b.cookCue) {
          return one(`Bring the ${pw} back to a boil over medium-high heat, then cover, reduce the heat to low, and cook until the rice is tender and has absorbed the liquid, 18 minutes. Take the pot off the heat and let it stand, covered, for 8 minutes so the grains firm up, then fluff gently with a fork.`, 18, 'Simmer the rice');
        }
        const minutes = b.cookMin ?? 18;
        const cue = b.cookCue ?? 'the rice is tender and has absorbed the liquid';
        return one(`Bring the ${pw} back to a boil over medium-high heat, then cover, reduce the heat to low, and cook until ${cue}, ${minutes} minutes. Take the pot off the heat and let it stand, covered, for 8 minutes so the grains firm up, then fluff gently with a fork.`, minutes, 'Simmer the rice');
      }
      default:
        return one(`Bring the ${pw} back to a boil over medium-high heat, then cover, reduce the heat to low, and cook until the rice is tender and has absorbed the liquid, 18 minutes. Take the pot off the heat and let it stand, covered, for 8 minutes so the grains firm up, then fluff gently with a fork.`, 18, 'Simmer the rice');
    }
  },

  searBalls: () =>
    one(
      `Set a large skillet over medium-high heat and add the olive oil. When it shimmers, add half of the meatballs and cook, turning them gently every minute or two, until browned on all sides, 5 to 6 minutes; move them to a plate and repeat with the rest. They do not need to be cooked through yet, because they will finish in the sauce. If the pan looks dry, add another drizzle of olive oil before the second batch.`,
      10,
      'Brown the meatballs',
    ),

  assembleSlow: (c) => {
    const f = c.format;
    const liquid = f.liquid ? liquidText(f.liquid[0], f.liquid[1] * c.scale) : '';
    const lid = f.key === 'pressure_cooker' ? 'pressure cooker' : 'slow cooker';
    if (f.key === 'pressure_cooker') {
      return one(
        `Add the diced onion, the ${heroShort(c)}, the ${c.veg ? vegLower(c) : 'vegetables'}, and the flavor mixture to the ${lid}. Pour in the ${liquid} and stir everything together, scraping the bottom so nothing sticks. Make sure there is at least 1 cup of liquid in the pot before it is sealed.`,
      );
    }
    return one(
      `Put the ${heroShort(c)} in the bottom of the ${lid} and scatter the diced onion and the ${c.veg ? vegLower(c) : 'vegetables'} over it. Pour in the flavor mixture and the ${liquid}, then stir once so everything is coated and spread it into an even layer. Do not fill the ${lid} more than two-thirds full, or it will take far too long to come up to temperature.`,
    );
  },

  microBowl: (c) => {
    const minutes = c.format.bakeMin ?? 7;
    const cue = (c.hero.simmerCue || 'everything is tender and hot all the way through').replace(/^until /, '').replace(/,\s*\d+ to \d+ minutes$/, '');
    return one(
      `Combine the ${heroShort(c)}, the ${c.veg ? vegLower(c) : 'vegetables'}, the flavor mixture, and 2 tablespoons of water in a large microwave-safe bowl; the water turns to steam and cooks the food evenly. Cover the bowl loosely with a microwave-safe plate and microwave on high for ${minutes} minutes, stopping halfway to stir and turn the pieces. It is done when ${cue}. Let it stand, covered, for 2 minutes so the trapped steam finishes the cooking.`,
      minutes,
      'Microwave',
    );
  },

  skilletVeg: (c) => {
    if (!c.veg || isRawSide(c)) return null;
    return one(
      `While the potatoes bake, set a skillet over medium heat with a little olive oil. ${c.veg.cook} Season with salt and pepper, then take the pan off the heat and keep it warm.`,
      Math.max(1, c.veg.cookMin),
      `Cook the ${lowerLabel(c.veg.id)}`,
    );
  },

  assemblePizza: (c) => {
    const base = c.base ? c.base.label.toLowerCase() : 'tortillas';
    const minutes = c.format.bakeMin ?? 11;
    return one(
      `Lay the ${base} on the lined sheet pan. Spread the flavor mixture over each one in a thin, even layer, leaving a narrow border so it does not run off. Scatter the ${heroShort(c)} and the ${c.veg ? vegLower(c) : 'vegetables'} over the top, dividing them evenly, and finish with a small drizzle of olive oil and a pinch of salt. Slide the pan into the oven and bake until the edges are crisp and the topping is piping hot, ${minutes} to ${minutes + 4} minutes.`,
      minutes + 2,
      'Bake the pizzas',
    );
  },
});

addWriters({
  microOats: (c) =>
    one(
      `Combine the oats, the ${sideLower(c)}, and ${niceQty(1.5 * c.scale)} cups of water in a large microwave-safe bowl, add a pinch of salt, and stir. Microwave on high for 2 minutes, stir, and microwave for 1 to 2 minutes more, until the oats are creamy and have absorbed most of the liquid. Watch it closely in the last minute, because oats like to bubble over. Let it stand for 1 minute, then add the flavoring: ${firstLower(c.kit.add)}`,
      3,
      'Microwave the oats',
    ),

  fryEggs: (c) =>
    one(
      `Use the back of a spoon to make ${c.servings * 2} small wells in the hash, spacing them evenly, and crack one egg into each one. Season the eggs with a pinch of salt and pepper, cover the pan with a lid, and cook over medium-low heat until the whites are set but the yolks are still soft, 5 to 6 minutes. Take the pan off the heat as soon as the whites are firm, because the eggs will keep cooking in the hot pan.`,
      5,
      'Cook the eggs',
    ),

  assembleBurrito: (c) =>
    one(
      `Spoon the filling down the lower third of each warm tortilla in a neat line, leaving a 2-inch border on the sides. Fold the two ends in, then roll the tortilla away from you, tucking the filling in tightly as you go. If you like, press each burrito seam-side down in the hot pan for 1 minute to seal it and give it a toasted crust. Wrap each burrito in foil if you are taking it to go; it will stay warm for an hour.`,
    ),

  mixBites: (c) =>
    one(
      `Mash the ${sideLower(c)} in a large bowl with the back of a fork until smooth. Add the oats, the flavor mixture, and a pinch of salt, and stir until it comes together into a sticky dough. If it is too dry, add water a teaspoon at a time; if it is too wet, add a spoonful of oats. Roll the mixture into bite-size balls with slightly damp hands, set them on a plate, and refrigerate for 20 minutes until firm.`,
    ),

  simmerPorridge: (c) =>
    one(
      `Combine the rice, ${niceQty(5 * c.scale)} cups of water, the ${sideLower(c)}, and a pinch of salt in a medium saucepan over medium-high heat. Bring it to a boil, then lower the heat so it simmers gently and cook, stirring often and scraping the bottom, until the rice is very soft and the porridge is thick and creamy, about 25 minutes. Add a splash more water if it gets too thick before the rice is done. Stir in the flavoring: ${firstLower(c.kit.add)}`,
      25,
      'Simmer the porridge',
    ),

  combineSalad: (c) => {
    const b = c.base!;
    return one(
      `Put the ${vegLower(c)} and the ${heroShort(c)} in a large bowl. Add the cooled ${b.label.toLowerCase()}, pour the dressing over the top, and toss gently with two spoons until every grain and vegetable is coated. Season with a pinch of salt and a few grinds of black pepper, and let the salad sit for 5 minutes so the flavors come together. If it looks dry, add a drizzle of olive oil or a squeeze of lemon and toss again.`,
    );
  },
});

addWriters({
  bakedEggs: (c) =>
    one(
      `Make ${c.servings * 2} small wells in the sauce with the back of a spoon and crack one egg into each one. Season the eggs with salt and pepper, slide the skillet into the oven, and bake until the whites are just set but the yolks are still runny, 12 to 15 minutes. Take the skillet out of the oven and let it stand for 2 minutes before serving; the eggs will finish setting in the hot sauce.`,
      13,
      'Bake the eggs',
    ),
});

// ---------------------------------------------------------------------------
// Shared pools used by the format table
// ---------------------------------------------------------------------------

/** All 25 hot savory flavor kits. */
const SAVORY = [
  'taco_lime', 'salsa_cheddar', 'chili_tomato', 'garlic_tomato', 'ricotta_herb', 'marinara_mozzarella', 'smoky_cheddar', 'honey_butter_herb',
  'creamy_scallion', 'lemon_oregano', 'yogurt_garlic', 'med_tomato', 'roasted_paprika', 'ginger_soy', 'scallion_ginger', 'honey_soy',
  'coconut_curry', 'spiced_tomato', 'curry_paprika', 'red_coconut', 'peanut_coconut', 'lime_chili', 'creamy_cheddar', 'tomato_cream', 'savory_gravy',
  'cajun_spice', 'lemon_butter', 'chili_garlic', 'bbq_spice', 'spinach_ricotta',
];

/** Kits whose add step works at the very end of cooking (drizzles, folds, melted toppings). */
const FINISH_KITS = ['avocado_lime', 'salsa_avocado', 'cheddar_scallion', 'greek_yogurt_swirl', 'garlic_herb_oil', 'paprika_breakfast', 'hummus_lemon'];
/** All hot savory kits plus the finish kits, for formats where the flavor goes in last. */
const SAVORY_END = [...SAVORY, ...FINISH_KITS];

/** Dressings and cold sauces that work without a hot pan. */
const COLD_KITS = ['lemon_oregano', 'yogurt_garlic', 'ginger_soy', 'lime_chili', 'avocado_lime', 'hummus_lemon', 'mayo_herb', 'creamy_scallion', 'scallion_ginger'];

/** Sweet kits for pancakes, oats, toast and yogurt bowls. */
const SWEET = ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'honey_butter', 'butter_cinnamon', 'greek_yogurt_swirl', 'ricotta_honey'];

/** Savory kits that suit eggs, hashes and breakfast sandwiches. */
const MORNING_SAVORY = [
  'garlic_herb_oil', 'paprika_breakfast', 'cheddar_scallion', 'salsa_avocado', 'taco_lime', 'salsa_cheddar', 'avocado_lime', 'chili_tomato',
  'lemon_oregano', 'roasted_paprika', 'creamy_cheddar', 'med_tomato', 'garlic_tomato', 'smoky_cheddar', 'lime_chili', 'honey_butter_herb',
  'tomato_cream', 'yogurt_garlic', 'scallion_ginger', 'ginger_soy', 'creamy_scallion', 'ricotta_herb',
  'lemon_butter', 'cajun_spice', 'bbq_spice', 'chili_garlic', 'greek_yogurt_swirl',
];

/** Main ingredients for hot stove and oven dishes. */
const HOT_HEROES = [
  'chicken_thighs', 'chicken_breast', 'ground_turkey', 'ground_beef', 'beef_stew', 'flank_steak', 'salmon', 'white_fish', 'shrimp', 'tofu',
  'black_beans', 'chickpeas', 'white_beans', 'lentils', 'potatoes', 'sweet_potatoes', 'mushrooms', 'sausage',
];
const QUICK_HEROES = HOT_HEROES.filter((id) => id !== 'beef_stew');

/** Vegetables that cook fast in a pan, pot or oven (14). */
const TACO_KITS = ['taco_lime', 'salsa_cheddar', 'chili_tomato', 'avocado_lime', 'salsa_avocado', 'lime_chili', 'garlic_tomato', 'smoky_cheddar', 'roasted_paprika', 'med_tomato', 'spiced_tomato'];
const VEG_COOK = ['bell_pepper', 'spinach', 'tomatoes', 'zucchini', 'broccoli', 'green_beans', 'asparagus', 'carrots', 'celery', 'mushrooms', 'corn', 'frozen_peas_carrots', 'frozen_stir_fry_veg', 'frozen_butternut_squash'];
/** Vegetables that are good raw in salads and sandwiches (10). */
const VEG_RAW = ['lettuce', 'spinach', 'coleslaw_mix', 'cucumber', 'tomatoes', 'bell_pepper', 'corn', 'avocado', 'carrots', 'celery'];
/** Cooked and raw vegetables together (16). */
const VEG_ANY = [...VEG_COOK, 'cucumber', 'avocado'];
const FRUIT = ['bananas', 'apples', 'frozen_berries'];

/** Ready-to-eat heroes for cold lunches. */
const COLD_HEROES = ['tuna', 'turkey_deli', 'chickpeas', 'black_beans', 'white_beans', 'cheddar_cheese', 'cottage_cheese'];

// ---------------------------------------------------------------------------
// The format table
// ---------------------------------------------------------------------------

export const FORMATS: FormatDef[] = [
  {
    key: 'skillet', picture: 'skillet', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 26, extraMin: 0, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'finish', 'serve', 'store'],
    heroes: [...QUICK_HEROES, 'squid', 'fish_steak'], kits: SAVORY_END, sideRole: 'veg', sides: VEG_COOK, vessel: 'skillet',
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Skillet`,
    desc: 'A one-pan dinner of {hero} and {veg} with bold {adj} flavor, on the table in about half an hour with only one skillet to wash.',
    serve: 'Divide the {hero} and vegetables among {n} plates or shallow bowls and spoon the sauce from the pan over each portion. Serve right away, while everything is hot and the sauce is glossy.',
  },
  {
    key: 'sheet_pan', picture: 'sheet_pan', mealTypes: ['dinner', 'lunch'], appliances: ['oven'], skill: 1, activeMin: 12, extraMin: 25, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'lineSheetPan', 'tossHero', 'spreadPan', 'bake', 'finish', 'serve', 'store'],
    heroes: [...QUICK_HEROES, 'fish_steak'], kits: SAVORY, sideRole: 'veg', sides: VEG_COOK, temp: 425, bakeMin: 25,
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Sheet Pan`,
    desc: 'Everything roasts together on one sheet pan: {hero} and {veg} turn golden at the edges while a {adj} seasoning sinks into every bite. Minimal effort, maximum flavor, one pan to wash.',
    serve: 'Divide the {hero} and vegetables among {n} plates, scraping up every crisp bit from the pan, and spoon over the pan juices. Serve right away while the edges are still crisp.',
  },
  {
    key: 'stew', picture: 'stew', mealTypes: ['dinner'], appliances: ['stove'], skill: 2, activeMin: 30, extraMin: 25, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'liquid', 'simmer', 'finish', 'serve', 'store'],
    heroes: [...HOT_HEROES, 'steamed_shellfish'], kits: SAVORY, sideRole: 'veg', sides: VEG_COOK, vessel: 'pot', liquid: ['vegetable_broth', 16], baseServings: 4,
    heroExtraMin: (h) => (heroAnchorOf(h) === 'beef_stew' ? 50 : 0),
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Stew`,
    desc: 'A hearty, slow-simmered stew of {hero} and {veg} in a rich {adj} broth. It is the kind of dinner that makes the whole kitchen smell like comfort food.',
    serve: 'Ladle the stew into deep bowls, making sure every bowl gets plenty of {hero} and vegetables. Serve with crusty bread for dipping, if you have some.',
  },
  {
    key: 'soup', picture: 'soup', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 1, activeMin: 25, extraMin: 18, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'liquid', 'simmer', 'finish', 'serve', 'store'],
    heroes: [...HOT_HEROES, 'steamed_shellfish'], kits: SAVORY, sideRole: 'veg', sides: VEG_COOK, vessel: 'pot', liquid: ['vegetable_broth', 16], baseServings: 4,
    heroExtraMin: (h) => (heroAnchorOf(h) === 'beef_stew' ? 45 : 0),
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Soup`,
    desc: 'A steaming pot of {hero}, {veg}, and tender vegetables in a savory {adj} broth. It tastes like it simmered all day, but it comes together in under an hour.',
    serve: 'Ladle the soup into warm bowls, fishing out a good mix of {hero} and vegetables for each one. Serve with a hunk of bread or a few crackers for dipping.',
  },
  {
    key: 'curry', picture: 'curry', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 25, extraMin: 15, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'liquid', 'simmer', 'finish', 'serve', 'store'],
    heroes: [...HOT_HEROES, 'steamed_shellfish'], kits: ['coconut_curry', 'spiced_tomato', 'curry_paprika', 'red_coconut', 'peanut_coconut', 'lime_chili', 'yogurt_garlic', 'tomato_cream', 'med_tomato', 'garlic_tomato', 'roasted_paprika', 'honey_butter_herb'],
    sideRole: 'veg', sides: VEG_COOK, vessel: 'pot', liquid: ['vegetable_broth', 8], baseServings: 4,
    heroExtraMin: (h) => (heroAnchorOf(h) === 'beef_stew' ? 45 : 0),
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Curry`,
    desc: 'A fragrant, simmered curry with tender {hero}, {veg}, and a {adj} sauce that begs to be spooned over rice or mopped up with warm flatbread.',
    serve: 'Spoon the curry into deep bowls, dividing the {hero} and vegetables evenly, and add plenty of sauce. Steamed rice or warm flatbread on the side makes it a full meal.',
  },
  {
    key: 'pasta_toss', picture: 'pasta_toss', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 28, extraMin: 0, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'cookBase', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'combine', 'finish', 'serve', 'store'],
    heroes: [...QUICK_HEROES, 'squid', 'fish_steak'], kits: SAVORY_END, sideRole: 'base', bases: ['pasta', 'spaghetti', 'ziti', 'orzo'], vegs: VEG_COOK, vessel: 'skillet', baseStyle: 'toss',
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} ${n.base}`,
    desc: 'A fast weeknight pasta: {base} tossed with browned {hero}, {veg}, and a glossy {adj} sauce that clings to every piece, finished with a splash of starchy pasta water.',
    serve: 'Twirl the pasta into warm bowls or plates, making sure each portion gets its share of {hero} and vegetables, and finish with a drizzle of olive oil and a crack of black pepper.',
  },
  {
    key: 'pasta_bake', picture: 'pasta_bake', mealTypes: ['dinner'], appliances: ['stove', 'oven'], skill: 2, activeMin: 20, extraMin: 25, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'cookBase', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'mixBake', 'bake', 'rest', 'finish', 'serve', 'store'],
    heroes: QUICK_HEROES, kits: SAVORY, sideRole: 'base', bases: ['pasta', 'spaghetti', 'ziti', 'orzo'], vegs: VEG_COOK, vessel: 'baking dish', temp: 400, bakeMin: 25,
    name: (n) => `${n.adj} Baked ${n.base} with ${n.hero} & ${n.veg}`,
    desc: 'A bubbling baked pasta with {hero}, {veg}, and a {adj} sauce, finished with a golden crust at the edges. It is comfort food with a little extra flavor in every layer.',
    serve: 'Spoon the baked pasta onto warm plates, digging down to the bubbling sauce at the bottom of the dish. A green salad on the side rounds it out nicely.',
  },
  {
    key: 'casserole', picture: 'casserole', mealTypes: ['dinner', 'lunch'], appliances: ['stove', 'oven'], skill: 2, activeMin: 16, extraMin: 28, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'cookBase', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'mixBake', 'bake', 'rest', 'finish', 'serve', 'store'],
    heroes: QUICK_HEROES, kits: SAVORY, sideRole: 'base', bases: ['rice', 'couscous', 'orzo', 'barley'], vegs: VEG_COOK, vessel: 'baking dish', temp: 375, bakeMin: 28,
    name: (n) => `${n.adj} ${n.base} Casserole with ${n.hero} & ${n.veg}`,
    desc: 'A cozy, bubbling casserole of {base}, {hero}, and {veg} baked in a {adj} sauce until the edges turn crisp and golden. It is the definition of a dish that disappears fast at the table.',
    serve: 'Scoop the casserole onto plates with a big spoon, getting some of the crisp edge and some of the saucy middle in every portion. Let everyone add hot sauce or black pepper at the table.',
  },
  {
    key: 'stir_fry', picture: 'stir_fry', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 28, extraMin: 0, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'cookBase', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'combine', 'finish', 'serve', 'store'],
    heroes: [...QUICK_HEROES, 'squid'], kits: SAVORY_END, sideRole: 'base', bases: ['rice'], vegs: VEG_COOK, vessel: 'wok', baseStyle: 'plate',
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Stir-Fry over ${n.base}`,
    desc: 'A fast, high-heat stir-fry of {hero} and {veg} in a {adj} glaze, served over fluffy {base}. Everything cooks in minutes, so start the rice before the wok gets hot.',
    serve: 'Spoon the {base} into {n} bowls and pile the stir-fry on top, making sure every bowl gets its share of sauce. Eat right away, while the vegetables are still bright and crisp-tender.',
  },
  {
    key: 'fried_rice', picture: 'fried_rice', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 30, extraMin: 0, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'cookBase', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'combine', 'finish', 'serve', 'store'],
    heroes: [...QUICK_HEROES, 'squid'], kits: ['ginger_soy', 'scallion_ginger', 'honey_soy', 'lime_chili', 'peanut_coconut', 'chili_garlic', ...FINISH_KITS], sideRole: 'base', bases: ['rice'], vegs: VEG_COOK, vessel: 'wok', baseStyle: 'toss',
    name: (n) => `${n.adj} ${n.hero} Fried Rice with ${n.veg}`,
    desc: 'Cold cooked rice is the secret to this {adj} fried rice, tossed in a hot wok with {hero}, {veg}, and a savory glaze. Every grain gets a little color and a lot of flavor.',
    serve: 'Pile the fried rice into bowls and serve right away, while the rice is hot and the edges of the {hero} are still crisp. A drizzle of chili oil or hot sauce is a welcome extra.',
  },
  {
    key: 'tacos', picture: 'tacos', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 1, activeMin: 28, extraMin: 0, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'warmTortillas', 'assembleTacos', 'finish', 'serve', 'store'],
    heroes: [...QUICK_HEROES, 'fish_steak'], kits: [...TACO_KITS, ...FINISH_KITS],
    sideRole: 'base', bases: ['corn_tortillas', 'flour_tortillas'], vegs: ['bell_pepper', 'zucchini', 'spinach', 'corn', 'mushrooms', 'tomatoes', 'frozen_butternut_squash'], vessel: 'skillet',
    name: (n) => `${n.adj} ${n.hero} Tacos with ${n.veg}`,
    desc: 'Soft, warm tortillas piled with {adj} {hero} and {veg} cooked down in a smoky, savory sauce. Set everything out in the middle of the table and let everyone build their own.',
    serve: 'Set out the warm tortillas and the pan of filling, and let everyone fill their own tacos at the table. Put out lime wedges and hot sauce for anyone who wants extra kick.',
  },
  {
    key: 'burrito_bowl', picture: 'burrito_bowl', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 1, activeMin: 28, extraMin: 0, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'cookBase', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'combine', 'finish', 'serve', 'store'],
    heroes: QUICK_HEROES, kits: [...TACO_KITS, ...FINISH_KITS],
    sideRole: 'base', bases: ['rice'], vegs: ['bell_pepper', 'corn', 'tomatoes', 'spinach', 'zucchini', 'frozen_butternut_squash'], vessel: 'skillet', baseStyle: 'plate',
    name: (n) => `${n.adj} ${n.hero} Burrito Bowl with ${n.veg}`,
    desc: 'Everything you love about a burrito, served in a bowl: fluffy rice, {adj} {hero}, and {veg} cooked down in a smoky sauce. Skip the tortilla and pile it high.',
    serve: 'Fluff the rice with a fork and divide it among deep bowls, then spoon the {hero} and vegetables over the top. Serve with lime wedges, hot sauce, and napkins.',
  },
  {
    key: 'pilaf', picture: 'pilaf', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 16, extraMin: 22, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'addBase', 'liquid', 'simmerRice', 'finish', 'serve', 'store'],
    heroes: HOT_HEROES.filter((id) => id !== 'ground_beef' && id !== 'beef_stew' && id !== 'flank_steak'), kits: SAVORY,
    sideRole: 'base', bases: ['rice', 'orzo', 'couscous', 'barley'], vegs: VEG_COOK, vessel: 'pot', liquid: ['vegetable_broth', 16], baseServings: 4,
    name: (n) => `${n.adj} ${n.base} Pilaf with ${n.hero} & ${n.veg}`,
    desc: 'Fragrant {base} pilaf, toasted in the pot and simmered in seasoned broth with tender {hero} and {veg}. Every grain soaks up the {adj} flavor.',
    serve: 'Fluff the pilaf with a fork and spoon it onto plates or into wide bowls. Serve right away, while the grains are fluffy and the vegetables are bright.',
  },
  {
    key: 'risotto', picture: 'risotto', mealTypes: ['dinner'], appliances: ['stove'], skill: 3, activeMin: 32, extraMin: 0, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'addBase', 'liquid', 'kitAdd', 'finish', 'serve', 'store'],
    heroes: ['chicken_breast', 'chicken_thighs', 'shrimp', 'white_fish', 'tofu', 'chickpeas', 'white_beans', 'lentils', 'mushrooms', 'salmon', 'sausage'], kits: SAVORY_END,
    sideRole: 'base', bases: ['rice'], vegs: VEG_COOK, vessel: 'saucepan', liquid: ['vegetable_broth', 24],
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Risotto`,
    desc: 'A creamy, slow-stirred risotto with tender {hero}, {veg}, and a {adj} flavor that melts into every grain. Stirring is the secret: the rice releases its starch and turns silky.',
    serve: 'Spoon the risotto into warm, shallow bowls and tap the bottom of each bowl so it spreads out and settles. Serve right away, while it is loose and creamy.',
  },
  {
    key: 'noodle_soup', picture: 'noodle_soup', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 25, extraMin: 18, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'liquid', 'simmer', 'addBase', 'simmerRice', 'finish', 'serve', 'store'],
    heroes: HOT_HEROES.filter((id) => id !== 'ground_beef' && id !== 'beef_stew' && id !== 'flank_steak' && id !== 'black_beans'), kits: SAVORY,
    sideRole: 'base', bases: ['spaghetti', 'pasta', 'orzo', 'couscous', 'noodles'], vegs: VEG_COOK, vessel: 'pot', liquid: ['vegetable_broth', 16], baseServings: 4,
    heroExtraMin: (h) => (heroAnchorOf(h) === 'beef_stew' ? 40 : 0),
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Noodle Soup`,
    desc: 'A comforting bowl of broth, tender {hero}, {veg}, and noodles that soak up a {adj} broth. Slurp-worthy, warming, and made in one pot.',
    serve: 'Ladle the soup into deep bowls, making sure each one gets plenty of noodles, {hero}, and broth. Top with a crack of black pepper and serve with a spoon and extra napkins.',
  },
  {
    key: 'air_fryer', picture: 'air_fryer', mealTypes: ['dinner', 'lunch'], appliances: ['air_fryer'], skill: 1, activeMin: 12, extraMin: 18, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'preheatAirFryer', 'tossHero', 'airFry', 'finish', 'serve', 'store'],
    heroes: [...QUICK_HEROES, 'fish_steak'], kits: SAVORY, sideRole: 'veg', sides: VEG_COOK, temp: 400, bakeMin: 18,
    name: (n) => `${n.adj} Air-Fryer ${n.hero} & ${n.veg}`,
    desc: 'Crisp, golden {hero} and tender {veg} straight from the air fryer basket, coated in a {adj} seasoning. It is faster than the oven and uses barely any oil.',
    serve: 'Divide the {hero} and vegetables among {n} plates and serve right away, while the edges are still crisp. Add a squeeze of lemon or a spoonful of yogurt on the side if you like.',
  },
  {
    key: 'baked_potato', picture: 'baked_potato', mealTypes: ['dinner', 'lunch'], appliances: ['oven', 'stove'], skill: 1, activeMin: 15, extraMin: 50, leftoverFriendly: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'bakePotato', 'skilletVeg', 'fillPotato', 'finish', 'serve', 'store'],
    heroes: ['potatoes', 'sweet_potatoes'], kits: ['cheddar_scallion', 'garlic_herb_oil', 'paprika_breakfast', 'salsa_avocado', 'greek_yogurt_swirl', 'honey_butter', 'butter_cinnamon', 'ricotta_honey', 'hummus_lemon', 'cinnamon_spiced', 'honey_drizzle', 'pb_swirl', 'honey_butter_herb', 'ricotta_herb', 'creamy_scallion', 'yogurt_garlic'],
    sideRole: 'veg', sides: [...VEG_COOK, 'avocado'], temp: 425, bakeMin: 50, fixed: [['olive_oil', 1]],
    prepExtra: 'Scrub the potatoes well under cool water and pat them dry; leave the skins on, because crisp skins are half the point of a baked potato.',
    name: (n) => `${n.adj} Baked ${n.hero} with ${n.veg}`,
    desc: 'A crisp-skinned baked potato split open and piled high with {veg} and {adj} toppings. It is a full dinner in a potato, and cleanup is just a baking sheet.',
    serve: 'Set a baked potato on each plate and spoon any extra vegetables and topping over the top. Serve right away, while the potato is fluffy and steaming inside.',
  },
  {
    key: 'stuffed_pepper', picture: 'stuffed_pepper', mealTypes: ['dinner'], appliances: ['stove', 'oven'], skill: 2, activeMin: 28, extraMin: 32, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'cookBase', 'aromatics', 'brown', 'addVeg', 'mixFilling', 'stuffPepper', 'rest', 'finish', 'serve', 'store'],
    heroes: ['ground_beef', 'ground_turkey', 'black_beans', 'chickpeas', 'white_beans', 'lentils', 'tofu'], kits: SAVORY,
    sideRole: 'base', bases: ['rice', 'orzo', 'couscous', 'barley'], vegs: ['spinach', 'tomatoes', 'zucchini', 'mushrooms', 'corn', 'frozen_peas_carrots'],
    fixed: [['bell_pepper', 2]], temp: 375, bakeMin: 35, vessel: 'baking dish', baseServings: 4,
    prepExtra: 'Cut the bell peppers in half through the stem, scoop out the seeds and white ribs, and trim a thin slice off the bottom of each half so it stands upright in the baking dish.',
    name: (n) => `${n.adj} ${n.hero} & ${n.base} Stuffed Peppers`,
    desc: 'Tender bell peppers stuffed with a savory mix of {hero}, {base}, and {veg}, then baked under a {adj} sauce until bubbling. They look impressive and taste even better.',
    serve: 'Set one or two stuffed peppers on each plate and spoon the pan juices over the top. Serve with a simple green salad or a piece of crusty bread.',
  },
  {
    key: 'skewers', picture: 'skewers', mealTypes: ['dinner'], appliances: ['oven'], skill: 1, activeMin: 18, extraMin: 15, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'lineSheetPan', 'cookBase', 'tossHero', 'skewer', 'bake', 'combine', 'finish', 'serve', 'store'],
    heroes: ['chicken_thighs', 'chicken_breast', 'flank_steak', 'salmon', 'shrimp', 'tofu', 'mushrooms'], kits: SAVORY,
    sideRole: 'base', bases: ['rice', 'couscous', 'orzo', 'barley'], vegs: ['bell_pepper', 'zucchini', 'tomatoes', 'broccoli'], temp: 425, bakeMin: 15,
    prepExtra: 'If you are using wooden skewers, put them in a dish of cold water now so they soak while you prep.',
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Skewers over ${n.base}`,
    desc: 'Charred, juicy skewers of {adj} {hero} and {veg}, roasted in a hot oven and served over fluffy {base}. They are fun to eat and even better with the pan juices spooned over the top.',
    serve: 'Slide the skewers onto a platter and let everyone take a few, or slide the pieces right onto the {base} on each plate. Spoon the roasting juices over the top and serve hot.',
  },
  {
    key: 'foil_pack', picture: 'foil_pack', mealTypes: ['dinner', 'lunch'], appliances: ['oven'], skill: 1, activeMin: 15, extraMin: 20, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'preheatOven', 'lineSheetPan', 'foilPack', 'bake', 'finish', 'serve', 'store'],
    heroes: ['salmon', 'white_fish', 'shrimp', 'chicken_breast', 'chicken_thighs', 'tofu', 'fish_steak'], kits: SAVORY,
    sideRole: 'veg', sides: VEG_COOK, temp: 400, bakeMin: 20, fixed: [['olive_oil', 2]],
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Foil Packs`,
    desc: 'Juicy {hero} and {veg} steamed together in a sealed foil pack with {adj} seasoning and a splash of olive oil. There is almost no cleanup, and the flavor stays locked inside.',
    serve: 'Open each pack carefully at the table, watching for the hot steam inside, and slide the {hero} and vegetables onto plates. Spoon the juices from the foil over the top.',
  },
  {
    key: 'meatballs', picture: 'meatballs', mealTypes: ['dinner'], appliances: ['stove'], skill: 2, activeMin: 30, extraMin: 15, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'cookBase', 'shapeBalls', 'searBalls', 'addVeg', 'kitAdd', 'simmer', 'combine', 'finish', 'serve', 'store'],
    heroes: ['ground_beef', 'ground_turkey', 'black_beans', 'chickpeas', 'lentils', 'tofu', 'salmon', 'white_fish'], kits: SAVORY,
    sideRole: 'base', bases: ['spaghetti', 'pasta', 'ziti', 'orzo', 'couscous', 'barley', 'rice'], vegs: ['spinach', 'zucchini', 'mushrooms', 'bell_pepper', 'celery', 'carrots'],
    fixed: [['eggs', 1], ['oats', 1], ['olive_oil', 1]], vessel: 'skillet',
    name: (n) => `${n.adj} ${n.hero} Meatballs with ${n.veg} over ${n.base}`,
    desc: 'Tender, juicy meatballs simmered in a rich {adj} sauce with {veg}, then ladled over a pile of warm {base}. Every bite is a little bit of comfort.',
    serve: 'Divide the {base} among warm bowls or plates, add a few meatballs to each, and spoon the sauce and vegetables over the top. Finish with a crack of black pepper and serve hot.',
  },
  {
    key: 'chili', picture: 'chili', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 1, activeMin: 25, extraMin: 25, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'liquid', 'simmer', 'finish', 'serve', 'store'],
    heroes: ['ground_beef', 'ground_turkey', 'black_beans', 'chickpeas', 'white_beans', 'lentils', 'tofu', 'sweet_potatoes'],
    kits: ['chili_tomato', 'taco_lime', 'spiced_tomato', 'smoky_cheddar', 'salsa_cheddar', 'roasted_paprika', 'lime_chili', 'med_tomato', 'tomato_cream'],
    sideRole: 'veg', sides: ['bell_pepper', 'corn', 'zucchini', 'carrots', 'celery', 'frozen_butternut_squash'], vessel: 'pot', liquid: ['vegetable_broth', 16], baseServings: 4,
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Chili`,
    desc: 'A big, bubbling pot of chili with {hero}, {veg}, and tomatoes, seasoned with a warming {adj} spice blend. It only gets better as it simmers, and the leftovers are even better the next day.',
    serve: 'Ladle the chili into deep bowls and top with grated cheese, sliced scallions, or a spoonful of yogurt if you have them. Serve with tortilla chips or cornbread on the side.',
  },
  {
    key: 'slow_cooker', picture: 'slow_cooker', mealTypes: ['dinner', 'lunch'], appliances: ['slow_cooker'], skill: 1, activeMin: 15, extraMin: 360, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'assembleSlow', 'slowCook', 'finish', 'serve', 'store'],
    heroes: HOT_HEROES, kits: SAVORY, sideRole: 'veg', sides: VEG_COOK, liquid: ['vegetable_broth', 8], fixed: [['onions', 0.5]], baseServings: 4,
    name: (n) => `${n.adj} Slow-Cooker ${n.hero} & ${n.veg}`,
    desc: 'Set it and forget it: {hero} and {veg} cook low and slow in a {adj} sauce until they are fork-tender and packed with flavor. Dinner is ready when you walk in the door.',
    serve: 'Spoon the stew into deep bowls, making sure each portion gets plenty of {hero} and vegetables. Serve over rice, noodles, or mashed potatoes if you like.',
  },
  {
    key: 'pressure_cooker', picture: 'pressure_cooker', mealTypes: ['dinner', 'lunch'], appliances: ['pressure_cooker'], skill: 2, activeMin: 15, extraMin: 25, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'assembleSlow', 'pressureCook', 'finish', 'serve', 'store'],
    heroes: HOT_HEROES, kits: SAVORY, sideRole: 'veg', sides: VEG_COOK, liquid: ['vegetable_broth', 8], fixed: [['onions', 0.5]], baseServings: 4,
    name: (n) => `${n.adj} Pressure-Cooker ${n.hero} & ${n.veg}`,
    desc: 'A rich, simmered {adj} dish of {hero} and {veg} that tastes like it cooked all day, made in a fraction of the time in the pressure cooker.',
    serve: 'Release any last steam, open the lid, and spoon the stew into deep bowls. Serve over rice or noodles, or with a hunk of bread for mopping up the sauce.',
  },
  {
    key: 'rice_cooker', picture: 'rice_cooker', mealTypes: ['dinner', 'lunch'], appliances: ['rice_cooker'], skill: 1, activeMin: 10, extraMin: 22, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'riceCooker', 'finish', 'serve', 'store'],
    heroes: ['chicken_thighs', 'chicken_breast', 'shrimp', 'tofu', 'black_beans', 'chickpeas', 'white_beans', 'lentils', 'salmon', 'white_fish', 'mushrooms'],
    kits: ['ginger_soy', 'scallion_ginger', 'honey_soy', 'lime_chili', 'taco_lime', 'chili_tomato', 'coconut_curry', 'lemon_oregano', 'savory_gravy', 'med_tomato'],
    sideRole: 'base', bases: ['rice'], vegs: VEG_COOK,
    name: (n) => `${n.adj} Rice-Cooker ${n.hero} & ${n.veg}`,
    desc: 'A true one-pot rice cooker dinner: {hero}, {veg}, and rice cook together in a {adj} sauce with almost no effort and only one pot to clean.',
    serve: 'Open the lid, fluff everything together with a rice paddle or fork, and spoon into bowls. Serve right away with a little extra sauce from the pot spooned over the top.',
  },
  {
    key: 'microwave', picture: 'microwave', mealTypes: ['dinner', 'lunch'], appliances: ['microwave'], skill: 1, activeMin: 10, extraMin: 8, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'microBowl', 'finish', 'serve', 'store'],
    heroes: ['chicken_breast', 'chicken_thighs', 'salmon', 'white_fish', 'shrimp', 'tofu', 'potatoes', 'sweet_potatoes', 'chickpeas', 'black_beans', 'white_beans', 'mushrooms'],
    kits: SAVORY, sideRole: 'veg', sides: VEG_COOK, bakeMin: 7,
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Microwave Bowl`,
    desc: 'A fast, fuss-free microwave bowl of {hero} and {veg} in a savory {adj} sauce. It is ready in minutes, tastes fresh, and leaves you with one bowl to wash.',
    serve: 'Stir everything once more, divide between bowls, and spoon the sauce over each portion. Serve right away, because microwave dishes cool quickly.',
  },
  {
    key: 'quesadilla', picture: 'quesadilla', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 1, activeMin: 22, extraMin: 0, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'brown', 'addVeg', 'kitAdd', 'quesadillaFill', 'panToast', 'finish', 'serve', 'store'],
    heroes: ['black_beans', 'white_beans', 'chickpeas', 'chicken_breast', 'tofu', 'potatoes', 'sweet_potatoes', 'mushrooms'], kits: ['salsa_cheddar', 'taco_lime', 'chili_tomato', 'avocado_lime', 'smoky_cheddar', 'lime_chili', 'salsa_avocado', 'roasted_paprika', 'garlic_tomato', 'med_tomato', 'cajun_spice', 'bbq_spice', 'spinach_ricotta', 'cheddar_scallion', 'garlic_herb_oil', ...FINISH_KITS],
    sideRole: 'base', bases: ['flour_tortillas', 'corn_tortillas'], vegs: ['bell_pepper', 'spinach', 'tomatoes', 'corn', 'avocado', 'mushrooms'], vessel: 'skillet',
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Quesadilla`,
    desc: 'Crisp, golden tortillas filled with {adj} {hero}, melty cheese, and {veg}. Each wedge pulls apart with a stretch of melted filling, and they are perfect for sharing.',
    serve: 'Cut each quesadilla into wedges and pile them on plates. Serve with salsa, a spoonful of yogurt, or extra lime wedges for dipping and squeezing.',
  },
  {
    key: 'grain_bowl', picture: 'grain_bowl', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 26, extraMin: 0, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'cookBase', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'combine', 'finish', 'serve', 'store'],
    heroes: [...QUICK_HEROES, 'fish_steak'], kits: SAVORY_END, sideRole: 'base', bases: ['rice', 'couscous', 'orzo', 'barley'], vegs: VEG_ANY, vessel: 'skillet', baseStyle: 'plate',
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Grain Bowl`,
    desc: 'A build-your-own-style bowl with a fluffy {base} base, sauteed {adj} {hero}, and {veg} piled on top. It has the balance of a restaurant bowl, made at home for a fraction of the price.',
    serve: 'Fluff the {base} and divide it among deep bowls, then spoon the {hero} and vegetables over the top. Serve with extra sauce, a squeeze of lemon, and a fork for digging in.',
  },
  {
    key: 'skillet_pasta', picture: 'skillet_pasta', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 24, extraMin: 14, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'addBase', 'liquid', 'simmerRice', 'finish', 'serve', 'store'],
    heroes: QUICK_HEROES, kits: SAVORY, sideRole: 'base', bases: ['pasta', 'spaghetti', 'ziti', 'orzo'], vegs: VEG_COOK, vessel: 'pot', liquid: ['vegetable_broth', 16],
    name: (n) => `${n.adj} One-Pot ${n.hero} & ${n.veg} ${n.base}`,
    desc: 'A one-pot wonder: {base} cooks right in the {adj} sauce with {hero} and {veg}, soaking up all the flavor as it simmers. Dinner is done with only one pot to wash.',
    serve: 'Stir the pasta once more from the bottom of the pot and divide it among warm bowls, making sure each portion gets plenty of {hero} and vegetables. Finish with a crack of black pepper.',
  },
  {
    key: 'warm_salad', picture: 'warm_salad', mealTypes: ['dinner', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 22, extraMin: 0, leftoverFriendly: false, strictVariety: true,
    phases: ['prep', 'kitPrep', 'brown', 'tossSalad', 'finish', 'serve', 'store'],
    heroes: ['chicken_breast', 'chicken_thighs', 'flank_steak', 'salmon', 'shrimp', 'tofu', 'chickpeas', 'black_beans', 'white_beans'], kits: COLD_KITS,
    sideRole: 'veg', sides: VEG_RAW, vessel: 'skillet',
    name: (n) => `${n.adj} Warm ${n.hero} Salad with ${n.veg}`,
    desc: 'A warm salad of seared {hero} over crisp {veg}, dressed with a bright {adj} dressing. The contrast of hot protein and cool greens makes every bite interesting.',
    serve: 'Pile the dressed {veg} onto plates or into wide bowls and top with the warm {hero}, then spoon over any dressing left in the bowl. Serve right away, while the hot-and-cool contrast is at its best.',
  },
  {
    key: 'tortilla_pizza', picture: 'tortilla_pizza', mealTypes: ['dinner', 'lunch'], appliances: ['oven'], skill: 1, activeMin: 12, extraMin: 14, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'preheatOven', 'lineSheetPan', 'assemblePizza', 'finish', 'serve', 'store'],
    heroes: ['chicken_breast', 'ground_beef', 'black_beans', 'chickpeas', 'white_beans', 'mushrooms', 'tofu', 'tuna', 'turkey_deli', 'cheddar_cheese'],
    kits: ['marinara_mozzarella', 'garlic_tomato', 'med_tomato', 'ricotta_herb', 'roasted_paprika', 'taco_lime', 'salsa_cheddar', 'avocado_lime', 'tomato_cream', 'creamy_scallion', 'spiced_tomato', 'spinach_ricotta', 'bbq_spice', 'lemon_butter', 'cajun_spice', 'salsa_avocado', 'cheddar_scallion', 'greek_yogurt_swirl', 'garlic_herb_oil', 'paprika_breakfast', 'hummus_lemon'],
    sideRole: 'base', bases: ['flour_tortillas', 'corn_tortillas'], vegs: ['bell_pepper', 'spinach', 'tomatoes', 'corn', 'zucchini', 'avocado', 'mushrooms'], temp: 425, bakeMin: 11,
    name: (n) => `${n.adj} Tortilla Pizza with ${n.hero} & ${n.veg}`,
    desc: 'A thin, crisp tortilla pizza topped with {adj} {hero} and {veg}. It bakes in minutes, costs less than takeout, and everyone can customize their own.',
    serve: 'Slide each pizza onto a cutting board and cut it into wedges with a pizza cutter or a sharp knife. Serve right away, while the edges are crisp and the topping is piping hot.',
  },
  {
    key: 'green_salad', picture: 'green_salad', mealTypes: ['lunch'], appliances: [], skill: 1, activeMin: 15, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'tossSalad', 'finish', 'serve', 'store'],
    heroes: COLD_HEROES, kits: COLD_KITS, sideRole: 'veg', sides: VEG_RAW,
    name: (n) => `${n.adj} ${n.hero} Salad with ${n.veg}`,
    desc: 'A big, crisp salad of {veg}, {hero}, and a bright {adj} dressing. It comes together in minutes with no stove needed, and it travels well in a lunch box.',
    serve: 'Divide the salad between bowls or plates and top with extra {hero}. Serve right away, while the vegetables are crisp and the dressing is fresh.',
  },
  {
    key: 'grain_salad', picture: 'grain_salad', mealTypes: ['lunch'], appliances: ['stove'], skill: 1, activeMin: 25, extraMin: 0, leftoverFriendly: false, chilled: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'cookBase', 'combineSalad', 'finish', 'serve', 'store'],
    heroes: COLD_HEROES, kits: COLD_KITS, sideRole: 'base', bases: ['couscous', 'orzo', 'barley', 'rice'], vegs: VEG_RAW,
    name: (n) => `${n.adj} ${n.base} Salad with ${n.hero} & ${n.veg}`,
    desc: 'A hearty grain salad of nutty {base}, {hero}, and crunchy {veg} tossed in a zesty {adj} dressing. Make it ahead and it only gets better as it sits.',
    serve: 'Spoon the salad into bowls or lunch containers and top with a little extra {hero}. Serve right away, or cover and refrigerate for up to 2 days and toss again before eating.',
  },
  {
    key: 'pasta_salad', picture: 'pasta_salad', mealTypes: ['lunch'], appliances: ['stove'], skill: 1, activeMin: 22, extraMin: 0, leftoverFriendly: false, chilled: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'cookBase', 'combineSalad', 'finish', 'serve', 'store'],
    heroes: COLD_HEROES, kits: ['lemon_oregano', 'mayo_herb', 'yogurt_garlic', 'hummus_lemon', 'avocado_lime', 'creamy_scallion', 'ginger_soy', 'lime_chili', 'scallion_ginger'],
    sideRole: 'base', bases: ['pasta', 'spaghetti', 'ziti', 'orzo'], vegs: VEG_RAW,
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Pasta Salad`,
    desc: 'A cool, creamy pasta salad with {hero}, crunchy {veg}, and a tangy {adj} dressing. It is a picnic classic that holds up beautifully in a lunch box.',
    serve: 'Spoon the pasta salad into bowls or lunch containers and top with a little extra {hero}. Serve right away, or cover and refrigerate for up to 2 days; toss again before eating.',
  },
  {
    key: 'sandwich', picture: 'sandwich', mealTypes: ['lunch', 'breakfast'], appliances: [], skill: 1, activeMin: 12, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'assembleSandwich', 'finish', 'serve', 'store'],
    heroes: ['tuna', 'turkey_deli', 'cheddar_cheese', 'hummus', 'black_beans', 'chickpeas', 'white_beans'],
    kits: ['lemon_oregano', 'mayo_herb', 'yogurt_garlic', 'avocado_lime', 'hummus_lemon', 'cream_cheese_scallion', 'ginger_soy', 'scallion_ginger', 'lime_chili', 'salsa_avocado'],
    sideRole: 'base', bases: ['bread', 'buns'], vegs: ['lettuce', 'spinach', 'tomatoes', 'cucumber', 'avocado', 'coleslaw_mix'],
    name: (n) => `${n.adj} ${n.hero} Sandwich with ${n.veg}`,
    desc: 'A hearty sandwich stacked with {hero}, {veg}, and a {adj} spread. It takes minutes to make, wraps well for later, and beats anything from a deli counter.',
    serve: 'Cut the sandwich in half on a diagonal and serve on a plate, or wrap it tightly for lunch. Add a handful of extra greens or a few carrot sticks on the side.',
  },
  {
    key: 'wrap', picture: 'wrap', mealTypes: ['lunch'], appliances: [], skill: 1, activeMin: 12, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'assembleWrap', 'finish', 'serve', 'store'],
    heroes: ['tuna', 'turkey_deli', 'chickpeas', 'black_beans', 'white_beans', 'cheddar_cheese'], kits: COLD_KITS,
    sideRole: 'base', bases: ['flour_tortillas', 'corn_tortillas'], vegs: ['lettuce', 'spinach', 'tomatoes', 'cucumber', 'avocado', 'coleslaw_mix', 'corn', 'bell_pepper'],
    name: (n) => `${n.adj} ${n.hero} Wrap with ${n.veg}`,
    desc: 'A tightly rolled wrap stuffed with {hero}, {veg}, and a creamy {adj} dressing. It packs beautifully for lunch and holds together to the very last bite.',
    serve: 'Cut each wrap in half on a diagonal and stand the halves on a plate, or wrap them tightly for lunch. Serve right away, or refrigerate for up to a day and add the avocado just before eating.',
  },
  {
    key: 'hummus_plate', picture: 'hummus_plate', mealTypes: ['lunch', 'snack'], appliances: [], skill: 1, activeMin: 10, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'plateHummus', 'finish', 'serve', 'store'],
    heroes: ['hummus'],
    kits: ['lemon_oregano', 'yogurt_garlic', 'ginger_soy', 'lime_chili', 'avocado_lime', 'mayo_herb', 'creamy_scallion', 'scallion_ginger', 'salsa_avocado', 'garlic_herb_oil', 'paprika_breakfast'],
    sideRole: 'veg', sides: VEG_RAW,
    name: (n) => `${n.adj} Hummus Plate with ${n.veg}`,
    desc: 'A creamy swirl of hummus topped with {adj} dressing and ringed with crisp {veg} for dipping. There is no cooking at all, and it still looks like something from a cafe.',
    serve: 'Set the bowl in the middle of the table with pita, toast, or extra vegetables on the side and let everyone dip. Serve right away so the vegetables stay crisp.',
  },
  {
    key: 'snack_plate', picture: 'snack_plate', mealTypes: ['lunch', 'snack'], appliances: [], skill: 1, activeMin: 8, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'snackPlate', 'finish', 'serve', 'store'],
    heroes: ['cheddar_cheese', 'hummus', 'peanut_butter', 'greek_yogurt', 'cottage_cheese', 'ricotta'],
    kits: ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'greek_yogurt_swirl', 'ricotta_honey', 'lemon_oregano', 'yogurt_garlic', 'mayo_herb', 'hummus_lemon', 'salsa_avocado', 'avocado_lime', 'lime_chili', 'ginger_soy', 'scallion_ginger', 'creamy_scallion'],
    sideRole: 'veg', sides: ['apples', 'bananas', 'carrots', 'cucumber', 'bell_pepper', 'celery', 'tomatoes', 'coleslaw_mix'],
    name: (n) => `${n.adj} ${n.hero} Snack Plate with ${n.veg}`,
    desc: 'A no-cook snack plate with {hero}, crisp {veg}, and a {adj} dip. It takes five minutes to put together and works just as well for a light lunch as it does for a snack.',
    serve: 'Set the plate out with the dip in the middle and eat right away, or cover and refrigerate for up to a day. It also makes a great addition to a packed lunch.',
    ok: (hero, kit, vegId) => {
      const fruit = ['bananas', 'apples'].includes(sideAnchorOf(vegId));
      const sweet = !!kit.sweet;
      const anchor = heroAnchorOf(hero.id);
      if (fruit) return sweet && anchor !== 'cheddar_cheese' && anchor !== 'hummus';
      return !sweet && ['cheddar_cheese', 'hummus', 'cottage_cheese', 'ricotta'].includes(anchor);
    },
  },
  {
    // A real no-cook dinner: for kitchens with no appliances at all, so dinner still rotates through many dishes.
    key: 'dinner_board', picture: 'dinner_board', mealTypes: ['dinner'], appliances: [], skill: 1, activeMin: 15, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'snackPlate', 'finish', 'serve', 'store'],
    heroes: ['chickpeas', 'black_beans', 'white_beans', 'tuna', 'turkey_deli', 'cheddar_cheese', 'hummus'], kits: COLD_KITS,
    sideRole: 'veg', sides: VEG_RAW,
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Dinner Board`,
    desc: 'A no-cook dinner board with {hero}, crisp {veg}, and a {adj} dip, plus crackers or toast if you have them. There is no stove or oven to turn on, and it still eats like a proper dinner.',
    serve: 'Set the board in the middle of the table with the dip in the center and let everyone build their own bites. Add a handful of crackers or a few slices of toast to round it out, and serve right away so the vegetables stay crisp.',
  },
  {
    key: 'toast_plate', picture: 'toast_plate', mealTypes: ['breakfast', 'lunch'], appliances: ['toaster_oven'], skill: 1, activeMin: 10, extraMin: 0, leftoverFriendly: false, strictVariety: true,
    phases: ['prep', 'kitPrep', 'toastBread', 'assembleToast', 'finish', 'serve', 'store'],
    heroes: ['avocado', 'peanut_butter', 'hummus', 'ricotta', 'cottage_cheese', 'cheddar_cheese', 'greek_yogurt'],
    kits: ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'honey_butter', 'butter_cinnamon', 'greek_yogurt_swirl', 'ricotta_honey', 'lemon_oregano', 'yogurt_garlic', 'ginger_soy', 'lime_chili', 'avocado_lime', 'hummus_lemon', 'mayo_herb', 'creamy_scallion', 'scallion_ginger', 'garlic_herb_oil', 'paprika_breakfast', 'cheddar_scallion', 'salsa_avocado', 'cream_cheese_scallion'],
    sideRole: 'base', bases: ['bread'], vegs: ['bananas', 'apples', 'frozen_berries', 'tomatoes', 'cucumber', 'avocado'],
    name: (n) => `${n.adj} ${n.hero} Toast with ${n.veg}`,
    desc: 'Crisp toast topped with creamy {hero}, {veg}, and a {adj} finish. It is a five-minute breakfast or light lunch that feels a little special.',
    serve: 'Serve the toast right away, while the bread is still crisp and the topping is at its freshest. Two slices make a light meal; add a handful of greens on the side to round it out.',
    ok: (hero, kit, vegId) => {
      const fruit = ['bananas', 'apples', 'frozen_berries'].includes(sideAnchorOf(vegId));
      const sweet = !!kit.sweet;
      const anchor = heroAnchorOf(hero.id);
      if (fruit) return sweet && ['peanut_butter', 'ricotta', 'cottage_cheese', 'greek_yogurt'].includes(anchor);
      return !sweet && ['avocado', 'hummus', 'ricotta', 'cottage_cheese', 'cheddar_cheese'].includes(anchor);
    },
  },
    {
    key: 'stovetop_oatmeal', picture: 'stovetop_oatmeal', mealTypes: ['breakfast'], appliances: ['stove'], skill: 1, activeMin: 12, extraMin: 0, leftoverFriendly: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'simmerOats', 'finish', 'serve', 'store'],
    heroes: ['oats'], kits: SWEET, sideRole: 'veg', sides: FRUIT, vessel: 'saucepan',
    name: (n) => `${n.adj} Oatmeal with ${n.side}`,
    desc: 'A warm, creamy bowl of stovetop oats simmered with {side} and finished with {adj} flavor. It is the kind of breakfast that makes a cold morning feel a lot better.',
    serve: 'Pour the oatmeal into warm bowls and add a little more {side} on top. Serve right away, while it is creamy and steaming.',
  },
  {
    key: 'microwave_oatmeal', picture: 'microwave_oatmeal', mealTypes: ['breakfast'], appliances: ['microwave'], skill: 1, activeMin: 6, extraMin: 0, leftoverFriendly: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'microOats', 'finish', 'serve', 'store'],
    heroes: ['oats'], kits: SWEET, sideRole: 'veg', sides: FRUIT,
    name: (n) => `${n.adj} Microwave Oatmeal with ${n.side}`,
    desc: 'Creamy {adj} oatmeal made in the microwave in about three minutes, with {side} stirred right in. It is the fastest warm breakfast there is, and it costs pennies.',
    serve: 'Stir the oatmeal, spoon it into bowls, and add a splash of water or milk if it is thicker than you like. Serve right away, while it is warm and creamy.',
  },
  {
    key: 'overnight_oats', picture: 'overnight_oats', mealTypes: ['breakfast'], appliances: [], skill: 1, activeMin: 8, extraMin: 0, leftoverFriendly: true, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'overnightSoak', 'finish', 'serve', 'store'],
    heroes: ['oats'], kits: ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'greek_yogurt_swirl', 'ricotta_honey'], sideRole: 'veg', sides: FRUIT,
    name: (n) => `${n.adj} Overnight Oats with ${n.side}`,
    desc: 'Creamy no-cook oats that soak overnight with {side} and {adj} flavor. You do the two minutes of work the night before, and breakfast is waiting in the fridge.',
    serve: 'Stir the oats, add the reserved {side} on top, and eat straight from the jar or spoon it into a bowl. It is best cold, straight from the fridge.',
  },
  {
    key: 'baked_oatmeal', picture: 'baked_oatmeal', mealTypes: ['breakfast'], appliances: ['oven'], skill: 1, activeMin: 12, extraMin: 30, leftoverFriendly: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'bakeOats', 'rest', 'finish', 'serve', 'store'],
    heroes: ['oats'], kits: SWEET, sideRole: 'veg', sides: FRUIT, temp: 375, baseServings: 4, vessel: 'baking dish',
    ok: (_hero, _kit, vegId) => ['apple', 'pear', 'plum', 'peach', 'cherry', 'apricot', 'berry', 'banana', 'mango', 'frozen_fruit'].includes(SIDES[vegId]?.family ?? ''),
    name: (n) => `${n.adj} Baked Oatmeal with ${n.side}`,
    desc: 'A golden, baked oatmeal studded with {side} and sweet {adj} flavor. It slices like a cake, feeds a crowd, and reheats beautifully all week.',
    serve: 'Cut the baked oatmeal into squares and serve them warm, with a little extra {side} and a drizzle of honey or a spoonful of yogurt on top if you like.',
  },
  {
    key: 'yogurt_parfait', picture: 'yogurt_parfait', mealTypes: ['breakfast'], appliances: [], skill: 1, activeMin: 8, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'layerYogurt', 'finish', 'serve', 'store'],
    heroes: ['greek_yogurt'], kits: ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'ricotta_honey'], sideRole: 'veg', sides: FRUIT,
    name: (n) => `${n.adj} Yogurt Parfait with ${n.side}`,
    desc: 'Layers of cool, creamy Greek yogurt and fresh {side}, finished with {adj} flavor. It looks like a cafe parfait and takes about five minutes to build.',
    serve: 'Serve the parfaits right away, or cover and refrigerate for up to 2 days. Add a little extra {side} on top just before eating so it looks as fresh as it tastes.',
  },
  {
    key: 'yogurt_bowl', picture: 'yogurt_bowl', mealTypes: ['breakfast', 'snack'], appliances: [], skill: 1, activeMin: 6, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'mixBowl', 'finish', 'serve', 'store'],
    heroes: ['greek_yogurt'], kits: ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'ricotta_honey'], sideRole: 'veg', sides: FRUIT,
    name: (n) => `${n.adj} ${n.hero} Bowl with ${n.side}`,
    desc: 'A thick, creamy bowl of Greek yogurt topped with {side} and {adj} flavor. It is cool, filling, and ready in the time it takes to slice the fruit.',
    serve: 'Spoon the yogurt into bowls, add the {side}, and serve right away while everything is cool and fresh. It is best eaten the day it is made.',
  },
  {
    key: 'cottage_bowl', picture: 'cottage_bowl', mealTypes: ['breakfast', 'snack'], appliances: [], skill: 1, activeMin: 6, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'mixBowl', 'finish', 'serve', 'store'],
    heroes: ['cottage_cheese', 'ricotta'], kits: ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'ricotta_honey'], sideRole: 'veg', sides: FRUIT,
    name: (n) => `${n.adj} ${n.hero} Bowl with ${n.side}`,
    desc: 'High-protein {hero} in a bowl with fresh {side} and a {adj} drizzle. It is cool, creamy, and keeps you full until lunch.',
    serve: 'Spoon the bowl together, add the {side} on top, and serve right away. It is best eaten the day it is made.',
  },
  {
    key: 'fruit_bowl', picture: 'fruit_bowl', mealTypes: ['breakfast', 'snack'], appliances: [], skill: 1, activeMin: 6, extraMin: 0, leftoverFriendly: false, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'mixBowl', 'finish', 'serve', 'store'],
    heroes: ['greek_yogurt', 'cottage_cheese', 'ricotta'], kits: ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'greek_yogurt_swirl', 'ricotta_honey'], sideRole: 'veg', sides: FRUIT,
    name: (n) => `${n.adj} Fruit Bowl with ${n.hero}`,
    desc: 'A fresh fruit bowl with {adj} flavor and a spoonful of {hero} for staying power. It is a light, cooling breakfast or a snack that actually satisfies.',
    serve: 'Spoon into bowls and serve right away, while the fruit is fresh and firm. Add a little extra {hero} on top for anyone who wants it richer.',
  },
  {
    key: 'breakfast_smoothie', picture: 'breakfast_smoothie', mealTypes: ['breakfast', 'snack'], appliances: ['blender'], skill: 1, activeMin: 6, extraMin: 0, leftoverFriendly: false, strictVariety: true,
    phases: ['prep', 'kitPrep', 'blend', 'finish', 'serve', 'store'],
    heroes: ['greek_yogurt', 'peanut_butter'], kits: ['cinnamon_spiced', 'pb_swirl', 'honey_drizzle', 'greek_yogurt_swirl'], sideRole: 'veg', sides: FRUIT, liquid: ['milk', 0.75],
    name: (n) => `${n.adj} ${n.hero} Smoothie with ${n.side}`,
    desc: 'A thick, creamy smoothie of {hero}, {side}, and milk with {adj} flavor. It blends in under a minute and drinks like a milkshake, but it is a real breakfast.',
    serve: 'Pour the smoothie into tall glasses and serve right away, while it is thick and cold. Add a straw and a sprinkle of cinnamon on top for a nice touch.',
  },
  {
    key: 'eggs', picture: 'eggs', mealTypes: ['breakfast', 'lunch'], appliances: ['stove'], skill: 1, activeMin: 15, extraMin: 0, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'butterPan', 'addVeg', 'pourEggs', 'finish', 'serve', 'store'],
    heroes: ['eggs'], kits: MORNING_SAVORY, sideRole: 'veg', sides: ['spinach', 'tomatoes', 'mushrooms', 'bell_pepper', 'zucchini', 'broccoli', 'asparagus', 'corn'], fixed: [['butter', 1]], vessel: 'skillet',
    name: (n) => `${n.adj} Scrambled Eggs with ${n.veg}`,
    desc: 'Soft, creamy scrambled eggs folded with tender {veg} and {adj} flavor. They cook in minutes and taste far better than anything from a hotel breakfast buffet.',
    serve: 'Slide the eggs onto warm plates and add a few grinds of black pepper. Serve right away, while they are still soft and creamy, with toast on the side.',
  },
  {
    key: 'omelet', picture: 'omelet', mealTypes: ['breakfast', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 15, extraMin: 0, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'butterPan', 'addVeg', 'pourEggsOmelet', 'finish', 'serve', 'store'],
    heroes: ['eggs'], kits: ['cheddar_scallion', 'salsa_avocado', 'salsa_cheddar', 'avocado_lime', 'smoky_cheddar', 'creamy_cheddar', 'tomato_cream', 'garlic_herb_oil', 'med_tomato', 'taco_lime', 'ricotta_herb', 'garlic_tomato', 'roasted_paprika', 'honey_butter_herb', 'lemon_oregano', 'chili_tomato'],
    sideRole: 'veg', sides: ['spinach', 'tomatoes', 'mushrooms', 'bell_pepper', 'zucchini', 'broccoli', 'asparagus', 'corn'], fixed: [['butter', 1]], vessel: 'skillet',
    name: (n) => `${n.adj} Omelet with ${n.veg}`,
    desc: 'A soft, folded omelet filled with tender {veg} and {adj} flavor. It looks like a diner classic and comes together in a single skillet in under fifteen minutes.',
    serve: 'Slide the omelet onto a warm plate and serve right away, while the center is still soft. Add a slice of toast on the side to make it a full meal.',
  },
  {
    key: 'frittata', picture: 'frittata', mealTypes: ['breakfast', 'lunch'], appliances: ['stove', 'oven'], skill: 2, activeMin: 15, extraMin: 18, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'butterPan', 'addVeg', 'frittataBake', 'rest', 'finish', 'serve', 'store'],
    heroes: ['eggs'], kits: MORNING_SAVORY, sideRole: 'veg', sides: ['spinach', 'tomatoes', 'mushrooms', 'bell_pepper', 'zucchini', 'broccoli', 'asparagus', 'corn', 'potatoes', 'sweet_potatoes'],
    fixed: [['butter', 1]], temp: 400, bakeMin: 18, vessel: 'skillet',
    name: (n) => `${n.adj} Frittata with ${n.veg}`,
    desc: 'A fluffy, oven-baked frittata with {veg} and {adj} flavor, puffed at the edges and tender in the middle. It slices neatly and tastes just as good warm as it does at room temperature.',
    serve: 'Loosen the frittata from the pan with a spatula and slide it onto a cutting board. Cut it into wedges and serve warm or at room temperature, with a green salad alongside if you like.',
  },
  {
    key: 'microwave_eggs', picture: 'microwave_eggs', mealTypes: ['breakfast', 'lunch'], appliances: ['microwave'], skill: 1, activeMin: 6, extraMin: 0, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'microwaveEggs', 'finish', 'serve', 'store'],
    heroes: ['eggs'], kits: ['cheddar_scallion', 'salsa_avocado', 'garlic_herb_oil', 'paprika_breakfast', 'salsa_cheddar', 'avocado_lime', 'creamy_cheddar', 'taco_lime', 'lemon_oregano', 'roasted_paprika', 'med_tomato', 'yogurt_garlic'],
    sideRole: 'veg', sides: ['spinach', 'tomatoes', 'mushrooms', 'bell_pepper', 'zucchini', 'broccoli', 'asparagus', 'corn', 'frozen_peas_carrots'],
    name: (n) => `${n.adj} Microwave Egg Bowl with ${n.veg}`,
    desc: 'Fluffy microwave eggs with tender {veg} and {adj} flavor, cooked in a bowl in under three minutes. No stove, no skillet, no excuses to skip breakfast.',
    serve: 'Slide the eggs onto a plate or eat straight from the bowl, adding the topping just before serving. They are best eaten right away, while still soft and warm.',
  },
  {
    key: 'breakfast_hash', picture: 'breakfast_hash', mealTypes: ['breakfast', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 30, extraMin: 0, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'finish', 'serve', 'store'],
    heroes: ['potatoes', 'sweet_potatoes', 'mushrooms', 'tofu', 'chickpeas', 'black_beans'], kits: MORNING_SAVORY,
    sideRole: 'veg', sides: ['bell_pepper', 'spinach', 'tomatoes', 'zucchini', 'broccoli', 'corn', 'frozen_peas_carrots'], vessel: 'skillet',
    name: (n) => `${n.adj} ${n.hero} & ${n.veg} Breakfast Hash`,
    desc: 'A crispy, golden breakfast hash of {hero} and {veg} with {adj} seasoning. It is hearty enough to keep you going all morning and makes great leftovers.',
    serve: 'Pile the hash onto plates and add a drizzle of hot sauce or a spoonful of yogurt on the side if you like. Serve right away, while the edges are crisp.',
  },
  {
    key: 'hash_eggs', picture: 'hash_eggs', mealTypes: ['breakfast', 'lunch'], appliances: ['stove'], skill: 2, activeMin: 32, extraMin: 0, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'aromatics', 'brown', 'addVeg', 'kitAdd', 'fryEggs', 'finish', 'serve', 'store'],
    heroes: ['potatoes', 'sweet_potatoes', 'mushrooms', 'black_beans', 'chickpeas'], kits: MORNING_SAVORY, sideRole: 'veg', sides: ['bell_pepper', 'spinach', 'tomatoes', 'zucchini', 'broccoli', 'corn'],
    fixed: [['eggs', 4]], vessel: 'skillet',
    name: (n) => `${n.adj} ${n.hero} Hash with Fried Eggs`,
    desc: 'A crispy {hero} hash with {veg} and {adj} seasoning, topped with fried eggs. Break the yolks and let them run into the golden, crispy edges.',
    serve: 'Slide the hash onto plates and top each portion with eggs, spooning the sauce from the pan over the top. Serve right away, with hot sauce on the table.',
  },
  {
    key: 'breakfast_burrito', picture: 'breakfast_burrito', mealTypes: ['breakfast', 'lunch'], appliances: ['stove'], skill: 1, activeMin: 25, extraMin: 0, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'brown', 'addVeg', 'kitAdd', 'warmTortillas', 'assembleBurrito', 'finish', 'serve', 'store'],
    heroes: ['black_beans', 'potatoes', 'sweet_potatoes', 'tofu', 'chickpeas', 'mushrooms', 'ground_turkey'], kits: ['taco_lime', 'salsa_cheddar', 'chili_tomato', 'avocado_lime', 'lime_chili', 'salsa_avocado', 'smoky_cheddar', 'roasted_paprika', 'garlic_tomato', 'spiced_tomato', 'cajun_spice', 'bbq_spice', 'cheddar_scallion', 'garlic_herb_oil', 'paprika_breakfast', 'greek_yogurt_swirl'],
    sideRole: 'base', bases: ['flour_tortillas', 'corn_tortillas'], vegs: ['bell_pepper', 'spinach', 'tomatoes', 'corn', 'zucchini'], vessel: 'skillet',
    name: (n) => `${n.adj} ${n.hero} Breakfast Burrito with ${n.veg}`,
    desc: 'A hearty breakfast burrito packed with {adj} {hero}, {veg}, and warm tortillas. Wrap a few extra in foil and freeze them for busy mornings.',
    serve: 'Serve each burrito right away, or wrap it tightly in foil for later. Add salsa, hot sauce, or a spoonful of yogurt at the table.',
  },
  {
    key: 'breakfast_sandwich', picture: 'breakfast_sandwich', mealTypes: ['breakfast', 'lunch'], appliances: ['toaster_oven'], skill: 1, activeMin: 12, extraMin: 0, leftoverFriendly: false, strictVariety: true,
    phases: ['prep', 'kitPrep', 'toastBread', 'assembleSandwich', 'finish', 'serve', 'store'],
    heroes: ['turkey_deli', 'cheddar_cheese', 'avocado', 'hummus'], kits: ['mayo_herb', 'cream_cheese_scallion', 'avocado_lime', 'hummus_lemon', 'salsa_avocado', 'ricotta_herb', 'lemon_oregano', 'creamy_scallion', 'garlic_herb_oil', 'yogurt_garlic'],
    sideRole: 'base', bases: ['bread', 'buns'], vegs: ['spinach', 'tomatoes', 'avocado'],
    name: (n) => `${n.adj} Breakfast Sandwich with ${n.hero} & ${n.veg}`,
    desc: 'A toasted breakfast sandwich layered with {hero}, {veg}, and {adj} spread. It is ready in the time it takes to toast the bread and beats any drive-through.',
    serve: 'Cut the sandwich in half and serve right away, while the bread is warm and crisp. Wrap it in parchment for a breakfast on the go.',
  },
  {
    key: 'rice_porridge', picture: 'rice_porridge', mealTypes: ['breakfast'], appliances: ['stove'], skill: 1, activeMin: 10, extraMin: 25, leftoverFriendly: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'simmerPorridge', 'finish', 'serve', 'store'],
    heroes: ['rice'], kits: SWEET, sideRole: 'veg', sides: FRUIT, vessel: 'saucepan',
    ok: (_hero, _kit, vegId) => ['apple', 'pear', 'plum', 'peach', 'cherry', 'apricot', 'berry', 'banana', 'mango', 'pineapple', 'papaya', 'frozen_fruit'].includes(SIDES[vegId]?.family ?? ''),
    name: (n) => `${n.adj} Rice Porridge with ${n.side}`,
    desc: 'A soft, comforting rice porridge simmered until creamy, then topped with {side} and {adj} flavor. It is gentle, filling, and costs almost nothing to make.',
    serve: 'Spoon the porridge into bowls and add the {side} on top. Serve warm, with an extra drizzle of honey or a pinch of cinnamon if you like.',
  },
  {
    key: 'baked_eggs', picture: 'baked_eggs', mealTypes: ['breakfast', 'lunch', 'dinner'], appliances: ['stove', 'oven'], skill: 2, activeMin: 22, extraMin: 14, leftoverFriendly: false,
    phases: ['prep', 'kitPrep', 'preheatOven', 'aromatics', 'addVeg', 'kitAdd', 'bakedEggs', 'finish', 'serve', 'store'],
    heroes: ['eggs'], kits: ['taco_lime', 'chili_tomato', 'spiced_tomato', 'salsa_cheddar', 'roasted_paprika', 'med_tomato', 'garlic_tomato', 'smoky_cheddar', 'curry_paprika', 'red_coconut', 'tomato_cream', 'marinara_mozzarella'],
    sideRole: 'veg', sides: ['spinach', 'bell_pepper', 'tomatoes', 'mushrooms', 'zucchini'], fixed: [['olive_oil', 1]], temp: 400, vessel: 'skillet',
    name: (n) => `${n.adj} Skillet-Baked Eggs with ${n.veg}`,
    desc: 'Eggs baked in a rich, chunky {adj} sauce with {veg}, all in one skillet. Break the yolks and let them mingle with the sauce; it is best with plenty of bread for scooping.',
    serve: 'Set the skillet in the middle of the table and let everyone help themselves, spooning the eggs and sauce over toast or onto plates. Serve right away, while the yolks are still soft.',
  },
  {
    key: 'energy_bites', picture: 'energy_bites', mealTypes: ['snack'], appliances: [], skill: 1, activeMin: 12, extraMin: 0, leftoverFriendly: true, noCook: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'mixBites', 'finish', 'serve', 'store'],
    heroes: ['oats'], kits: ['pb_swirl', 'honey_drizzle', 'cinnamon_spiced', 'ricotta_honey'], sideRole: 'veg', sides: ['bananas', 'apples'],
    ok: (_hero, _kit, vegId) => ['banana', 'apple'].includes(SIDES[vegId]?.family ?? ''),
    name: (n) => `${n.adj} No-Bake Energy Bites with ${n.side}`,
    desc: 'Chewy, bite-size energy bites made from oats, {side}, and {adj} flavor. They take minutes to mix, need no baking, and are perfect for lunch boxes and afternoon slumps.',
    serve: 'Keep the bites in a covered container in the fridge and grab one or two whenever you need a boost. They are best cold and firm.',
  },
  {
    key: 'breakfast_sheet_pan', picture: 'breakfast_sheet_pan', mealTypes: ['breakfast', 'lunch'], appliances: ['oven'], skill: 1, activeMin: 12, extraMin: 25, leftoverFriendly: true,
    phases: ['prep', 'kitPrep', 'preheatOven', 'lineSheetPan', 'tossHero', 'spreadPan', 'bake', 'finish', 'serve', 'store'],
    heroes: ['potatoes', 'sweet_potatoes', 'mushrooms', 'tofu', 'chickpeas', 'black_beans'],
    kits: ['cajun_spice', 'bbq_spice', 'lemon_butter', 'chili_garlic', 'taco_lime', 'salsa_cheddar', 'chili_tomato', 'lemon_oregano', 'roasted_paprika', 'med_tomato', 'garlic_tomato', 'honey_butter_herb', 'tomato_cream', 'ginger_soy', 'scallion_ginger', 'honey_soy', 'spiced_tomato', 'curry_paprika', 'savory_gravy', 'creamy_cheddar', 'spinach_ricotta'],
    sideRole: 'veg', sides: ['bell_pepper', 'spinach', 'tomatoes', 'zucchini', 'broccoli', 'asparagus', 'corn', 'frozen_peas_carrots', 'frozen_butternut_squash', 'mushrooms'], temp: 425, bakeMin: 25,
    name: (n) => `${n.adj} Sheet-Pan ${n.hero} & ${n.veg} Breakfast`,
    desc: 'A hands-off breakfast sheet pan of crisp {hero} and tender {veg} roasted with {adj} seasoning. It comes out of the oven golden and needs almost no attention while it cooks.',
    serve: 'Divide the breakfast sheet pan among {n} plates and serve right away, while the edges are crisp. Add a spoonful of yogurt or a fried egg on top if you like.',
  },
  {
    key: 'pancakes', picture: 'pancakes', mealTypes: ['breakfast'], appliances: ['stove'], skill: 2, activeMin: 25, extraMin: 0, leftoverFriendly: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'mixBatter', 'griddle', 'finish', 'serve', 'store'],
    heroes: ['pancake_mix'], kits: SWEET, sideRole: 'veg', sides: FRUIT, fixed: [['eggs', 2], ['butter', 1]], liquid: ['milk', 0.5], vessel: 'griddle',
    ok: (_hero, _kit, vegId) => !['citrus', 'melon', 'grape'].includes(SIDES[vegId]?.family ?? ''),
    name: (n) => `${n.adj} Pancakes with ${n.side}`,
    desc: 'Fluffy, golden pancakes with {side} folded right into the batter and {adj} flavor in every bite. They puff up tall and taste like a weekend treat, even on a Tuesday.',
    serve: 'Stack the pancakes on warm plates and add a little extra {side} on top. Serve right away with butter and syrup, or roll them up for a breakfast on the go.',
  },
  {
    key: 'french_toast', picture: 'french_toast', mealTypes: ['breakfast'], appliances: ['stove'], skill: 2, activeMin: 22, extraMin: 0, leftoverFriendly: true, strictVariety: true,
    phases: ['prep', 'kitPrep', 'soakBread', 'griddle', 'finish', 'serve', 'store'],
    heroes: ['bread'], kits: SWEET, sideRole: 'veg', sides: FRUIT, fixed: [['eggs', 2], ['butter', 1]], liquid: ['milk', 0.5], vessel: 'griddle',
    ok: (_hero, _kit, vegId) => !['citrus', 'melon', 'grape'].includes(SIDES[vegId]?.family ?? ''),
    name: (n) => `${n.adj} French Toast with ${n.side}`,
    desc: 'Golden, custardy French toast with {side} and {adj} flavor. It turns day-old bread into a breakfast that feels like a special occasion.',
    serve: 'Serve the French toast hot, with the {side} spooned over the top and a little extra butter or syrup if you like. It is best straight from the pan.',
  },
];

// ---------------------------------------------------------------------------
// Pool building and variety selection
// ---------------------------------------------------------------------------

type MealKey = 'dinner' | 'lunch' | 'breakfast' | 'snack';

interface PoolEntry {
  format: FormatDef;
  mealType: MealType;
  hero: HeroDef;
  kit: FlavorKit;
  veg: SideDef;
  base: BaseDef;
}

/** How many recipes to generate for each meal type (must add up to TOTAL_RECIPES). */
export const GENERATED_QUOTAS: Record<MealKey, number> = {
  breakfast: 1400,
  snack: 150,
  dinner: 12000,
  lunch: 6450,
};
export const TOTAL_RECIPES = 20000;

/** The order meal types pick in: breakfast and snack first so their small pools are not drained by lunch, then dinner, then lunch. */
const MEAL_ORDER: MealKey[] = ['breakfast', 'snack', 'dinner', 'lunch'];

function kitHas(kit: FlavorKit, id: string): boolean {
  return kit.items.some(([itemId]) => itemId === id);
}

function pickBase(format: FormatDef, heroId: string, kit: FlavorKit, vegId: string, key: string): BaseDef | null {
  // Risotto keeps plain rice: the slow-stirred method is written for it, not for pilaf rices.
  const baseIds = format.key === 'risotto' ? format.bases ?? [] : expandAnchored(format.bases ?? [], EXTRA_BASES_BY_ANCHOR);
  const candidates = baseIds
    .map((id) => BASES[id])
    .filter((b) => b && b.id !== heroId && b.id !== vegId && !kitHas(kit, b.id) && !kitHas(kit, baseAnchorOf(b.id)));
  if (candidates.length === 0) return null;
  return candidates[hash32(key) % candidates.length];
}

interface PoolSpec {
  format: FormatDef;
  mealType: MealKey;
  heroes: HeroDef[];
  kits: FlavorKit[];
  sides: SideDef[];
  /** heroes.length * kits.length * sides.length: the number of boxes in this format. */
  weight: number;
}

/** One sampling box per format: every hero x kit x side combination has the same chance. */
function buildSpecs(mealType: MealType): PoolSpec[] {
  const specs: PoolSpec[] = [];
  for (const format of FORMATS) {
    if (!format.mealTypes.includes(mealType)) continue;
    const heroIds = expandAnchored(format.heroes ?? Object.keys(HEROES), EXTRA_HEROES_BY_ANCHOR);
    const sideIds = format.sideRole === 'veg'
      ? expandAnchored(format.sides ?? [], EXTRA_SIDES_BY_ANCHOR)
      : expandAnchored(format.vegs ?? [], EXTRA_SIDES_BY_ANCHOR);
    const heroes: HeroDef[] = [];
    const seenHeroes = new Set<string>();
    for (const id of heroIds) {
      const item = HEROES[id];
      if (!item || seenHeroes.has(id)) continue;
      seenHeroes.add(id);
      heroes.push(item);
    }
    const sides: SideDef[] = [];
    const seenSides = new Set<string>();
    for (const id of sideIds) {
      const item = SIDES[id];
      if (!item || seenSides.has(id)) continue;
      seenSides.add(id);
      sides.push(item);
    }
    const kits: FlavorKit[] = [];
    const seenKits = new Set<string>();
    for (const id of format.kits) {
      const item = KIT_BY_ID[id];
      if (!item || seenKits.has(id)) continue;
      seenKits.add(id);
      kits.push(item);
    }
    if (heroes.length === 0 || kits.length === 0 || sides.length === 0) continue;
    specs.push({ format, mealType, heroes, kits, sides, weight: heroes.length * kits.length * sides.length });
  }
  return specs;
}

/** Formats that simmer their hero in liquid long enough to cook dried pulses and legumes. */
const SIMMER_FORMATS = new Set(['stew', 'soup', 'curry', 'chili', 'pilaf', 'slow_cooker', 'pressure_cooker', 'rice_cooker']);

/** Draws one hero, kit and side from a format box and applies the same rules the full pool used. */
function drawEntry(spec: PoolSpec, rng: () => number): PoolEntry | null {
  const { format } = spec;
  const hero = spec.heroes[Math.floor(rng() * spec.heroes.length)];
  const kit = spec.kits[Math.floor(rng() * spec.kits.length)];
  const veg = spec.sides[Math.floor(rng() * spec.sides.length)];
  if (!hero || !kit || !veg) return null;
  if (hero.needsSimmer && !SIMMER_FORMATS.has(format.key)) return null;
  if (kitHas(kit, hero.id) || kitHas(kit, heroAnchorOf(hero.id))) return null;
  // Steaks are sliced and returned at the end; never pick them for a mixed bake.
  if (format.phases.includes('mixBake') && format.phases.includes('bake') && heroAnchorOf(hero.id) === 'flank_steak') return null;
  if (format.liquid && kitHas(kit, format.liquid[0])) return null;
  if (veg.id === hero.id) return null;
  if (kitHas(kit, veg.id) || kitHas(kit, sideAnchorOf(veg.id))) return null;
  if (format.ok && !format.ok(hero, kit, veg.id)) return null;
  const base = format.sideRole === 'base' ? pickBase(format, hero.id, kit, veg.id, `${format.key}|${hero.id}|${kit.id}|${veg.id}`) : null;
  if (format.sideRole === 'base' && !base) return null;
  return { format, mealType: spec.mealType, hero, kit, veg, base: base ?? (undefined as unknown as BaseDef) };
}

const specCache = new Map<MealType, PoolSpec[]>();

function getSpecs(mealType: MealType): PoolSpec[] {
  let specs = specCache.get(mealType);
  if (!specs) {
    specs = buildSpecs(mealType);
    specCache.set(mealType, specs);
  }
  return specs;
}

function fillTemplate(template: string, parts: NameParts, servings: number): string {
  const text = template
    .replace(/\{adj\}/g, parts.adj)
    .replace(/\{hero\}/g, parts.hero)
    .replace(/\{side\}/g, parts.side)
    .replace(/\{veg\}/g, parts.veg)
    .replace(/\{base\}/g, parts.base)
    .replace(/\{n\}/g, String(servings));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Writes one full recipe from a selected combination. */
export function buildGeneratedRecipe(entry: PoolEntry): Recipe {
  const { format, mealType, hero, kit, veg, base } = entry;
  const baseServings = format.baseServings ?? 2;
  const scale = baseServings / 2;
  const heroId = hero.id;
  const kitId = kit.id;
  const sideId = format.sideRole === 'veg' ? veg.id : base.id;
  const nameParts: NameParts = {
    adj: kit.adj,
    hero: hero.label,
    side: format.sideRole === 'veg' ? veg.label : base.label,
    veg: veg.label,
    base: base ? base.label : '',
  };
  const name = format.name(nameParts);
  const descParts: NameParts = { adj: kit.adj, hero: lowerLabel(heroId), side: format.sideRole === 'veg' ? veg.label.toLowerCase() : base.label.toLowerCase(), veg: veg.label.toLowerCase(), base: base ? base.label.toLowerCase() : '' };
  const description = fillTemplate(format.desc, descParts, baseServings);

  const ctx: CookCtx = {
    format,
    mealType,
    heroId,
    kitId,
    sideId,
    extraVegId: format.sideRole === 'base' ? veg.id : undefined,
    baseId: base ? base.id : undefined,
    hero,
    kit,
    side: format.sideRole === 'veg' ? veg : null,
    base: base ?? null,
    veg,
    scale,
    servings: baseServings,
    rnd: (salt: string, n: number) => (n <= 0 ? 0 : (hash32(`${name}|${salt}`) % n)),
  };

  // Ingredients: hero, vegetables, base, flavor kit, fixed extras, liquid.
  const totals = new Map<string, number>();
  const add = (id: string, qty: number) => {
    totals.set(id, (totals.get(id) ?? 0) + qty * scale);
  };
  add(heroId, hero.qty);
  add(veg.id, veg.qty);
  if (base) add(base.id, base.qty);
  for (const [id, qty] of kit.items) add(id, qty);
  for (const [id, qty] of format.fixed ?? []) add(id, qty);
  if (format.liquid) add(format.liquid[0], format.liquid[1]);
  if (format.phases.includes('aromatics')) {
    add('onions', 0.5);
    if (!kitHas(kit, 'garlic')) add('garlic', 1);
    if (!kitHas(kit, 'olive_oil')) add('olive_oil', 1);
  }
  if (format.phases.includes('assemblePizza')) add('olive_oil', 1);

  const ingredients: RecipeIngredient[] = [...totals.entries()]
    .filter(([, qty]) => qty > 0.001)
    .map(([ingredientId, qty]) => ({ ingredientId, qty: round3(qty) }));

  // Steps: run the phase writers in order.
  const steps: RecipeStep[] = [];
  for (const phase of format.phases) {
    const writer = writers[phase];
    if (!writer) throw new Error(`Missing phase writer: ${phase} (${format.key})`);
    const produced = writer(ctx);
    if (!produced) continue;
    for (const step of produced) {
      if (!step.text || step.text.length < 20) throw new Error(`Empty step in ${format.key}.${phase}`);
      steps.push(step.timerSeconds ? { text: step.text, timerSeconds: step.timerSeconds, timerLabel: step.timerLabel } : { text: step.text });
    }
  }

  const totalMin = format.activeMin + format.extraMin + (format.heroExtraMin ? format.heroExtraMin(heroId) : 0);
  const id = `g-${mealType}-${format.key}-${heroId}-${kitId}-${veg.id}`;
  const recipe: Recipe = {
    id,
    name,
    description,
    mealType,
    cuisines: [kit.cuisine],
    appliances: [...format.appliances],
    skill: format.skill,
    activeMin: format.activeMin,
    totalMin,
    baseServings,
    ingredients,
    steps,
    tip: kit.tip,
    leftoverFriendly: format.leftoverFriendly,
    highProtein: hero.protein === true,
    tone: hash32(id) % 8,
    picture: format.picture,
    generated: {
      format: format.key,
      hero: heroId,
      kit: kitId,
      side: sideId,
      ...(format.sideRole === 'base' ? { extraVeg: veg.id, base: base.id } : {}),
    },
  };
  return recipe;
}

interface DrawStream {
  specs: PoolSpec[];
  totalWeight: number;
  rnd: () => number;
}

const STEP_STOP_WORDS = new Set(
  'the a an and or to in of with for on until into it is are be as at from that this then about over if so you your they their them not but while when once all any more some just very can will should use using used off out up down through each other also than need needs'.split(
    ' ',
  ),
);

/** Unique meaningful words of a recipe's steps, used to keep same-style instructions from repeating. */
function stepWords(recipe: Recipe): Set<string> {
  const text = recipe.steps
    .map((step) => step.text)
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  const words = new Set<string>();
  for (const word of text.split(/\s+/)) {
    if (word.length > 2 && !STEP_STOP_WORDS.has(word)) words.add(word);
  }
  return words;
}

function wordOverlap(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / (a.size + b.size - shared);
}

/** True when a recipe name repeats a word, including a hyphenated tail ("Lemon-Butter Butter Beans"). */
function hasRepeatedWord(name: string): boolean {
  const words = name
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
    .filter((word) => word.length > 0);
  for (let i = 0; i + 1 < words.length; i += 1) {
    const a = words[i];
    const b = words[i + 1];
    if (a === b) return true;
    if (a.includes('-') && a.endsWith(`-${b}`)) return true;
    if (b.includes('-') && b.startsWith(`${a}-`)) return true;
  }
  return false;
}

/** Upper bound on recipes a format can hold before the (format, hero, kit) rule bites. */
function formatCapacity(spec: PoolSpec): number {
  const heroes = spec.heroes.length;
  const kits = spec.kits.length;
  if (spec.format.strictVariety) return Math.min(heroes * kits, heroes * spec.sides.length);
  return heroes * kits;
}

/**
 * Smallest number of recipes a format gets in one meal type before the weighted
 * share starts. Small breakfast and salad styles would otherwise never be drawn
 * from boxes thousands of times larger than theirs.
 */
function formatFloor(format: FormatDef, meal: MealKey): number {
  const key = format.key;
  if (meal === 'snack') {
    if (key === 'snack_plate') return 40;
    if (key === 'energy_bites') return 4;
    if (key === 'hummus_plate') return 16;
    if (key === 'yogurt_bowl') return 18;
    if (key === 'fruit_bowl') return 30;
    if (key === 'breakfast_smoothie') return 30;
    if (key === 'cottage_bowl') return 12;
    return 2;
  }
  if (format.strictVariety) {
    switch (key) {
      case 'energy_bites': return 4;
      case 'stovetop_oatmeal':
      case 'microwave_oatmeal':
      case 'baked_oatmeal':
      case 'overnight_oats':
      case 'rice_porridge':
      case 'pancakes':
      case 'french_toast':
        return 7;
      case 'yogurt_parfait': return 40;
      case 'yogurt_bowl': return 40;
      case 'cottage_bowl': return 40;
      case 'fruit_bowl': return 92;
      case 'breakfast_smoothie': return 92;
      case 'hummus_plate': return 16;
      case 'snack_plate': return 46;
      case 'toast_plate': return 70;
      case 'dinner_board': return 110;
      case 'baked_potato': return 70;
      case 'warm_salad': return 70;
      case 'green_salad':
      case 'grain_salad':
      case 'pasta_salad':
        return 70;
      case 'wrap': return 70;
      case 'sandwich': return 70;
      case 'breakfast_sandwich': return 40;
      default: return 20;
    }
  }
  return 6;
}

/** Splits a meal quota between its formats: a floor each, then a share by box count, capped by capacity. */
function allocateTargets(specs: PoolSpec[], meal: MealKey, quota: number): number[] {
  const caps = specs.map(formatCapacity);
  let floors = specs.map((spec, i) => Math.min(caps[i], formatFloor(spec.format, meal)));
  const floorSum = floors.reduce((sum, n) => sum + n, 0);
  if (floorSum > quota && floorSum > 0) {
    // Very small quota: keep at least one recipe per format and share the rest.
    const first = Math.min(specs.length, quota);
    floors = specs.map((_, i) => (i < first ? 1 : 0));
  }
  const targets = floors.slice();
  let left = quota - targets.reduce((sum, n) => sum + n, 0);
  while (left > 0) {
    const open = specs.map((_, i) => i).filter((i) => targets[i] < caps[i]);
    if (open.length === 0) break;
    const weightSum = open.reduce((sum, i) => sum + specs[i].weight, 0);
    const shares = open.map((i) => ({
      i,
      exact: weightSum > 0 ? (left * specs[i].weight) / weightSum : left / open.length,
    }));
    const overflow = shares.filter((share) => share.exact >= caps[share.i] - targets[share.i] - 1e-9);
    if (overflow.length > 0) {
      let filled = 0;
      for (const share of overflow) {
        const room = caps[share.i] - targets[share.i];
        targets[share.i] += room;
        filled += room;
      }
      left -= filled;
      if (filled === 0) break;
      continue;
    }
    let used = 0;
    const remainders: Array<{ i: number; frac: number }> = [];
    for (const share of shares) {
      const whole = Math.floor(share.exact);
      targets[share.i] += whole;
      used += whole;
      remainders.push({ i: share.i, frac: share.exact - whole });
    }
    let rest = left - used;
    remainders.sort((a, b) => b.frac - a.frac);
    for (const item of remainders) {
      if (rest <= 0) break;
      if (targets[item.i] < caps[item.i]) {
        targets[item.i] += 1;
        rest -= 1;
      }
    }
    left = rest;
    if (rest > 0) break;
  }
  return targets;
}

/**
 * Builds the generated library. Each meal type splits its quota between its
 * format boxes with a fixed seed, draws combinations from each box, and accepts
 * one only when the meal type has no recipe with the same (format, hero, kit),
 * no recipe with the same (format, hero, veg) in simple assembly formats, and no
 * recipe anywhere has the same name.
 */
export function generateRecipes(options: { quotas?: Partial<Record<MealKey, number>>; seed?: number; total?: number } = {}): Recipe[] {
  const seed = options.seed ?? 20261227;
  const total = options.total ?? TOTAL_RECIPES;
  const scaled = (n: number) => Math.round((n / TOTAL_RECIPES) * total);
  const quotas: Record<MealKey, number> = {
    breakfast: options.quotas?.breakfast ?? scaled(GENERATED_QUOTAS.breakfast),
    snack: options.quotas?.snack ?? scaled(GENERATED_QUOTAS.snack),
    dinner: options.quotas?.dinner ?? scaled(GENERATED_QUOTAS.dinner),
    lunch: options.quotas?.lunch ?? 0,
  };
  if (options.quotas?.lunch === undefined) quotas.lunch = Math.max(0, total - quotas.breakfast - quotas.snack - quotas.dinner);
  else quotas.lunch = options.quotas.lunch;

  const streams: Record<MealKey, DrawStream> = {} as Record<MealKey, DrawStream>;
  for (const meal of MEAL_ORDER) {
    const specs = getSpecs(meal);
    streams[meal] = {
      specs,
      totalWeight: specs.reduce((sum, spec) => sum + spec.weight, 0),
      rnd: mulberry32((seed ^ hash32(`pool|${meal}`)) >>> 0),
    };
  }

  // Library-wide rules: one recipe per (format, hero, kit), plus one per
  // (format, hero, veg) and per (format, hero, veg family) for simple assembly
  // formats (so two nearly identical fruit varieties never share a kit and a
  // style), plus unique names.
  const heroKit = new Set<string>();
  const heroVeg = new Set<string>();
  const heroFamily = new Set<string>();
  const heroSteps = new Map<string, Array<Set<string>>>();
  const usedNames = new Set<string>();
  const recipes: Recipe[] = [];
  const counts: Record<MealKey, number> = { dinner: 0, lunch: 0, breakfast: 0, snack: 0 };

  const drawSpec = (stream: DrawStream): PoolSpec | null => {
    if (stream.specs.length === 0 || stream.totalWeight <= 0) return null;
    let r = stream.rnd() * stream.totalWeight;
    for (const spec of stream.specs) {
      if (r < spec.weight) return spec;
      r -= spec.weight;
    }
    return stream.specs[stream.specs.length - 1];
  };

  const accept = (meal: MealKey, entry: PoolEntry): boolean => {
    const { format, hero, kit, veg, base } = entry;
    const hk = `${format.key}|${hero.id}|${kit.id}`;
    if (heroKit.has(hk)) return false;
    let hv = '';
    let hf = '';
    if (format.strictVariety) {
      hv = `${format.key}|${hero.id}|${veg.id}`;
      if (heroVeg.has(hv)) return false;
      hf = `${format.key}|${hero.id}|${veg.family ?? sideAnchorOf(veg.id)}`;
      if (heroFamily.has(hf)) return false;
    }
    const parts: NameParts = {
      adj: kit.adj,
      hero: hero.label,
      side: format.sideRole === 'veg' ? veg.label : base.label,
      veg: veg.label,
      base: base ? base.label : '',
    };
    const name = format.name(parts);
    if (usedNames.has(name) || hasRepeatedWord(name)) return false;
    // Simple assembly styles must not repeat the same instructions with only a new fruit or
    // sauce name; compare word sets inside each (format, hero) group before accepting.
    let built: Recipe | null = null;
    if (format.strictVariety) {
      built = buildGeneratedRecipe(entry);
      const bucketKey = `${format.key}|${hero.id}`;
      const words = stepWords(built);
      const bucket = heroSteps.get(bucketKey);
      if (bucket) {
        for (const other of bucket) {
          if (wordOverlap(words, other) > 0.87) return false;
        }
        bucket.push(words);
      } else {
        heroSteps.set(bucketKey, [words]);
      }
    }
    heroKit.add(hk);
    if (format.strictVariety) {
      heroVeg.add(hv);
      heroFamily.add(hf);
    }
    usedNames.add(name);
    recipes.push(built ?? buildGeneratedRecipe(entry));
    counts[meal] += 1;
    return true;
  };

  const fillFormat = (meal: MealKey, spec: PoolSpec, target: number): void => {
    const stream = streams[meal];
    let made = 0;
    let tries = 0;
    const limit = Math.max(4000, target * 300);
    while (made < target && tries < limit) {
      tries += 1;
      const entry = drawEntry(spec, stream.rnd);
      if (entry && accept(meal, entry)) made += 1;
    }
  };

  const fillAny = (meal: MealKey, quota: number, maxTries: number): void => {
    const stream = streams[meal];
    let tries = 0;
    while (counts[meal] < quota && tries < maxTries) {
      tries += 1;
      const spec = drawSpec(stream);
      if (!spec) break;
      const entry = drawEntry(spec, stream.rnd);
      if (entry && accept(meal, entry)) tries = 0;
    }
  };

  // Pass 1: each format fills its own target share of the meal quota.
  const targets: Record<MealKey, number[]> = {} as Record<MealKey, number[]>;
  for (const meal of MEAL_ORDER) {
    const stream = streams[meal];
    targets[meal] = allocateTargets(stream.specs, meal, quotas[meal] ?? 0);
    for (let i = 0; i < stream.specs.length; i += 1) {
      if ((targets[meal][i] ?? 0) > 0) fillFormat(meal, stream.specs[i], targets[meal][i]);
    }
  }
  // Pass 2: a meal whose formats could not reach their targets draws freely from its boxes.
  for (const meal of MEAL_ORDER) {
    if (counts[meal] < quotas[meal]) fillAny(meal, quotas[meal], Math.max(400_000, (quotas[meal] || 1) * 600));
  }
  // Pass 3: top up to the total from whatever meal still has room (used when quotas are scaled).
  let progress = true;
  while (recipes.length < total && progress) {
    progress = false;
    for (const meal of MEAL_ORDER) {
      if (recipes.length >= total) break;
      const before = counts[meal];
      fillAny(meal, before + 1, 4000);
      if (counts[meal] > before) progress = true;
    }
  }
  return recipes;
}

export const GENERATED_RECIPES: Recipe[] = generateRecipes();