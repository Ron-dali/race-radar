// 赛事雷达 · 核心引擎：扫赛（discover）+ 追踪（track）
// 搜索 = DeepSeek 原生联网（服务端工具 deepseek_web_search）· 一把 DeepSeek Key 全包
// 原则：AI 结果必须带来源；不确定就留空；抓不到的写「未查到」，绝不编。
import { getConfig, saveConfig, getRaces, saveRaces, newId } from './store.mjs';
import { searchChat } from './adapters/deepseek-web.mjs';
import { extractJson, chatJSON } from './adapters/llm.mjs';
import { nowText, todayStr as clockToday, isStillOpen } from './clock.mjs';

export const MY_STATUSES = ['registered', 'submitted', 'initial', 'shortlist', 'final', 'award', 'not_shortlisted', 'unknown'];
export const SCAN_MODEL = 'deepseek-flash';

// 一律用本机本地日期（不是 toISOString 的 UTC 日期——北京时间 0~8 点会差一天）
function todayStr() { return clockToday(); }
function nowIso() { return new Date().toISOString(); }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/** 从 AI 输出里清洗一条 race（防脏数据） */
function cleanRace(r) {
  if (!r || typeof r !== 'object') return null;
  const name = String(r.name || '').trim();
  if (!name || name.length < 4) return null;
  const dateOrNull = (s) => {
    if (!s) return '';
    const m = String(s).match(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/);
    if (!m) return '';
    const [y, mo, d] = m[0].split(/[-/.]/).map(Number);
    if (y < 2025 || y > 2030 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  const url = String(r.url || '').trim();
  if (!/^https?:\/\//i.test(url)) return null;        // 没来源链接 → 不要
  return {
    id: newId('auto'),
    trackId: r.trackId || '',
    name,
    nameEn: String(r.nameEn || '').trim(),
    url,
    host: String(r.host || '').trim(),
    regStart: dateOrNull(r.regStart), regEnd: dateOrNull(r.regEnd),
    eventStart: dateOrNull(r.eventStart), eventEnd: dateOrNull(r.eventEnd),
    nextStage: String(r.nextStage || '').trim(),
    location: String(r.location || '').trim(),
    mode: ['online', 'offline', 'hybrid'].includes(r.mode) ? r.mode : '',
    contact: String(r.contact || '').trim(),
    prize: String(r.prize || '').trim(),
    // 含金量（AI 评估）：S/A/B/C，未评则空
    level: ['S', 'A', 'B', 'C'].includes(String(r.level || '').toUpperCase()) ? String(r.level).toUpperCase() : '',
    levelWhy: String(r.levelWhy || '').trim().slice(0, 200),
    note: String(r.note || '').trim().slice(0, 300),
    tags: Array.isArray(r.tags) ? r.tags.slice(0, 6).map(String) : [],
    status: 'open', priority: 2,
    registered: false, myProject: '', myStatus: '', myStatusAt: '', myStatusEvidence: '',
    source: 'ai', sourceUrl: url, confidence: r.confidence || 'medium',
    confirmed: false,
    addedAt: todayStr(),
    foundAt: nowIso(),
    keywordsHit: r.keywordsHit || ''
  };
}

/** 繁体→简体（只列赛事名里常见的字；不做全文转换）*/
const TRAD_PAIRS = '體体應应賽赛屆届創创電电學学會会計计畫画產产業业國国際际區区辦办機机构构聯联網网络络訊讯資资動动態态開开關关於于為为數数據据臺台湾湾總总獎奖點点線线與与來来後后們们個个實实現现發发師师戰战險险驗验評评審审補补園园農农醫医藥药護护認认證证書书結结論论壇坛設设選选擇择報报時时間间費费條条專专極极歡欢輕輕鬆松習习歷历練练環环競竞爭争導导廳厅縣县鄉乡鎮镇雙双匯汇滬沪廣广东东門门車车馬马龍龙鳥鸟魚鱼鳳凤億亿萬万興兴舉举樣样簡简變变轉转換换讓让說说讀读寫写聽听這这邊边遠远進进運运還还過过達达適适遺遗郵邮釋释鐘钟鐵铁銀银錢钱銷销鎖锁長长陽阳陰阴隨随難难雲云靈灵靜静響响頁页頂顶項项順顺預预領领頭头題题顏颜願愿類类風风飛飞館馆麥麦黃黄黨党齊齐舊旧擴扩攝摄標标檢检權权歲岁殺杀殼壳氣气決决沒没測测準准溫温滿满漢汉澤泽煉炼熱热爭争爾尔牽牵獨独獲获當当盡尽監监盤盘眾众確确礎础禮礼稱称穩稳窮穷節节範范築筑簽签籃篮紅红約约級级紀纪純纯紙纸細细終终組组給给絕绝統统絲丝經经綠绿維维緊紧聲声職职腦脑臉脸臨临蓋盖藝艺處处號号衛卫裝装製制複复規规視视覽览觀观覺觉觸触談谈請请調调謝谢識识輸输辭辞鄰邻陣阵陳陈陸陆隊队階阶隱隐雜杂離离顯显飲饮駕驾賦赋頒颁嶺岭團团優优勝胜傳传遞递蘭兰灣湾華华東东貴贵慶庆亞亚歐欧新新營营';
const TRAD_MAP = {}; for (let i = 0; i + 1 < TRAD_PAIRS.length; i += 2) TRAD_MAP[TRAD_PAIRS[i]] = TRAD_PAIRS[i + 1];
function toSimp(s) { let o = ''; for (const ch of String(s || '')) o += TRAD_MAP[ch] || ch; return o; }

/** 判断「同一场比赛」用的核心名：
 *  - 繁→简
 *  - 去掉括号里的内容（「（2026）」「（第四届）」「（多智能体决策）」等）
 *  - 去掉「第X届」「2027 / 2027年 / 2027届」
 *  - 去标点空格
 */
function coreName(s) {
  let x = toSimp(String(s || '').toLowerCase());
  x = x.replace(/[（(\[【{「『<《][^）)\]】}」』>》]*[）)\]】}」』>》]/g, '');
  x = x.replace(/第[0-9一二三四五六七八九十百零〇]+届/g, '');
  x = x.replace(/(19|20)\d{2}\s*年度?/g, '');
  x = x.replace(/[\s·\-—_–—（）()【】\[\]「」『』"'“”‘’：:，,。.、!?！？\/\\|+&]+/g, '');
  return x;
}

function normName(s) { return coreName(s); }
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./i, ''); } catch { return ''; } }

