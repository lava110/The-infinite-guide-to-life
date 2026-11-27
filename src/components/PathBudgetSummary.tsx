import { BUDGET_STATUS_LABEL, type PathBudget } from '../../shared/budget.ts';

const statusColors = {
  feasible: 'text-emerald-300',
  low_cost_only: 'text-amber-300',
  insufficient: 'text-rose-400',
};

const lightStatusColors = {
  feasible: 'text-emerald-800',
  low_cost_only: 'text-amber-800',
  insufficient: 'text-rose-800',
};

export function PathBudgetSummary({ budget, light = false }: { budget: PathBudget; light?: boolean }) {
  return (
    <div className="space-y-0.5 tabular-nums">
      <div className={`font-bold ${(light ? lightStatusColors : statusColors)[budget.status]}`}>
        {BUDGET_STATUS_LABEL[budget.status]}
      </div>
      <div>乐观需 ¥{budget.low.requiredCny.toLocaleString()} · 缺口 ¥{budget.low.gapCny.toLocaleString()}</div>
      <div>保守需 ¥{budget.high.requiredCny.toLocaleString()} · 缺口 ¥{budget.high.gapCny.toLocaleString()}</div>
    </div>
  );
}
