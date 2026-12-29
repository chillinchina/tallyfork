import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Check,
  ChefHat,
  Clock,
  Link2,
  MapPin,
  MousePointer2,
  Pause,
  Play,
  Repeat2,
  Share2,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Tag,
  Wallet,
} from 'lucide-react';
import { CLASSIC_RECIPES_COUNT, GENERATED_RECIPES_COUNT, RECIPES, RECIPE_BY_ID } from '../../shared/recipes';
import { DEFAULT_SETTINGS, DEFAULT_STORES, createPlanContext } from '../../shared/planner';
import { RECIPE_PICTURES, type Recipe } from '../../shared/types';
import { STORES } from '../../shared/stores';
import { INGREDIENTS } from '../../shared/catalog';
import { money } from '../lib/format';
import { cx, DataBadge, Logo, RecipePhoto, StoreTile } from '../components/Ui';
import {
  ContourField,
  CountUp,
  DishTrail,
  EmergeHeadline,
  FoodCompare,
  SatinOrbLoader,
  type EffectDish,
} from '../components/Effects';

type HomePageProps = { onSignUp: () => void; onSignIn: () => void };

const RECIPE_TOTAL = RECIPES.length;
const CLASSIC_COUNT = CLASSIC_RECIPES_COUNT;
const GENERATED_COUNT = GENERATED_RECIPES_COUNT;
const PHOTO_COUNT = RECIPE_PICTURES.length;
const STORE_COUNT = STORES.length;
const INGREDIENT_COUNT = INGREDIENTS.length;

const SLOT_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

const HERO_MEALS: Array<{ id: string; slot: string }> = [
  { id: 'veggie_egg_scramble', slot: 'breakfast' },
  { id: 'chicken_burrito_bowl', slot: 'lunch' },
  { id: 'sheet_pan_lemon_chicken', slot: 'dinner' },
];

const DAY_MEALS: Array<{ id: string; slot: string }> = [
  { id: 'banana_pancakes', slot: 'breakfast' },
  { id: 'white_bean_tomato_salad', slot: 'lunch' },
  { id: 'creamy_tomato_spinach_pasta', slot: 'dinner' },
  { id: 'hummus_plate', slot: 'snack' },
];

const RIBBON_IDS = [
  'banana_pancakes',
  'chickpea_breakfast_hash',
  'greek_yogurt_parfait',
  'chicken_burrito_bowl',
  'tomato_soup_grilled_cheese',
  'caprese_pasta_salad',
  'sheet_pan_lemon_chicken',
  'classic_beef_tacos',
  'creamy_tomato_spinach_pasta',
  'thai_coconut_veg_curry',
  'air_fryer_salmon_broccoli',
  'mushroom_barley_pilaf',
  'lemon_orzo_chickpeas',
  'hummus_plate',
];

const TRAIL_DISHES: EffectDish[] = [
  { photo: 'pancakes', alt: 'A stack of pancakes with butter, syrup, blueberries, and banana slices' },
  { photo: 'grain_bowl', alt: 'A quinoa bowl with chickpeas, sweet potato, avocado, spinach, and tahini dressing' },
  {
    photo: 'lemon_chicken_sheet_pan',
    alt: 'Roasted chicken legs with potatoes, green beans, lemon, and rosemary on a sheet pan',
  },
  { photo: 'tacos', alt: 'Three soft tacos with black beans, avocado, and cilantro on a wooden board' },
  { photo: 'skillet_pasta', alt: 'Orzo with chickpeas, tomatoes, spinach, and lemon in a white skillet' },
  { photo: 'curry', alt: 'Chickpea and vegetable curry with rice and flatbread' },
];

// Compare foods: a sloppy pasta dinner priced as Spaghetti with Turkey Meat Sauce,
// swapped for a good pasta priced as Creamy Tomato Spinach Pasta.
const BEFORE_ID = 'turkey_meat_sauce_spaghetti';
const AFTER_ID = 'creamy_tomato_spinach_pasta';
const SWAP_FROM_ID = 'sheet_pan_lemon_chicken';
const SWAP_TO_ID = 'creamy_tomato_spinach_pasta';

const BEFORE_NAME = 'Sloppy pasta';
const AFTER_NAME = 'Good pasta';
const BEFORE_ALT = 'Overcooked spaghetti clumped in a thin tomato sauce in a plain white bowl';
const AFTER_ALT = 'Creamy tomato spinach penne with fresh basil and parmesan in a white bowl';

