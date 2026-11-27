import { calculateBudgetRange } from './budget.ts';

export interface TransitionInputs {
  savings: number | null;
  monthlySpend: number | null;
  directCost: number | null;
  lowMonths: number | null;
  highMonths: number | null;
  currentIncome: number | null;
  nextIncome: number | null;
}

export function calculateTransition(input: TransitionInputs) {
  const { savings, monthlySpend, directCost, lowMonths, highMonths, currentIncome, nextIncome } = input;
  const validWindow = lowMonths !== null && highMonths !== null && highMonths >= lowMonths;
  const leaveCosts = validWindow && directCost !== null && monthlySpend !== null
    ? [directCost + lowMonths * monthlySpend, directCost + highMonths * monthlySpend] as const
    : null;
  const incomeChange = currentIncome !== null && nextIncome !== null ? nextIncome - currentIncome : null;
  const postHireSurplus = nextIncome !== null && monthlySpend !== null ? nextIncome - monthlySpend : null;
  const recovery = (cost: number) => {
    if (nextIncome === null || monthlySpend === null) return null;
    if (cost === 0) return 0;
    return postHireSurplus !== null && postHireSurplus > 0 ? Math.ceil(cost / postHireSurplus) : null;
  };

  return {
    validWindow,
    stay: directCost !== null && savings !== null ? calculateBudgetRange(directCost, directCost, savings) : null,
    leave: leaveCosts && savings !== null ? calculateBudgetRange(...leaveCosts, savings) : null,
    leaveCosts,
    incomeChange,
    postHireSurplus,
    stayRecovery: directCost !== null ? recovery(directCost) : null,
    leaveRecovery: leaveCosts ? leaveCosts.map(recovery) : null,
  };
}
