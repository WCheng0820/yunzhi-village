// The player records page, part two: Firebase usage against the free plan's daily limits, and the other
// numbers worth keeping an eye on (storage, announcement, how players are getting on).
//
// Usage figures live in Google Cloud Monitoring, not in Firestore, so the page can't read them with the admin's
// password sign-in. The admin connects a Google account that can view the project (the project owner can) and
// grants read-only access to monitoring; the token stays in this tab's memory for its hour and is never stored.
import { t } from './i18n.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (Number(n) || 0).toLocaleString('zh-CN');
const SCOPE = 'https://www.googleapis.com/auth/monitoring.read';
// the Spark (free) plan's daily Firestore limits; they reset at midnight US Pacific time
const LIMIT = { read: 50000, write: 20000, delete: 20000 };
const STORAGE = 1024 ** 3; // 1 GiB of stored data
const METRIC = { read: 'read_count', write: 'write_count', delete: 'delete_count' };
const NAME = { read: '读取', write: '写入', delete: '删除' };
const PT = 'America/Los_Angeles';

/* ---------- Pacific time: the quota's day ---------- */
function ptMidnight(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: PT, hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    .formatToParts(d).map(x => [x.type, x.value]));
  return new Date(Math.floor(d.getTime() / 1000) * 1000 - (+p.hour * 3600 + +p.minute * 60 + +p.second) * 1000);
}
const ptDay = d => new Intl.DateTimeFormat('zh-CN', { timeZone: PT, month: 'numeric', day: 'numeric' }).format(d);
const localTime = d => new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
function untilReset() {
  const next = new Date(ptMidnight().getTime() + 86400e3 + 3600e3); // past any clock change, then back to that day's midnight
  const at = ptMidnight(next), s = Math.max(0, (at - Date.now()) / 1000);
  return { at, text: `${Math.floor(s / 3600)} 小时 ${Math.floor(s % 3600 / 60)} 分钟` };
}

/* ---------- reading Cloud Monitoring ---------- */
let token = null, tokenUntil = 0, projectId = '', usageApp = null, timer = 0;
async function series(kind, start, end, periodS) {
  const q = new URLSearchParams({
    filter: `metric.type="firestore.googleapis.com/document/${METRIC[kind]}"`,
    'interval.startTime': start.toISOString(), 'interval.endTime': end.toISOString(),
    'aggregation.alignmentPeriod': Math.max(60, Math.round(periodS)) + 's',
    'aggregation.perSeriesAligner': 'ALIGN_SUM', 'aggregation.crossSeriesReducer': 'REDUCE_SUM',
  });
  const r = await fetch(`https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries?${q}`, { headers: { Authorization: 'Bearer ' + token } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || r.status), { status: r.status, reason: JSON.stringify(j.error || {}) });
  return ((j.timeSeries && j.timeSeries[0] && j.timeSeries[0].points) || []).map(p => ({ end: new Date(p.interval.endTime), v: Number(p.value.int64Value || p.value.doubleValue || 0) }));
}
async function fetchUsage() {
  const now = new Date(), mid = ptMidnight(now), weekStart = ptMidnight(new Date(mid.getTime() - 6 * 86400e3 + 3600e3));
  const today = {}, days = {};
  await Promise.all(Object.keys(METRIC).map(async k => {
    today[k] = (await series(k, mid, now, (now - mid) / 1000)).reduce((a, p) => a + p.v, 0);
    if (k === 'delete') return;
    // the six whole days before today, one bucket each (a clock-change day is an hour long or short)
    const pts = mid > weekStart ? await series(k, weekStart, mid, 86400) : [];
    const by = {};
    for (const p of pts) { const day = ptDay(new Date(p.end.getTime() - 1000)); by[day] = (by[day] || 0) + p.v; }
    days[k] = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mid.getTime() - (6 - i) * 86400e3 + 3600e3), label = ptDay(d);
      return { label: i === 6 ? '今天' : label, v: i === 6 ? today[k] : by[label] || 0 };
    });
  }));
  return { today, days, at: now };
}

