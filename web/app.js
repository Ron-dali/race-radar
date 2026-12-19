/* 赛事雷达 · 前端单页（无框架） */
'use strict';

const S = {
  cfg: null, races: [], scans: {}, i18n: { zh: {}, en: {} }, providers: [], statuses: [],
  activeTrack: null, filter: 'all', scanning: false, dataDir: '', toastTimer: null
};
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function t(k) { const loc = S.cfg?.locale || 'zh'; return (S.i18n[loc] || S.i18n.zh || {})[k] ?? k; }

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.error || ('HTTP ' + r.status));
  return j;
}

async function load() {
  const r = await (await fetch('/api/bootstrap')).json();
  Object.assign(S, { cfg: r.cfg, races: r.races, scans: r.scans, i18n: r.i18n, providers: r.providers, statuses: r.statuses, dataDir: r.dataDir });
  if (!S.activeTrack || !S.cfg.tracks.find(x => x.id === S.activeTrack)) S.activeTrack = S.cfg.tracks[0]?.id || null;
}

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(S.toastTimer); S.toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

/* ═══════════════════════ 顶栏 ═══════════════════════ */
function applyStatic() {
  document.documentElement.lang = S.cfg.locale === 'en' ? 'en' : 'zh-CN';
  $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
}

function trackRacesAll(tid) {
  if (!tid) return S.races;
  return S.races.filter(r => (r.trackId || '') === tid || !r.trackId);
}
/** 列表用：排除「已隐藏」（隐藏=不再显示、下次搜索也不报，可恢复） */
function trackRaces(tid) { return trackRacesAll(tid).filter(r => !r.hidden); }
/** 隐藏的（可从「含隐藏」筛选里恢复） */
function hiddenRaces(tid) { return trackRacesAll(tid).filter(r => r.hidden); }
/** 排序：已报名置顶 → 其余按报名开始日期 */
function sortRaces(list) {
  return [...list].sort((a, b) => (Number(!!b.registered) - Number(!!a.registered)) || ((a.regStart || '9999') < (b.regStart || '9999') ? -1 : 1));
}

function renderTabs() {
  const el = $('#tabs'); el.innerHTML = '';
  (S.cfg.tracks || []).forEach(tr => {
    const n = S.races.filter(r => (r.trackId || '') === tr.id && !r.hidden).length;
    const d = document.createElement('div');
    d.className = 'tab' + (tr.id === S.activeTrack ? ' active' : '');
    d.dataset.id = tr.id;
    d.innerHTML = `<span class="tn">${esc(tr.name)}</span><span class="cnt">${n}</span><span class="pencil" data-act="rename" title="${esc(t('renameTrack'))}">✎</span>`;
    d.addEventListener('click', ev => {
      if (ev.target.dataset.act === 'rename') { ev.stopPropagation(); renameTrack(tr.id); return; }
      S.activeTrack = tr.id; render();
    });
    el.appendChild(d);
  });
  const add = document.createElement('div');
  add.className = 'tab tab-add'; add.textContent = t('addTrack');
  add.addEventListener('click', addTrack);
  el.appendChild(add);
}

async function renameTrack(id) {
  const tr = S.cfg.tracks.find(x => x.id === id); if (!tr) return;
  const name = prompt(t('renameTrack'), tr.name); if (name == null) return;
  tr.name = name.trim() || tr.name;
  await api('/api/config', { tracks: S.cfg.tracks }); await load(); render();
}
async function addTrack() {
  const name = prompt(t('addTrack').replace(/^＋\s*/, '')); if (!name || !name.trim()) return;
  const kw = prompt(t('trackKeywords') + '（' + t('editKeywords') + ' — 用逗号分隔 / comma separated）', '');
  const tr = { id: 't_' + Date.now().toString(36), name: name.trim(), keywords: (kw || '').split(/[,，;；\n]/).map(s => s.trim()).filter(Boolean) };
  await api('/api/config', { tracks: [...(S.cfg.tracks || []), tr] });
  await load(); S.activeTrack = tr.id; render();
}