/** 是否重复：
 *  1) 相同 URL → 重复
 *  2) 核心名完全相同 → 重复
 *  3) 核心名互相包含（较短的一边 ≥ 8 字）→ 重复
 *  4) 核心名互相包含 + 同域名（较短一边 ≥ 6 字）→ 重复
 *  5) 核心名相似度（bigram Dice）≥ 0.85 且同域名 → 重复
 */
export function isDuplicate(candidate, list) {
  const n = coreName(candidate.name), h = hostOf(candidate.url);
  const cu = String(candidate.url || '').replace(/#.*$/, '');
  for (const r of list) {
    const m = coreName(r.name);
    if (cu && h && (r.url || '').replace(/#.*$/, '') === cu) return true;
    if (!n || !m) continue;
    if (m === n) return true;
    const shorter = Math.min(m.length, n.length);
    if (shorter >= 8 && (m.includes(n) || n.includes(m))) return true;
    const sameHost = !!h && hostOf(r.url) === h;
    if (shorter >= 6 && sameHost && (m.includes(n) || n.includes(m))) return true;
    if (sameHost && shorter >= 6 && diceBigram(m, n) >= 0.85) return true;
  }
  return false;
}
function diceBigram(a, b) {
  const bg = s => { const out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; };
  const A = bg(a), B = bg(b); let inter = 0; for (const x of A) if (B.has(x)) inter++;
  return (A.size + B.size) ? 2 * inter / (A.size + B.size) : 0;
}

// ══════════════════════════════════════════════════════════════
// ① 扫赛：每赛道关键词 → DeepSeek 联网搜 + 直接回 JSON（一次调用）→ 候选（待确认）
//    · 日期：每次扫描都读用户电脑的系统时钟（nowText()），不写死年份
//    · 条数：不设上限（有多少报多少）
//    · 关键词：一次用该赛道「全部」关键词（不再只前 3 个）；总上限 maxKeywordsPerTrack（默认 8）
//              + 轮换（轮到第几个记在 cfg.scanCursor，下次接着往下轮）→ 多扫几次能覆盖全部
//    · 进度：onProgress({ stage, index, total, keyword, elapsedMs }) 实时回调（界面显示「正在检索 2/8 … 已 12s」）
// ══════════════════════════════════════════════════════════════
const DEFAULT_MAX_KEYWORDS = 8;

/** 选中要扫的关键词：全部关键词从 cursor 开始轮转，取最多 limit 个 */
export function pickKeywords(keywords, cursor = 0, limit = DEFAULT_MAX_KEYWORDS) {
  const list = (keywords || []).filter(Boolean);
  if (!list.length) return { picked: [], nextCursor: 0 };
  const lim = Math.max(1, Math.min(Number(limit) || DEFAULT_MAX_KEYWORDS, DEFAULT_MAX_KEYWORDS));
  const start = ((Number(cursor) || 0) % list.length + list.length) % list.length;
  const picked = [];
  for (let i = 0; i < Math.min(lim, list.length); i++) picked.push(list[(start + i) % list.length]);
  return { picked, nextCursor: (start + picked.length) % list.length };
}

export async function discover({ trackId = '', maxQueriesPerTrack = DEFAULT_MAX_KEYWORDS, maxTokens = 16000, onProgress } = {}) {
  const cfg = getConfig();
  if (!cfg.llm?.apiKey) throw new Error('缺少 DeepSeek API Key（⚙ 设置里填）');

  const tracks = trackId ? cfg.tracks.filter(t => t.id === trackId) : cfg.tracks;
  if (!tracks.length) throw new Error('还没有赛道（先在设置里建赛道/关键词）');

  const existing = getRaces();
  const existingNames = existing.map(r => r.name);           // 全部（不只是前 25 条）
  const candidates = [];
  const errors = [];
  const expired = [];
  let queriesDone = 0;
  let planned = 0, done = 0;
  let seedsRemoved = 0;
  const t0 = Date.now();
  const NOW = nowText();                                      // ← 每次扫描时从本机时钟读

  // 先把所有赛道要扫的关键词排好（带轮换 cursor）
  const cursorMap = (cfg.scanCursor && typeof cfg.scanCursor === 'object') ? cfg.scanCursor : {};
  const plan = [];
  for (const tr of tracks) {
    const r = pickKeywords(tr.keywords, cursorMap[tr.id] || 0, maxQueriesPerTrack);
    if (!r.picked.length) continue;
    plan.push({ tr, picked: r.picked, nextCursor: r.nextCursor });
  }
  planned = plan.reduce((a, p) => a + p.picked.length, 0);
  onProgress?.({ stage: 'start', index: 0, total: planned, keyword: '', elapsedMs: 0 });

  for (const { tr, picked, nextCursor } of plan) {
    for (const kw of picked) {
      const tKw = Date.now();
      try {
        onProgress?.({ stage: 'searching', index: done + 1, total: planned, keyword: kw, elapsedMs: Date.now() - t0, keywordElapsedMs: 0 });
        onProgress?.(`正在检索 ${done + 1}/${planned}：${kw} … 已 ${Math.round((Date.now() - t0) / 1000)}s`);

        const sys = `你在帮用户找「报名截止时间还没过、现在仍然可以报名」的比赛/赛事/政策申报。请用联网搜索查最新信息。
⏰ 现在是：${NOW}（这是用户电脑的系统时间，判断「是否还能报名」一律以它为准；不要用你记忆里的日期）

只输出 JSON，不要解释、不要 markdown。格式：
{"items":[{"name":"赛事全名","url":"该赛事官方或报名页 URL（必须是搜索结果里真实出现的链接）","host":"主办方（谁办的，多个用顿号）","regStart":"yyyy-mm-dd 或 空","regEnd":"yyyy-mm-dd 或 空","eventStart":"","eventEnd":"","nextStage":"下一阶段说明（如 3/15 线上初赛）","location":"城市","mode":"online|offline|hybrid","contact":"组委会联系人 姓名/电话（有就写）","prize":"奖金/奖品（有就写，具体金额）","level":"S|A|B|C","levelWhy":"含金量判断依据，一句话（如：国家级主办 + 奖金 100 万 + 已办 5 届）","note":"一句话简介","tags":["AI"],"confidence":"high|medium|low"}]}
规则：
- 【最重要】只收录「报名截止日期 ≥ ${clockToday()}（今天）」的赛事，也就是现在仍可报名 / 正在进行中的。报名已经截止的一律不要（即使它 2027 年才开赛）。
- 只找到一条就报一条；【不限条数】—— 符合条件的全部列出来（不要只列 5 条或几条），有名有姓的都报。
- 日期不确定就留空字符串，不要虚构。regEnd 空着 = 不确定，照样列。
- url 必须来自搜索结果，不能编。**尽量给「该赛事的专门页面」**（赛事官网/报名页/官方公告页，链接里通常带赛事名或日期）；不要填网站首页（如 https://xxx.edu.cn/ 这种根路径）。找不到专门页才用搜索结果里最相关的那条。
- host 主办方：写**谁办的**（单位名）。搜不到就留空，不要编。
- prize 奖励：有就写具体金额/奖品（如「一等奖 5 万元」「总奖金 100 万元」）；没有就留空。
- **含金量 level** 按下面评（必须给）：
  · S = 顶级：国家部委/国际知名机构主办，或奖金 ≥ 100 万元，或行业顶会/顶赛
  · A = 高：省级/知名大厂/名校主办，且奖金 ≥ 10 万元 或 有较高行业认可度
  · B = 中：区域/高校/普通机构主办，有一定规模
  · C = 一般：小型/校内/新办/信息少的比赛
  level 只能填 S/A/B/C 之一。levelWhy 用一句话写为什么（不超过 30 字，别夸大）。
- 没有符合条件的就输出 {"items":[]}。
- 同名赛事只留一条。
- 已知已有的（不用再报）：${existingNames.join('；')}`;

        const res = await searchChat([
          { role: 'system', content: sys },
          { role: 'user', content: `搜索关键词：${kw}` }
        ], cfg, { maxTokens, model: SCAN_MODEL });

        let parsed;
        try { parsed = extractJson(res.content || '[]'); }
        catch (e) { errors.push(`「${kw}」: 模型输出解析失败 · ${e.message} · ${(res.content||'').slice(0,80)}`); done++; onProgress?.({ stage: 'keywordDone', index: done, total: planned, keyword: kw, elapsedMs: Date.now() - t0, keywordElapsedMs: Date.now() - tKw, found: 0, error: e.message }); continue; }

        const items = Array.isArray(parsed?.items) ? parsed.items : (Array.isArray(parsed) ? parsed : []);
        let newly = 0;
        for (const it of items) {
          const c = cleanRace({ ...it, trackId: tr.id, keywordsHit: kw });
          if (!c) continue;
          // 本机时钟兜底：模型说「还能报」但 regEnd 已经过了今天的 → 丢掉（regEnd 空 = 不确定，保留）
          if (!isStillOpen(c)) { expired.push(c.name); continue; }
          if (!isDuplicate(c, existing) && !isDuplicate(c, candidates)) { candidates.push(c); newly++; }
        }
        queriesDone++; done++;
        onProgress?.({ stage: 'keywordDone', index: done, total: planned, keyword: kw, elapsedMs: Date.now() - t0, keywordElapsedMs: Date.now() - tKw, found: newly });
        await sleep(300);
      } catch (e) {
        errors.push(`「${kw}」: ${e.message}`);
        done++;
        onProgress?.({ stage: 'keywordDone', index: done, total: planned, keyword: kw, elapsedMs: Date.now() - t0, keywordElapsedMs: Date.now() - tKw, found: 0, error: e.message });
      }
    }
    // 轮换：该赛道下次从下一个关键词接着搜
    cursorMap[tr.id] = nextCursor;
  }

  // 只要已经有「真赛事」（这次搜到的，或以前留下的），就把示例数据（source:'seed'）全部清掉
  const isSeed = (r) => r && (r.source === 'seed' || /^seed_/.test(String(r.id || '')));
  const seeds = existing.filter(isSeed);
  const kept = existing.filter(r => !isSeed(r));
  const real = kept.length > 0 || candidates.length > 0;
  const dropSeeds = real && seeds.length > 0;
  if (candidates.length || dropSeeds) saveRaces([...kept, ...candidates]);
  if (dropSeeds) seedsRemoved = seeds.length;
  // 存轮换游标（只更新本次涉及赛道的 cursor）
  try { saveConfig({ scanCursor: cursorMap }); } catch { /* ignore */ }
  const elapsedMs = Date.now() - t0;
  onProgress?.({ stage: 'done', index: done, total: planned, keyword: '', elapsedMs, found: candidates.length, errors: errors.length, expired: expired.length, seedsRemoved });
  return { ok: errors.length === 0 || candidates.length > 0, queries: queriesDone, planned, found: candidates.length, errors, expired, candidates: candidates.map(c => c.name), now: NOW, elapsedMs, seedsRemoved };
}

// ══════════════════════════════════════════════════════════════
// ② 追踪：已报名（有 myProject）的赛事 → 联网搜「赛事名 + 项目名」→ 入围名单 → 状态
// ══════════════════════════════════════════════════════════════
export async function trackProgress({ raceId = '' } = {}) {
  const cfg = getConfig();
  if (!cfg.llm?.apiKey) throw new Error('缺少 DeepSeek API Key（⚙ 设置里填）');

  const all = getRaces();
  const targets = all.filter(r => !r.hidden && r.registered && r.myProject && (!raceId || r.id === raceId));
  if (!targets.length) return { ok: true, tracked: 0, results: [], message: '没有「已报名 + 填了项目名」的赛事' };

  const results = [];
  const NOW = nowText();                                      // ← 每次追踪时读本机时钟
  for (const r of targets) {
    try {
      const sys = `你是赛事进度识别器。请联网搜索：参赛项目「${r.myProject}」在赛事「${r.name}」中的最新状态（入围名单 / 晋级名单 / 决赛名单 / 获奖名单）。
⏰ 现在是：${NOW}（用户电脑的系统时间，判断进度阶段以它为准）。

只输出 JSON：{"status":"registered|submitted|initial|shortlist|final|award|not_shortlisted|unknown","evidence":"搜索结果里出现项目名的那句话（原文，没有就空）","url":"证据来源URL（真实搜到的；没有就空）","nextStage":"下一阶段时间或说明（有就写）"}
规则：
- 只有搜索结果里**明确出现**项目名/参赛者名字（或明确官方名单里有）才可判定为 shortlist/final/award/not_shortlisted。
- 找不到就 status="unknown"，不要猜。
- 如果只是报名期，status 给 registered 即可。
- 不确定就 unknown。`;

      const res = await searchChat([
        { role: 'system', content: sys },
        { role: 'user', content: `赛事：${r.name}\n我的项目：${r.myProject}` }
      ], cfg, { maxTokens: 4000, model: SCAN_MODEL });

      let out = {};
      try { out = extractJson(res.content || '{}'); } catch { out = {}; }

      const st = MY_STATUSES.includes(out?.status) ? out.status : 'unknown';
      const idx = all.findIndex(x => x.id === r.id);
      if (idx >= 0) {
        all[idx] = {
          ...all[idx],
          myStatus: st,
          myStatusAt: clockToday(),
          myStatusEvidence: String(out?.url || (res.sources?.[0]?.url) || '').slice(0, 500),
          myStatusEvidenceText: String(out?.evidence || '').slice(0, 300),
          nextStage: String(out?.nextStage || all[idx].nextStage || '').slice(0, 200)
        };
      }
      results.push({ id: r.id, name: r.name, project: r.myProject, status: st, evidence: out?.evidence || '' });
      await sleep(300);
    } catch (e) {
      results.push({ id: r.id, name: r.name, error: e.message });
    }
  }
  saveRaces(all);
  return { ok: true, tracked: targets.length, results };
}

export function statusLabels() { return MY_STATUSES; }

/** 一条赛事「信息有多全」→ 分数（用于重复时决定保留哪一条） */
function completeness(r) {
  let s = 0;
  if (r.registered) s += 50;                 // 已报名的永远优先留
  if (r.myProject) s += 30;
  if (r.myStatus && r.myStatus !== 'unknown') s += 20;
  if (r.confirmed === true) s += 10;
  for (const k of ['url', 'host', 'regStart', 'regEnd', 'eventStart', 'eventEnd', 'nextStage', 'location', 'mode', 'contact', 'prize', 'level', 'levelWhy', 'note']) if (r[k]) s += 1;
  if (Array.isArray(r.tags)) s += Math.min(r.tags.length, 3);
  if (r.source === 'manual') s += 5;         // 手动填的优先
  // 名字越简洁越像「主名」：括号、繁体、过长都扣一点（只做 tie-break，不能盖过「信息更全」）
  const nm = String(r.name || '');
  if (/[（）()\[\]【】]/.test(nm)) s -= 0.5;
  if (/[\u4e00-\u9fff]/.test(toSimp(nm)) && nm !== toSimp(nm)) s -= 0.5;  // 含繁体字
  s -= Math.min(nm.length, 40) * 0.02;       // 名字越短越好一点
  return s;
}

/**
 * 清理历史重复：按 isDuplicate 分组，每组保留「信息最全」的一条（已报名/手动/有日期奖金等优先）
 * @returns {{removed:string[], removedIds:string[], keptCount:number, groups:Array<{keep:string, drop:string[]}>}}
 */
export function cleanDuplicates() {
  const all = getRaces();
  if (all.length < 2) return { removed: [], removedIds: [], keptCount: all.length, groups: [] };
  // 按完整度从高到低排，依次「保留或归并」
  const sorted = [...all].sort((a, b) => completeness(b) - completeness(a));
  const kept = [];
  const dropIds = new Set();
  const groups = [];
  for (const r of sorted) {
    const hit = kept.find(k => isDuplicate(r, [k]));   // 与已保留的任一条比
    if (hit) {
      dropIds.add(r.id);
      const g = groups.find(x => x.keepId === hit.id);
      if (g) g.drop.push(r.name); else groups.push({ keepId: hit.id, keep: hit.name, drop: [r.name] });
      // 并入: 用重复项里更具体的信息补「保留项」缺的字段
      for (const k of ['level', 'levelWhy', 'prize', 'host', 'contact', 'nextStage', 'note', 'location', 'mode', 'regStart', 'regEnd', 'eventStart', 'eventEnd']) {
        if (!hit[k] && r[k]) hit[k] = r[k];
      }
    } else kept.push(r);
  }
  // 保持原列表顺序
  const order = new Map(all.map((r, i) => [r.id, i]));
  kept.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  if (dropIds.size) saveRaces(kept);
  return {
    removed: all.filter(r => dropIds.has(r.id)).map(r => r.name),
    removedIds: [...dropIds],
    keptCount: kept.length,
    groups: groups.map(g => ({ keep: g.keep, drop: g.drop }))
  };
}
