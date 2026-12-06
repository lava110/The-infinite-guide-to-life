import { calculatePathBudget } from '../shared/budget.ts';
import type { VerifiedPath } from '../src/data/schema.ts';
import type { AdvisorDiagnoseRequest, PathEligibility } from '../src/types/advisor.ts';

const EDUCATION_LEVELS = [
  /小学/,
  /初中|初[一二三]/,
  /高中|中专|职高|技校|高[一二三]/,
  /大专|高职|专科/,
  /本科|学士/,
  /硕士|研究生/,
  /博士/,
];

function educationLevel(text: string): number {
  const levels = EDUCATION_LEVELS.flatMap((pattern, index) => pattern.test(text) ? [index] : []);
  // E.g. “本科在读，大专已毕业” does not establish a completed bachelor's degree.
  return levels.length === 1 ? levels[0] : -1;
}

function minimumEducation(requirement: string): number {
  if (/不限学历|无强制学历|初中及以下/.test(requirement)) return -1;
  // Use the lowest applicable branch. The branch-specific conditions remain pending.
  if (/至少2年大学本科学业/.test(requirement)) return 2;
  if (/放宽至大专|2年以上正规大专/.test(requirement)) return 3;
  return EDUCATION_LEVELS.findIndex((pattern) => pattern.test(requirement));
}

export function assessPath(
  path: VerifiedPath,
  input: Pick<AdvisorDiagnoseRequest, 'age' | 'education' | 'situationText' | 'constraints' | 'budgetCny' | 'monthlyFamilyBurn'>,
) {
  const facts = path.track_a_hard_facts;
  const conflicts: string[] = [];
  const missing: string[] = [];
  const mentionedAges = new Set(
    Array.from(input.situationText.matchAll(/(?:^|[，。；、,!！?？\s]|今年|我今年|孩子今年)([1-9]\d)\s*岁(?!\s*(?:到|至|[-–—～~]|左右|上下|以上|以下))/g), (match) => Number(match[1])),
  );
  const age = input.age ?? (mentionedAges.size === 1 ? [...mentionedAges][0] : undefined);
  const range = `${facts.age_min}–${facts.age_max} 岁`;
  const relaxedMax = Number(facts.education_min.match(/放宽至(\d+)岁/)?.[1] ?? facts.age_max);
  if (age === undefined) {
    missing.push(`年龄待确认（台账范围 ${range}）`);
  } else if (age < facts.age_min || age > Math.max(facts.age_max, relaxedMax)) {
    conflicts.push(`年龄 ${age} 岁超出台账适用范围（${range}${relaxedMax > facts.age_max ? `，特殊岗位放宽至 ${relaxedMax} 岁` : ''}）`);
  } else if (age > facts.age_max) {
    missing.push(`年龄超过常规上限，需核对特殊岗位例外：${facts.education_min}`);
  }

  const required = minimumEducation(facts.education_min);
  const education = input.education?.trim() ?? '';
  const level = educationLevel(education);
  const requiresFullTime = /^全日制/.test(facts.education_min) && !facts.education_min.includes('或');
  const knownNonFullTime = /非全日制|自考|成考|成人高考|函授|开放大学/.test(education);
  const standardRequirement = /^(?:初中(?:及以上(?:文化程度)?)?|(?:高中(?:（含中专、职高、技校）|毕业（或中专、职高、技校同等学力）)?|高中或中专)及以上)$/.test(facts.education_min);
  if (required >= 0 && level >= 0 && level < required) {
    conflicts.push(`已填学历「${education}」低于台账要求：${facts.education_min}`);
  } else if (requiresFullTime && knownNonFullTime) {
    conflicts.push(`已填学历「${education}」与全日制要求冲突：${facts.education_min}`);
  } else if (required >= 0 && (level < 0 || !standardRequirement || /在读|在校|未毕业|肄业/.test(education))) {
    missing.push(`学历或报考身份待确认：${facts.education_min}`);
  } else if (required < 0 && !/不限学历|无强制学历|初中及以下/.test(facts.education_min)) {
    missing.push(`学历或报考身份待确认：${facts.education_min}`);
  }

  const constraints = input.constraints;
  if (constraints.dailyHome && !path.allows_daily_home) conflicts.push('与每天回家的要求冲突');
  if (constraints.protectWaist && path.requires_heavy_lifting_or_waist) conflicts.push('与护腰、避免重体力的要求冲突');
  if (constraints.noNightShift && path.requires_night_shift) conflicts.push('与拒绝强制夜班的要求冲突');

  for (const requirement of facts.physical_constraints) {
    if (constraints.colorBlindSafe && /(?:无|严禁)[^，。、；]{0,5}色(?:盲|弱)/.test(requirement)) {
      conflicts.push(`已填辨色条件与台账要求冲突：${requirement}`);
    } else {
      // Free text does not establish that an official medical, residency, or identity check has been met.
      missing.push(`待核对：${requirement}`);
    }
  }


  return {
    path,
    eligibility: summarizeEligibility(conflicts, missing),
    budget: calculatePathBudget(path, input.budgetCny, input.monthlyFamilyBurn),
  };
}


export function summarizeEligibility(conflicts: string[], missing: string[]): PathEligibility {
  return {
    status: conflicts.length ? 'ineligible' : missing.length ? 'pending' : 'eligible',
    conflicts,
    missing,
  };
}
