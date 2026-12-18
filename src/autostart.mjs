// 赛事雷达 · Windows 开机自启（注册表 Run）
// 只用内置 child_process + reg.exe，不加依赖
import { execFile } from 'node:child_process';
import path from 'node:path';

const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const VALUE = 'RaceRadar';

function reg(args) {
  return new Promise((resolve, reject) => {
    execFile('reg', args, { windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message || '').trim() || 'reg failed')); else resolve((stdout || '').trim());
    });
  });
}

/** 是否以 SEA 单文件 exe 运行 */
function isSea() {
  try {
    const sea = process.getBuiltinModule ? process.getBuiltinModule('node:sea') : null;
    if (sea && typeof sea.isSea === 'function' && sea.isSea()) return true;
  } catch { /* ignore */ }
  return process.env.RR_BUNDLED === '1' || !!process.pkg;
}

/**
 * 生成要写入 Run 的命令：
 *   打包后(SEA exe) → "<exe 路径>" --boot      （exe 自己就是入口）
 *   源码开发时       → "<node>" "<cli.mjs>" --boot
 */
export function bootCommand() {
  if (process.env.RR_AUTOSTART_CMD) return process.env.RR_AUTOSTART_CMD;
  if (isSea()) return `"${process.execPath}" --boot`;
  const cli = path.resolve(process.argv[1] || path.join(process.cwd(), 'src', 'cli.mjs'));
  return `"${process.execPath}" "${cli}" --boot`;
}

export async function setAutostart(on) {
  if (process.platform !== 'win32') return { ok: false, error: 'only windows supported' };
  if (on) {
    const cmd = bootCommand();
    await reg(['ADD', KEY, '/V', VALUE, '/T', 'REG_SZ', '/D', cmd, '/F']);
    return { ok: true, cmd };
  } else {
    try { await reg(['DELETE', KEY, '/V', VALUE, '/F']); } catch (e) { /* 不存在也无所谓 */ }
    return { ok: true };
  }
}

export async function getAutostart() {
  if (process.platform !== 'win32') return false;
  try { const out = await reg(['QUERY', KEY, '/V', VALUE]); return out.includes(VALUE); } catch { return false; }
}
