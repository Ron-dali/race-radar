// 赛事雷达 · 手动添加赛事（用户自己填的 → 存进 races，source='manual'，confirmed=true）
// 字段与 AI 发现的完全一致（同一套详情页/甘特图/追踪逻辑都能用）
import { newId, getConfig } from './store.mjs';
import { todayStr as clockToday } from './clock.mjs';

const MODES = ['online', 'offline', 'hybrid'];
const LEVELS = ['S', 'A', 'B', 'C'];

function dateOrEmpty(s) {
  if (!s) return '';
  const m = String(s).match(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/);
  if (!m) return '';
  const [y, mo, d] = m[0].split(/[-/.]/).map(Number);
  if (y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** 把用户填的表单 → 一条完整的 race（同字段） */
export function makeManualRace(b) {
  const name = String(b.name || '').trim();
  if (!name || name.length < 2) throw new Error('请填写赛事名称（至少 2 个字）');
  let url = String(b.url || '').trim();
  if (url && !/^https?:\/\//i.test(url)) {
    if (/^[\w-]+(\.[\w-]+)+/.test(url)) url = 'https://' + url;   // 没写协议 → 自动补 https://
    else throw new Error('官网链接格式不对（需要 http:// 或 https:// 开头）');
  }
  const cfg = getConfig();
  let trackId = String(b.trackId || '').trim();
  if (!trackId || !(cfg.tracks || []).some(t => t.id === trackId)) trackId = (cfg.tracks || [])[0]?.id || '';
  const mode = MODES.includes(b.mode) ? b.mode : '';
  const level = LEVELS.includes(String(b.level || '').toUpperCase()) ? String(b.level).toUpperCase() : '';
  return {
    id: newId('man'),
    trackId,
    name,
    nameEn: '',
    url,
    host: String(b.host || '').trim(),
    regStart: dateOrEmpty(b.regStart),
    regEnd: dateOrEmpty(b.regEnd),
    eventStart: dateOrEmpty(b.eventStart),
    eventEnd: dateOrEmpty(b.eventEnd),
    nextStage: String(b.nextStage || '').trim().slice(0, 200),
    location: String(b.location || '').trim(),
    mode,
    contact: String(b.contact || '').trim().slice(0, 200),
    prize: String(b.prize || '').trim().slice(0, 300),
    level,
    levelWhy: String(b.levelWhy || '').trim().slice(0, 200),
    note: String(b.note || '').trim().slice(0, 300),
    tags: Array.isArray(b.tags) ? b.tags.slice(0, 6).map(String) : [],
    status: 'open',
    priority: 1,
    registered: !!b.registered,
    myProject: String(b.myProject || '').trim(),
    myStatus: b.registered ? 'registered' : '',
    myStatusAt: '',
    myStatusEvidence: '',
    source: 'manual',            // ← 手动添加
    sourceUrl: url,
    confidence: 'high',
    confirmed: true,
    addedAt: clockToday(),
    foundAt: new Date().toISOString(),
    keywordsHit: ''
  };
}
