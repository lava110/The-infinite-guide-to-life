import { VERIFIED_PATHS, getEffectiveStatusLight, type VerifiedPath, type StudentPKProfile } from '../data/verifiedPaths';
import { STUDENT_COMPARISON_BASELINE } from '../data/studentComparisonBaseline';
import React, { useState, useMemo } from 'react';
import {
  GraduationCap,
  Sliders,
  ArrowUpRight,
  AlertTriangle,
  ShieldCheck,
  Scale,
  CheckCircle2,
  Layers,
} from 'lucide-react';

type EduStageGroup = StudentPKProfile['stage_group'] | 'BASELINE';

export interface EduPath {
  path_id: string;
  title: string;
  short_name: string;
  stage_group: EduStageGroup;
  target_age: string;
  badge: string;
  is_baseline?: boolean;
  source?: VerifiedPath;
  track_a: {
    duration_years: number;
    total_official_tuition_cny: number; // 在校总学费住宿费（负数代表国家倒贴补贴或代偿学费）
    living_cost_per_year: number;
    final_degree: string;
    bianzhi_guarantee: string;
    hard_threshold: string;
    portal_name: string;
    portal_url?: string;
  };
  track_b: {
    starting_monthly_net: number;
    lock_in_years: number; // 强制锁定期
    lock_in_desc: string;
    certificate_risk: string;
    biggest_regret: string;
    agency_scam_save: number; // 避免黑中介/择校智商税
  };
  verdict_fit: string[];
  verdict_avoid: string[];
}

export const EDU_STAGE_GROUP_LABELS: { id: EduStageGroup; label: string; desc: string }[] = [
  {
    id: 'HIGH_SCHOOL_GAOKAO',
    label: '① 中考/高考统招提前批分流 (15-20岁)',
    desc: '凭中考/高考成绩在省考试院提前批或专项批填报，0中介费锁死公办本科、事业编、军士或铁路局',
  },
  {
    id: 'MILITARY_OVERSEAS_EDU',
    label: '② 部队考军校、退役士兵专项考研与公立免学费留学 (17-25岁)',
    desc: '参军考军校授少尉衔、服役2年领20万退伍金降20-60分考985全日制硕士，或走意大利公立0学费+DSU助学金读本硕',
  },
  {
    id: 'CAMPUS_FRESH_GRAD',
    label: '③ 高校应届生专属政策跳板 (大四/研一校内选拔)',
    desc: '严卡应届生身份！解锁考研初试+10分、最高4.8万大学学费代偿、定向考公特招池与国家公派海外任教',
  },
];

const EDU_PK_DATA: EduPath[] = VERIFIED_PATHS.flatMap((path) => {
  const profile = path.student_pk_profile;
  if (path.pk_arena !== 'STUDENT_PK' || !profile) return [];

  const facts = path.track_a_hard_facts;
  const pk = path.pk_profile;
  return [{
    path_id: path.path_id,
    title: path.title,
    short_name: pk.short_name,
    stage_group: profile.stage_group,
    target_age: `${facts.age_min}–${facts.age_max}岁`,
    badge: pk.badge,
    source: path,
    track_a: {
      duration_years: profile.duration_years,
      total_official_tuition_cny: profile.total_official_tuition_cny,
      living_cost_per_year: profile.living_cost_per_year,
      final_degree: profile.final_degree,
      bianzhi_guarantee: profile.bianzhi_guarantee,
      hard_threshold: pk.hard_threshold,
      portal_name: facts.official_portal_name,
      portal_url: facts.official_portal_url,
    },
    track_b: {
      starting_monthly_net: profile.starting_monthly_net,
      lock_in_years: profile.lock_in_years,
      lock_in_desc: profile.lock_in_desc,
      certificate_risk: profile.certificate_risk,
      biggest_regret: profile.biggest_regret,
      agency_scam_save: pk.agency_trap_diff,
    },
    verdict_fit: pk.verdict_fit,
    verdict_avoid: pk.verdict_avoid,
  }];
});

