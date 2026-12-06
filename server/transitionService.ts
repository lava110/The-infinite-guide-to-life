import { z } from 'zod';
import { TRANSITION_PATHS, TRANSITION_EVIDENCE } from '../src/data/transitionCatalog.ts';
import { TransitionPathSchema, TransitionEvidenceSchema } from '../src/data/ingestionGuard.ts';
import { calculateBudgetRange } from '../shared/budget.ts';
import { calculateTransition } from '../shared/transitionBudget.ts';
import { summarizeEligibility } from './eligibilityEngine.ts';
import type { TransitionEvidence } from '../src/data/schema.ts';

const profile = z.strictObject({
  age: z.number().int().min(14).max(100).optional(),
  education: z.enum(['below-bachelor', 'bachelor-or-above']).optional(),
  facilitiesYears: z.number().min(0).max(60).optional(),
  savings: z.number().min(0).max(10_000_000).optional(),
  directCost: z.number().min(0).max(10_000_000).optional(),
}).optional();

export const TransitionRequestSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('scene'), sceneId: z.enum(['office-move', 'office-process', 'travel-policy']), profile }),
  z.strictObject({ kind: z.literal('text'), text: z.string().trim().min(1).max(300), profile }),
]);

export type TransitionRequest = z.infer<typeof TransitionRequestSchema>;
const catalog = z.array(TransitionPathSchema).parse(TRANSITION_PATHS);
const evidence = z.array(TransitionEvidenceSchema).parse(TRANSITION_EVIDENCE);

export const TransitionEvaluationSchema = z.strictObject({
  pathId: z.string().min(1).max(80),
  experience: z.enum(['yes', 'no', 'unknown']),
  sampleRequirements: z.enum(['yes', 'no', 'unknown']),
  budget: z.strictObject({
    savings: z.number().min(0).max(10_000_000).nullable(),
    monthlySpend: z.number().min(0).max(10_000_000).nullable(),
    directCost: z.number().min(0).max(10_000_000).nullable(),
    lowMonths: z.number().min(0).max(120).nullable(),
    highMonths: z.number().min(0).max(120).nullable(),
    currentIncome: z.number().min(0).max(10_000_000).nullable(),
    nextIncome: z.number().min(0).max(10_000_000).nullable(),
  }).refine(({ lowMonths, highMonths }) => lowMonths === null || highMonths === null || lowMonths <= highMonths,
    { message: '较长空窗需大于或等于较短空窗', path: ['highMonths'] }),
});

export function evaluateTransition(input: z.infer<typeof TransitionEvaluationSchema>) {
  const option = getTransitionOption(input.pathId);
  if (!option || option.availability === 'expired') return null;
  return {
    eligibility: summarizeEligibility(
      input.experience === 'no' ? ['当前缺少这条路径的可迁移经历。'] : [],
      input.experience === 'unknown' ? [option.path.requirement] : [],
    ),
    samples: option.evidence.map((sample) => ({
      requisition: sample.requisition,
      eligibility: summarizeEligibility(
        input.sampleRequirements === 'no' ? ['至少一项该雇主样例要求尚未达到。'] : [],
        input.sampleRequirements === 'unknown' ? [sample.missing] : [],
      ),
    })),
    cashflow: calculateTransition(input.budget),
  };
}

export function getTransitionOption(id: string, now = new Date(), paths = catalog) {
  const path = paths.find((candidate) => candidate.id === id);
  if (!path) return null;
  const samples = evidence.filter((sample) => sample.pathId === id);
  const hasFreshEvidence = samples.some((sample) =>
    now.getTime() < Date.parse(sample.checkedOn) + sample.reviewCycleDays * 86_400_000,
  );
  const availability = path.availability !== 'expired' && !hasFreshEvidence ? 'unverified' : path.availability;
  return { path, evidence: samples, availability };
}

function sampleConflicts(sample: TransitionEvidence, input: TransitionRequest) {
  return [
    input.profile?.education === 'below-bachelor' ? '学历低于此雇主样例的要求。' : '',
    sample.minimumFacilitiesYears !== undefined && input.profile?.facilitiesYears !== undefined &&
      input.profile.facilitiesYears < sample.minimumFacilitiesYears ? '设施管理年限低于此雇主样例的要求。' : '',
  ].filter(Boolean);
}

export type TransitionOption = NonNullable<ReturnType<typeof getTransitionOption>>;
export type TransitionEvaluation = NonNullable<ReturnType<typeof evaluateTransition>>;


export function recommendTransitions(input: TransitionRequest, now = new Date(), paths = catalog) {
  const text = input.kind === 'text' ? input.text : '';
  const moves = /搬迁|搬家|迁址|搬办公室/.test(text);
  const continuity = /不停|不中断|照常|不停摆|维持.{0,8}运转/.test(text);
  const delivery = /供应商|跨部门|多方|按期|交接|节点/.test(text);
  const process = /制度|流程|审批|台账|办法/.test(text);
  const travel = /出差|差旅|商旅/.test(text);
  const travelConstraints = /成本|费用|节约|节省|预算|报销|员工|体验/.test(text);
  const scene = input.kind === 'scene' ? input.sceneId : travel && process && travelConstraints ? 'travel-policy'
    : moves && continuity && delivery ? 'office-move' : null;
  const recognized = scene === 'office-move' ? '在业务持续运转时协调多方完成搬迁交付'
    : scene === 'travel-policy' ? '制定差旅规则，在控制费用的同时兼顾业务和员工需要'
    : travel && process ? '差旅制度工作（成本或员工需要待补充）'
    : scene === 'office-process' || process ? '梳理制度、流程或台账'
    : moves ? '办公搬迁经历（业务连续性或协作交付依据待补）' : null;

  const options = paths.flatMap((path) => {
    if (path.availability === 'expired' || path.sceneId !== scene) return [];
    const option = getTransitionOption(path.id, now, paths);
    if (!option) return [];
    const conflict = option.evidence.flatMap((sample) => sampleConflicts(sample, input));
    const budget = input.profile?.savings !== undefined && input.profile.directCost !== undefined
      ? calculateBudgetRange(input.profile.directCost, input.profile.directCost, input.profile.savings)
      : null;
    return [{ ...option, conflict, budget }];
  });
  return {
    recognized,
    recommendations: options,
    blocked: options.filter((item) => item.conflict.length),
  };
}
