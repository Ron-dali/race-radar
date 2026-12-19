// 赛事雷达 · 开源示例数据（通用、公开、占位日期）
// ⚠️ 只放「公开示例」，不要放真实个人参赛记录
// 用户首次运行（无 data/races.json）时写入；之后可随便改/删

export const SEED_TRACKS = [
  { id: 't_ai', name: 'AI 智能体', keywords: ['AI 智能体 大赛', '大模型 应用 大赛', 'Agent 黑客松', '人工智能 创新创业 大赛', 'AI Agent 挑战赛 2027', '智能体 创新应用 大赛 报名'] },
  { id: 't_startup', name: '创业大赛', keywords: ['创新创业大赛 报名', '创业大赛 2027', '创客 大赛', '创新创业 大赛 报名 截止', '创业 大赛 奖金', '创客 中国 大赛'] },
  { id: 't_policy', name: '政策申报', keywords: ['人才计划 申报', '专项资金 申报', '创业扶持 政策', '人才 项目 申报 2027', '创业 扶持 补贴 申报', '专精特新 申报'] }
];

const d = (y, m, dd) => `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;

export const SEED_RACES = [
  // ── 示例 1：正在报名 ──
  {
    id: 'seed_01', trackId: 't_ai',
    name: '示例 · 全国 AI 智能体应用大赛（2027 届）',
    nameEn: 'Sample · National AI Agent Application Contest 2027',
    url: 'https://example.com/agent-contest',
    host: '示例主办单位',
    regStart: d(2027, 1, 5), regEnd: d(2027, 3, 1),
    eventStart: d(2027, 3, 15), eventEnd: d(2027, 4, 20),
    nextStage: '报名中 → 3/15 线上初赛',
    location: '上海', mode: 'hybrid',
    contact: '组委会 张老师 010-00000000',
    prize: '一等奖 5 万元',
    note: '面向 AI 智能体、大模型应用、工作流自动化方向的个人与团队。',
    tags: ['AI', '智能体'],
    status: 'open', priority: 1,
    registered: false, myProject: '', myStatus: '', myStatusAt: '', myStatusEvidence: '',
    source: 'seed', sourceUrl: '', confidence: 'example',
    level: 'A', levelWhy: '全国性赛事 + 一等奖 5 万元（示例）',
    addedAt: d(2026, 12, 18)
  },
  // ── 示例 2：即将开始报名 ──
  {
    id: 'seed_02', trackId: 't_ai',
    name: '示例 · 全国人工智能创新应用大赛（第四届）',
    nameEn: 'Sample · National AI Innovation Contest (4th)',
    url: 'https://example.com/ai-innovation',
    host: '示例主办单位',
    regStart: d(2027, 3, 1), regEnd: d(2027, 6, 30),
    eventStart: d(2027, 7, 1), eventEnd: d(2027, 12, 1),
    nextStage: '3/1 开放报名',
    location: '北京 / 线上', mode: 'hybrid',
    contact: '010-00000001',
    prize: '一等奖 10 万元',
    note: '国家级人工智能创新应用赛事，设技术创新、行业赋能等赛道。',
    tags: ['AI', '国家级'],
    status: 'open', priority: 1,
    registered: false, myProject: '', myStatus: '', myStatusAt: '', myStatusEvidence: '',
    source: 'seed', sourceUrl: '', confidence: 'example',
    level: 'A', levelWhy: '国家级人工智能创新应用赛事（示例）',
    addedAt: d(2026, 12, 18)
  },
  // ── 示例 3：创业大赛 ──
  {
    id: 'seed_03', trackId: 't_startup',
    name: '示例 · 全国创新创业大赛（2027）',
    nameEn: 'Sample · National Startup Contest 2027',
    url: 'https://example.com/startup-2027',
    host: '示例主办单位',
    regStart: d(2027, 4, 1), regEnd: d(2027, 6, 15),
    eventStart: d(2027, 7, 1), eventEnd: d(2027, 10, 30),
    nextStage: '4/1 开放报名',
    location: '全国分赛区', mode: 'offline',
    contact: '组委会 李老师 021-00000002',
    prize: '一等奖 20 万元',
    note: '面向科技型中小企业、创业团队的综合性赛事；需提交商业计划书。',
    tags: ['创业', '企业组'],
    status: 'open', priority: 2,
    registered: false, myProject: '', myStatus: '', myStatusAt: '', myStatusEvidence: '',
    source: 'seed', sourceUrl: '', confidence: 'example',
    level: 'B', levelWhy: '面向中小企业的综合性赛事（示例）',
    addedAt: d(2026, 12, 18)
  },
  // ── 示例 4：政策申报 ──
  {
    id: 'seed_04', trackId: 't_policy',
    name: '示例 · 省级创业人才专项（最高 500 万）',
    nameEn: 'Sample · Provincial Entrepreneurship Talent Program',
    url: 'https://example.com/talent-program',
    host: '示例省人才办 · 省工信厅',
    regStart: d(2027, 4, 1), regEnd: d(2027, 5, 15),
    eventStart: d(2027, 5, 16), eventEnd: d(2027, 9, 30),
    nextStage: '4/1 开放申报 → 5/15 截止',
    location: '线上申报', mode: 'online',
    contact: '省工信厅 0871-00000003',
    prize: '最高 500 万元竞争性项目经费',
    note: '不是比赛，是人才/项目政策申报；需满足创办企业 5 年以内等条件。',
    tags: ['政策', '人才'],
    status: 'open', priority: 1,
    registered: false, myProject: '', myStatus: '', myStatusAt: '', myStatusEvidence: '',
    source: 'seed', sourceUrl: '', confidence: 'example',
    level: 'S', levelWhy: '省级人才专项 + 最高 500 万元经费（示例）',
    addedAt: d(2026, 12, 18)
  },
  // ── 示例 5：已报名 + 已填项目名（演示「进度追踪」状态）──
  {
    id: 'seed_05', trackId: 't_ai',
    name: '示例 · 某 AI 创业专项赛（已报名 · 决赛阶段）',
    nameEn: 'Sample · AI Startup Special Track (registered · final)',
    url: 'https://example.com/ai-startup-track',
    host: '示例主办单位',
    regStart: d(2026, 11, 1), regEnd: d(2026, 12, 1),
    eventStart: d(2026, 12, 10), eventEnd: d(2026, 12, 26),
    nextStage: '12/26 全国总决赛（现场路演）',
    location: '北京', mode: 'offline',
    contact: '组委会 王老师 010-00000004',
    prize: '一等奖 5 万元',
    note: '演示：已报名 + 已填项目名 → 工具会在官方名单里找你的项目名。',
    tags: ['AI', '创业'],
    status: 'open', priority: 1,
    registered: true, myProject: '示例项目：一个人也能干活',
    myStatus: 'final', myStatusAt: d(2026, 12, 15),
    myStatusEvidence: 'https://example.com/ai-startup-track/finalists',
    source: 'seed', sourceUrl: '', confidence: 'example',
    level: 'A', levelWhy: 'AI 创业专项赛 + 5 万元奖金（示例）',
    addedAt: d(2026, 12, 18)
  },
  // ── 示例 6：已结束（灰色）──
  {
    id: 'seed_06', trackId: 't_startup',
    name: '示例 · 某年度创客大赛（已结束）',
    nameEn: 'Sample · Maker Contest (closed)',
    url: 'https://example.com/maker',
    host: '示例主办单位',
    regStart: d(2026, 5, 1), regEnd: d(2026, 7, 10),
    eventStart: d(2026, 8, 1), eventEnd: d(2026, 10, 1),
    nextStage: '',
    location: '线上', mode: 'online',
    contact: '',
    prize: '',
    note: '示例：已过期 → 甘特图上显示灰色。',
    tags: ['创客'],
    status: 'closed', priority: 3,
    registered: false, myProject: '', myStatus: '', myStatusAt: '', myStatusEvidence: '',
    source: 'seed', sourceUrl: '', confidence: 'example',
    level: 'C', levelWhy: '年度创客大赛（示例·已结束）',
    addedAt: d(2026, 12, 18)
  }
];
