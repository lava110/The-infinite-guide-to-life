import { calculatePathBudget } from '../../shared/budget.ts';
import type { TransitionOption } from '../../server/transitionService.ts';
import { getEffectiveStatusLight, type VerifiedPath } from '../data/schema';
import { availabilityLabels, type SavedTransitionEvaluation } from './TransitionExplorer';

export type MarketComparisons = Record<string, TransitionOption>;

const eligibilityText = { eligible: '符合', ineligible: '不符合', pending: '缺失条件待确认' };
const amount = (v: number | null) => v === null ? "待填写" : "¥" + v.toLocaleString("zh-CN");
const gap = (budget: ReturnType<typeof calculatePathBudget>) =>
  `乐观 ¥${budget.low.gapCny.toLocaleString()} · 保守 ¥${budget.high.gapCny.toLocaleString()}`;

export function CrossPathComparison({ onEdit, onRemove, ids, paths, market, evaluations, savings, burn }: {
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  ids: string[];
  paths: VerifiedPath[];
  market: MarketComparisons;
  evaluations: Record<string, SavedTransitionEvaluation>;
  savings: number;
  burn: number;
}) {
  if (!ids.some((id) => market[id])) return null;

  const columns = ids.flatMap((id) => {
    const option = market[id];
    if (option) {
      const saved = evaluations[id];
      const cashflow = saved?.evaluation.cashflow;
      return [{
        id, title: option.path.title,
        cycle: cashflow?.validWindow ? `空窗 ${saved.input.lowMonths}–${saved.input.highMonths} 月（用户自填）` : '转岗周期待核验',
        budget: [
          `在职尝试 · ${cashflow?.stay ? gap(cashflow.stay) : '待填写'}`,
          `先离职 · ${cashflow?.leave ? gap(cashflow.leave) : '待填写'}`,
          ...(saved ? [`最近保存 · 备用金 ${amount(saved.input.savings)}，月支出 ${amount(saved.input.monthlySpend)}，直接费用 ${amount(saved.input.directCost)}`] : []),
        ],
        risk: option.path.risk,
        verification: `${availabilityLabels[option.availability]} · 通用经历${saved ? eligibilityText[saved.evaluation.eligibility.status] : '待评估'}` + (saved?.evaluation.samples.map(sample => ` · 样例 ${sample.requisition} ${eligibilityText[sample.eligibility.status]}`).join('') ?? ''),
      }];
    }

    const path = paths.find((candidate) => candidate.path_id === id && candidate.pk_arena === 'ADULT_PK');
    if (!path) return [];
    const status = getEffectiveStatusLight(path);
    const { min, max } = path.track_a_hard_facts.prep_duration_days;
    return [{
      id, title: path.pk_profile.short_name,
      cycle: `准备期 ${min}–${max} 天`,
      budget: [gap(calculatePathBudget(path, savings, burn)), `准备期 · 官方费用 + ${path.pk_profile.prep_months} 月 × 月耗 ${amount(burn)}，扣除当前备用金 ${amount(savings)}`],
      risk: path.track_b_reality_slice.deal_breakers[0] ?? '详见路径台账',
      verification: status.effectiveLight === 'GREEN' ? '已核验' : '政策/链接待复核，请以官方门户最新公告为准',
    }];
  });

  return (
    <section className="rounded-2xl border border-slate-700 bg-slate-900 p-4 sm:p-6">
      <h3 className="text-lg font-bold text-white">跨类路径对比</h3>
      <p className="mt-2 text-sm text-slate-300">比较前请核对各列备用金和月支出。窄屏可左右滑动表格。</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[38rem] table-fixed text-left text-sm text-slate-200">
          <thead><tr><th scope="col" className="w-24 p-2">指标</th>
            {columns.map((column) => <th key={column.id} scope="col" className="p-2 text-amber-200">{column.title}</th>)}
          </tr></thead>
          <tbody className="[&_td]:p-2 [&_th]:p-2 [&_tr]:border-t [&_tr]:border-slate-700 [&_td]:align-top">
            <tr><th scope="row">操作</th>{columns.map(({id, title}) => <td key={id}>
              {market[id] && <button type="button" className="mr-3 py-2 text-emerald-300 underline" onClick={() => onEdit(id)}>{evaluations[id] ? '修改评估' : '开始评估'}</button>}
              <button type="button" aria-label={'移出 ' + title} className="py-2 underline" onClick={() => onRemove(id)}>移出</button>
            </td>)}</tr>
            <tr><th scope="row">周期</th>{columns.map((column) => <td key={column.id}>{column.cycle}</td>)}</tr>
            <tr><th scope="row">资金缺口</th>{columns.map((column) => <td key={column.id}>{column.budget.map((line) => <div key={line}>{line}</div>)}</td>)}</tr>
            <tr><th scope="row">核心代价</th>{columns.map((column) => <td key={column.id}>{column.risk}</td>)}</tr>
            <tr><th scope="row">核验状态</th>{columns.map((column) => <td key={column.id}>{column.verification}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
