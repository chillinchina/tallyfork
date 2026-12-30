import type {
  GroceryItemView,
  NearbyResponse,
  PlanEvaluation,
  Settings,
  ShareItem,
  SharePayload,
  ShareStore,
} from '../../shared/types';
import {
  ALLERGEN_LABELS,
  APPETITE_LABELS,
  APPLIANCE_LABELS,
  DEAL_TYPE_LABELS,
  DIET_LABELS,
  MEAL_TYPE_LABELS,
} from '../../shared/types';
import { getStore } from '../../shared/stores';
import {
  budgetPeriodLabel,
  dealRequirementTexts,
  formatQty,
  money,
  packagesText,
  pluralize,
} from './format';

function dealTextFor(item: GroceryItemView): string | undefined {
  if (!item.dealApplied || !item.deal) return undefined;
  const requirements = dealRequirementTexts(item.deal);
  if (requirements.length) return requirements.join(' · ');
  return DEAL_TYPE_LABELS[item.deal.dealType];
}

function needTextFor(item: GroceryItemView): string {
  const need = `Need ${formatQty(item.needQty, item.unit)}`;
  if (item.boughtQty > item.needQty + 0.011) {
    const extra = item.extraQty > 0.011 ? ` (${formatQty(item.extraQty, item.unit)} extra)` : '';
    return `${need} · get ${formatQty(item.boughtQty, item.unit)}${extra}`;
  }
  return need;
}

export function budgetSentence(evaluation: PlanEvaluation, settings: Settings): string {
  const { budget } = evaluation;
  if (!budget.priced) {
    return `Budget is ${money(budget.budget)} ${budgetPeriodLabel(settings.budgetPeriod)}. This list could not be priced because no store option carries every item.`;
  }
  if (budget.over) {
    return `Budget is ${money(budget.budget)} ${budgetPeriodLabel(settings.budgetPeriod)}. This closest option is ${money(budget.shortfall)} over.`;
  }
  return `Under the ${money(budget.budget)} ${budgetPeriodLabel(settings.budgetPeriod)} budget by ${money(Math.max(0, budget.difference))}.`;
}

export function buildSharePayload(
  evaluation: PlanEvaluation,
  settings: Settings,
  zipInfo: NearbyResponse,
  checked: Record<string, boolean>,
): SharePayload {
  let itemCount = 0;
  let checkedCount = 0;
  const stores: ShareStore[] = evaluation.grocery.map((group) => {
    const store = getStore(group.storeId);
    return {
      storeId: group.storeId,
      name: store.name,
      monogram: store.monogram,
      color: store.color,
      total: group.total,
      sections: group.sections.map((section) => ({
        name: section.section,
        items: section.items.map((item): ShareItem => {
          itemCount += 1;
          const isChecked = Boolean(checked[item.key]);
          if (isChecked) checkedCount += 1;
          return {
            name: item.name,
            packageText: packagesText(item.packages),
            needText: needTextFor(item),
            total: item.total,
            regularTotal: item.regularTotal,
            dealText: dealTextFor(item),
            checked: isChecked,
          };
        }),
      })),
    };
  });

  return {
    title: 'Tallyfork grocery list',
    subtitle: `${settings.people} ${pluralize(settings.people, 'person', 'people')} · ${settings.days} ${pluralize(settings.days, 'day')} · ${settings.mealsPerDay} ${pluralize(settings.mealsPerDay, 'meal')} a day · ${APPETITE_LABELS[settings.appetite]} portions · ZIP ${zipInfo.zip}`,
    total: evaluation.total,
    saved: evaluation.totalSaved,
    budgetText: budgetSentence(evaluation, settings),
    dataMode: evaluation.dataMode,
    checkedCount,
    itemCount,
    stores,
    safetyNote:
      'Always check labels. Prices use public data (BLS averages, Whole Foods/Wegmans shelf medians, Open Prices observations) with estimates marked. Check the shelf price before you buy.',
    sharedAt: new Date().toISOString(),
  };
}