const STORE_SPOTLIGHT = ['heb', 'whole_foods', 'trader_joes', 'target', 'sprouts'];

const GROCERY_SAMPLE = [
  { label: 'Black beans', qty: '2 cans', done: true },
  { label: 'Baby spinach', qty: '1 bag', done: true },
  { label: 'Chicken thighs', qty: '2 lb', done: false },
  { label: 'Corn tortillas', qty: '1 pack', done: false },
];

function recipeName(id: string): string {
  return RECIPE_BY_ID[id]?.name ?? 'Recipe';
}

function stop(isPaused: boolean) {
  return isPaused ? 'is-paused' : undefined;
}

export function HomePage({ onSignUp, onSignIn }: HomePageProps) {
  const [tickerPaused, setTickerPaused] = useState(false);

  // Prices on this page come from the same public price snapshot the planner uses.
  const cost = useMemo(() => {
    const ctx = createPlanContext(DEFAULT_SETTINGS, DEFAULT_STORES, new Date(), 1);
    return (id: string) => ctx.recipeCostPerServing(id);
  }, []);

  const heroTotal = HERO_MEALS.reduce((sum, meal) => sum + cost(meal.id), 0);
  const dayTotal = DAY_MEALS.reduce((sum, meal) => sum + cost(meal.id), 0);
  const beforeCost = cost(BEFORE_ID);
  const afterCost = cost(AFTER_ID);
  const compareSave = Math.max(0, beforeCost - afterCost);
  const swapFromCost = cost(SWAP_FROM_ID);
  const swapToCost = cost(SWAP_TO_ID);
  const swapSave = Math.max(0, swapFromCost - swapToCost);

  const ribbon = RIBBON_IDS.map((id) => {
    const recipe = RECIPE_BY_ID[id];
    return recipe ? { id, name: recipe.name, cost: cost(id), recipe } : null;
  }).filter((item): item is { id: string; name: string; cost: number; recipe: Recipe } => item !== null);

  return (
    <div className="home-page" id="top">
      <a className="skip-link" href="#home-main">
        Skip to main content
      </a>

      <header className="home-top">
        <div className="home-top-inner">
          <a className="home-logo" href="#top" aria-label="Tallyfork — back to top">
            <Logo />
          </a>
          <nav className="home-nav" aria-label="Homepage sections">
            <a href="#features">Features</a>
            <a href="#compare">Compare foods</a>
            <a href="#how">How it works</a>
            <a href="#recipes">Recipe box</a>
            <a href="#data">Data</a>
          </nav>
          <div className="home-top-actions">
            <button type="button" className="btn btn--quiet home-signin" onClick={onSignIn}>
              Sign in
            </button>
            <button type="button" className="btn btn--primary home-start" onClick={onSignUp}>
              Get started
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main id="home-main">
        <section className="home-hero">
          <div className="home-hero-bg" aria-hidden="true">
            <ContourField />
          </div>
          <div className="home-hero-grid">
            <div className="home-hero-copy">
              <p className="eyebrow eyebrow--light">
                <Wallet size={14} aria-hidden="true" />
                Meal plans that add up
              </p>
              <div className="home-hero-title">
                <EmergeHeadline />
              </div>
              <p className="home-hero-lede">
                Tallyfork builds your week of meals, the recipes for each one, and a priced grocery list around your
                budget, your kitchen, and this week&apos;s deals. Real public prices, estimates always marked, no Kroger
                key ever.
              </p>
              <div className="home-hero-ctas">
                <button type="button" className="btn btn--primary btn--xl" onClick={onSignUp}>
                  Build my free plan
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
                <a className="btn btn--outline-light btn--xl" href="#how">
                  See how it works
                  <ArrowDown size={17} aria-hidden="true" />
                </a>
              </div>
              <ul className="home-hero-points" aria-label="Good to know">
                <li>
                  <Check size={14} aria-hidden="true" /> Free
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> No card
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> No Kroger key
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> Account stays in this browser
                </li>
              </ul>
            </div>

            <aside className="home-hero-card" aria-label="Sample day of a Tallyfork plan">
              <div className="home-ticket-top">
                <div>
                  <span className="home-ticket-kicker">Sample plan</span>
                  <h2>Your day, priced</h2>
                </div>
                <span className="home-ticket-stamp">
                  <CalendarDays size={14} aria-hidden="true" />
                  Day 1
                </span>
              </div>
              <ul className="home-meal-rows">
                {HERO_MEALS.map((meal) => {
                  const recipe = RECIPE_BY_ID[meal.id];
                  if (!recipe) return null;
                  return (
                    <li key={meal.id} className="home-meal-row">
                      <RecipePhoto recipe={recipe} size="thumb" />
                      <div className="home-meal-copy">
                        <span className="home-meal-slot">{SLOT_LABELS[meal.slot]}</span>
                        <strong>{recipe.name}</strong>
                      </div>
                      <span className="home-meal-price">{money(cost(meal.id))}</span>
                    </li>
                  );
                })}
              </ul>
              <div className="home-ticket-foot">
                <span>
                  <Clock size={14} aria-hidden="true" /> 3 meals · 1 priced list
                </span>
                <strong>{money(heroTotal)}</strong>
              </div>
              <p className="home-ticket-note">
                Cost per serving, estimated from public price data at a default pick of stores.
              </p>
            </aside>
          </div>
        </section>

        <div
          className={cx('home-ribbon', stop(tickerPaused))}
          role="group"
          aria-label="Sample recipes with estimated cost per serving"
        >
          <div className="home-ribbon-track">
            {[0, 1].map((copy) => (
              <ul className="home-ribbon-list" key={copy} aria-hidden={copy === 1 ? 'true' : undefined}>
                {ribbon.map((item) => (
                  <li key={`${copy}-${item.id}`}>
                    <RecipePhoto recipe={item.recipe} size="thumb" />
                    <span className="home-ribbon-name">{item.name}</span>
                    <span className="home-ribbon-price">{money(item.cost)}</span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
          <button
            type="button"
            className="home-ribbon-toggle"
            aria-pressed={tickerPaused}
            aria-label={tickerPaused ? 'Play the recipe ticker' : 'Pause the recipe ticker'}
            onClick={() => setTickerPaused((value) => !value)}
          >
            {tickerPaused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          </button>
        </div>

        <section className="home-section home-stats" aria-labelledby="home-stats-title">
          <div className="home-wrap home-stats-grid">
            <div className="home-stat-lead">
              <p className="eyebrow">The recipe box</p>
              <div className="home-stat-big" aria-hidden="true">
                <CountUp value={RECIPE_TOTAL} />
              </div>
              <h2 id="home-stats-title" className="home-stat-title">
                <span className="sr-only">{RECIPE_TOTAL.toLocaleString('en-US')} </span>recipes, every one with a photo
                and steps
              </h2>
              <p>
                {CLASSIC_COUNT} are hand-written classics from the Tallyfork kitchen. {GENERATED_COUNT.toLocaleString('en-US')}{' '}
                are original recipes built from the same ingredient list, so every one can be priced and filtered.
              </p>
            </div>
            <dl className="home-stats-mini">
              <div className="home-stat-mini">
                <dt>Classic recipes</dt>
                <dd>
                  <div className="home-stat-mini-number">
                    <CountUp value={CLASSIC_COUNT} />
                  </div>
                  <span>Hand-written, with pantry-friendly steps</span>
                </dd>
              </div>
              <div className="home-stat-mini">
                <dt>Dish photos</dt>
                <dd>
                  <div className="home-stat-mini-number">
                    <CountUp value={PHOTO_COUNT} />
                  </div>
                  <span>One original photo for each dish style</span>
                </dd>
              </div>
              <div className="home-stat-mini">
                <dt>Stores</dt>
                <dd>
                  <div className="home-stat-mini-number">
                    <CountUp value={STORE_COUNT} />
                  </div>
                  <span>Pick the ones near your ZIP code</span>
                </dd>
              </div>
              <div className="home-stat-mini">
                <dt>Tracked ingredients</dt>
                <dd>
                  <div className="home-stat-mini-number">
                    <CountUp value={INGREDIENT_COUNT} />
                  </div>
                  <span>Each with a real price or a marked estimate</span>
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="home-section" id="features" aria-labelledby="home-features-title">
          <div className="home-wrap">
            <div className="home-head">
              <p className="eyebrow">What&apos;s inside</p>
              <h2 id="home-features-title">Everything for dinner, in one place.</h2>
              <p className="home-head-sub">
                From the first question about your budget to the last item in the cart. No spreadsheets, no coupons
                folder, no guesswork.
              </p>
            </div>

            <div className="home-bento">
              <article className="home-card home-card--plan">
                <div className="home-card-copy">
                  <span className="home-card-icon" aria-hidden="true">
                    <CalendarDays size={20} />
                  </span>
                  <h3>A week planned around real life</h3>
                  <p>
                    Tell Tallyfork your budget, household, kitchen, and food rules. It builds a day-by-day plan with
                    leftovers built in, then re-prices it when your stores, prices, or settings change.
                  </p>
                </div>
                <div className="home-day" role="group" aria-label="Sample plan day with four meals">
                  <div className="home-day-head">
                    <span>
                      <span className="home-day-tag">Day 1</span> 4 meals
                    </span>
                    <strong>{money(dayTotal)}</strong>
                  </div>
                  <ul>
                    {DAY_MEALS.map((meal) => {
                      const recipe = RECIPE_BY_ID[meal.id];
                      if (!recipe) return null;
                      return (
                        <li key={meal.id}>
                          <RecipePhoto recipe={recipe} size="thumb" />
                          <span className="home-day-slot">{SLOT_LABELS[meal.slot]}</span>
                          <span className="home-day-name">{recipe.name}</span>
                          <span className="home-day-price">{money(cost(meal.id))}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </article>

              <article className="home-card home-card--prices">
                <div className="home-card-copy">
                  <span className="home-card-icon" aria-hidden="true">
                    <ShieldCheck size={20} />
                  </span>
                  <h3>Real prices, marked estimates</h3>
                  <p>
                    Prices come from public data: U.S. BLS averages, Whole Foods and Wegmans shelf medians, and Open
                    Prices shelf observations. Anything without a public price gets a clear Estimate tag.
                  </p>
                </div>
                <div className="home-price-notes">
                  <div className="home-price-note">
                    <DataBadge mode="real" />
                    <span>BLS averages, shelf medians, shelf observations</span>
                  </div>
                  <div className="home-price-note">
                    <DataBadge mode="estimate" />
                    <span>No public price? The item is tagged, never hidden</span>
                  </div>
                  <div className="home-price-foot">
                    <Check size={14} aria-hidden="true" /> No Kroger account or API key
                  </div>
                </div>
              </article>

              <article className="home-card">
                <div className="home-card-copy">
                  <span className="home-card-icon" aria-hidden="true">
                    <Repeat2 size={20} />
                  </span>
                  <h3>Swap for cheaper or faster</h3>
                  <p>
                    Swap any meal in one tap, or let Tallyfork rework the whole plan. A guard keeps the total from
                    creeping up when prices or stores change.
                  </p>
                </div>
                <div className="home-swap" role="group" aria-label="Example swap that lowers the cost of one serving">
                  <div className="home-swap-row">
                    <span>{recipeName(SWAP_FROM_ID)}</span>
                    <strong>{money(swapFromCost)}</strong>
                  </div>
                  <div className="home-swap-arrow" aria-hidden="true">
                    <ArrowDown size={15} />
                  </div>
                  <div className="home-swap-row home-swap-row--after">
                    <span>{recipeName(SWAP_TO_ID)}</span>
                    <strong>{money(swapToCost)}</strong>
                  </div>
                  <div className="home-swap-save">
                    <Sparkles size={14} aria-hidden="true" /> Save {money(swapSave)} a serving
                  </div>
                </div>
              </article>

              <article className="home-card">
                <div className="home-card-copy">
                  <span className="home-card-icon" aria-hidden="true">
                    <ShoppingBasket size={20} />
                  </span>
                  <h3>A list that knows your aisles</h3>
                  <p>
                    Your grocery list groups by store and aisle, adds up amounts, and ticks off as you shop. Leftovers
                    that cover next-day lunch come off the list too.
                  </p>
                </div>
                <ul className="home-grocery" aria-label="Sample grocery list items">
                  {GROCERY_SAMPLE.map((item) => (
                    <li key={item.label} className={cx(item.done && 'is-done')}>
                      <span className="home-grocery-box" aria-hidden="true">
                        {item.done ? <Check size={13} strokeWidth={3} /> : null}
                      </span>
                      <span className="home-grocery-name">{item.label}</span>
                      <span className="home-grocery-qty">{item.qty}</span>
                      <span className="sr-only">{item.done ? '(checked off)' : '(still needed)'}</span>
                    </li>
                  ))}
                </ul>
              </article>

              <article className="home-card home-card--deals">
                <div className="home-card-copy">
                  <span className="home-card-icon" aria-hidden="true">
                    <Tag size={20} />
                  </span>
                  <h3>Deals worth a detour</h3>
                  <p>
                    See public weekly ads and local price drops from your stores, and where each deal lands in your
                    plan.
                  </p>
                </div>
                <div className="home-deals">
                  <div className="home-deal-tiles" aria-hidden="true">
                    {STORE_SPOTLIGHT.map((storeId) => (
                      <StoreTile key={storeId} storeId={storeId} size="md" />
                    ))}
                  </div>
                  <div className="home-deal-chips">
                    <span className="home-deal-chip">Weekly ad</span>
                    <span className="home-deal-chip home-deal-chip--drop">Price drop</span>
                    <span className="home-deal-chip">Matched to your plan</span>
                  </div>
                </div>
              </article>

              <article className="home-card home-card--share">
                <div className="home-card-copy">
                  <span className="home-card-icon" aria-hidden="true">
                    <Share2 size={20} />
                  </span>
                  <h3>Share the list with anyone</h3>
                  <p>
                    Send your plan and grocery list as a public link. The person who gets it needs no account to open
                    it. Good for splitting the shop with a partner, roommate, or family.
                  </p>
                </div>
                <div className="home-share" aria-hidden="true">
                  <div className="home-share-link">
                    <Link2 size={16} />
                    <span>Share link</span>
                    <code>#share=…</code>
                  </div>
                  <div className="home-share-preview">
                    <span className="home-share-avatar">A</span>
                    <div>
                      <strong>Shared 7-day plan</strong>
                      <small>Plan · Grocery list · Opens for anyone</small>
                    </div>
                    <span className="home-share-open">View</span>
                  </div>
                </div>
                <p className="home-card-foot">
                  <ShieldCheck size={15} aria-hidden="true" />
                  Allergies, diets, dislikes, and pantry staples are respected by every recipe, swap, and suggestion.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="home-section home-compare" id="compare" aria-labelledby="home-compare-title">
          <div className="home-wrap">
            <div className="home-head home-head--split">
              <div>
                <p className="eyebrow">
                  <MousePointer2 size={13} aria-hidden="true" />
                  Compare foods
                </p>
                <h2 id="home-compare-title">Sloppy pasta. Good pasta. Drag to compare.</h2>
              </div>
              <p className="home-head-sub">
                Same plan slot, a much better dinner for less. Slide the golden handle to see what changes when
                Tallyfork swaps a sloppy pasta for a good one that fits your filters.
              </p>
            </div>

            <div className="home-compare-grid">
              <div className="home-compare-stage">
                <FoodCompare
                  before={{
                    photo: 'sloppy_pasta',
                    dir: 'compare',
                    alt: BEFORE_ALT,
                    label: BEFORE_NAME,
                  }}
                  after={{
                    photo: 'good_pasta',
                    dir: 'compare',
                    alt: AFTER_ALT,
                    label: AFTER_NAME,
                  }}
                />
                <span className="home-compare-tag home-compare-tag--before" aria-hidden="true">
                  Before
                </span>
                <span className="home-compare-tag home-compare-tag--after" aria-hidden="true">
                  After
                </span>
              </div>

              <div className="home-compare-side">
                <div className="home-compare-dish home-compare-dish--before">
                  <span className="home-compare-step">Before</span>
                  <strong>{BEFORE_NAME}</strong>
                  <span className="home-compare-cost">
                    {money(beforeCost)} <small>a serving</small>
                  </span>
                </div>
                <div className="home-compare-arrow" aria-hidden="true">
                  <ArrowDown size={16} />
                </div>
                <div className="home-compare-dish home-compare-dish--after">
                  <span className="home-compare-step">After</span>
                  <strong>{AFTER_NAME}</strong>
                  <span className="home-compare-cost">
                    {money(afterCost)} <small>a serving</small>
                  </span>
                </div>
                <div className="home-compare-save">
                  <Sparkles size={16} aria-hidden="true" />
                  <span>
                    <strong>Save {money(compareSave)}</strong> on every plate
                  </span>
                </div>
                <ul className="home-compare-hints">
                  <li>
                    <MousePointer2 size={14} aria-hidden="true" /> Drag the handle, or tap the photo to move the divider.
                  </li>
                  <li>
                    <ArrowRight size={14} aria-hidden="true" /> With a keyboard: tab to the divider and use the arrow
                    keys.
                  </li>
                </ul>
                <button type="button" className="inline-link link-btn home-compare-link" onClick={onSignUp}>
                  Compare swaps in your own plan
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
            <p className="home-compare-fine">
              Cost per serving for a default pick of stores, from the same public price snapshot the planner uses. The
              sloppy pasta is priced as Spaghetti with Turkey Meat Sauce and the good pasta as Creamy Tomato Spinach
              Pasta. Your plan is priced for your ZIP code and your stores.
            </p>
          </div>
        </section>

        <section className="home-section home-how-wrap" id="how" aria-labelledby="home-how-title">
          <div className="home-wrap">
            <div className="home-how">
              <div className="home-how-bg" aria-hidden="true">
                <ContourField />
              </div>
              <div className="home-how-orb-col">
                <SatinOrbLoader className="home-orb" />
                <p className="home-how-orb-caption">
                  This is the orb you will see while Tallyfork builds your plan.
                </p>
              </div>
              <div className="home-how-copy">
                <p className="eyebrow eyebrow--light">
                  <Sparkles size={13} aria-hidden="true" />
                  How it works
                </p>
                <h2 id="home-how-title">From an empty fridge to a full week in three steps.</h2>
                <ol className="home-steps">
                  <li>
                    <span className="home-step-num" aria-hidden="true">
                      1
                    </span>
                    <div>
                      <h3>Answer six quick questions</h3>
                      <p>
                        Who you cook for, your budget, your stores and ZIP code, your kitchen, your food rules, and what
                        is already in your pantry. About a minute.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="home-step-num" aria-hidden="true">
                      2
                    </span>
                    <div>
                      <h3>Get your plan and priced list</h3>
                      <p>
                        Tallyfork builds the day-by-day plan, picks recipes that fit your rules, and prices every item
                        at your stores.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="home-step-num" aria-hidden="true">
                      3
                    </span>
                    <div>
                      <h3>Swap, share, and shop</h3>
                      <p>
                        Swap meals for cheaper or faster picks. Share the list to your phone or your household. Tick
                        items off in the store.
                      </p>
                    </div>
                  </li>
                </ol>
                <div className="home-how-cta">
                  <button type="button" className="btn btn--butter btn--xl" onClick={onSignUp}>
                    Start my free plan
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                  <span>Takes about a minute.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="home-section home-recipes" id="recipes" aria-labelledby="home-recipes-title">
          <div className="home-wrap">
            <div className="home-head home-head--split">
              <div>
                <p className="eyebrow">
                  <ChefHat size={13} aria-hidden="true" />
                  The recipe box
                </p>
                <h2 id="home-recipes-title">Sweep your cursor. Meet dinner.</h2>
              </div>
              <p className="home-head-sub">
                Dish photos follow your pointer across the panel. Arrow keys place photos too, and Escape clears
                them. Every recipe opens with full steps, times, and a cost per serving.
              </p>
            </div>
            <div className="home-trail-frame">
              <DishTrail dishes={TRAIL_DISHES} className="home-trail" name="A trail of dish photos from the recipe box" />
              <span className="home-trail-hint" aria-hidden="true">
                <MousePointer2 size={14} className="home-trail-hint-mouse" />
                <span className="home-trail-hint-mouse">Move your cursor across the photos</span>
                <span className="home-trail-hint-touch">A few dishes from the recipe box</span>
              </span>
            </div>
            <div className="home-recipes-foot">
              <p>
                <strong>{PHOTO_COUNT} dish photos.</strong> {RECIPE_TOTAL.toLocaleString('en-US')} recipes to cook from,
                from {CLASSIC_COUNT} hand-written classics to {GENERATED_COUNT.toLocaleString('en-US')} originals.
              </p>
              <button type="button" className="btn btn--ink" onClick={onSignUp}>
                Open the full recipe box
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        <section className="home-section home-data" id="data" aria-labelledby="home-data-title">
          <div className="home-wrap">
            <div className="home-head">
              <p className="eyebrow">Data and trust</p>
              <h2 id="home-data-title">Honest numbers, in the open.</h2>
              <p className="home-head-sub">
                A meal plan is only useful if you can trust the total. Here is how Tallyfork gets its numbers, and where
                your data lives.
              </p>
            </div>
            <div className="home-trust-grid">
              <article className="home-trust">
                <span className="home-trust-icon" aria-hidden="true">
                  <ShieldCheck size={20} />
                </span>
                <h3>Public price data, no keys</h3>
                <p>
                  U.S. BLS averages, Whole Foods and Wegmans shelf medians, Open Prices shelf observations, and public
                  weekly ads. No Kroger account or API key is needed.
                </p>
              </article>
              <article className="home-trust">
                <span className="home-trust-icon" aria-hidden="true">
                  <Tag size={20} />
                </span>
                <h3>Estimates are marked</h3>
                <p>
                  When an ingredient has no public price, Tallyfork uses an estimate and tags it. An estimate is never
                  shown as a real shelf price.
                </p>
              </article>
              <article className="home-trust">
                <span className="home-trust-icon" aria-hidden="true">
                  <MapPin size={20} />
                </span>
                <h3>Your stores, your ZIP</h3>
                <p>
                  Pick the stores near you. Plans are priced for your store picks, deals are matched to them, and a
                  cheaper-plan guard keeps the total in line.
                </p>
              </article>
              <article className="home-trust">
                <span className="home-trust-icon" aria-hidden="true">
                  <Wallet size={20} />
                </span>
                <h3>Account stays in this browser</h3>
                <p>
                  Tallyfork is a static site with no account server. Your name, email, and hashed password are saved on
                  this device only. Shared links open for anyone, with no sign-in.
                </p>
              </article>
            </div>
            <div className="home-trust-strip">
              <span>
                <DataBadge mode="mixed" /> Real prices and estimates, side by side
              </span>
              <span>
                <Check size={15} aria-hidden="true" /> No card. No trial. Free to use.
              </span>
            </div>
          </div>
        </section>

        <section className="home-section home-final-wrap" aria-labelledby="home-final-title">
          <div className="home-wrap">
            <div className="home-final">
              <div className="home-final-bg" aria-hidden="true">
                <ContourField />
              </div>
              <div className="home-final-copy">
                <p className="eyebrow eyebrow--light">
                  <Wallet size={13} aria-hidden="true" />
                  Your week starts here
                </p>
                <h2 id="home-final-title">Ready to see what your week costs?</h2>
                <p>
                  Create a free account, answer six quick questions, and get your first plan and priced grocery list in
                  about a minute.
                </p>
                <div className="home-final-ctas">
                  <button type="button" className="btn btn--primary btn--xl" onClick={onSignUp}>
                    Build my free plan
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                  <button type="button" className="btn btn--outline-light btn--xl" onClick={onSignIn}>
                    Sign in instead
                  </button>
                </div>
                <p className="home-final-fine">
                  Free · No card · No Kroger key · Account stays in this browser
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-wrap home-footer-inner">
          <div className="home-footer-brand">
            <Logo />
            <p>Meal plans that add up.</p>
            <nav className="home-footer-nav" aria-label="Footer">
              <a href="#features">Features</a>
              <a href="#compare">Compare foods</a>
              <a href="#how">How it works</a>
              <a href="#recipes">Recipe box</a>
              <a href="#data">Data</a>
            </nav>
          </div>
          <div className="home-footer-fine">
            <p>
              Prices and totals are estimates from public data and may differ in store. Dish photos are original images
              made for Tallyfork. The recipe box holds {RECIPE_TOTAL.toLocaleString('en-US')} recipes, {PHOTO_COUNT} dish
              photos, and {INGREDIENT_COUNT} tracked ingredients across {STORE_COUNT} stores.
            </p>
            <p>
              Satin Orb, Inward Contours, Before/After Compare, Odometer Counter, Elastic Image Trail, and Wordmorrow are
              visual effects from{' '}
              <a href="https://tweakit.ai/en/" target="_blank" rel="noreferrer noopener">
                Tweakit
              </a>
              .
            </p>
            <p className="home-footer-copy">© 2026 Tallyfork · Plan · Swap · Shop · Save</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
