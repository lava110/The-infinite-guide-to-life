import { z } from 'zod';
import { TRANSITION_PATHS } from '../src/data/transitionCatalog.ts';
import { TransitionPathSchema } from '../src/data/ingestionGuard.ts';
import { calculateBudgetRange } from '../shared/budget.ts';

const profile = z.strictObject({
  age: z.number().int().min(14).max(100).optional(),
  education: z.enum(['below-bachelor', 'bachelor-or-above']).optional(),
  facilitiesYears: z.number().min(0).max(60).optional(),
  savings: z.number().min(0).max(10_000_000).optional(),
  directCost: z.number().min(0).max(10_000_000).optional(),
}).optional();

export const TransitionRequestSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('scene'), sceneId: z.enum(['office-move', 'office-process']), profile }),
  z.strictObject({ kind: z.literal('text'), text: z.string().trim().min(1).max(300), profile }),
]);

export type TransitionRequest = z.infer<typeof TransitionRequestSchema>;
const catalog = z.array(TransitionPathSchema).parse(TRANSITION_PATHS);

export function recommendTransitions(input: TransitionRequest, now = new Date(), paths = catalog) {
  const text = input.kind === 'text' ? input.text : '';
  const moves = /搬迁|搬家|迁址|搬办公室/.test(text);
  const continuity = /不停|不中断|照常|不停摆|维持.{0,8}运转/.test(text);
  const delivery = /供应商|跨部门|多方|按期|交接|节点/.test(text);
  const process = /制度|流程|审批|台账/.test(text);
  const scene = input.kind === 'scene' ? input.sceneId : moves && continuity && delivery ? 'office-move' : null;
  const recognized = scene === 'office-move' ? '在业务持续运转时协调多方完成搬迁交付'
    : scene === 'office-process' || process ? '梳理制度、流程或台账'
    : moves ? '办公搬迁经历（业务连续性或协作交付依据待补）' : null;

  const options = paths.flatMap((path) => {
    if (path.availability === 'expired' || path.sceneId !== scene) return [];
    const conflict = [
      input.profile?.education === 'below-bachelor' ? '学历低于该岗位公开要求。' : '',
      input.profile?.facilitiesYears !== undefined && input.profile.facilitiesYears < path.minimumFacilitiesYears
        ? '企业设施管理年限低于该岗位公开要求。' : '',
    ].filter(Boolean);
    const due = Date.parse(path.checkedOn) + path.reviewCycleDays * 86_400_000;
    const availability = now.getTime() >= due ? 'unverified' : path.availability;
    const budget = input.profile?.savings !== undefined && input.profile.directCost !== undefined
      ? calculateBudgetRange(input.profile.directCost, input.profile.directCost, input.profile.savings)
      : null;
    return [{ path, availability, conflict, budget }];
  });
  return {
    recognized,
    recommendations: options.filter((item) => !item.conflict.length),
    blocked: options.filter((item) => item.conflict.length),
  };
}
