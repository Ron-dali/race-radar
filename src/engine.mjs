// 赛事雷达 · 核心引擎：扫赛（discover）+ 追踪（track）
// 搜索 = DeepSeek 原生联网（服务端工具 deepseek_web_search）· 一把 DeepSeek Key 全包
// 原则：AI 结果必须带来源；不确定就留空；抓不到的写「未查到」，绝不编。
import { getConfig, getRaces, saveRaces, newId } from './store.mjs';
import { searchChat } from './adapters/deepseek-web.mjs';
import { extractJson, chatJSON } from './adapters/llm.mjs';

export const MY_STATUSES = ['registered', 'submitted', 'initial', 'shortlist', 'final', 'award', 'not_shortlisted', 'unknown'];
export const SCAN_MODEL = 'deepseek-flash';

function todayStr() { return new Date().toISOString().slice(0, 10); }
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

function normName(s) { return String(s || '').toLowerCase().replace(/[\s·\-—_（）()【】\[\]「」"'“”]/g, ''); }
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./i, ''); } catch { return ''; } }

function isDuplicate(candidate, list) {
  const n = normName(candidate.name), h = hostOf(candidate.url);
  for (const r of list) {
    if (normName(r.name) === n) return true;
    if (h && hostOf(r.url) === h && normName(candidate.name).includes(normName(r.name).slice(0, 6))) return true;
  }
  return false;
}

// ══════════════════════════════════════════════════════════════
// ① 扫赛：每赛道关键词 → DeepSeek 联网搜 + 直接回 JSON（一次调用）→ 候选（待确认）
// ══════════════════════════════════════════════════════════════
export async function discover({ trackId = '', maxQueriesPerTrack = 3, maxTokens = 8000, onProgress } = {}) {
  const cfg = getConfig();
  if (!cfg.llm?.apiKey) throw new Error('缺少 DeepSeek API Key（⚙ 设置里填）');

  const tracks = trackId ? cfg.tracks.filter(t => t.id === trackId) : cfg.tracks;
  if (!tracks.length) throw new Error('还没有赛道（先在设置里建赛道/关键词）');

  const existing = getRaces();
  const existingNames = existing.map(r => r.name).slice(0, 60);
  const candidates = [];
  const errors = [];
  let queriesDone = 0;

  for (const tr of tracks) {
    const kws = (tr.keywords || []).filter(Boolean).slice(0, 10);
    if (!kws.length) continue;
    for (const kw of kws.slice(0, maxQueriesPerTrack)) {
      try {
        onProgress?.(`DeepSeek 联网搜「${kw}」…`);

        const sys = `你在帮用户找「现在能报名 或 即将报名」的比赛/赛事/政策申报。请用联网搜索查最新信息。
只输出 JSON，不要解释、不要 markdown。格式：
{"items":[{"name":"赛事全名","url":"该赛事官方或报名页 URL（必须是搜索结果里真实出现的链接）","host":"主办方","regStart":"yyyy-mm-dd 或 空","regEnd":"yyyy-mm-dd 或 空","eventStart":"","eventEnd":"","nextStage":"下一阶段说明（如 3/15 线上初赛）","location":"城市","mode":"online|offline|hybrid","contact":"组委会联系人 姓名/电话（有就写）","prize":"奖金","note":"一句话简介","tags":["AI"],"confidence":"high|medium|low"}]}
规则：
- 只收录 ${new Date().getFullYear()} 年（含）以后还能报名或正在进行 的，不要已结束的。
- 日期不确定就留空字符串，不要虚构。
- url 必须来自搜索结果，不能编。
- 没有符合条件的就输出 {"items":[]}。
- 最多 5 条；同名赛事只留一条。
- 已知已有的（不用再报）：${existingNames.slice(0, 25).join('；')}`;

        const res = await searchChat([
          { role: 'system', content: sys },
          { role: 'user', content: `搜索关键词：${kw}` }
        ], cfg, { maxTokens, model: SCAN_MODEL });

        let parsed;
        try { parsed = extractJson(res.content || '[]'); }
        catch (e) { errors.push(`「${kw}」: 模型输出解析失败 · ${e.message} · ${(res.content||'').slice(0,80)}`); continue; }

        const items = Array.isArray(parsed?.items) ? parsed.items : (Array.isArray(parsed) ? parsed : []);
        for (const it of items) {
          const c = cleanRace({ ...it, trackId: tr.id, keywordsHit: kw });
          if (c && !isDuplicate(c, existing) && !isDuplicate(c, candidates)) candidates.push(c);
        }
        queriesDone++;
        await sleep(300);
      } catch (e) {
        errors.push(`「${kw}」: ${e.message}`);
      }
    }
  }

  if (candidates.length) saveRaces([...existing, ...candidates]);
  return { ok: errors.length === 0 || candidates.length > 0, queries: queriesDone, found: candidates.length, errors, candidates: candidates.map(c => c.name) };
}

// ══════════════════════════════════════════════════════════════
// ② 追踪：已报名（有 myProject）的赛事 → 联网搜「赛事名 + 项目名」→ 入围名单 → 状态
// ══════════════════════════════════════════════════════════════
export async function trackProgress({ raceId = '' } = {}) {
  const cfg = getConfig();
  if (!cfg.llm?.apiKey) throw new Error('缺少 DeepSeek API Key（⚙ 设置里填）');

  const all = getRaces();
  const targets = all.filter(r => r.registered && r.myProject && (!raceId || r.id === raceId));
  if (!targets.length) return { ok: true, tracked: 0, results: [], message: '没有「已报名 + 填了项目名」的赛事' };

  const results = [];
  for (const r of targets) {
    try {
      const sys = `你是赛事进度识别器。请联网搜索：参赛项目「${r.myProject}」在赛事「${r.name}」中的最新状态（入围名单 / 晋级名单 / 决赛名单 / 获奖名单）。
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
          myStatusAt: new Date().toISOString().slice(0, 10),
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
