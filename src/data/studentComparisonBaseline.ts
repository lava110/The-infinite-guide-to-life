export const STUDENT_COMPARISON_BASELINE = {
  path_id: 'PATH_BASELINE',
  title: '【对照组】常规盲目硬挤路线（民办普高 → 民办三本 → 毕业海投/自费脱产二战）',
  short_name: '⚠️ 对照组：掏空家底读民办普高/民办三本',
  stage_group: 'BASELINE' as const,
  target_age: '15-22岁盲目从众家庭',
  badge: '高昂沉没成本 · 毕业无编无技能',
  is_baseline: true,
  track_a: {
    duration_years: 7,
    total_official_tuition_cny: 260000, // 3年民办普高14万 + 4年民办本科12万
    living_cost_per_year: 18000,
    final_degree: '民办本科（原三本/独立学院）文凭',
    bianzhi_guarantee: '0保障，毕业直接卷入千万应届生失业潮与申论100:1独木桥',
    hard_threshold: '高额家庭现金流持续输血（7年含生活费总耗近39万）',
    portal_name: '常规高价民办批次',
  },
  track_b: {
    starting_monthly_net: 4500,
    lock_in_years: 0,
    lock_in_desc:
      '名义上完全自由，实则因缺乏硬技能与编制保护，陷入“脱不下长衫”的求职困境',
    certificate_risk:
      '民办文凭在考编与大厂简历关无优势，极易沦为二战、三战全职在家啃老备考族',
    biggest_regret:
      '掏空父母30多万养老钱换来一张缺乏竞争力的文凭，25岁时还要靠家里贴补房租生活费',
    agency_scam_save: 0,
  },
  verdict_fit: [
    '家庭资产丰厚（50万教育支出毫无压力），仅需一张本科文凭继承家业或纯消费型读书',
  ],
  verdict_avoid: [
    '普通工薪/农村/县城家庭，指望靠砸锅卖铁甚或借债读高价民办学校实现阶层跃迁',
  ],
};