/* ---------- drawing ---------- */
// a level meter for one daily limit: its state in words and an icon, never colour alone
function meter(kind, used) {
  const lim = LIMIT[kind], pct = used / lim * 100;
  const st = pct >= 100 ? ['crit', '已用完', '✕'] : pct >= 80 ? ['warn', '接近上限', '!'] : ['ok', '正常', '✓'];
  return `<div class="meter ${st[0]}"><div class="mh"><span>今日${NAME[kind]}</span><em><i aria-hidden="true">${st[2]}</i>${st[1]}</em></div>
    <b>${num(used)} <small>/ ${num(lim)}</small></b>
    <div class="mbar" role="img" aria-label="${NAME[kind]}已用 ${Math.round(pct)}%"><i style="width:${Math.min(100, pct)}%"></i></div>
    <small>${Math.round(pct)}% · 还剩 ${num(Math.max(0, lim - used))}</small></div>`;
}
// one measure per chart: daily totals as bars, with the daily limit as a dashed line
function bars(title, data, limit, unit = '') {
  const W = 560, H = 190, L = 52, R = 12, T = 16, B = 26, iw = W - L - R, ih = H - T - B;
  const top = Math.max(limit || 0, ...data.map(d => d.v), 1) * 1.12;
  const step = Math.pow(10, Math.floor(Math.log10(top / 3))), tick = [1, 2, 2.5, 5, 10].map(m => m * step).find(s => top / s <= 5);
  const y = v => T + ih - v / top * ih, bw = iw / data.length, w = Math.min(36, bw * 0.6);
  const peak = data.reduce((a, d, i) => (d.v > data[a].v ? i : a), 0);
  let g = '';
  for (let v = tick; v < top; v += tick) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
  const marks = data.map((d, i) => {
    const x = L + bw * i + (bw - w) / 2, h = Math.max(0, ih - (y(d.v) - T)), r = Math.min(4, h);
    const path = h ? `M${x},${T + ih}V${y(d.v) + r}q0,-${r} ${r},-${r}h${w - 2 * r}q${r},0 ${r},${r}V${T + ih}Z` : '';
    const lab = (i === peak || i === data.length - 1) && d.v ? `<text class="vl" x="${x + w / 2}" y="${y(d.v) - 6}" text-anchor="middle">${num(d.v)}</text>` : '';
    return `<g class="bk" data-tip="${esc(d.label)}：${num(d.v)}${unit}"><rect class="hit" x="${L + bw * i}" y="${T}" width="${bw}" height="${ih}"/>${path ? `<path class="bar" d="${path}"/>` : ''}${lab}
      <text class="ax" x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${esc(d.label)}</text></g>`;
  }).join('');
  const lim = limit ? `<line class="lim" x1="${L}" x2="${W - R}" y1="${y(limit)}" y2="${y(limit)}"/><text class="lt" x="${W - R}" y="${y(limit) - 5}" text-anchor="end">每日上限 ${num(limit)}</text>` : '';
  return `<figure class="chart"><figcaption>${title}</figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}<line class="base" x1="${L}" x2="${W - R}" y1="${T + ih}" y2="${T + ih}"/>${marks}${lim}</svg>
    <details class="tv"><summary>表格</summary><table><tbody>${data.map(d => `<tr><th>${esc(d.label)}</th><td>${num(d.v)}${unit}</td></tr>`).join('')}</tbody></table></details></figure>`;
}
// a share of players, one row each: label, bar, percent and count in words
function shares(title, list, n) {
  return `<figure class="chart"><figcaption>${title}</figcaption><div class="shares">${list.map(x => {
    const p = n ? x.v / n * 100 : 0;
    return `<div class="sh" data-tip="${esc(x.label)}：${num(x.v)} / ${num(n)} 位玩家"><span>${esc(x.label)}</span><div class="sbar"><i style="width:${p}%"></i></div><em>${Math.round(p)}%<small>${num(x.v)} 人</small></em></div>`;
  }).join('')}</div></figure>`;
}

