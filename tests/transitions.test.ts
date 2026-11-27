import assert from 'node:assert/strict';
import test from 'node:test';
import { recommendTransitions, TransitionRequestSchema } from '../server/transitionService.ts';
import { TRANSITION_PATHS } from '../src/data/transitionCatalog.ts';
import { calculateTransition } from '../shared/transitionBudget.ts';

const now = new Date('2026-11-27T12:00:00Z');
const move = { kind: 'scene', sceneId: 'office-move' } as const;

test('office move yields a sourced employer route and respects the admission boundary', () => {
  const result = recommendTransitions(move, now);
  assert.equal(result.recommendations.length, 1);
  assert.equal(result.recommendations[0].path.id, 'SH-FM-538823');
  assert.equal(result.recommendations[0].availability, 'unverified');
  const blocked = recommendTransitions({
    ...move, profile: { age: 36, education: 'below-bachelor', facilitiesYears: 1 },
  }, now);
  assert.equal(blocked.recommendations.length, 0);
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
  const path = TRANSITION_PATHS[0];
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
