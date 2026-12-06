import type { z } from 'zod';
import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { TRANSITION_SCENES } from '../data/transitionCatalog';
import type { TransitionRequest, TransitionOption, TransitionEvaluation, TransitionEvaluationSchema } from '../../server/transitionService.ts';
import type { TransitionInputs } from '../../shared/transitionBudget.ts';
import { PathBudgetSummary } from './PathBudgetSummary';

export const availabilityLabels = {
  open: '现在可行动',
  waiting: '等待下一窗口',
  unverified: '近期机会待核验',
  expired: '路径已失效',
};

const initialBudget: TransitionInputs = {
  savings: null, monthlySpend: null, directCost: null, lowMonths: null,
  highMonths: null, currentIncome: null, nextIncome: null,
};
const fields: [keyof TransitionInputs, string][] = [
  ['savings', '备用金（¥）'], ['monthlySpend', '家庭每月净支出（¥）'],
  ['directCost', '一次性转岗支出（¥）'], ['lowMonths', '较短空窗（月）'],
  ['highMonths', '较长空窗（月）'], ['currentIncome', '现月到手收入（¥）'],
  ['nextIncome', '新岗位月到手收入（¥）'],
];
const money = (amount: number) => `¥${amount.toLocaleString('zh-CN')}`;

export interface SavedTransitionEvaluation {
  experience: Answer;
  sampleRequirements: Answer;
  input: TransitionInputs;
  evaluation: TransitionEvaluation;
}

const eligibilityLabels = {
  eligible: '符合', ineligible: '不符合', pending: '缺失条件待确认',
};
type Answer = z.infer<typeof TransitionEvaluationSchema>['experience'];

