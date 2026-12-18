// 赛事雷达 · 数据层（零依赖）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** 是否以 SEA 单文件 exe 运行 */
export function isSea() {
  try {
    const sea = process.getBuiltinModule ? process.getBuiltinModule('node:sea') : null;
    if (sea && typeof sea.isSea === 'function' && sea.isSea()) return true;
  } catch { /* ignore */ }
  return process.env.RR_BUNDLED === '1';
}

/** 程序所在目录：打包后(exe) = exe 所在目录；开发时 = 项目根 */
export function appRoot() {
  if (process.env.RR_HOME) return process.env.RR_HOME;
  // Node SEA / bun --compile：process.execPath 指向 exe 自身
  if (isSea()) return path.dirname(process.execPath);
  return path.resolve(__dirname, '..');
}

export function dataDir() {
  const d = process.env.RR_DATA_DIR || path.join(appRoot(), 'data');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

const F_CONFIG = () => path.join(dataDir(), 'config.json');
const F_RACES = () => path.join(dataDir(), 'races.json');
const F_SCANS = () => path.join(dataDir(), 'scans.json');

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error('[store] read fail', file, e.message);
    return fallback;
  }
}
function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj, null, 2), 'utf8');
}

// ─────────────────────────── 配置 ───────────────────────────
export function defaultConfig() {
  return {
    version: 1,
    locale: 'zh',
    onboarded: false,
    identity: '',            // founder | student | dev | researcher | other
    region: '',              // CN | global | <省份>
    tracks: [],              // [{id,name,keywords:[]}]
    search: { provider: 'tavily', apiKey: '' },
    llm: { baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' },
    scanFrequency: 'daily',  // manual | 6h | daily | weekly
    autostart: false,
    lastScanAt: null
  };
}

export function getConfig() {
  const c = readJson(F_CONFIG(), null);
  if (!c) return defaultConfig();
  return deepMerge(defaultConfig(), c);
}

export function saveConfig(cfg) {
  const cur = getConfig();
  const next = deepMerge(cur, cfg || {});
  writeJson(F_CONFIG(), next);
  return next;
}

export function resetConfig() {
  const c = defaultConfig();
  writeJson(F_CONFIG(), c);
  return c;
}

function deepMerge(a, b) {
  if (Array.isArray(b)) return b;
  if (b && typeof b === 'object' && a && typeof a === 'object' && !Array.isArray(a)) {
    const out = { ...a };
    for (const k of Object.keys(b)) out[k] = deepMerge(a[k], b[k]);
    return out;
  }
  return b === undefined ? a : b;
}

// ─────────────────────────── 赛事 ───────────────────────────
/** race: 见 README 数据模型 */
export function getRaces() {
  const r = readJson(F_RACES(), null);
  return Array.isArray(r) ? r : [];
}
export function saveRaces(list) {
  writeJson(F_RACES(), list);
}

export function newId(prefix = 'r') {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** 合并式更新一条赛事；找不到返回 null */
export function patchRace(id, patch) {
  const list = getRaces();
  const i = list.findIndex(x => x.id === id);
  if (i < 0) return null;
  list[i] = { ...list[i], ...patch };
  saveRaces(list);
  return list[i];
}

export function deleteRace(id) {
  const list = getRaces();
  const out = list.filter(x => x.id !== id);
  saveRaces(out);
  return out.length !== list.length;
}

export function addRaces(races) {
  const list = getRaces();
  list.push(...races);
  saveRaces(list);
  return races;
}

// ─────────────────────────── 扫描记录 ───────────────────────────
export function getScans() {
  return readJson(F_SCANS(), { lastRunAt: null, lastResult: null, runs: [] });
}
export function saveScans(s) { writeJson(F_SCANS(), s); }

export function addScanRun(run) {
  const s = getScans();
  s.runs = (s.runs || []).slice(-49);
  s.runs.push(run);
  s.lastRunAt = run.at;
  s.lastResult = run;
  saveScans(s);
}

export { F_CONFIG, F_RACES, F_SCANS };