/* ---------- the usage panel ---------- */
let lastUsage = null, usageErr = '';
function drawUsage() {
  const el = $('#usage'), reset = untilReset();
  const head = `<div class="uh"><h2>Firebase 用量 <small>免费方案（Spark）</small></h2>
    <span class="reset">额度在 ${reset.text}后重置（你的时间 ${localTime(reset.at)}，美国太平洋时间午夜）</span></div>`;
  if (!token || Date.now() > tokenUntil) {
    el.innerHTML = head + `<div class="connect"><p>用量数据在 Google Cloud Monitoring 里，需要用<strong>能查看这个 Firebase 项目的 Google 账号</strong>（例如项目拥有者）授权一次只读权限。授权只在这个分页里有效约 1 小时，不会保存。</p>
      ${usageErr ? `<p class="err">${usageErr}</p>` : ''}<button type="button" class="pri" id="uConnect">连接 Google 账号查看用量</button>
      <a href="https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/firestore/usage" target="_blank" rel="noopener">或在 Firebase 控制台查看 ↗</a></div>`;
    return;
  }
  if (!lastUsage) { el.innerHTML = head + `<p class="status">正在读取用量…</p>`; return; }
  const u = lastUsage, warn = Object.keys(LIMIT).filter(k => u.today[k] >= LIMIT[k] * 0.8);
  el.innerHTML = head
    + (warn.length ? `<div class="alert" role="alert"><i aria-hidden="true">!</i>今日${warn.map(k => NAME[k]).join('、')}已用到上限的 80% 以上。用完后玩家的进度只会存在本机，额度重置后才会同步（游戏会自动提示玩家）。</div>` : '')
    + `<div class="meters">${Object.keys(LIMIT).map(k => meter(k, u.today[k])).join('')}</div>
      <div class="charts">${bars('最近 7 天的读取次数（按太平洋时间分日）', u.days.read, LIMIT.read, ' 次')}${bars('最近 7 天的写入次数（按太平洋时间分日）', u.days.write, LIMIT.write, ' 次')}</div>
      <p class="status">更新于 ${localTime(u.at)} · Cloud Monitoring 的数据约有几分钟延迟 · 每 5 分钟自动更新 <button type="button" id="uReload">立即更新</button></p>`;
}
async function reloadUsage() {
  if (!token || Date.now() > tokenUntil) { token = null; drawUsage(); return; }
  try { lastUsage = await fetchUsage(); usageErr = ''; }
  catch (e) {
    if (e.status === 401) { token = null; usageErr = '授权已过期，请重新连接。'; }
    else if (e.status === 403 && /SERVICE_DISABLED|has not been used|is disabled/i.test(e.reason + e.message)) { token = null; usageErr = `这个项目还没有开启 Cloud Monitoring API。请先<a href="https://console.cloud.google.com/apis/library/monitoring.googleapis.com?project=${encodeURIComponent(projectId)}" target="_blank" rel="noopener">在这里启用</a>，几分钟后再连接。`; }
    else if (e.status === 403) { token = null; usageErr = '这个 Google 账号没有查看这个项目的权限。请用项目拥有者的账号，或在 Firebase 控制台 → 项目设置 → 用户和权限里给它「查看者」角色。'; }
    else usageErr = '读取用量失败：' + esc(e.message);
    if (!token) lastUsage = null;
  }
  drawUsage();
}
async function connect() {
  usageErr = '';
  try {
    const { auth, provider } = usageApp;
    const p = new provider(); p.addScope(SCOPE); p.setCustomParameters({ prompt: 'select_account' });
    const res = await auth.signInWithPopup(auth.inst, p);
    const cred = provider.credentialFromResult(res);
    token = cred && cred.accessToken; tokenUntil = Date.now() + 55 * 60e3;
    await auth.signOut(auth.inst); // only the token is needed; this second sign-in never stays around
    if (!token) throw new Error('没有拿到授权');
    lastUsage = null; drawUsage(); reloadUsage();
    clearInterval(timer); timer = setInterval(reloadUsage, 5 * 60e3);
  } catch (e) {
    usageErr = e && e.code === 'auth/popup-closed-by-user' ? '授权窗口被关掉了。' : e && e.code === 'auth/popup-blocked' ? '浏览器拦截了授权窗口，请允许这个网站弹出窗口。' : '连接失败：' + esc((e && (e.code || e.message)) || e);
    drawUsage();
  }
}
// called once Firebase has loaded: app and auth are the SDK modules
export function initUsage(app, auth, config) {
  projectId = config.projectId;
  // its own app instance with sign-in kept in memory only, so the admin's own sign-in is never touched
  const inst = auth.initializeAuth(app.initializeApp(config, 'usage'), { persistence: auth.inMemoryPersistence, popupRedirectResolver: auth.browserPopupRedirectResolver });
  usageApp = { auth: { ...auth, inst }, provider: auth.GoogleAuthProvider };
  $('#usage').addEventListener('click', e => { if (e.target.id === 'uConnect') connect(); else if (e.target.id === 'uReload') reloadUsage(); });
  drawUsage(); setInterval(() => { if (!token || !lastUsage) drawUsage(); }, 60e3); // keep the reset countdown fresh
}
export function forgetUsage() { token = null; lastUsage = null; usageErr = ''; clearInterval(timer); drawUsage(); }

