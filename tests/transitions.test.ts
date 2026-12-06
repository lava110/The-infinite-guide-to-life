import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CrossPathComparison } from '../src/components/CrossPathComparison.tsx';
import { VERIFIED_PATHS } from '../src/data/verifiedPaths.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { recommendTransitions, evaluateTransition, TransitionEvaluationSchema, TransitionRequestSchema } from '../server/transitionService.ts';
import { TRANSITION_PATHS } from '../src/data/transitionCatalog.ts';
import { calculateTransition } from '../shared/transitionBudget.ts';

const now = new Date('2026-11-27T12:00:00Z');
const move = { kind: 'scene', sceneId: 'office-move' } as const;

test('office move yields a sourced employer route and respects the admission boundary', () => {
  const result = recommendTransitions(move, now);
  assert.equal(result.recommendations.length, 1);
  assert.equal(result.recommendations[0].path.id, 'enterprise-facilities');
  assert.equal(result.recommendations[0].availability, 'unverified');
  const blocked = recommendTransitions({
    ...move, profile: { age: 36, education: 'below-bachelor', facilitiesYears: 1 },
  }, now);
  assert.equal(blocked.recommendations.length, 1);
  assert.equal(blocked.blocked[0].conflict.length, 2);
});

test('free text needs evidence of the move, continuity and delivery', () => {
  const submit = (text: string) => recommendTransitions({ kind: 'text', text }, now);
  assert.equal(submit('我协调多家供应商按期完成搬迁，业务照常').recommendations.length, 1);
  assert.equal(submit('我会项目管理和沟通').recommendations.length, 0);
  assert.equal(submit('我负责搬迁').recommendations.length, 0);
  assert.equal(submit('我会修古董钟表').recommendations.length, 0);
  assert.equal(recommendTransitions({ kind: 'scene', sceneId: 'office-process' }, now).recommendations.length, 0);
  assert.equal(TransitionRequestSchema.safeParse({ kind: 'text', text: ' ' }).success, false);
});

test('valid closed windows remain visible, expired entries are removed and stale openings downgrade', () => {
  const path = { ...TRANSITION_PATHS[0], keywords: [...TRANSITION_PATHS[0].keywords] };
  assert.equal(recommendTransitions(move, now, [{ ...path, availability: 'waiting' }]).recommendations[0].availability, 'waiting');
  assert.equal(recommendTransitions(move, now, [{ ...path, availability: 'expired' }]).recommendations.length, 0);
  assert.equal(recommendTransitions(move, new Date('2027-01-01'), [{ ...path, availability: 'open' }]).recommendations[0].availability, 'unverified');
});

test('zero direct cost can still yield a gap and salary change remains separate', () => {
  const input = { savings: 9000, monthlySpend: 4000, directCost: 0, lowMonths: 1, highMonths: 3,
    currentIncome: 12000, nextIncome: 8000 };
  const budget = calculateTransition(input);
  assert.equal(budget.stay?.status, 'feasible');
  assert.equal(budget.leave?.status, 'low_cost_only');
  assert.equal(budget.leave?.high.gapCny, 3000);
  assert.equal(budget.incomeChange, -4000);
  assert.deepEqual(budget.leaveRecovery, [1, 3]);
  const missing = calculateTransition({ ...input, lowMonths: null, nextIncome: null });
  assert.equal(missing.leave, null);
  assert.equal(missing.stayRecovery, null);
  assert.equal(missing.incomeChange, null);
});

test('the reported travel policy example maps to a verifiable T&E role', () => {
  const result = recommendTransitions({
    kind: 'text',
    text: '领导让我出具一个出差管理办法，在节约成本的前提下，满足企业、员工的要求',
    profile: { facilitiesYears: 0 },
  }, new Date('2026-12-01T12:00:00Z'));
  assert.match(result.recognized ?? '', /差旅规则/);
  assert.equal(result.recommendations[0].path.id, 'corporate-travel-expense');
  assert.equal(result.recommendations[0].evidence[0].sourceAccess, 'readable');
  assert.equal(recommendTransitions({ kind: 'text', text: '我经常出差' }).recommendations.length, 0);
});

test('historical JLL source provides an official alternative and readable rationale', () => {
  const [{ evidence: [path] }] = recommendTransitions(move, now).recommendations;
  assert.equal(path.sourceAccess, 'historical');
  assert.equal(path.careersUrl, 'https://www.jll.com/careers');
  assert.equal(path.requisition, 'REQ538823');
  assert.match(path.duty, /搬迁/);
});

test('server evaluation separates general experience from employer requirements and computes comparable gaps', () => {
  const result = evaluateTransition({
    pathId: 'enterprise-facilities', experience: 'yes', sampleRequirements: 'no',
    budget: { savings: 9000, monthlySpend: 4000, directCost: 0, lowMonths: 1, highMonths: 3,
      currentIncome: null, nextIncome: null },
  });
  assert.ok(result);
  assert.equal(result.eligibility.status, 'eligible');
  assert.equal(result.samples[0].eligibility.status, 'ineligible');
  assert.equal(result.cashflow.stay?.high.gapCny, 0);
  assert.equal(result.cashflow.leave?.high.gapCny, 3000);
});

test('adult PK renders market and verified training columns together with saved or missing estimates', () => {
  const [option] = recommendTransitions(move, now).recommendations;
  const pathId = option.path.id;
  const input = { savings: 9000, monthlySpend: 4000, directCost: 0, lowMonths: 1,
    highMonths: 3, currentIncome: null, nextIncome: null };
  const evaluation = evaluateTransition({ pathId, experience: 'unknown', sampleRequirements: 'unknown', budget: input });
  assert.ok(evaluation);

  const props = { ids: ['PATH_002', pathId], paths: VERIFIED_PATHS, market: { [pathId]: option },
    onEdit() {}, onRemove() {}, savings: 9000, burn: 4000 };
  const filled = renderToStaticMarkup(createElement(CrossPathComparison, {
    ...props, evaluations: { [pathId]: { input, evaluation, experience: 'unknown', sampleRequirements: 'unknown' } },
  }));
  assert.match(filled, /叉车/);
  assert.match(filled, /企业设施管理与办公空间交付/);
  assert.match(filled, /保守 ¥3,000/);
  assert.match(filled, /修改评估/);
  assert.match(filled, /直接费用 ¥0/);
  assert.equal(TransitionEvaluationSchema.safeParse({ pathId, experience: 'yes', sampleRequirements: 'no',
    budget: { ...input, lowMonths: 4 } }).success, false);
  const empty = renderToStaticMarkup(createElement(CrossPathComparison, { ...props, evaluations: {} }));
  assert.match(empty, /先离职 · 待填写/);
  assert.doesNotMatch(filled + empty, /NaN/);
});
