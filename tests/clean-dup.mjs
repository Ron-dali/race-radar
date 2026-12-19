// 测试 cleanDuplicates —— 全用合成数据（不依赖用户真实文件；不会碰用户数据）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const tmp = path.join(os.tmpdir(), 'rr-clean-dup-' + Date.now());
fs.mkdirSync(tmp, { recursive: true });
process.env.RR_DATA_DIR = tmp;
const store = await import('../src/store.mjs');
const engine = await import('../src/engine.mjs');

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { if (c) { pass++; console.log('  ✅', n); } else { fail++; console.log('  ❌', n, e); } };

try {
  // 合成数据：4 组重复 + 2 条独立
  const H = (o) => ({ url: 'https://x.example/' + o.id, host: '示例主办', confidence: 'medium', source: 'ai', confirmed: false, status: 'open', registered: false, myProject: '', myStatus: '', ...o });
  store.saveRaces([
    H({ id: 'd1', name: '智赋香江AI智能体应用大赛（2026）', regEnd: '2027-01-03', level: 'A', host: '数码港', prize: '10万' }),
    H({ id: 'd2', name: '智赋香江AI智能体应用大赛', regEnd: '2027-01-03', level: 'A', host: '数码港', prize: '10万', note: '更全的一条', nextStage: '评审' }),
    H({ id: 'd3', name: '智賦香江—AI 智能體應用大賽', regEnd: '2027-01-03', level: 'A', host: '香港数码港' }),
    H({ id: 'd4', name: '阿里Agent攻防挑战赛', level: 'S', prize: '100万', host: '阿里云' }),
    H({ id: 'd5', name: '阿里 Agent 攻防挑战赛（千行砺剑·智破天关）', level: 'S', prize: '100万', host: '阿里云', note: '副标题版' }),
    H({ id: 'd6', name: '2027 TSMC IT CareerHack', host: '台积电', level: 'A' }),
    H({ id: 'd7', name: '2027 TSMC IT CareerHack 台積電校園黑客松', host: '台积电', level: 'A', prize: '60万', note: '全名版' }),
    H({ id: 'd8', name: 'STAI-X 2027 AI Agent Challenge', host: 'ASA' }),
    H({ id: 'd9', name: 'Open Agentic Web Challenge', host: 'Cognizant' }),
    H({ id: 'd10', name: '2027 全域无人装备系列赛 — 智能体开发竞赛（首期）', host: '中国机械工程学会' }),
    H({ id: 'd11', name: '2027全域无人装备系列赛·智能体开发竞赛', host: '中国机械工程学会' })
  ]);

  const before = store.getRaces().length;
  const r = engine.cleanDuplicates();
  const after = store.getRaces();
  console.log('before', before, 'after', after.length, 'removed', r.removed.length);
  r.groups.forEach(g => console.log('   ', g.keep, '←', g.drop.join(' | ')));
  ok('6 entries removed of 11 (4 dup groups)', before === 11 && after.length === 6 && r.removed.length === 5, `${before} → ${after.length}`);
  ok('kept entry is the more complete one (d2 has note+nextStage)', after.some(x => x.id === 'd2') && !after.some(x => x.id === 'd1' || x.id === 'd3'));
  ok('merged missing fields from dropped duplicates (d2 keeps level)', after.find(x => x.id === 'd2')?.level === 'A');
  ok('阿里: keeps the MORE COMPLETE one (d5 has note)', after.some(x => x.id === 'd5') && !after.some(x => x.id === 'd4'), JSON.stringify(after.map(x => x.id)));
  ok('TSMC keeps the more complete d7 (prize)', after.some(x => x.id === 'd7') && !after.some(x => x.id === 'd6'));
  ok('unrelated races NOT touched (STAI-X, Open Agentic Web kept)', after.some(x => x.id === 'd8') && after.some(x => x.id === 'd9'));
  ok('idempotent: second clean removes 0', engine.cleanDuplicates().removed.length === 0);

  // 已报名的优先
  store.saveRaces([H({ id: 'e1', name: '某大赛（2026）', registered: false }), H({ id: 'e2', name: '某大赛', registered: true, myStatus: 'registered' })]);
  engine.cleanDuplicates();
  ok('registered entry is kept when deduping', store.getRaces().length === 1 && store.getRaces()[0].id === 'e2');

  // 手动添加的优先
  store.saveRaces([H({ id: 'm1', name: '比赛 X', source: 'ai' }), H({ id: 'm2', name: '比赛 X（2027）', source: 'manual', confirmed: true })]);
  engine.cleanDuplicates();
  ok('manual entry preferred over ai duplicate', store.getRaces().length === 1 && store.getRaces()[0].id === 'm2');

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
} catch (e) { console.error('异常', e); fail++; }
finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} process.exitCode = fail ? 1 : 0; }