export function buildShareText(payload: SharePayload): string {
  const lines: string[] = [];
  lines.push('TALLYFORK GROCERY LIST');
  lines.push(payload.subtitle);
  lines.push('');
  lines.push(`Total: ${money(payload.total)}${payload.saved > 0.004 ? ` · Saved ${money(payload.saved)}` : ''}`);
  if (payload.budgetText) lines.push(payload.budgetText);
  if (payload.dataMode === 'estimate') {
    lines.push('ESTIMATES: Every price in this list is a reference estimate, not a store quote.');
  } else if (payload.dataMode === 'mixed') {
    lines.push('PRICES: Public price data with some items marked as estimates. Check shelf prices before you buy.');
  }
  lines.push('');

  for (const store of payload.stores) {
    lines.push(`== ${store.name.toUpperCase()} — ${money(store.total)} ==`);
    for (const section of store.sections) {
      lines.push(`-- ${section.name} --`);
      for (const item of section.items) {
        const parts = [`${item.checked ? '[x]' : '[ ]'} ${item.name}`];
        if (item.packageText) parts.push(item.packageText);
        if (item.needText) parts.push(item.needText);
        parts.push(money(item.total));
        if (item.regularTotal > item.total + 0.004) parts.push(`(was ${money(item.regularTotal)})`);
        lines.push(parts.join(' · '));
        if (item.dealText) lines.push(`   ↳ ${item.dealText}`);
      }
    }
    lines.push('');
  }
  if (payload.safetyNote) lines.push(payload.safetyNote);
  lines.push('Shared from Tallyfork.');
  return lines.join('\n');
}

/** Summary sent to the optional AI note service. Contains plan facts only. */
export function buildAiSummary(evaluation: PlanEvaluation, settings: Settings): string {
  const selected = evaluation.comparison.selected;
  const usedStores =
    selected?.storesUsed.map((id) => getStore(id).name).join(' + ') || 'selected stores';
  const dealsApplied = evaluation.grocery
    .flatMap((group) => group.sections.flatMap((section) => section.items))
    .filter((item) => item.dealApplied)
    .sort((a, b) => b.savings - a.savings)
    .slice(0, 4)
    .map((item) => item.name);
  const days = evaluation.days
    .map((day) => {
      const meals = day.slots
        .filter((view) => view.recipe)
        .map(
          (view) =>
            `${view.isLeftover ? 'leftover ' : ''}${MEAL_TYPE_LABELS[view.slot.mealType]} ${view.recipe?.name}`,
        )
        .join('; ');
      return `Day ${day.day + 1}: ${meals || 'no meals fit'}`;
    })
    .join('\n');
  const budgetLine = !evaluation.budget.priced
    ? `Budget ${money(evaluation.budget.budget)}; the list could not be priced because no store option carries every item.`
    : evaluation.budget.over
      ? `Budget ${money(evaluation.budget.budget)}; total ${money(evaluation.total)}; over by ${money(evaluation.budget.shortfall)} (closest option).`
      : `Budget ${money(evaluation.budget.budget)}; total ${money(evaluation.total)}; under by ${money(Math.max(0, evaluation.budget.difference))}.`;
  const favCuisines = settings.cuisines.length ? settings.cuisines.join(', ') : 'any';
  const diets = settings.diets.length ? settings.diets.map((diet) => DIET_LABELS[diet]).join(', ') : 'none';
  const allergies = settings.allergies.length
    ? settings.allergies.map((allergen) => ALLERGEN_LABELS[allergen]).join(', ')
    : 'none selected';
  const appliances = settings.appliances.length
    ? settings.appliances.map((appliance) => APPLIANCE_LABELS[appliance]).join(', ')
    : 'no appliances (no-cook only)';
  return [
    `Price data: public sources (BLS averages, Whole Foods/Wegmans medians, Open Prices observations) with labelled estimates. Grocery items with a real public price: ${evaluation.priceBasis.realItems} of ${evaluation.priceBasis.totalItems}; estimated: ${evaluation.priceBasis.estimateItems}.`,
    `Household: ${settings.people} people, ${settings.days} days, ${settings.mealsPerDay} meals per day, ${APPETITE_LABELS[settings.appetite].toLowerCase()} portions.`,
    budgetLine,
    `Shopping mode: ${selected?.kind === 'split' ? 'two-store split' : 'single store'} at ${usedStores}.`,
    `Diet: ${diets}. Allergens excluded: ${allergies}. Favorite cuisines: ${favCuisines}.`,
    `Appliances allowed: ${appliances}. Max total cooking time: ${settings.maxTime === 0 ? 'no limit' : `${settings.maxTime} minutes`}.`,
    `Leftover lunches reused: ${evaluation.leftoverCount}. Deals applied: ${evaluation.dealsUsed}. Total saved: ${money(evaluation.totalSaved)}.`,
    dealsApplied.length ? `Some sale ingredients: ${dealsApplied.join(', ')}.` : 'No sale ingredients were applied.',
    `Meals:\n${days}`,
  ].join('\n');
}