/* ---------- other things worth knowing ---------- */
const BINS = [[1, 2], [3, 4], [5, 6], [7, 9], [10, 14], [15, 19], [20, Infinity]];
const LEG = ['mirage', 'galaxy', 'diamond', 'neon', 'brocade'];
const BOSSES = ['scorch', 'frost', 'thunder', 'sand', 'night', 'chaos'];
let notice = null;
async function loadNotice() {
  try { const r = await fetch('notice.json?t=' + Date.now(), { cache: 'no-store' }); notice = r.ok ? await r.json() : 'missing'; } catch (e) { notice = 'missing'; }
}
function noticeHTML() {
  if (notice === null) return '<p>读取中…</p>';
  if (notice === 'missing' || typeof notice !== 'object') return '<p>没有找到 notice.json，游戏里不会显示公告。</p>';
  const text = notice.text && (notice.text['zh-CN'] || notice.text.en || Object.values(notice.text)[0]);
  const over = notice.until && Date.now() > Date.parse(notice.until);
  const on = notice.show && !over && text;
  return `<p class="nst ${on ? 'on' : ''}"><i aria-hidden="true">${on ? '●' : '○'}</i>${on ? '正在显示' : over ? '已过期，不显示' : '未开启（show 为 false）'}</p>
    ${text ? `<p class="ntext">${esc(text)}</p>` : ''}<p class="nmeta">id：${esc(notice.id || '—')}${notice.until ? ' · 显示到 ' + esc(notice.until) : ''}</p>
    <p class="nmeta">在项目里修改 notice.json 并重新发布网站即可更换公告。</p>`;
}
export async function renderInsights(rows) {
  const el = $('#insights'), n = rows.length;
  if (notice === null) loadNotice().then(() => renderInsights(rows));
  const bytes = rows.reduce((a, r) => a + r.bytes, 0), avg = n ? bytes / n : 0;
  const kb = b => (b < 1024 * 1024 ? (b / 1024).toFixed(1) + ' KB' : (b / 1024 / 1024).toFixed(2) + ' MB');
  const lv = BINS.map(([a, b]) => ({ label: b === Infinity ? a + '+ 级' : a === b ? a + ' 级' : `${a}–${b} 级`, v: rows.filter(r => r.lv >= a && r.lv <= b).length }));
  const boss = BOSSES.map(b => ({ label: t('bs.' + b), v: rows.filter(r => r.s.boss && r.s.boss[b] && r.s.boss[b].n).length }));
  const leg = LEG.map(w => ({ label: t('w.' + w), v: rows.filter(r => r.s.found && r.s.found[w]).length }));
  el.innerHTML = `<h2>其他重要资料</h2>
    <div class="cards">
      <div class="ic"><h3>数据库存储（估算）</h3><b>${kb(bytes)} <small>/ 1 GB</small></b>
        <div class="mbar" role="img" aria-label="存储已用 ${(bytes / STORAGE * 100).toFixed(3)}%"><i style="width:${Math.max(0.5, Math.min(100, bytes / STORAGE * 100))}%"></i></div>
        <small>平均每个玩家 ${kb(avg)}，按这个大小约可容纳 ${num(avg ? Math.floor(STORAGE / avg) : 0)} 位玩家</small></div>
      <div class="ic"><h3>本页的读取成本</h3><b>${num(n)} <small>次读取 / 每次刷新</small></b>
        <small>打开或刷新玩家记录会读取每一位玩家的存档，玩家越多越耗读取额度（每天 ${num(LIMIT.read)}）。</small></div>
      <div class="ic"><h3>游戏公告（notice.json）</h3>${noticeHTML()}</div>
    </div>
    <div class="charts">${bars('玩家等级分布', lv, 0, ' 位玩家')}${shares('击败过各头目的玩家', boss, n)}${shares('发现各传说天气的玩家', leg, n)}</div>`;
}

/* ---------- one tooltip for every chart ---------- */
const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.append(tip);
addEventListener('pointermove', e => {
  const k = e.target.closest && e.target.closest('[data-tip]');
  if (!k) { tip.hidden = true; return; }
  tip.textContent = k.dataset.tip; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.min(innerWidth - r.width - 8, e.clientX + 14) + 'px';
  tip.style.top = Math.max(8, e.clientY - r.height - 12) + 'px';
});