/* ═══════════════════════ 日期工具 ═══════════════════════ */
const DAY = 864e5;
const parseD = s => { if (!s) return null; const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s); return isNaN(d) ? null : d; };
const iso = d => d.toISOString().slice(0, 10);
const fmtMD = s => { const d = parseD(s); return d ? String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') : '—'; };
const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const daysLeft = s => { const d = parseD(s); return d ? Math.ceil((d - today0()) / DAY) : null; };

const MODE_LABEL = { online: { zh: '线上', en: 'Online' }, offline: { zh: '线下', en: 'Offline' }, hybrid: { zh: '线上 + 线下', en: 'Hybrid' } };
function modeLabel(m) { if (!m) return '—'; return (MODE_LABEL[m] || {})[S.cfg.locale] || m; }

const PROG_KEY = { registered: 'prog_registered', submitted: 'prog_submitted', initial: 'prog_initial', shortlist: 'prog_shortlist', final: 'prog_final', award: 'prog_award', not_shortlisted: 'prog_not', unknown: 'prog_unknown' };
function progKey(st) { return PROG_KEY[st] || 'prog_unknown'; }

/* ═══════════════════════ 视图 ═══════════════════════ */
function render() {
  applyStatic();
  renderTabs();
  renderBanner();
  renderView();
}

/** 只用一个 DeepSeek Key：模型（deepseek-chat）+ 联网搜索（deepseek_web_search 服务端工具）*/
function canSearch() { return !!S.cfg.llm?.apiKey; }

function renderBanner() {
  const b = $('#banner');
  if (!S.cfg.onboarded) return b.classList.add('hidden');
  if (!canSearch()) {
    b.innerHTML = `<span><b>${esc(t('noKeyTitle'))}</b> — ${esc(t('noKeyBody'))}</span><button class="primary" id="bnGoSet">${esc(t('goSettings'))}</button>`;
    b.classList.remove('hidden');
    $('#bnGoSet').onclick = openSettings;
  } else b.classList.add('hidden');
}

function renderView() {
  const v = $('#view');
  const all0 = trackRacesAll(S.activeTrack);              // 含隐藏
  const list0 = all0.filter(r => !r.hidden);              // 正常显示
  const hidden0 = all0.filter(r => r.hidden);             // 已隐藏（可恢复）
  const tr = S.cfg.tracks.find(x => x.id === S.activeTrack) || { keywords: [] };
  const isHiddenView = S.filter === 'hidden';
  let filtered = isHiddenView ? hidden0 : list0.filter(r => {
    if (S.filter === 'registered') return r.registered;
    if (S.filter === 'soon') { const dl = daysLeft(r.regEnd); return dl !== null && dl >= 0 && dl <= 30 && !r.registered; }
    return true;
  });
  filtered = sortRaces(filtered);                          // 已报名置顶

  const mine = sortRaces(list0.filter(r => r.registered));
  const html = [];
  html.push(`<div class="toolbar">
    <button class="fbtn ${S.filter === 'all' ? 'on' : ''}" data-f="all">${esc(t('filterAll'))} · ${list0.length}</button>
    <button class="fbtn ${S.filter === 'registered' ? 'on' : ''}" data-f="registered">${esc(t('filterRegistered'))} · ${mine.length}</button>
    <button class="fbtn ${S.filter === 'soon' ? 'on' : ''}" data-f="soon">${esc(t('filterSoon'))}</button>
    <button class="fbtn ${S.filter === 'hidden' ? 'on' : ''}" data-f="hidden">${esc(t('filterHidden'))} · ${hidden0.length}</button>
    <button class="ghost addrace" id="btnAddRace">${esc(t('addRace'))}</button>
  </div>`);
  // 扫描进行中的实时进度条（正在检索第N/M个 + 已耗时）
  html.push(`<div id="scanbox" class="scanbox hidden"></div>`);
  html.push(`<div class="kwbox"><span class="muted" style="font-size:12px">${esc(t('trackKeywords'))}:</span>${(tr.keywords || []).slice(0, 8).map(k => `<span class="kw">${esc(k)}</span>`).join('') || `<span class="muted" style="font-size:12px">—</span>`}<button class="kw more" id="editKw">✎ ${esc(t('editKeywords'))}</button></div>`);

  if (mine.length) {
    html.push(`<h3 style="margin:18px 0 8px;font-size:15px">${esc(t('myRaces'))}</h3><div class="cards">`);
    mine.forEach(r => {
      html.push(`<div class="card" data-id="${r.id}"><h3>${esc(r.name)}</h3>
        <div class="meta"><span>${esc(r.myProject || '')}</span><span class="pill s ${r.myStatus || 'unknown'}">${esc(t(progKey(r.myStatus)))}</span></div>
        <div class="meta" style="margin-top:6px">${esc(r.nextStage || '')}${r.myStatusAt ? ' · ' + r.myStatusAt : ''}</div></div>`);
    });
    html.push('</div>');
  }

  // ── 合并视图：原「甘特图」+「全部赛事」→ 一张时间线列表（每行：信息 + 时间条 + 按钮）──
  if (isHiddenView) {
    html.push(`<h3 style="margin:18px 0 8px;font-size:15px">${esc(t('hiddenList'))} · ${hidden0.length}</h3>`);
    html.push(`<div class="muted" style="font-size:12px;margin-bottom:8px">${esc(t('hiddenHint'))}</div>`);
    if (!hidden0.length) html.push(`<div class="empty">${esc(t('noHidden'))}</div>`);
    else html.push(`<div class="list">${filtered.map(r => `<div class="row hiddenrow" data-id="${r.id}">${rowInfoHTML(r)}${rowActionsHTML(r, true)}</div>`).join('')}</div>`);
  } else {
    html.push(`<h3 style="margin:18px 0 8px;font-size:15px">${esc(t('allRaces'))} · ${filtered.length}</h3>`);
    html.push(timelineHTML(filtered));
  }
  v.innerHTML = html.join('');

  // 事件
  $$('.fbtn').forEach(b => b.onclick = () => { S.filter = b.dataset.f; render(); });
  const ek = $('#editKw'); if (ek) ek.onclick = editKeywords;
  const ar = $('#btnAddRace'); if (ar) ar.onclick = openAddRace;
  if (S.scanning && S.scanState) paintScanBox();
  wireSplitter();
  $$('.card').forEach(c => c.onclick = () => openDetail(c.dataset.id));
  $$('.row').forEach(r => {
    r.onclick = (ev) => {
      if (ev.target.closest('.tl-split')) return;              // 分隔条不响应"开详情"
      const act = ev.target.closest('[data-act]')?.dataset.act;
      if (act === 'toggle') { ev.stopPropagation(); toggleRegistered(r.dataset.id); return; }
      if (act === 'open') { ev.stopPropagation(); return; }   // 让 <a> 自己开新窗口
      if (act === 'hide') { ev.stopPropagation(); hideRace(r.dataset.id); return; }
      if (act === 'restore') { ev.stopPropagation(); restoreRace(r.dataset.id); return; }
      openDetail(r.dataset.id);
    };
  });
}

/* ═══════════════════════ 左右分隔条（赛事信息 ↔ 甘特图）═══════════════════════
   左列宽度存在 localStorage（rr_tl_left，px），拖动竖杠实时改 --tl-left
*/
const TL_LEFT_KEY = 'rr_tl_left';
const TL_LEFT_DEFAULT = 560;
function tlLeft() {
  try { const v = parseInt(localStorage.getItem(TL_LEFT_KEY) || '', 10); return Number.isFinite(v) && v >= 180 ? v : TL_LEFT_DEFAULT; } catch { return TL_LEFT_DEFAULT; }
}
function tlLeftMax() { return Math.max(220, window.innerWidth - 292 - 10 - 42 - 180 - 60); }
function clampTlLeft(v) { return Math.max(180, Math.min(Math.round(v), tlLeftMax())); }
function wireSplitter() {
  const tl = document.querySelector('.timeline');
  if (!tl) return;
  tl.style.setProperty('--tl-left', clampTlLeft(tlLeft()) + 'px');
  if (wireSplitter.bound) return;
  wireSplitter.bound = true;
  let drag = null;
  document.addEventListener('pointerdown', ev => {
    const sp = ev.target.closest && ev.target.closest('.tl-split'); if (!sp) return;
    const t = sp.closest('.timeline'); if (!t) return;
    // ⚠️ 不要在 pointerdown 里 preventDefault —— 会吞掉 dblclick（双击恢复默认就失效了）
    ev.stopPropagation();
    drag = { tl: t, startX: ev.clientX, startLeft: tlLeft(), sp, moved: false };
    try { sp.setPointerCapture(ev.pointerId); } catch {}
    document.body.classList.add('resizing');
  });
  document.addEventListener('pointermove', ev => {
    if (!drag) return;
    ev.preventDefault();
    const nl = clampTlLeft(drag.startLeft + (ev.clientX - drag.startX));
    drag.tl.style.setProperty('--tl-left', nl + 'px');
    drag.last = nl; drag.moved = true;
  });
  const endDrag = () => {
    if (!drag) return;
    if (drag.last && drag.moved) { try { localStorage.setItem(TL_LEFT_KEY, String(drag.last)); } catch {} }
    try { drag.sp.releasePointerCapture && drag.sp.releasePointerCapture(1); } catch {}
    drag = null; document.body.classList.remove('resizing');
  };
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
  // 双击竖杠 → 恢复默认宽度
  document.addEventListener('dblclick', ev => {
    const sp = ev.target.closest && ev.target.closest('.tl-split'); if (!sp) return;
    const t = sp.closest('.timeline'); if (!t) return;
    try { localStorage.removeItem(TL_LEFT_KEY); } catch {}
    t.style.setProperty('--tl-left', TL_LEFT_DEFAULT + 'px');
  });
  window.addEventListener('resize', () => {
    const t = document.querySelector('.timeline'); if (t) t.style.setProperty('--tl-left', clampTlLeft(tlLeft()) + 'px');
  });
}

/** 隐藏一条赛事（软删除：不显示 + 下次搜索不再报，可在「已隐藏」里恢复） */
async function hideRace(id) {
  const r = S.races.find(x => x.id === id); if (!r) return;
  const res = await api('/api/hide-race', { id });
  Object.assign(r, res.race); render();
  toast(t('hiddenToast') || '已隐藏（可在「已隐藏」里恢复）');
}
/** 恢复一条被隐藏的赛事 */
async function restoreRace(id) {
  const r = S.races.find(x => x.id === id); if (!r) return;
  const res = await api('/api/restore-race', { id });
  Object.assign(r, res.race); render();
  toast(t('restoredToast') || '已恢复');
}

async function editKeywords() {
  const tr = S.cfg.tracks.find(x => x.id === S.activeTrack); if (!tr) return;
  const cur = (tr.keywords || []).join(', ');
  const s = prompt(t('trackKeywords') + ' — ' + t('editKeywords'), cur); if (s == null) return;
  tr.keywords = s.split(/[,，;；\n]/).map(x => x.trim()).filter(Boolean);
  await api('/api/config', { tracks: S.cfg.tracks }); await load(); render();
}

async function toggleRegistered(id) {
  const r = S.races.find(x => x.id === id); if (!r) return;
  const patch = { registered: !r.registered };
  if (patch.registered && !r.myStatus) patch.myStatus = 'registered';
  const res = await api('/api/patch-race', { id, patch });
  Object.assign(r, res.race); render();
}

/* ═══════════════════════ 合并视图：时间线列表（单行） ═══════════════════════
   一行三列：① 赛事名 + 摘要  ② 甘特条（报名期金/赛事期蓝/今天绿）+ 日期 ③ 按钮
   其它信息（联系人、下一阶段、地点、简介…）都在「查看详情」里
*/
/** 左列：标题 + 标签 + 一句话摘要（不含按钮） */
function rowInfoHTML(r) {
  const lv = LEVEL_META[r.level];
  return `<div class="rmain">
      <div class="t">${r.registered ? `<span class="pintag">★ ${esc(t('pinTag'))}</span>` : ''}${lv ? `<span class="lvtag ${lv.cls}" title="${esc(t('level') + ': ' + (r.levelWhy || ''))}">${esc(r.level)}</span>` : ''}${esc(r.name)} ${r.registered ? `<span class="regbadge">${esc(t('st_registered'))}</span>` : ''}${r.confirmed === false ? `<span class="discbadge">${esc(t('st_discovery'))}</span>` : ''}</div>
      <div class="s">${esc(r.host || '—')} · ${esc(r.location || '—')} · ${esc(modeLabel(r.mode))}${r.prize ? ' · ' + esc(r.prize) : ''}</div>
    </div>`;
}
/** 右列：4 个按钮（隐藏视图只有恢复/详情/官网） */
function rowActionsHTML(r, isHiddenView) {
  return `<div class="ractions">
      ${isHiddenView
        ? `<button class="bt primary" data-act="restore">↺ ${esc(t('restoreFollow'))}</button>`
        : `<button class="bt star ${r.registered ? 'on' : ''}" data-act="toggle" title="${esc(r.registered ? t('starOnTitle') : t('starOffTitle'))}">${r.registered ? '★ ' + esc(t('starOn')) : '☆ ' + esc(t('starOff'))}</button>`}
      <button class="bt" data-act="detail">${esc(t('viewDetail'))}</button>
      ${r.url ? `<a class="bt" data-act="open" href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(t('openOfficial'))}">↗ ${esc(t('officialShort'))}</a>` : ''}
      ${isHiddenView ? '' : `<button class="bt danger" data-act="hide" title="${esc(t('hideTitle'))}">${esc(t('unfollow'))}</button>`}
    </div>`;
}
/** 日期文字：11/01–12/01 · D-22 */
function rowDateHTML(r) {
  const dl = daysLeft(r.regEnd);
  return `${r.regEnd ? esc(fmtMD(r.regStart)) + '–' + esc(fmtMD(r.regEnd)) : ''}${dl !== null ? ' · <b>' + (dl >= 0 ? 'D-' + dl : '已过') + '</b>' : ''}`;
}

/** 中列：甘特条 + 日期（跟表头月份轴对齐） */
function ganttCellHTML(r, pct) {
  const closed = r.status === 'closed' || (r.regEnd && daysLeft(r.regEnd) < 0 && (!r.eventEnd || daysLeft(r.eventEnd) < 0));
  const cls = closed ? 'closed' : (r.registered ? 'registered' : '');
  const bar = (a, b, c) => {
    const da = parseD(a), db = parseD(b) || da; if (!da) return '';
    let l = pct(da.getTime()), w = pct(db.getTime() + DAY) - l; if (w < 0.6) w = 0.6; if (l + w > 100) w = 100 - l;
    return `<div class="bar ${c}" style="left:${l.toFixed(2)}%;width:${w.toFixed(2)}%"></div>`;
  };
  return `<div class="gcell"><div class="gtrack">
      ${bar(r.regStart, r.regEnd, cls)}
      ${bar(r.eventStart, r.eventEnd, 'event' + (closed ? ' closed' : ''))}
      <div class="today" style="left:${pct(Date.now()).toFixed(2)}%"></div>
    </div><div class="gcap">${rowDateHTML(r)}</div></div>`;
}

/** 整个时间线列表：表头（月份轴 + 图例）+ 单行赛事 */
function timelineHTML(list) {
  if (!list.length) return `<div class="empty">${esc(t('st_open'))} — 0</div>`;
  const ds = [];
  list.forEach(r => ['regStart', 'regEnd', 'eventStart', 'eventEnd'].forEach(k => { const d = parseD(r[k]); if (d) ds.push(d); }));
  ds.push(today0());
  let min = new Date(Math.min(...ds)), max = new Date(Math.max(...ds));
  let y0 = min.getFullYear(), m0 = min.getMonth();
  let y1 = max.getFullYear(), m1 = max.getMonth();
  if (y1 * 12 + m1 - (y0 * 12 + m0) > 17) { y1 = y0 + 1; m1 = m0 + 5; }
  const months = [];
  for (let i = 0; ; i++) { const yy = y0 + Math.floor((m0 + i) / 12), mm = ((m0 + i) % 12) + 1; months.push({ y: yy, m: mm }); if (yy === y1 && mm === m1) break; }
  const startMs = new Date(y0, m0, 1).getTime();
  const endMs = new Date(y1, m1 + 1, 1).getTime();
  const pct = ms => Math.max(0, Math.min(100, (ms - startMs) / (endMs - startMs) * 100));
  const legend = `<div class="legend tl-legend"><span><i style="background:linear-gradient(90deg,#e6c07a,#b98f47)"></i>${esc(S.cfg.locale === 'en' ? 'Registration' : '报名期')}</span><span><i style="background:#4a6fa5"></i>${esc(S.cfg.locale === 'en' ? 'Event' : '赛事期')}</span><span><i style="background:#4fbf7a"></i>${esc(S.cfg.locale === 'en' ? 'Today' : '今天')}</span></div>`;
  const head = `<div class="tl-head"><div class="tl-head-empty muted">${esc(t('appName'))} · ${months.length}mo</div><div class="tl-split tl-split-head" data-split title="${esc(t('dragHint'))}"></div><div class="months">${months.map(m => `<span>${String(m.y).slice(2)}/${String(m.m).padStart(2, '0')}</span>`).join('')}</div>${legend}</div>`;
  const rows = list.map(r => `<div class="row${r.registered ? ' regtop' : ''}" data-id="${r.id}">
      ${rowInfoHTML(r)}
      <div class="tl-split" data-split title="${esc(t('dragHint'))}"></div>
      ${ganttCellHTML(r, pct)}
      ${rowActionsHTML(r, false)}
    </div>`).join('');
  return `<div class="timeline">${head}<div class="list tl-list">${rows}</div></div>`;
}

/* ═══════════════════════ 详情 ═══════════════════════ */
let detailId = null;
const LEVEL_META = { S: { text: 'S · 顶级', cls: 'lv-s' }, A: { text: 'A · 高', cls: 'lv-a' }, B: { text: 'B · 中', cls: 'lv-b' }, C: { text: 'C · 一般', cls: 'lv-c' } };
function levelBadge(r) {
  const m = LEVEL_META[r.level]; if (!m) return `<span class="pill lv-none">${esc(t('level_none'))}</span>`;
  return `<span class="pill lv ${m.cls}">${esc(m.text)}</span>`;
}
function openDetail(id) {
  const r = S.races.find(x => x.id === id); if (!r) return;
  detailId = id;
  const e = $('#detailBody');
  const dl = daysLeft(r.regEnd);
  const F = (label, val) => val ? `<div class="field"><label>${esc(label)}</label><div>${esc(val)}</div></div>` : '';
  e.innerHTML = `
    <h2>${esc(r.name)}</h2>
    <div class="muted" style="margin-bottom:4px">${r.trackId && S.cfg.tracks.find(x => x.id === r.trackId) ? esc(S.cfg.tracks.find(x => x.id === r.trackId).name) : ''}</div>
    <div class="dhero">
      <div class="dhero-cell"><label>${esc(t('host'))}</label><div class="dhero-v">${esc(r.host || '—')}</div></div>
      <div class="dhero-cell"><label>${esc(t('level'))}</label><div>${levelBadge(r)}${r.levelWhy ? `<div class="muted small">${esc(r.levelWhy)}</div>` : ''}</div></div>
      <div class="dhero-cell"><label>${esc(t('prize'))}</label><div class="dhero-v gold">${esc(r.prize || t('notFound'))}</div></div>
    </div>
    <div class="urlrow">
      <div class="urlbox"><span class="muted">${esc(t('officialUrl'))}</span><a href="${esc(r.url || '#')}" target="_blank" rel="noopener" class="urllink">${esc(r.url || '—')}</a></div>
      ${r.url ? `<a class="primary bigbtn" id="dOpen" href="${esc(r.url)}" target="_blank" rel="noopener">↗ ${esc(t('openOfficial'))}</a>` : ''}
    </div>
    <div class="cols2">
      <div class="field"><label>${esc(t('nextStage'))}</label><div>${esc(r.nextStage || '—')}</div></div>
      <div class="field"><label>${esc(t('location'))} / ${esc(t('mode'))}</label><div>${esc(r.location || '—')} · ${esc(modeLabel(r.mode))}</div></div>
    </div>
    <div class="cols2">
      <div class="field"><label>${esc(S.cfg.locale === 'en' ? 'Registration window' : '报名期')}</label><div>${esc(r.regStart || '—')} → ${esc(r.regEnd || '—')}${dl !== null ? ' （' + (dl >= 0 ? 'D-' + dl : '已过') + '）' : ''}</div></div>
      <div class="field"><label>${esc(S.cfg.locale === 'en' ? 'Event period' : '比赛期')}</label><div>${esc(r.eventStart || '—')} → ${esc(r.eventEnd || '—')}</div></div>
    </div>
    ${F(t('contact'), r.contact)}
    ${r.note ? `<div class="field"><label>${esc(S.cfg.locale === 'en' ? 'Notes' : '简介')}</label><div>${esc(r.note)}</div></div>` : ''}
    ${r.tags && r.tags.length ? `<div class="field"><label>${esc(S.cfg.locale === 'en' ? 'Tags' : '标签')}</label><div>${r.tags.map(x => `<span class="kw">${esc(x)}</span>`).join(' ')}</div></div>` : ''}
    <hr style="border-color:var(--line);margin:14px 0">
    <div class="switch"><input type="checkbox" id="dReg" ${r.registered ? 'checked' : ''}><label for="dReg" style="cursor:pointer">${esc(t('markRegistered'))}</label></div>
    <div class="field"><label>${esc(t('myProjectName'))}</label><input type="text" id="dProj" value="${esc(r.myProject || '')}" placeholder="例如：我的项目名（用于自动搜入围名单）"></div>
    <div class="field"><label>${esc(t('myStatus'))}</label><div><span class="pill s ${r.myStatus || 'unknown'}">${esc(t(progKey(r.myStatus)))}</span>${r.myStatusAt ? ' <span class="muted" style="font-size:12px">' + esc(r.myStatusAt) + '</span>' : ''}</div>
      <div class="muted" style="font-size:11.5px;margin-top:5px">${esc(t('prog_note'))}</div>
      ${r.myStatusEvidence ? `<div style="margin-top:4px;font-size:12px"><a href="${esc(r.myStatusEvidence)}" target="_blank" rel="noopener" style="color:#6a9fd8">${esc(r.myStatusEvidence)}</a></div>` : ''}
      ${r.myStatusEvidenceText ? `<div class="muted" style="font-size:12px">${esc(r.myStatusEvidenceText)}</div>` : ''}
    </div>
    <div class="modal-foot">
      ${r.confirmed === false ? `<button class="primary" id="dConfirm">${esc(t('st_confirm'))}</button>` : ''}
      ${r.hidden ? `<button class="primary" id="dRestore">↺ ${esc(t('restore'))}</button>` : `<button class="danger" id="dDel">⊘ ${esc(t('hideRace'))}</button>`}
      <span style="flex:1"></span>
      <button class="ghost" id="dClose">${esc(t('close'))}</button>
    </div>`;
  $('#detail').classList.remove('hidden');

  $('#dClose').onclick = () => $('#detail').classList.add('hidden');
  $('#detail').onclick = (ev) => { if (ev.target.id === 'detail') $('#detail').classList.add('hidden'); };
  $('#dReg').onchange = async () => { await patch(r.id, { registered: $('#dReg').checked, ...(($('#dReg').checked && !r.myStatus) ? { myStatus: 'registered' } : {}) }); };
  $('#dProj').onchange = async () => { await patch(r.id, { myProject: $('#dProj').value.trim() }); };
  const dc = $('#dConfirm'); if (dc) dc.onclick = async () => { await patch(r.id, { confirmed: true, confidence: 'high' }); $('#detail').classList.add('hidden'); };
  const dr = $('#dRestore'); if (dr) dr.onclick = async () => { await restoreRace(r.id); $('#detail').classList.add('hidden'); };
  $('#dDel').onclick = async () => {
    // 不再真删：标记 hidden → 从列表消失、下次搜索不会再报；可在「已隐藏」里恢复
    await hideRace(r.id); $('#detail').classList.add('hidden');
  };
}
async function patch(id, p) {
  const res = await api('/api/patch-race', { id, patch: p });
  const i = S.races.findIndex(x => x.id === id); if (i >= 0) S.races[i] = res.race; render(); return res.race;
}

/* ═══════════════════════ 手动添加赛事 ═══════════════════════ */
function openAddRace() {
  const loc = S.cfg.locale === 'en';
  const L = (zh, en) => loc ? en : zh;
  $('#addTitle').textContent = L('＋ 手动添加赛事', '+ Add a race manually');
  $('#addSub').textContent = L('AI 没搜到、或你知道的赛事，自己填进来。带 * 的必填。', 'Add a race the AI missed. Fields marked * are required.');
  $('#addCancel').textContent = t('cancel'); $('#addSave').textContent = t('save');
  const trackOpts = (S.cfg.tracks || []).map(tr => `<option value="${esc(tr.id)}" ${tr.id === S.activeTrack ? 'selected' : ''}>${esc(tr.name)}</option>`).join('');
  const fld = (id, lab, ph = '', type = 'text') => `<div class="field"><label>${esc(lab)}</label><input type="${type}" id="${id}" placeholder="${esc(ph)}" autocomplete="off"></div>`;
  $('#addBody').innerHTML = `
    <div class="field"><label>${esc(L('赛事名称 *', 'Race name *'))}</label><input type="text" id="aName" placeholder="${esc(L('如：2027 全国 AI 智能体应用大赛', 'e.g. 2027 National AI Agent Contest'))}"></div>
    ${fld('aUrl', L('官网 / 报名链接', 'Official / sign-up URL'), 'https://…')}
    <div class="cols2">
      ${fld('aHost', L('主办方', 'Organizer'), L('如：某某市工信局', 'e.g. Ministry of …'))}
      ${fld('aPrize', L('奖金 / 奖励', 'Prize / award'), L('如：一等奖 5 万元', 'e.g. ¥50,000 first prize'))}
    </div>
    <div class="cols2">
      <div class="field"><label>${esc(L('归属赛道', 'Track'))}</label><select id="aTrack">${trackOpts || `<option value="">${esc(L('（无赛道）', '(none)'))}</option>`}</select></div>
      <div class="field"><label>${esc(L('含金量', 'Prestige'))}</label><select id="aLevel"><option value="">${esc(L('— 不评 —', '— unset —'))}</option><option value="S">S · 顶级</option><option value="A">A · 高</option><option value="B">B · 中</option><option value="C">C · 一般</option></select></div>
    </div>
    <div class="cols2">
      ${fld('aRegStart', L('报名开始（可空）', 'Registration start (optional)'), '', 'date')}
      ${fld('aRegEnd', L('报名截止', 'Registration deadline'), '', 'date')}
    </div>
    <div class="cols2">
      <div class="field"><label>${esc(L('线上 / 线下', 'Online / offline'))}</label><select id="aMode"><option value="">—</option><option value="online">${esc(L('线上', 'Online'))}</option><option value="offline">${esc(L('线下', 'Offline'))}</option><option value="hybrid">${esc(L('线上 + 线下', 'Hybrid'))}</option></select></div>
      ${fld('aLocation', L('地点（城市）', 'Location (city)'))}
    </div>
    <div class="cols2">
      ${fld('aContact', L('组委会联系人', 'Organizer contact'))}
      ${fld('aNext', L('下一阶段', 'Next stage'), L('如：3/15 线上初赛', 'e.g. online prelim 3/15'))}
    </div>
    ${fld('aNote', L('一句话简介', 'One-line note'))}
    <div class="switch"><input type="checkbox" id="aReg"><label for="aReg" style="cursor:pointer">${esc(L('我已报名（勾上 → 进入「我的报名」）', 'I have registered'))}</label></div>`;
  $('#addrace').classList.remove('hidden');
  setTimeout(() => { const n = $('#aName'); if (n) n.focus(); }, 30);
}
async function saveAddRace() {
  const v = id => ($('#' + id)?.value || '').trim();
  const name = v('aName');
  if (!name) { toast(t('addRaceNeedName') || '请填写赛事名称'); $('#aName')?.focus(); return; }
  const body = { name, url: v('aUrl'), host: v('aHost'), prize: v('aPrize'), trackId: $('#aTrack')?.value || '',
    level: $('#aLevel')?.value || '', regStart: v('aRegStart'), regEnd: v('aRegEnd'), mode: $('#aMode')?.value || '',
    location: v('aLocation'), contact: v('aContact'), nextStage: v('aNext'), note: v('aNote'), registered: !!$('#aReg')?.checked };
  try {
    const r = await api('/api/add-race', body);
    $('#addrace').classList.add('hidden');
    await load(); S.activeTrack = r.race.trackId || S.activeTrack; render();
    toast((S.cfg.locale === 'en' ? 'Added: ' : '已添加：') + r.race.name);
    openDetail(r.race.id);
  } catch (e) { toast(e.message); }
}
document.addEventListener('click', ev => {
  if (ev.target && ev.target.id === 'addCancel') $('#addrace').classList.add('hidden');
  if (ev.target && ev.target.id === 'addrace') $('#addrace').classList.add('hidden');
  if (ev.target && ev.target.id === 'addSave') saveAddRace();
}, true);

/* ═══════════════════════ 设置 ═══════════════════════ */
function openSettings() {
  const c = S.cfg;
  const freq = [['manual', 'f_manual'], ['6h', 'f_6h'], ['daily', 'f_daily'], ['weekly', 'f_weekly']]
    .map(([v, k]) => `<option value="${v}" ${c.scanFrequency === v ? 'selected' : ''}>${esc(t(k))}</option>`).join('');
  $('#setBody').innerHTML = `
    <div class="cols2">
      <div class="field"><label>${esc(t('sLocale'))}</label><select id="sLocale"><option value="zh" ${c.locale === 'zh' ? 'selected' : ''}>中文</option><option value="en" ${c.locale === 'en' ? 'selected' : ''}>English</option></select></div>
      <div class="field"><label>${esc(t('sFrequency'))}</label><select id="sFreq">${freq}</select></div>
    </div>
    <div class="switch"><input type="checkbox" id="sAuto" ${c.autostart ? 'checked' : ''}><label for="sAuto">${esc(t('sAutostart'))}</label></div>
    <hr style="border-color:var(--line);margin:14px 0">
    <div class="field"><label>${esc(t('llmKey'))}</label><input type="password" id="sLkey" value="${esc(c.llm.apiKey || '')}" placeholder="sk-…"><div class="muted" style="font-size:11px;margin-top:4px">${esc(t('dsOnlyHint'))}</div></div>
    <div class="cols2">
      <div class="field"><label>${esc(t('llmBase'))}</label><input type="text" id="sLbase" value="${esc(c.llm.baseUrl || '')}" placeholder="https://api.deepseek.com/v1"></div>
      <div class="field"><label>${esc(t('llmModel'))}</label><input type="text" id="sLmodel" value="${esc(c.llm.model || '')}" placeholder="deepseek-chat"></div>
    </div>
    <hr style="border-color:var(--line);margin:14px 0">
    <div class="field"><label>${esc(t('trackKeywords'))} / ${esc(t('renameTrack'))}</label>
      <div id="sTracks">${(c.tracks || []).map(tr => `
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
          <input type="text" class="tr-name" data-id="${tr.id}" value="${esc(tr.name)}" style="flex:0 0 150px">
          <input type="text" class="tr-kw" data-id="${tr.id}" value="${esc((tr.keywords || []).join(', '))}" placeholder="kw1, kw2, kw3" style="flex:1">
        </div>`).join('') || `<div class="muted">—</div>`}</div>
    </div>
    <div class="field"><label>${esc(t('sDataDir'))}</label><div class="muted" style="font-size:12px">${esc(S.dataDir)}</div></div>
    <hr style="border-color:var(--line);margin:14px 0">
    <div class="switch" style="justify-content:space-between"><span class="muted" style="font-size:12px">${esc(t('cleanDupHint'))}</span><button class="ghost" id="setCleanDup">${esc(t('cleanDup'))}</button></div>`;
  $('#setReset').textContent = t('reset'); $('#setCancel').textContent = t('cancel'); $('#setSave').textContent = t('save');
  $('#setCleanDup').onclick = async () => {
    if (!confirm(t('cleanDupConfirm'))) return;
    try {
      const r = await api('/api/clean-duplicates', {});
      await load(); render();
      toast((t('cleanDupDone') || '已清理重复') + ' · ' + (r.removed || []).length + (S.cfg.locale === 'en' ? ' removed' : ' 条'));
      $('#settings').classList.add('hidden');
      if ((r.groups || []).length) alert((t('cleanDupGroups') || '已合并：') + '\n' + r.groups.map(g => '· ' + g.keep + '  ←  ' + g.drop.join(' / ')).join('\n'));
    } catch (e) { toast(e.message); }
  };
  $('#settings').classList.remove('hidden');
}
async function saveSettings() {
  const c = { locale: $('#sLocale').value, scanFrequency: $('#sFreq').value, autostart: $('#sAuto').checked,
    llm: { baseUrl: $('#sLbase').value.trim(), model: $('#sLmodel').value.trim(), apiKey: $('#sLkey').value.trim() } };
  const tracks = (S.cfg.tracks || []).map(tr => ({
    id: tr.id,
    name: ($('#sTracks input.tr-name[data-id="' + tr.id + '"]')?.value || tr.name).trim(),
    keywords: ($('#sTracks input.tr-kw[data-id="' + tr.id + '"]')?.value || '').split(/[,，;；\n]/).map(x => x.trim()).filter(Boolean)
  }));
  c.tracks = tracks;
  await api('/api/config', c); await load(); $('#settings').classList.add('hidden'); render(); toast(t('saved'));
  // autostart 真实写入注册表（仅 Windows）
  try { await api('/api/autostart', { on: c.autostart }); } catch { /* ignore */ }
}
$('#setSave').onclick = () => saveSettings().catch(e => alert(e.message));
$('#setCancel').onclick = () => $('#settings').classList.add('hidden');
$('#setReset').onclick = async () => {
  if (!confirm(t('resetConfirm'))) return;
  await api('/api/reset-config', {});
  $('#settings').classList.add('hidden');
  await load(); render(); showWizard();
};

/* ═══════════════════════ 向导 ═══════════════════════ */
const PRESETS = [
  { id: 't_ai', zh: 'AI 智能体', en: 'AI Agents', kw: ['AI 智能体 大赛', '大模型 应用 大赛', 'Agent 黑客松', '人工智能 创新创业 大赛', 'AI Agent 挑战赛 2027', '智能体 创新应用 大赛 报名'] },
  { id: 't_startup', zh: '创业大赛', en: 'Startup contests', kw: ['创新创业大赛 报名', '创业大赛 2027', '创客 大赛', '创新创业 大赛 报名 截止', '创业 大赛 奖金', '创客 中国 大赛'] },
  { id: 't_policy', zh: '政策申报', en: 'Grants / Policy', kw: ['人才计划 申报', '专项资金 申报', '创业扶持 政策', '人才 项目 申报 2027', '创业 扶持 补贴 申报', '专精特新 申报'] },
  { id: 't_student', zh: '学生竞赛', en: 'Student contests', kw: ['大学生 竞赛 2027', '高校 创新创业 大赛', '大学生 竞赛 报名', '挑战杯 2027', '大学生 数学建模 2027'] },
  { id: 't_hardware', zh: 'AI 硬件', en: 'AI Hardware', kw: ['智能硬件 大赛', '具身智能 大赛', '机器人 大赛', '机器人 创新创业 大赛 2027', '智能硬件 创新创业 大赛 报名'] },
  { id: 't_edu', zh: '教育', en: 'Education', kw: ['教育 科技 大赛', 'AI 教学 大赛', '教育 创新创业 大赛 2027', '智慧教育 大赛 报名'] },
  { id: 't_health', zh: '医疗健康', en: 'Healthcare', kw: ['医疗 AI 大赛', '智慧医疗 大赛', '医疗健康 创新创业 大赛 2027', '医疗 人工智能 大赛 报名'] },
  { id: 't_agri', zh: '农业', en: 'Agriculture', kw: ['智慧农业 大赛', '农业 创新创业 大赛', '乡村振兴 创业 大赛 2027', '智慧农业 大赛 报名'] },
  { id: 't_travel', zh: '文旅', en: 'Culture & Tourism', kw: ['文旅 大赛', '文创 大赛 2027', '文旅 创新创业 大赛 报名', '文化旅游 创意 大赛'] }
];

let wiz = { step: 0, locale: 'zh', picked: [], custom: [], identity: '', region: '', lkey: '', lbase: 'https://api.deepseek.com/v1', lmodel: 'deepseek-chat' };
const WIZ_STEPS = 4;

function showWizard() {
  wiz.step = 0; wiz.locale = S.cfg.locale || 'zh'; wiz.picked = []; wiz.custom = [];
  $('#wizard').classList.remove('hidden'); renderWizard();
}
function renderWizard() {
  const L = wiz.locale;
  const T = S.i18n[L] || S.i18n.zh;
  $('#wizTitle').textContent = T.welcome;
  $('#wizSub').textContent = L === 'en' ? 'Set up in 30 seconds. After this, opening the app shows the board directly.' : '30 秒设置。之后每次打开直接看。';
  const body = $('#wizBody'); const B = $('#wizBack'); const N = $('#wizNext');
  B.textContent = T.back; N.textContent = wiz.step < WIZ_STEPS - 1 ? T.next : T.start;
  B.classList.toggle('hidden', wiz.step === 0);

  if (wiz.step === 0) {
    body.innerHTML = `<div class="field"><label>${esc(T.pickLang)}</label>
      <div class="chips"><span class="chip ${L === 'zh' ? 'on' : ''}" data-lang="zh">中文</span><span class="chip ${L === 'en' ? 'on' : ''}" data-lang="en">English</span></div></div>
      <p class="muted" style="font-size:12px">${L === 'en' ? 'You can change the language any time in ⚙ Settings.' : '语言之后可在 ⚙ 设置 里随时改。'}</p>`;
    $$('#wizBody .chip').forEach(c => c.onclick = () => { wiz.locale = c.dataset.lang; renderWizard(); });
  } else if (wiz.step === 1) {
    const C = L === 'en' ? { add: '＋ Custom direction', ph: 'e.g. Low-altitude economy, e-commerce, design, law…', kws: 'keywords (comma separated)', name: 'Direction name', del: 'remove' }
                         : { add: '＋ 自定义方向', ph: '例如：低空经济、跨境电商、设计、法律…', kws: '关键词（逗号分隔）', name: '方向名称', del: '删除' };
    body.innerHTML = `<div class="field"><label>${esc(T.yourTracks)}</label>
      <div class="chips">${PRESETS.map(p => `<span class="chip ${wiz.picked.includes(p.id) ? 'on' : ''}" data-p="${p.id}">${esc(L === 'en' ? p.en : p.zh)}</span>`).join('')}</div></div>
      <div class="field"><label style="color:var(--gold)">${esc(C.add)}</label>
        ${wiz.custom.map((c, i) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
          <input type="text" class="wc-name" data-i="${i}" value="${esc(c.name)}" placeholder="${esc(C.name)}" style="flex:0 0 180px">
          <input type="text" class="wc-kw" data-i="${i}" value="${esc(c.kw)}" placeholder="${esc(C.kws)}" style="flex:1">
          <button class="ghost" data-del="${i}" style="padding:6px 10px">✕</button></div>`).join('')}
        <button class="ghost" id="wAddCustom" style="width:100%;border-style:dashed;margin-top:4px">${esc(C.add)}</button>
        <p class="muted" style="font-size:12px;margin-top:6px">${L === 'en' ? 'Fill your own direction + keywords → AI will search those words.' : '填你自己的方向 + 关键词 → AI 就按这些词去搜。'}</p>
      </div>`;
    $$('#wizBody .chip[data-p]').forEach(c => c.onclick = () => {
      const id = c.dataset.p; const i = wiz.picked.indexOf(id);
      if (i >= 0) wiz.picked.splice(i, 1); else wiz.picked.push(id);
      renderWizard();
    });
    $$('.wc-name').forEach(inp => inp.oninput = e => { wiz.custom[+e.target.dataset.i].name = e.target.value; });
    $$('.wc-kw').forEach(inp => inp.oninput = e => { wiz.custom[+e.target.dataset.i].kw = e.target.value; });
    $$('#wizBody [data-del]').forEach(b => b.onclick = () => { wiz.custom.splice(+b.dataset.del, 1); renderWizard(); });
    $('#wAddCustom').onclick = () => { wiz.custom.push({ name: '', kw: '' }); renderWizard(); };
  } else if (wiz.step === 2) {
    const ids = L === 'en' ? [['dev', 'Independent dev'], ['student', 'Student'], ['founder', 'Founder'], ['researcher', 'Researcher']] : [['dev', '独立开发者'], ['student', '学生'], ['founder', '创业者 / 企业主'], ['researcher', '科研人员']];
    const regs = L === 'en' ? [['CN', 'China'], ['global', 'Other / Global']] : [['CN', '中国大陆'], ['global', '海外']];
    body.innerHTML = `<div class="field"><label>${esc(T.yourIdentity)}</label><div class="chips">${ids.map(([v, n]) => `<span class="chip ${wiz.identity === v ? 'on' : ''}" data-idn="${v}">${esc(n)}</span>`).join('')}</div></div>
      <div class="field"><label>${esc(T.yourRegion)}</label><div class="chips">${regs.map(([v, n]) => `<span class="chip ${wiz.region === v ? 'on' : ''}" data-reg="${v}">${esc(n)}</span>`).join('')}</div></div>`;
    $$('[data-idn]').forEach(c => c.onclick = () => { wiz.identity = c.dataset.idn; renderWizard(); });
    $$('[data-reg]').forEach(c => c.onclick = () => { wiz.region = c.dataset.reg; renderWizard(); });
  } else {
    body.innerHTML = `<div class="field"><label>${esc(T.llmKey)}</label><input type="password" id="wL" value="${esc(wiz.lkey)}" placeholder="sk-…"></div>
      <div class="cols2">
        <div class="field"><label>${esc(T.llmBase)}</label><input type="text" id="wB" value="${esc(wiz.lbase)}"></div>
        <div class="field"><label>${esc(T.llmModel)}</label><input type="text" id="wM" value="${esc(wiz.lmodel)}"></div>
      </div>
      <p class="muted" style="font-size:12px">${L === 'en' ? 'One DeepSeek key is enough: it covers both the model (deepseek-chat) and the search — DeepSeek native web search (deepseek_web_search, deepseek-flash), included in token billing. Keys stay on your computer only. You can skip and add them later in ⚙ Settings.' : '只需一个 DeepSeek Key：模型（deepseek-chat）+ 联网搜索（DeepSeek 原生 deepseek_web_search，deepseek-flash，只算 token、不另收费）共用一把。Key 只存在你自己电脑上。可以跳过，之后在 ⚙ 设置 里填。'}</p>`;
    $('#wB').oninput = e => wiz.lbase = e.target.value;
    $('#wM').oninput = e => wiz.lmodel = e.target.value;
    $('#wL').oninput = e => wiz.lkey = e.target.value;
  }
  B.onclick = () => { if (wiz.step > 0) { wiz.step--; renderWizard(); } };
  N.onclick = async () => {
    if (wiz.step < WIZ_STEPS - 1) {
      if (wiz.step === 1) {
        const goodC = wiz.custom.filter(c => c.name.trim());
        if (!wiz.picked.length && !goodC.length) { toast(T.yourTracks); return; }
      }
      wiz.step++; renderWizard(); return;
    }
    // finish
    const pickedTracks = wiz.picked.map(id => { const p = PRESETS.find(x => x.id === id); return { id: p.id, name: wiz.locale === 'en' ? p.en : p.zh, keywords: p.kw }; });
    const customTracks = wiz.custom.filter(c => c.name.trim()).map((c, i) => ({
      id: 't_custom_' + Date.now().toString(36) + i,
      name: c.name.trim(),
      keywords: c.kw.split(/[,，;；\n]/).map(x => x.trim()).filter(Boolean)
    }));
    const tracks = [...pickedTracks, ...customTracks];
    if (tracks.length) wiz.picked = tracks.map(x => x.id); // (for safety; not used after)
    await api('/api/config', {
      locale: wiz.locale, onboarded: true, identity: wiz.identity, region: wiz.region,
      tracks,
      llm: { baseUrl: wiz.lbase.trim() || 'https://api.deepseek.com/v1', model: wiz.lmodel.trim() || 'deepseek-chat', apiKey: wiz.lkey.trim() }
    });
    await load(); $('#wizard').classList.add('hidden'); S.activeTrack = S.cfg.tracks[0]?.id || null;
    // 如无赛事：写入示例
    if (!S.races.length) await api('/api/seed', { tracks: true });
    await load(); render();
    if (!wiz.lkey) toast(T.noKeyTitle);
  };
}

/* ═══════════════════════ 事件 ═══════════════════════ */
$('#btnLang').onclick = async () => {
  const next = S.cfg.locale === 'zh' ? 'en' : 'zh';
  await api('/api/config', { locale: next }); await load(); render();
};
$('#btnSettings').onclick = openSettings;

/* ── 扫描实时进度（正在检索 第N/M 个：关键词 + 已耗时）────────────── */
function fmtSec(ms) { const s = Math.max(0, Math.round((ms || 0) / 1000)); return s >= 60 ? Math.floor(s / 60) + 'm' + String(s % 60).padStart(2, '0') + 's' : s + 's'; }
function paintScanBox() {
  const box = $('#scanbox'); if (!box) return;
  const st = S.scanState || {};
  if (!S.scanning) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const loc = S.cfg.locale === 'en';
  const stage = st.stage === 'track' ? (loc ? 'Checking status for your entries…' : '正在核对我的报名进度…') : (st.total ? (loc ? `Searching ${st.index}/${st.total}：${st.keyword || ''}` : `正在检索 ${st.index}/${st.total}：${st.keyword || ''}`) : (loc ? 'Starting search…' : '正在检索…'));
  box.innerHTML = `<span class="spin">⏳</span><span class="sctext"><b>${esc(stage)}</b>${st.stage !== 'track' && st.total ? `<span class="scmeta">${loc ? ' elapsed ' : ' 已耗时 '}${fmtSec(st.elapsedMs || (Date.now() - (S.scanStartedAt || Date.now())))}${st.keywordElapsedMs ? (loc ? ' · this keyword ' : ' · 本词 ') + fmtSec(st.keywordElapsedMs) : ''}${st.found ? (loc ? ' · found ' : ' · 新发现 ') + st.found : ''}</span>` : ''}</span>`;
}
/** 每 500ms 拉一次 /api/scan-state（不用 SSE，省事）*/
function startScanPolling() {
  clearInterval(S.scanTimer);
  S.scanTimer = setInterval(async () => {
    if (!S.scanning) { clearInterval(S.scanTimer); return; }
    try { const r = await (await fetch('/api/scan-state')).json(); if (r?.state) { S.scanState = r.state; paintScanBox(); } } catch { /* ignore */ }
  }, 500);
}

$('#btnScan').onclick = async () => {
  if (S.scanning) return;
  if (!canSearch()) { toast(t('noKeyTitle')); openSettings(); return; }
  S.scanning = true; S.scanStartedAt = Date.now(); S.scanState = { stage: 'searching', index: 0, total: 0, keyword: '', elapsedMs: 0 };
  const btn = $('#btnScan'); btn.disabled = true; btn.textContent = '⏳ ' + t('scanning');
  startScanPolling(); paintScanBox();
  try {
    const r = await api('/api/scan', { trackId: S.activeTrack || '' });
    await load(); S.scanning = false; clearInterval(S.scanTimer); render();
    const f = r.discover?.found ?? 0, ex = (r.discover?.expired || []).length, er = (r.discover?.errors || []).length, sec = Math.round((r.discover?.elapsedMs || 0) / 1000);
    const loc = S.cfg.locale === 'en';
    let msg = (loc ? `New: ${f}` : `新发现 ${f} 条`) + (loc ? ` · ${sec}s` : ` · 用时 ${sec}s`);
    const sr = r.discover?.seedsRemoved ?? 0;
    if (sr) msg += loc ? ` · sample data removed (${sr})` : ` · 已清示例 ${sr} 条`;
    if (ex) msg += loc ? ` · skipped ${ex} expired` : ` · 剔除 ${ex} 条已过期`;
    if (er) msg += loc ? ` · ${er} errors` : ` · ${er} 个查询失败`;
    msg += loc ? ` · progress: ${r.track?.tracked ?? 0}` : ` · 进度追踪 ${r.track?.tracked ?? 0} 条`;
    if (r.discover?.now) msg += (loc ? '  @ ' : '  · 按电脑时间 ') + String(r.discover.now).slice(0, 16);
    toast(msg);
  } catch (e) { toast(e.message); await load(); S.scanning = false; clearInterval(S.scanTimer); render(); }
  finally { S.scanning = false; clearInterval(S.scanTimer); btn.disabled = false; btn.textContent = '🔍 ' + t('scanNow'); paintScanBox(); }
};

/* ═══════════════════════ 启动 ═══════════════════════ */
(async function boot() {
  await load();
  applyStatic();
  if (!S.cfg.onboarded) { $('#wizard').classList.remove('hidden'); showWizard(); renderTabs(); renderBanner(); return; }
  render();
})();
