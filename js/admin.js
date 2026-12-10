// Player records: a page for the game's admins to look through every cloud save.
// Sign-in is a normal Firebase e-mail/password account; Firestore rules only let it read other players'
// saves if its uid is listed in the admins collection, so the password check happens on Firebase's side.
import { t } from './i18n.js';
import { firebaseConfig } from './firebase-config.js';
import { initUsage, forgetUsage, renderInsights } from './admin-usage.js';

const $ = s => document.querySelector(s);
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const USER_DOMAIN = '@players.yunzhi-village.game'; // the game turns usernames into these addresses
const configured = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('YOUR_');

// the game's own lists (kept in step with js/game.js)
const WEA = ['rain', 'sun', 'rainbow', 'snow', 'fog', 'storm', 'hail', 'aurora', 'glow', 'heat', 'meteor', 'moonbow'];
const LEG = ['mirage', 'galaxy', 'diamond', 'neon', 'brocade'];
const UPG = { wind: 6, spring: 6, build: 6, slow: 4 };
const ACH = { wish: 3, combo: 3, gloom: 3, storm: 3, zip: 3, found: 3, master: 3, rich: 3, balloon: 3, rush: 3, seasons: 1, collect: 3, legend: 3, boss: 3, grand: 1 };
const ACH_ALL = Object.values(ACH).reduce((a, b) => a + b, 0);
const BOSSES = ['scorch', 'frost', 'thunder', 'sand', 'night', 'chaos'];
const DECO = ['flower', 'scare', 'chime', 'snow', 'lamp', 'pond', 'lantern', 'bridge', 'tree', 'star', 'gold', 'arch', 'flag', 'aurora', 'stars', 'cup', 'banner'];
const STAT = { gloom: '赶走乌云', storm: '平息风暴', zip: '抓住疾风云', balloon: '戳破热气球', rush: '完成云潮', boss: '击败头目' };
const SEASONS = ['春', '夏', '秋', '冬'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (Number(n) || 0).toLocaleString('zh-CN');
const sum = o => Object.values(o || {}).reduce((a, b) => a + (Number(b) || 0), 0);
const pad = n => String(n).padStart(2, '0');
const fmtTime = d => (d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}` : '—');
function ago(d) {
  if (!d) return '—';
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 90) return '刚刚';
  if (s < 3600) return Math.round(s / 60) + ' 分钟前';
  if (s < 86400) return Math.round(s / 3600) + ' 小时前';
  if (s < 86400 * 60) return Math.round(s / 86400) + ' 天前';
  return Math.round(s / 86400 / 30) + ' 个月前';
}

/* ---------- reading a save ---------- */
// a save is the game's state as a JSON string; anything missing or broken just counts as zero
function row(doc) {
  const d = doc.data();
  let s = {};
  try { s = JSON.parse(d.state) || {}; } catch (e) { s = {}; }
  const up = d.updatedAt && d.updatedAt.toDate ? d.updatedAt.toDate() : null;
  const seen = Number.isFinite(s.seen) ? new Date(s.seen) : null;
  const last = up && seen ? (up > seen ? up : seen) : up || seen;
  const found = s.found || {}, boss = s.boss || {}, ach = s.ach || {};
  return {
    uid: doc.id, name: String(d.name || '').slice(0, 64) || '（未命名）', s, last, up,
    bytes: String(d.state || '').length + String(d.name || '').length + doc.id.length + 64, // roughly what Firestore counts for the document
    lv: s.lv || 1, coins: s.coins || 0, total: s.total || 0, jars: s.bottle || 0,
    wishes: sum(s.lots), made: sum(s.made), combo: s.bestCombo || 0,
    wea: WEA.filter(w => found[w]).length, leg: LEG.filter(w => found[w]).length,
    ach: Object.keys(ACH).reduce((a, k) => a + Math.min(ACH[k], Number(ach[k]) || 0), 0),
    boss: BOSSES.reduce((a, b) => a + ((boss[b] && boss[b].n) || 0), 0),
    deco: DECO.filter(k => s.deco && s.deco[k]).length,
    streak: (s.login && s.login.streak) || 0, title: s.title || '',
  };
}

/* ---------- the table ---------- */
const COLS = [
  { k: 'name', h: '玩家', v: r => `<b>${esc(r.name)}</b>${r.title ? `<small class="ttl">${esc(t('an.' + r.title))}</small>` : ''}`, txt: r => r.name },
  { k: 'last', h: '最近游玩', v: r => `<span class="dot ${actClass(r)}"></span>${ago(r.last)}`, sort: r => (r.last ? r.last.getTime() : 0), txt: r => fmtTime(r.last) },
  { k: 'lv', h: '等级', n: 1 },
  { k: 'coins', h: '金币', n: 1 },
  { k: 'total', h: '累计金币', n: 1 },
  { k: 'wishes', h: '完成心愿', n: 1 },
  { k: 'made', h: '造出天气', n: 1 },
  { k: 'wea', h: '天气图鉴', v: r => `${r.wea}/${WEA.length}`, n: 1 },
  { k: 'leg', h: '传说天气', v: r => `${r.leg}/${LEG.length}`, n: 1 },
  { k: 'ach', h: '成就', v: r => `${r.ach}/${ACH_ALL}`, n: 1 },
  { k: 'boss', h: '击败头目', n: 1 },
  { k: 'combo', h: '最高连击', n: 1 },
  { k: 'streak', h: '连续登录', n: 1 },
];
const actClass = r => { const d = r.last ? (Date.now() - r.last.getTime()) / 864e5 : 999; return d < 1 ? 'on' : d < 7 ? 'mid' : 'off'; };
let rows = [], sortK = 'last', sortDir = -1;
function view() {
  const q = $('#q').value.trim().toLowerCase(), act = Number($('#act').value);
  const days = r => (r.last ? (Date.now() - r.last.getTime()) / 864e5 : Infinity);
  const col = COLS.find(c => c.k === sortK), key = col.sort || (r => r[col.k]);
  return rows.filter(r => !q || r.name.toLowerCase().includes(q) || r.uid.toLowerCase().includes(q))
    .filter(r => !act || (act > 0 ? days(r) <= act : days(r) > -act))
    .sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'string' ? x.localeCompare(y, 'zh-CN') : x - y) * sortDir; });
}
function renderTable() {
  $('#tbl thead').innerHTML = '<tr>' + COLS.map(c => `<th${c.n ? ' class="n"' : ''}><button type="button" data-s="${c.k}" aria-sort="${c.k === sortK ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}">${c.h}${c.k === sortK ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('') + '</tr>';
  const list = view();
  $('#tbl tbody').innerHTML = list.map(r => `<tr data-uid="${esc(r.uid)}" tabindex="0">` + COLS.map(c => `<td${c.n ? ' class="n"' : ''}>${c.v ? c.v(r) : num(r[c.k])}</td>`).join('') + '</tr>').join('')
    || `<tr><td colspan="${COLS.length}" class="empty">${rows.length ? '没有符合条件的玩家' : '还没有玩家的云端存档'}</td></tr>`;
  $('#count').textContent = `显示 ${list.length} / ${rows.length} 位玩家`;
}
function renderSum() {
  const n = rows.length, inDays = k => rows.filter(r => r.last && Date.now() - r.last.getTime() < k * 864e5).length;
  const avg = k => (n ? (rows.reduce((a, r) => a + r[k], 0) / n) : 0);
  const card = (h, v, sub = '') => `<div class="sc"><small>${h}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  $('#sum').innerHTML = card('玩家总数', num(n))
    + card('24 小时内活跃', num(inDays(1)), n ? Math.round(inDays(1) / n * 100) + '%' : '')
    + card('7 天内活跃', num(inDays(7)), n ? Math.round(inDays(7) / n * 100) + '%' : '')
    + card('平均等级', avg('lv').toFixed(1), '最高 ' + (n ? Math.max(...rows.map(r => r.lv)) : 0) + ' 级')
    + card('累计完成心愿', num(rows.reduce((a, r) => a + r.wishes, 0)))
    + card('累计击败头目', num(rows.reduce((a, r) => a + r.boss, 0)));
}

/* ---------- one player's full record ---------- */
function detail(r) {
  const s = r.s, found = s.found || {}, made = s.made || {}, ach = s.ach || {}, boss = s.boss || {}, st = s.stat || {}, up = s.up || {};
  const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
  const wcell = w => `<div class="wc${found[w] ? '' : ' no'}"><b>${esc(t('w.' + w))}</b><small>${found[w] ? '造出 ' + num(made[w]) + ' 次' : '未发现'}</small></div>`;
  const tierName = (k, n) => (n <= 0 ? '未领取' : ACH[k] === 1 ? '完成' : ['', '铜', '银', '金'][n]);
  const sea = Number(st.sea) || 0;
  const daily = s.daily && Array.isArray(s.daily.q) ? s.daily : null;
  $('#dBody').innerHTML = `
    <h2 id="dName">${esc(r.name)}</h2>
    <p class="uid">ID：<code>${esc(r.uid)}</code></p>
    <p class="uid">最近游玩：${fmtTime(r.last)}（${ago(r.last)}）${r.up ? ' · 云端存档更新于 ' + fmtTime(r.up) : ''}</p>
    <h3>概况</h3><div class="kvs">
      ${kv('村庄等级', r.lv + ' 级')}${kv('经验', num(s.xp))}${kv('金币', num(r.coins))}${kv('累计金币', num(r.total))}
      ${kv('天气瓶', num(r.jars))}${kv('最高连击', num(r.combo))}${kv('完成心愿', num(r.wishes))}${kv('造出天气', num(r.made))}
      ${kv('连续登录', num(r.streak) + ' 天')}${kv('上次登录', esc((s.login && s.login.last) || '—'))}${kv('佩戴称号', r.title ? esc(t('an.' + r.title)) : '—')}
      ${kv('各户心愿', esc((s.lots || []).join(' / ') || '—'))}
    </div>
    <h3>天气图鉴 <small>${r.wea}/${WEA.length}</small></h3><div class="wg">${WEA.map(wcell).join('')}</div>
    <h3>传说天气 <small>${r.leg}/${LEG.length}</small></h3><div class="wg">${LEG.map(wcell).join('')}</div>
    <h3>成就 <small>${r.ach}/${ACH_ALL}</small></h3><div class="kvs">
      ${Object.keys(ACH).map(k => kv(esc(t('an.' + k)), `<span class="tier t${ACH[k] === 1 && ach[k] ? 3 : Number(ach[k]) || 0}">${tierName(k, Number(ach[k]) || 0)}</span>`)).join('')}
    </div>
    <h3>头目</h3><div class="kvs">
      ${BOSSES.map(b => kv(esc(t('bs.' + b)), boss[b] && boss[b].n ? `击败 ${num(boss[b].n)} 次 · 最快 ${num(boss[b].b)} 秒` : '未击败')).join('')}
    </div>
    <h3>升级</h3><div class="kvs">${Object.keys(UPG).map(k => kv(esc(t('up.' + k)), `Lv ${Number(up[k]) || 0} / ${UPG[k]}`)).join('')}</div>
    <h3>装饰 <small>${r.deco}/${DECO.length}</small></h3>
    <p class="tags">${DECO.filter(k => s.deco && s.deco[k]).map(k => `<span>${esc(t('dn.' + k))}${s.deco[k] === 2 ? '（已收起）' : ''}</span>`).join('') || '<em>还没有装饰</em>'}</p>
    <h3>统计</h3><div class="kvs">
      ${Object.keys(STAT).map(k => kv(STAT[k], num(st[k]))).join('')}
      ${kv('经历过的季节', SEASONS.filter((_, i) => sea & (1 << i)).join('、') || '—')}
    </div>
    ${daily ? `<h3>今日任务 <small>${esc(daily.date)}</small></h3><div class="kvs">${daily.q.map(q => kv(esc(q.k) + (q.w ? '（' + esc(t('w.' + q.w)) + '）' : ''), `${num(q.p)} / ${num(q.n)}${q.got ? ' · 已领取' : q.done ? ' · 已完成' : ''}`)).join('')}</div>` : ''}
    <details><summary>原始存档数据</summary><pre>${esc(JSON.stringify(s, null, 2))}</pre></details>`;
  $('#drawer').hidden = false; $('#dClose').focus();
}
const closeDetail = () => { $('#drawer').hidden = true; };

/* ---------- CSV ---------- */
function csv() {
  // a cell starting with = + - @ would run as a formula in a spreadsheet: prefix it with a quote mark
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const head = ['UID', ...COLS.map(c => c.h)];
  const lines = [head, ...view().map(r => [r.uid, ...COLS.map(c => (c.txt ? c.txt(r) : c.v ? c.v(r).replace(/<[^>]+>/g, '') : r[c.k]))])].map(l => l.map(cell).join(','));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  const d = new Date(); a.download = `yunzhi-players-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.csv`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- Firebase ---------- */
let fb = null;
async function load() {
  $('#status').textContent = '正在读取玩家记录…';
  try {
    const snap = await fb.getDocs(fb.collection(fb.db, 'saves'));
    rows = snap.docs.map(row);
    $('#status').textContent = '更新于 ' + fmtTime(new Date());
  } catch (e) {
    rows = [];
    $('#status').textContent = e && e.code === 'permission-denied' ? '没有权限读取玩家记录：请确认 Firestore 规则已发布，并且这个账号在 admins 名单里。' : '读取失败：' + ((e && e.code) || e);
  }
  renderSum(); renderTable(); renderInsights(rows);
}
function authMsg(e) {
  const c = (e && e.code) || '';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials', 'auth/invalid-email'].includes(c)) return '账号或密码不正确';
  if (c === 'auth/too-many-requests') return '尝试次数太多，请稍后再试';
  if (c === 'auth/network-request-failed') return '网络连接失败';
  return '登录失败：' + (c || e);
}
async function start() {
  if (!configured) { $('#login').hidden = false; $('#cfgNote').hidden = false; $('#lBtn').disabled = true; return; }
  const [app, auth, fs] = await Promise.all([import(/* @vite-ignore */ SDK + 'firebase-app.js'), import(/* @vite-ignore */ SDK + 'firebase-auth.js'), import(/* @vite-ignore */ SDK + 'firebase-firestore.js')]);
  // a separate app instance, so signing in here never touches the game's own sign-in on this browser
  const a = app.initializeApp(firebaseConfig, 'admin');
  fb = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
  await fb.setPersistence(fb.auth, fb.browserSessionPersistence); // signed out when the tab closes
  initUsage(app, auth, firebaseConfig);
  fb.onAuthStateChanged(fb.auth, async u => {
    if (!u) { $('#app').hidden = true; $('#login').hidden = false; closeDetail(); rows = []; forgetUsage(); return; }
    // only accounts listed in the admins collection may come in
    let ok = false;
    try { ok = (await fb.getDoc(fb.doc(fb.db, 'admins', u.uid))).exists(); } catch (e) { ok = false; }
    if (!ok) { $('#lErr').textContent = '这个账号没有管理员权限'; await fb.signOut(fb.auth); return; }
    $('#login').hidden = true; $('#app').hidden = false; $('#lPass').value = '';
    $('#who').textContent = (u.email || '').replace(USER_DOMAIN, '');
    load();
  });
}

// the eye button shows what was typed; back to dots once the form is sent
function showPass(on) {
  const b = $('#lEye'), l = on ? '隐藏密码' : '显示密码';
  $('#lPass').type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', l); b.title = l;
}
$('#lEye').addEventListener('click', () => { showPass($('#lPass').type === 'password'); $('#lPass').focus(); });
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!fb) return;
  showPass(false);
  const name = $('#lUser').value.trim(), pass = $('#lPass').value;
  const email = name.includes('@') ? name : name.toLowerCase() + USER_DOMAIN; // a game username works too
  $('#lErr').textContent = ''; $('#lBtn').disabled = true;
  try { await fb.signInWithEmailAndPassword(fb.auth, email, pass); } catch (err) { $('#lErr').textContent = authMsg(err); }
  $('#lBtn').disabled = false;
});
// a reset link goes to the admin's e-mail; the reply is the same whether or not the address has an account
$('#lForgot').addEventListener('click', async () => {
  if (!fb) return;
  const v = $('#lUser').value.trim();
  $('#lErr').textContent = ''; $('#lMsg').textContent = '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { $('#lErr').textContent = '请先在「账号」里填写管理员的电子邮箱'; $('#lUser').focus(); return; }
  try { fb.auth.languageCode = 'zh-CN'; await fb.sendPasswordResetEmail(fb.auth, v); } catch (e) { if (e.code !== 'auth/user-not-found') { $('#lErr').textContent = authMsg(e); return; } }
  $('#lMsg').textContent = '如果这个邮箱有账号，重设密码的邮件已经寄出，请查看收件箱（也看看垃圾邮件）。';
});
$('#logout').addEventListener('click', () => fb && fb.signOut(fb.auth));
$('#refresh').addEventListener('click', load);
$('#csv').addEventListener('click', csv);
$('#q').addEventListener('input', renderTable);
$('#act').addEventListener('change', renderTable);
$('#tbl').addEventListener('click', e => {
  const s = e.target.closest('[data-s]');
  if (s) { if (sortK === s.dataset.s) sortDir = -sortDir; else { sortK = s.dataset.s; sortDir = s.dataset.s === 'name' ? 1 : -1; } renderTable(); return; }
  const tr = e.target.closest('tr[data-uid]'); if (tr) detail(rows.find(r => r.uid === tr.dataset.uid));
});
$('#tbl').addEventListener('keydown', e => { const tr = e.target.closest('tr[data-uid]'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); detail(rows.find(r => r.uid === tr.dataset.uid)); } });
$('#dClose').addEventListener('click', closeDetail);
$('#drawer').addEventListener('pointerdown', e => { if (e.target === $('#drawer')) closeDetail(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#drawer').hidden) closeDetail(); });

start().catch(e => { $('#login').hidden = false; $('#lErr').textContent = 'Firebase 加载失败：' + e; });
