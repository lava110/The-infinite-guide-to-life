export const TRANSITION_SCENES = [
  { id: 'office-move', label: '办公室要搬，业务还得照常运转，我负责协调各方按期交付。' },
  { id: 'office-process', label: '申请反复退回、物资没人登记时，我负责把流程理顺。' },
] as const;

export const TRANSITION_PATHS = [{
  id: 'SH-FM-538823',
  title: '驻场设施管理 · Facilities Manager',
  employer: '仲量联行',
  location: '上海 · 全职驻场',
  url: 'https://jll.wd1.myworkdayjobs.com/en-US/jllcareerschina/job/Facilities-Manager_REQ538823',
  checkedOn: '2026-11-27',
  reviewCycleDays: 30,
  availability: 'unverified',
  sceneId: 'office-move',
  experience: '业务照常运转时协调多方完成办公室搬迁',
  problem: '在业务不中断的条件下，安排多方供应商按节点完成搬迁和交接',
  duty: '协调办公空间改造与搬迁，统筹供应商交付，并保障设施持续运转。',
  transfer: '可用搬迁排期、供应商协调和切换交付案例证明相关经历。',
  difference: '服务对象是驻场客户和办公场地使用人员，交付范围覆盖设施运营、改造项目与供应商履约。',
  minimumDegree: 'bachelor',
  minimumFacilitiesYears: 5,
  missing: '核对相关专业本科、至少五年企业设施管理经验，以及中英文、建筑消防规范和设施管理软件要求。',
  nextStep: '去雇主招聘页核对 REQ538823 的投递状态，准备一份脱敏的搬迁排期与交付案例。',
  disclaimer: '岗位职责来自雇主招聘资料。个人薪资、直接费用和入职日期需要单独确认。',
}] as const;
