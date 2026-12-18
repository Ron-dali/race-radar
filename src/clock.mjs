// 赛事雷达 · 时间工具
// 每次调用都读用户电脑的系统时钟（new Date()），不是写死的日期。
// 所有「今天」的判断（扫描提示词、过期过滤、addedAt）都从这里取，保证同一时刻一致。

const WEEKDAY_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const WEEKDAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n) => String(n).padStart(2, '0');

/** 本地日期 yyyy-mm-dd（用电脑本地时区，不是 UTC） */
export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 当前时刻的完整上下文（给提示词用） */
export function nowInfo(d = new Date()) {
  const offMin = -d.getTimezoneOffset();              // 东八区 = +480
  const sign = offMin >= 0 ? '+' : '-';
  const tz = `UTC${sign}${pad(Math.floor(Math.abs(offMin) / 60))}:${pad(Math.abs(offMin) % 60)}`;
  return {
    date: todayStr(d),
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    weekday: WEEKDAY_ZH[d.getDay()],
    weekdayEn: WEEKDAY_EN[d.getDay()],
    tz,
    tzName: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    stamp: `${todayStr(d)} ${pad(d.getHours())}:${pad(d.getMinutes())} (${tz})`
  };
}

/** 中文一句话：2026-12-18 星期五 23:45（UTC+08:00） */
export function nowText(d = new Date()) {
  const n = nowInfo(d);
  return `${n.date} ${n.weekday} ${n.time}（${n.tz}）`;
}

/** 报名是否「到此刻仍可报」：regEnd 为空（不确定）也算可报；regEnd < 今天 = 已截止 */
export function isStillOpen(race, today = todayStr()) {
  if (!race) return false;
  if (race.regEnd && race.regEnd < today) return false;       // 报名已截止
  if (race.eventEnd && race.eventEnd < today) return false;   // 赛事都已结束
  return true;
}
