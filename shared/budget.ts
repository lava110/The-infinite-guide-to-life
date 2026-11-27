import type { VerifiedPath } from '../src/data/schema.ts';

export const BUDGET_STATUS_LABEL = {
  feasible: '可行',
  low_cost_only: '仅低成本情景可行',
  insufficient: '资金不足',
} as const;

export function calculatePathBudget(
  path: VerifiedPath,
  budgetCny: number,
  monthlyFamilyBurn: number,
  additionalBurnCny = 0,
) {
  const { total_min, total_max } = path.track_a_hard_facts.official_zero_markup_cost_cny;
  const familyPrepBurnCny = path.pk_profile.prep_months * monthlyFamilyBurn;
  return calculateBudgetRange(
    total_min + familyPrepBurnCny + additionalBurnCny,
    total_max + familyPrepBurnCny + additionalBurnCny,
    budgetCny,
  );
}

export function calculateBudgetRange(lowCny: number, highCny: number, budgetCny: number) {
  const scenario = (costCny: number) => {
    const requiredCny = Math.round(costCny);
    return { requiredCny, gapCny: Math.max(0, requiredCny - budgetCny) };
  };

  const low = scenario(lowCny);
  const high = scenario(highCny);
  const status: keyof typeof BUDGET_STATUS_LABEL =
    low.gapCny > 0 ? 'insufficient' : high.gapCny > 0 ? 'low_cost_only' : 'feasible';

  return { low, high, status };
}

export type PathBudget = ReturnType<typeof calculatePathBudget>;