interface StudentPathPKMatrixProps {
  selectedStudentIds?: string[];
  onToggleStudentId?: (id: string) => void;
  onSetStudentIds?: (ids: string[]) => void;
  onJumpToCard?: (id: string) => void;
}

export const StudentPathPKMatrix: React.FC<StudentPathPKMatrixProps> = ({
  selectedStudentIds: externalSelectedIds,
  onToggleStudentId,
  onSetStudentIds,
  onJumpToCard,
}) => {
  // 家长可支配的教育准备金
  const [familyEduFund, setFamilyEduFund] = useState<number>(150000);
  // 是否在最后一列固定展示“民办高价对照组”
  const [showBaselineColumn, setShowBaselineColumn] = useState<boolean>(true);
  // 内部选中的学生路径 ID（当父组件未受控时使用）
  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>([
    'PATH_013',
    'PATH_004',
    'PATH_021',
  ]);

  const selectedIds = externalSelectedIds ?? internalSelectedIds;

  const handleToggleId = (id: string) => {
    if (onToggleStudentId) {
      onToggleStudentId(id);
      return;
    }
    setInternalSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleSetIds = (ids: string[]) => {
    if (onSetStudentIds) {
      onSetStudentIds(ids);
      return;
    }
    setInternalSelectedIds(ids);
  };

  const baselinePath: EduPath = STUDENT_COMPARISON_BASELINE;

  const displayedPaths = useMemo(() => {
    const chosen = EDU_PK_DATA.filter(
      (p) => selectedIds.includes(p.path_id)
    );
    if (showBaselineColumn) {
      return [...chosen.slice(0, 3), baselinePath];
    }
    return chosen;
  }, [selectedIds, showBaselineColumn, baselinePath]);

  // 计算每条路径的 8 年家庭教育总账与断供时间
  const calcPath8YrMetrics = (p: EduPath, fund: number) => {
    // 培养期家庭净支出 = 学费总额 + 培养年限 * 年生活费
    const totalStudyCost = Math.round(
      p.track_a.total_official_tuition_cny +
        p.track_a.duration_years * p.track_a.living_cost_per_year
    );
    const annualStudyBurn =
      p.track_a.duration_years > 0
        ? Math.max(0, totalStudyCost) / p.track_a.duration_years
        : 0;

    // 供完读书后家庭教育基金余额
    const fundBalanceAfterGrad = fund - totalStudyCost;
    const isFamilyInDebt = fundBalanceAfterGrad < 0;

    // 预计第几年教育基金断供？
    let depletionLabel = '全程不断供（教育准备金充裕）';
    if (totalStudyCost <= 0) {
      depletionLabel = `0 断供风险（国家免学费且倒贴/代偿 ¥${Math.abs(totalStudyCost).toLocaleString()}）`;
    } else if (isFamilyInDebt && annualStudyBurn > 0) {
      const surviveYears = Number((fund / annualStudyBurn).toFixed(1));
      depletionLabel = `🚨 预计入学第 ${surviveYears} 年断供（缺口 -¥${Math.abs(
        fundBalanceAfterGrad
      ).toLocaleString()}）`;
    }

    // 在第 8 年末，孩子已经工作了几年？（8 - 培养年限）
    const workedYearsAtYr8 = Math.max(0, Number((8 - p.track_a.duration_years).toFixed(1)));
    // 假设工作期间每年可净存下月薪的 55%
    const childAccumulatedIncome = Math.round(
      workedYearsAtYr8 * 12 * p.track_b.starting_monthly_net * 0.55
    );

    // 第 8 年末“家庭+孩子”综合净财务水位
    const familyNetPositionAtYr8 = fundBalanceAfterGrad + childAccumulatedIncome;

    return {
      path_id: p.path_id,
      totalStudyCost,
      fundBalanceAfterGrad,
      isFamilyInDebt,
      depletionLabel,
      workedYearsAtYr8,
      childAccumulatedIncome,
      familyNetPositionAtYr8,
    };
  };

  const baselineMetrics = useMemo(
    () => calcPath8YrMetrics(baselinePath, familyEduFund),
    [baselinePath, familyEduFund]
  );

  const timeline8Yr = useMemo(
    () => displayedPaths.map((p) => calcPath8YrMetrics(p, familyEduFund)),
    [displayedPaths, familyEduFund]
  );

  // 自动识别当前对比中最经济的升学路径（非对照组中供读净支出最低，若同为倒贴则比第8年末家庭净资产）
  const bestRoiPathId = useMemo(() => {
    const nonBaseline = timeline8Yr.filter((m) => m.path_id !== STUDENT_COMPARISON_BASELINE.path_id);
    if (nonBaseline.length === 0) return null;
    const sorted = [...nonBaseline].sort((a, b) => {
      if (a.totalStudyCost !== b.totalStudyCost) {
        return a.totalStudyCost - b.totalStudyCost;
      }
      return b.familyNetPositionAtYr8 - a.familyNetPositionAtYr8;
    });
    return sorted[0].path_id;
  }, [timeline8Yr]);

  return (
    <div className="space-y-6">
      {/* 头部标题、路径分类选择器与家庭教育基金压力测试滑块 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="border-b border-slate-800 pb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-1.5">
              <span className="text-blue-400 font-semibold">
                学生升学与应届分流 · 8年家庭总账 PK 沙盘（共收录 {EDU_PK_DATA.length} 条专属升学/应届通道）
              </span>
              <span aria-hidden="true">·</span>
              <span>已与“成人转行PK”彻底解耦</span>
              <span aria-hidden="true">·</span>
              <span>对比“国家专项/提前批/应届跳板”与“盲目砸钱读民办”</span>
            </div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <GraduationCap className="w-6 h-6 text-blue-400 shrink-0" />
              <span>
                {displayedPaths.map((p) => p.short_name.split(' ')[0] + ' ' + (p.short_name.split(' ')[1] || '')).join('  VS  ')}
              </span>
            </h2>
          </div>

          {/* 经典升学/应届分流组合一键 PK */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 mr-1">升学/应届典型组合一键对比：</span>
            {[
              {
                label: '高考低分逆袭：013 农村三大专项 VS 004 公费定向生 VS 011 定向培养军士',
                ids: ['PATH_013', 'PATH_004', 'PATH_011'],
              },
              {
                label: '考研逆袭名校硕士：067 退役士兵专项考研 VS 021 西部计划(考研+10分) VS 034 意大利0学费留学',
                ids: ['PATH_067', 'PATH_021', 'PATH_034'],
              },
              {
                label: '大四应届专属跳板：021 西部计划 VS 006 特岗/三支一扶 VS 035 语合公派',
                ids: ['PATH_021', 'PATH_006', 'PATH_035'],
              },
              {
                label: '中考/高考工科铁饭碗：003 中本贯通 VS 012 铁道高职 VS 015 部队考军校',
                ids: ['PATH_003', 'PATH_012', 'PATH_015'],
              },
            ].map((preset) => (
              <button
                key={preset.label}
                onClick={() => handleSetIds(preset.ids)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-blue-300 font-medium transition whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* 10 条学生升学与应届分流路径分阶段点选池 */}
        <div className="space-y-3 border-b border-slate-800 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-300 font-semibold">
              <Layers className="w-4 h-4 text-blue-400" />
              <span>
                点选 1 - 3 条【学生升学 / 应届专属路径】同屏 PK（当前已选 {selectedIds.length}/3）：
              </span>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-rose-300 bg-rose-950/30 border border-rose-500/30 px-3 py-1 rounded-lg">
              <input
                type="checkbox"
                checked={showBaselineColumn}
                onChange={(e) => setShowBaselineColumn(e.target.checked)}
                className="accent-rose-500"
              />
              <span>同屏挂载「⚠️ 民办普高/民办三本对照组」比算差价</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {EDU_STAGE_GROUP_LABELS.map((grp) => {
              const groupPaths = EDU_PK_DATA.filter((p) => p.stage_group === grp.id);
              return (
                <div
                  key={grp.id}
                  className="bg-slate-950/80 border border-slate-800/90 rounded-xl p-3.5 space-y-2.5"
                >
                  <div>
                    <div className="text-xs font-bold text-blue-300">{grp.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {grp.desc}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {groupPaths.map((p) => {
                      const active = selectedIds.includes(p.path_id);
                      return (
                        <button
                          key={p.path_id}
                          onClick={() => handleToggleId(p.path_id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition text-left ${
                            active
                              ? 'bg-blue-500/20 border-blue-400 text-blue-200 font-semibold'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {p.short_name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 家庭教育基金压力测试滑块 */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
              <Sliders className="w-4 h-4" />
              <span>家庭教育准备金底线测试（拖动滑块，实时测算哪条升学路会断供或倒贴）</span>
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              我们将时间快进到入学/入项后第 8 年末（孩子约 23-28 岁），同时计入在校学费、国家生活补贴/学费代偿与毕业后工作反哺储蓄，算清家庭真实净水位：
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1">
              <span className="text-slate-400 mr-1">家庭家底快速代入：</span>
              {[
                { label: '极度拮据/助学贷家庭 (¥2万)', val: 20000 },
                { label: '县城普通工薪 (¥6万)', val: 60000 },
                { label: '二三线工薪积蓄 (¥15万)', val: 150000 },
                { label: '宽裕中产家庭 (¥35万)', val: 350000 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  onClick={() => setFamilyEduFund(preset.val)}
                  className={`px-2.5 py-1 rounded border transition whitespace-nowrap shrink-0 ${
                    familyEduFund === preset.val
                      ? 'bg-blue-500/20 border-blue-500/50 text-blue-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="w-full md:w-96 bg-slate-950 p-4 rounded-xl border border-slate-800">
            <label className="flex justify-between text-xs text-slate-300 mb-2">
              <span>父母可拿出的教育总准备金：</span>
              <span className="text-base font-mono font-bold text-emerald-400 tabular-nums">
                ¥{familyEduFund.toLocaleString()}
              </span>
            </label>
            <input
              type="range"
              min="0"
              max="400000"
              step="10000"
              value={familyEduFund}
              onChange={(e) => setFamilyEduFund(Number(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              <span>¥0 (零家底/纯靠政策补贴)</span>
              <span>¥15万 (工薪积蓄)</span>
              <span>¥40万 (宽裕家庭)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 新增：升学路径财务可行性与预计断供时间横向对比行 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">
              升学财务可行性横向对比行（基于家庭准备金{' '}
              <span className="font-mono text-emerald-400">
                ¥{familyEduFund.toLocaleString()}
              </span>{' '}
              自动测算【供读净花费】与【预计断供风险】）
            </h3>
          </div>
          <span className="text-xs text-emerald-300 font-medium">
            ★ 绿框高亮 = 当前选中方案里对家庭最经济（省钱/倒贴最多）的升学路径
          </span>
        </div>

        <div
          className={`grid grid-cols-1 gap-4 ${
            displayedPaths.length === 4
              ? 'lg:grid-cols-4'
              : displayedPaths.length === 3
              ? 'lg:grid-cols-3'
              : 'lg:grid-cols-2'
          }`}
        >
          {displayedPaths.map((p, idx) => {
            const sim = timeline8Yr[idx];
            const isBestRoi = p.path_id === bestRoiPathId;
            return (
              <div
                key={p.path_id}
                className={`rounded-xl p-4 border transition flex flex-col justify-between gap-2.5 ${
                  isBestRoi
                    ? 'bg-emerald-950/35 border-2 border-emerald-400 shadow-lg shadow-emerald-950/30'
                    : p.is_baseline
                    ? 'bg-rose-950/20 border-rose-500/40'
                    : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">
                    {p.short_name}
                  </span>
                  {isBestRoi && (
                    <span className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 text-[11px] font-bold shrink-0">
                      ★ 最经济升学路径
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-900/90 p-2.5 rounded-lg border border-slate-800/80 font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-400 font-sans">
                      供完毕业净花费
                    </div>
                    <div
                      className={`font-bold text-sm ${
                        sim.totalStudyCost <= 0
                          ? 'text-emerald-400'
                          : sim.isFamilyInDebt
                          ? 'text-rose-400'
                          : 'text-white'
                      }`}
                    >
                      {sim.totalStudyCost <= 0
                        ? `倒贴 +¥${Math.abs(sim.totalStudyCost).toLocaleString()}`
                        : `¥${sim.totalStudyCost.toLocaleString()}`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-sans">
                      第8年末家庭净水位
                    </div>
                    <div
                      className={`font-bold text-sm ${
                        sim.familyNetPositionAtYr8 >= 0
                          ? 'text-amber-300'
                          : 'text-rose-400'
                      }`}
                    >
                      {sim.familyNetPositionAtYr8 >= 0
                        ? `+¥${sim.familyNetPositionAtYr8.toLocaleString()}`
                        : `-¥${Math.abs(sim.familyNetPositionAtYr8).toLocaleString()}`}
                    </div>
                  </div>
                </div>

                <div
                  className={`text-[11px] font-medium flex items-center gap-1.5 ${
                    sim.isFamilyInDebt ? 'text-rose-300' : 'text-emerald-300'
                  }`}
                >
                  {sim.isFamilyInDebt ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  )}
                  <span>{sim.depletionLabel}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 并排 PK 详细卡片矩阵 */}
      <section
        className={`grid grid-cols-1 gap-5 ${
          displayedPaths.length === 4
            ? 'lg:grid-cols-4'
            : displayedPaths.length === 3
            ? 'lg:grid-cols-3'
            : 'lg:grid-cols-2'
        }`}
      >
        {displayedPaths.map((path, idx) => {
          const sim = timeline8Yr[idx];
          const verification = path.source && getEffectiveStatusLight(path.source);
          const facts = path.source?.track_a_hard_facts;
          const reality = path.source?.track_b_reality_slice;
          const netAdvantageVsBaseline =
            sim.familyNetPositionAtYr8 - baselineMetrics.familyNetPositionAtYr8;
          const isBestRoi = path.path_id === bestRoiPathId;

          return (
            <div
              key={path.path_id}
              className={`rounded-2xl border flex flex-col justify-between overflow-hidden ${
                isBestRoi
                  ? 'bg-slate-900 border-2 border-emerald-400'
                  : path.is_baseline
                  ? 'bg-slate-900/60 border-rose-500/30'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div>
                {/* 顶部标识 */}
                <div className="p-5 border-b border-slate-800/80">
                  <div className="flex items-center justify-between text-xs mb-2 gap-2">
                    <span className="font-mono text-slate-300">{path.target_age}</span>
                    <span
                      className={`font-medium text-right ${
                        path.is_baseline ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {path.badge}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white leading-snug">
                    {path.short_name}
                  </h3>
                  {verification && verification.effectiveLight !== 'GREEN' && (
                    <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/40 p-2 text-xs text-amber-200">
                      {verification.degradeReason && <div>{verification.degradeReason}</div>}
                      政策/链接待复核，请以官方门户最新公告为准。
                    </div>
                  )}
                </div>

                <div className="p-5 space-y-4">
                  {/* 核心财务沙盘：供完读书要花多少 vs 第8年末家庭净水位 */}
                  <div
                    className={`p-4 rounded-xl border ${
                      sim.isFamilyInDebt
                        ? 'bg-rose-950/30 border-rose-500/40'
                        : 'bg-emerald-950/20 border-emerald-500/30'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-2 gap-1">
                      <span className="text-xs font-bold text-slate-300">
                        培养/服务期家庭净支出
                      </span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded flex items-center gap-1 shrink-0 ${
                          sim.isFamilyInDebt
                            ? 'bg-rose-500 text-white'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {sim.isFamilyInDebt ? (
                          <>
                            <AlertTriangle className="w-3 h-3" />
                            <span>掏空家底还欠债</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3 h-3" />
                            <span>预算完全兜得住</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="text-2xl font-mono font-bold text-white mb-1 tabular-nums">
                      {sim.totalStudyCost <= 0
                        ? `0元 (净倒贴 +¥${Math.abs(sim.totalStudyCost).toLocaleString()})`
                        : `¥${sim.totalStudyCost.toLocaleString()}`}
                    </div>
                    <div className="text-[11px] text-slate-400 mb-3">
                      官方学费/代偿明细：
                      <strong className="text-emerald-400 ml-1 font-mono tabular-nums">
                        {path.track_a.total_official_tuition_cny <= 0
                          ? `0元 (国家补贴/代偿 +¥${Math.abs(
                              path.track_a.total_official_tuition_cny
                            ).toLocaleString()})`
                          : `¥${path.track_a.total_official_tuition_cny.toLocaleString()} (${path.track_a.duration_years}年总计)`}
                      </strong>
                    </div>

                    <div className="pt-2.5 border-t border-slate-800/80 text-xs flex justify-between items-center">
                      <span className="text-slate-400">第 8 年末家庭+孩子净水位：</span>
                      <span
                        className={`font-mono font-bold text-sm tabular-nums ${
                          sim.familyNetPositionAtYr8 >= 100000
                            ? 'text-amber-400'
                            : sim.familyNetPositionAtYr8 >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {sim.familyNetPositionAtYr8 >= 0
                          ? `+¥${sim.familyNetPositionAtYr8.toLocaleString()}`
                          : `-¥${Math.abs(sim.familyNetPositionAtYr8).toLocaleString()}`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                      (培养期 {path.track_a.duration_years} 年，第 8 年末已工作 {sim.workedYearsAtYr8}{' '}
                      年，反哺储蓄约 ¥{sim.childAccumulatedIncome.toLocaleString()})
                    </div>

                    {!path.is_baseline && (
                      <div className="mt-2.5 pt-2 border-t border-slate-800/60 text-[11px] text-emerald-300">
                        相比民办对照组，第 8 年末家庭总财富多留存{' '}
                        <strong className="font-mono tabular-nums">
                          +¥{netAdvantageVsBaseline.toLocaleString()}
                        </strong>
                      </div>
                    )}
                  </div>

                  {/* 轨 A 硬底牌对比 */}
                  <div className="space-y-2.5 text-xs bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                    <div>
                      <span className="text-slate-500 block mb-0.5">
                        最终法定文凭 / 政策筹码 (轨A)：
                      </span>
                      <span className="text-slate-200 font-semibold">
                        {path.track_a.final_degree}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-800/60">
                      <span className="text-slate-500 block mb-0.5">
                        编制与就业兑现度 (轨A)：
                      </span>
                      <span
                        className={`font-medium ${
                          path.is_baseline ? 'text-rose-300' : 'text-emerald-300'
                        }`}
                      >
                        {path.track_a.bianzhi_guarantee}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-800/60">
                      <span className="text-slate-500 block mb-0.5">准入铁门槛：</span>
                      <span className="text-slate-300">{path.track_a.hard_threshold}</span>
                      {facts && (
                        <p className="mt-1 text-slate-400">
                          学历要求 {facts.education_min} · 体检 {facts.physical_constraints.join(' / ') || '以简章为准'}
                        </p>
                      )}
                    </div>
                    {facts && (
                      <div className="pt-2 border-t border-slate-800/60">
                        <div className="text-slate-500">台账官方裸价</div>
                        <div className="text-slate-200">
                          ¥{facts.official_zero_markup_cost_cny.total_min.toLocaleString()}–
                          ¥{facts.official_zero_markup_cost_cny.total_max.toLocaleString()}
                        </div>
                        <ul className="mt-1 space-y-1 text-slate-400">
                          {facts.official_zero_markup_cost_cny.breakdown.map(({ item, cost_cny }) => (
                            <li key={item}>{item} · {cost_cny}</li>
                          ))}
                        </ul>
                        <ul className="mt-2 space-y-1 text-slate-400">
                          {facts.l1_l2_sources.map((source) => (
                            <li key={source.doc_name}>{source.level} · {source.doc_name}（{source.authority}）</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between gap-2">
                      <span className="text-slate-500 shrink-0">
                        {facts?.portal_tier === 'COMMERCIAL_FIRST_PARTY' ? '商业平台一手入口' : '官方门户'}
                      </span>
                      {path.track_a.portal_url ? (
                        <a
                          href={path.track_a.portal_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-400 hover:underline flex items-center gap-1 text-right"
                        >
                          <span className="truncate max-w-[180px]">
                            {path.track_a.portal_name}
                          </span>
                          <ArrowUpRight className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-slate-400">{path.track_a.portal_name}</span>
                      )}
                    </div>
                  </div>

                  {/* 轨 B 契约枷锁与暗雷对撞 */}
                  <div className="space-y-2.5 text-xs bg-amber-950/10 p-4 rounded-xl border border-amber-500/20">
                    {reality && (
                      <>
                        <p className="rounded border border-amber-500/30 p-2 text-amber-200">
                          {reality.mandatory_disclaimer}
                        </p>
                        <div>
                          <div className="font-semibold text-slate-300">分阶段月净收入</div>
                          <ul className="mt-1 space-y-1 text-slate-400">
                            {reality.net_income_stages.map(({ stage, monthly_cny_range: [min, max] }) => (
                              <li key={stage}>
                                {stage} · ¥{min.toLocaleString()}–¥{max.toLocaleString()}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="font-semibold text-rose-300">劝退红线</div>
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-300">
                            {reality.deal_breakers.map((rule) => <li key={rule}>{rule}</li>)}
                          </ul>
                        </div>
                        <div className="text-amber-100">
                          典型中介报价 ¥{reality.anti_scam_mirror.typical_agency_quote_cny[0].toLocaleString()}–
                          ¥{reality.anti_scam_mirror.typical_agency_quote_cny[1].toLocaleString()}
                        </div>
                      </>
                    )}
                    <div>
                      <span className="text-amber-400/90 font-semibold block mb-0.5">
                        青春锁定期与契约代价 (轨B)：
                      </span>
                      <span className="text-slate-300 leading-relaxed">
                        {path.track_b.lock_in_desc}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-800/60">
                      <span className="text-rose-400 font-semibold block mb-0.5">
                        最大中途翻车风险：
                      </span>
                      <span className="text-slate-300 leading-relaxed">
                        {path.track_b.certificate_risk}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-800/60">
                      <span className="text-slate-400 font-semibold block mb-0.5">
                        一线家长/学长最真实后悔点：
                      </span>
                      <span className="text-slate-300 leading-relaxed">
                        {path.track_b.biggest_regret}
                      </span>
                    </div>
                    {path.track_b.agency_scam_save > 0 && (
                      <div className="pt-2 border-t border-slate-800/60 text-emerald-400">
                        走官方门户直报，立省“内部指标/高价志愿规划”智商税{' '}
                        <strong className="font-mono tabular-nums">
                          ¥{path.track_b.agency_scam_save.toLocaleString()}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 底部拍板指南 */}
              <div className="p-5 bg-slate-950 border-t border-slate-800 space-y-2.5 text-xs">
                <div className="font-bold text-emerald-400">适合拍板此路线的学生/家庭：</div>
                <ul className="space-y-1.5 text-slate-300">
                  {path.verdict_fit.map((v, i) => (
                    <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                      <span className="text-emerald-400 font-bold shrink-0">•</span>
                      <span>{v}</span>
                    </li>
                  ))}
                </ul>
                <div className="font-bold text-rose-400 pt-2 border-t border-slate-800/80">
                  坚决不要选的情况：
                </div>
                <ul className="space-y-1.5 text-slate-400">
                  {path.verdict_avoid.map((v, i) => (
                    <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                      <span className="text-rose-400 font-bold shrink-0">×</span>
                      <span>{v}</span>
                    </li>
                  ))}
                </ul>

                {!path.is_baseline && onJumpToCard && (
                  <div className="pt-3 border-t border-slate-800 flex justify-end">
                    <button
                      onClick={() => onJumpToCard(path.path_id)}
                      className="text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1"
                    >
                      <span>在沙盘总库查看 {path.path_id} 完整双轨证据链</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