function TransitionLedger({ option, saved, savings, monthlySpend, onSave }: {
  option: TransitionOption;
  saved?: SavedTransitionEvaluation;
  savings: number;
  monthlySpend: number;
  onSave: (value: SavedTransitionEvaluation) => void;
}) {
  const [input, setInput] = useState(saved?.input ?? { ...initialBudget, savings, monthlySpend });
  const [experience, setExperience] = useState<Answer>(saved?.experience ?? 'unknown');
  const [sampleRequirements, setSampleRequirements] = useState<Answer>(saved?.sampleRequirements ?? 'unknown');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = saved && (experience !== saved.experience || sampleRequirements !== saved.sampleRequirements ||
    fields.some(([name]) => input[name] !== saved.input[name]));
  const result = saved?.evaluation.cashflow;
  const invalidWindow = input.lowMonths !== null && input.highMonths !== null && input.highMonths < input.lowMonths;

  async function assess() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/v2/transitions/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathId: option.path.id, experience, sampleRequirements, budget: input }),
      });
      if (!response.ok) throw new Error();
      onSave({ experience, sampleRequirements, input, evaluation: await response.json() });
    } catch {
      setError('暂时无法评估，请重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id={`assessment-${option.path.id}`} className="mt-5 scroll-mt-28 border-t border-stone-300 pt-5">
      <h4 className="text-lg font-semibold">资格与转岗现金流</h4>
      <p className="mt-2">{option.path.requirement}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label>我具备上述可迁移经历
          <select className="ml-2 rounded border border-stone-400 bg-white" value={experience} onChange={(e) => setExperience(e.target.value as Answer)}>
            <option value="unknown">待确认</option><option value="yes">符合</option><option value="no">不符合</option>
          </select>
        </label>
        {option.evidence.length > 0 && <label>我满足上方所列雇主样例条件
          <select className="ml-2 rounded border border-stone-400 bg-white" value={sampleRequirements} onChange={(e) => setSampleRequirements(e.target.value as Answer)}>
            <option value="unknown">待确认</option><option value="yes">符合</option><option value="no">不符合</option>
          </select>
        </label>}
      </div>
      {dirty && <p role="status" className="mt-3 font-semibold text-amber-900">输入已修改，尚未重新计算。下方结果和对比仍使用上次保存的评估，切换经历前请重新保存。</p>}
      {saved && <div className="mt-3 space-y-1" aria-live="polite">
        <p>通用经历 · <strong>{eligibilityLabels[saved.evaluation.eligibility.status]}</strong></p>
        {saved.evaluation.samples.map((sample) => <p key={sample.requisition}>雇主样例 {sample.requisition} · {eligibilityLabels[sample.eligibility.status]}</p>)}
      </div>}
      <p className="mt-1 text-sm text-stone-600">招聘资料未提供个人成本与薪资。备用金和月支出首次取自成人沙盘，请按实际调整。数值均为个人假设，留空代表待确认。</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {fields.map(([name, label]) => (
          <label key={name} className="text-sm text-stone-700">
            <span>{label}</span>
            <input type="number" min="0" max={name.endsWith('Months') ? 120 : 10_000_000} step="any" value={input[name] ?? ''}
              onChange={(event) => {
                const field = event.currentTarget;
                const value = field.value && field.validity.valid ? field.valueAsNumber : null;
                setInput((previous) => ({ ...previous, [name]: value }));
              }}
              className="mt-1 w-full rounded border border-stone-400 bg-white px-2 py-2 text-stone-900" />
          </label>
        ))}
      </div>
      {invalidWindow && (
        <p className="mt-2 text-sm text-red-800">较长空窗需大于或等于较短空窗。</p>
      )}
      <button type="button" disabled={busy || invalidWindow} onClick={() => void assess()}
        className="mt-4 rounded-lg bg-[#283e2b] px-4 py-2 text-white disabled:opacity-60">
        {busy ? '正在评估…' : '计算并保存评估'}
      </button>
      {error && <p role="alert" className="mt-2 text-red-800">{error}</p>}
      {saved && <p className="mt-2 text-stone-600">{dirty ? "尚未重新计算。" : "评估已保存。"} 对比使用最近保存的测算，刷新页面后清除。</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-white px-4 py-3">
          <h5 className="font-semibold">在职尝试</h5>
          <p className="my-2 text-sm text-stone-600">准备期间保持现有收入。准备案例与面试的时间单列考虑。</p>
          <div className="text-sm">{result?.stay ? <PathBudgetSummary budget={result.stay} light /> : '填写备用金与一次性支出后计算缺口。'}</div>
          {result?.stayRecovery != null && <p className="mt-2 text-sm">入职后补回支出约需 {result.stayRecovery} 个月。</p>}
        </div>
        <div className="rounded-lg bg-white px-4 py-3">
          <h5 className="font-semibold">先离职再转岗</h5>
          <p className="my-2 text-sm text-stone-600">空窗消耗按家庭月净支出 × 空窗月数计算。</p>
          <div className="text-sm">{result?.leave ? <PathBudgetSummary budget={result.leave} light /> : '填写备用金、支出与空窗范围后计算缺口。'}</div>
          {result?.leaveRecovery?.every((value) => value !== null) && (
            <p className="mt-2 text-sm">入职后补回支出约需 {result.leaveRecovery.join('–')} 个月。</p>
          )}
        </div>
      </div>
      <p className="mt-3 text-sm text-stone-600">
        {result?.incomeChange == null ? '新旧薪资差待确认。' : result.incomeChange === 0 ? '新旧月到手收入持平。' :
          `入职后每月到手较现在${result.incomeChange < 0 ? '减少' : '增加'} ${money(Math.abs(result.incomeChange))}。`}
        {result?.postHireSurplus != null && result.postHireSurplus <= 0 && ' 入职后没有正月结余，当前假设下无法靠新收入补回支出。'}
      </p>
    </section>
  );
}

export function TransitionExplorer({ edit, selectedIds, onToggle, evaluations, onSave, savings, monthlySpend }: {
  edit?: TransitionOption;
  selectedIds: string[];
  onToggle: (option: TransitionOption) => void;
  evaluations: Record<string, SavedTransitionEvaluation>;
  onSave: (id: string, value: SavedTransitionEvaluation) => void;
  savings: number;
  monthlySpend: number;
}) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ recognized?: string | null; recommendations: TransitionOption[] } | null>(
    edit ? { recommendations: [edit] } : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function explore(input: TransitionRequest) {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await fetch('/api/v2/transitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error();
      setResult(await response.json());
    } catch {
      setError('暂时无法查询，请再试一次。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-7 overflow-hidden rounded-2xl bg-[#eceddf] p-5 text-[#222b22] sm:p-8"
      style={{ fontFamily: '"Instrument Sans", "PingFang SC", "Microsoft YaHei", sans-serif' }}>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.35fr]">
        <div>
          <p className="text-sm font-semibold tracking-widest text-[#4b5d45]">经验转岗</p>
          <h2 className="mt-3 max-w-[12em] text-3xl font-semibold leading-tight sm:text-4xl">哪些事，别人经常找你帮忙？</h2>
          <p className="mt-3 text-sm leading-relaxed text-stone-700">选一项做过的事，找找这段经验还能用在哪里。</p>
        </div>
        <div className="space-y-2.5">
          {TRANSITION_SCENES.map((scene) => (
            <button key={scene.id} type="button" disabled={busy} onClick={() => void explore({ kind: 'scene', sceneId: scene.id })}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#a9b29e] bg-[#f9faf2] px-4 py-3 text-left text-sm font-medium hover:bg-white disabled:opacity-60">
              {scene.label}<ArrowDownRight aria-hidden className="h-4 w-4 shrink-0" />
            </button>
          ))}
          <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
            event.preventDefault();
            if (!busy && text.trim()) void explore({ kind: 'text', text });
          }}>
            <label className="min-w-48 flex-1 text-sm">
              我自己说
              <input maxLength={300} value={text} onChange={(event) => setText(event.target.value)}
                placeholder="写一句你做过的事" className="mt-1 w-full rounded-lg border border-[#a9b29e] bg-white px-3 py-2" />
            </label>
            <button type="submit" disabled={busy || !text.trim()} className="rounded-lg bg-[#283e2b] px-4 py-2 text-sm text-white disabled:opacity-60">看方向</button>
          </form>
        </div>
      </div>
      <div aria-live="polite" className="text-sm">
        {busy && <p className="mt-4">正在查找有依据的方向…</p>}
        {error && <p className="mt-4 text-red-800">{error}</p>}
        {result && (
          <div className="mt-6 space-y-3 border-t border-[#a9b29e] pt-4">
            {result.recognized && <p>系统识别到的工作场景 · <strong>{result.recognized}</strong></p>}
            {!result.recommendations.length && <p>当前核验台账暂无高匹配路径。可换一段经历再看。</p>}
            {result.recommendations.map((option) => {
              const { path, availability, evidence } = option;
              return (
                <article key={path.id} className="rounded-xl border border-[#a9b29e] bg-[#f7f6ec] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-xl font-semibold">{path.title}</h3>
                    <span className="rounded-full bg-[#dedfcd] px-3 py-1 font-medium">{availabilityLabels[availability]}</span>
                  </div>
                  <p className="mt-3">{path.transfer}</p>
                  <p className="mt-1 text-stone-700">{path.risk}</p>
                  <p className="mt-2 text-stone-700">检索词 · {path.keywords.join(' / ')}</p>
                  <button type="button" aria-pressed={selectedIds.includes(path.id)} onClick={() => onToggle(option)}
                    className="mt-3 rounded-lg border border-[#a9b29e] px-3 py-2 font-semibold">
                    {selectedIds.includes(path.id) ? '移出对比' : '+ 加入对比'}
                  </button>
                  {!selectedIds.includes(path.id) && selectedIds.length >= 3 && <span className="ml-2 text-stone-600">对比已满，加入将替换最早一项。</span>}
                  <details open={option === edit} className="mt-3">
                    <summary className="w-fit cursor-pointer rounded-lg bg-[#283e2b] px-4 py-2 font-semibold text-white">评估这条路径</summary>
                    <section className="mt-5 border-t border-stone-300 pt-4">
                      <h4 className="font-semibold">招聘证据与核验</h4>
                      <p className="mt-2">{path.disclaimer}</p>
                      {evidence.map((sample) => (
                        <div key={sample.requisition} className="mt-3 space-y-2 rounded-lg border border-stone-300 p-3">
                          <p><strong>{sample.employer} · {sample.title}</strong> · {sample.location} · {sample.requisition}</p>
                          <p>{sample.duty}</p>
                          <p>{sample.difference}</p>
                          <p><strong>该雇主样例的要求</strong> · {sample.missing}</p>
                          <p className="text-stone-600">采集日期 {sample.checkedOn}。{sample.sourceAccess === 'historical' && '历史样例，原岗位页目前无法核验。'}</p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1">
                            {sample.sourceAccess === 'readable' && <a href={sample.url} target="_blank" rel="noreferrer" className="font-semibold text-[#28502d] underline">尝试查看原岗位（可能跳至列表） <ArrowUpRight aria-hidden className="inline h-4 w-4" /></a>}
                            <a href={sample.careersUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#28502d] underline">雇主招聘官网 <ArrowUpRight aria-hidden className="inline h-4 w-4" /></a>
                          </div>
                        </div>
                      ))}
                      <p className="mt-3">{path.nextStep}</p>
                    </section>
                    <TransitionLedger option={option} saved={evaluations[path.id]} savings={savings} monthlySpend={monthlySpend}
                      onSave={(value) => onSave(path.id, value)} />
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
