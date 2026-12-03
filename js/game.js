// Cloudweave Village: game state, simulation, canvas painting and side panel.
import { t, lang, onLang } from './i18n.js';

const $ = s => document.querySelector(s);
const rand = Math.random;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- data ---------- */
// c: wash colour, l: light centre, d: pigment edge, tc: glyph ink, v: base reward, lv: village level that unlocks it
const T = {
  water:   { c: '#6aaee0', l: '#b9dcf3', d: '#3a7db8', tc: '#1d4f7c', lv: 1 },
  warm:    { c: '#f2a477', l: '#fbd3b8', d: '#d2734a', tc: '#8a3d1c', lv: 1 },
  cold:    { c: '#bfe0f0', l: '#eef8fc', d: '#86b9d4', tc: '#2d6a8c', lv: 2 },
  spark:   { c: '#f2cf5b', l: '#fbe9a8', d: '#c9a024', tc: '#6e5100', lv: 4 },
  rain:    { c: '#8ea7c2', l: '#c6d4e2', d: '#5f7a98', tc: '#26384e', v: 6,  lv: 1 },
  sun:     { c: '#f6c662', l: '#fde6ad', d: '#d9952a', tc: '#7a4300', v: 6,  lv: 1 },
  rainbow: { c: '#f3d6e4', l: '#fff6fa', d: '#d68fb0', tc: '#a3336a', v: 24, lv: 1 },
  snow:    { c: '#e9f1f7', l: '#ffffff', d: '#a9c3d6', tc: '#3f6f94', v: 10, lv: 2 },
  fog:     { c: '#cfd3d6', l: '#eceeef', d: '#9aa2a8', tc: '#4b545b', v: 10, lv: 2 },
  storm:   { c: '#6f7889', l: '#a3aab6', d: '#454d5c', tc: '#f7dc6f', v: 16, lv: 4 },
  hail:    { c: '#a9c4da', l: '#d8e6f0', d: '#7393ae', tc: '#1f4566', v: 20, lv: 4 },
  aurora:  { c: '#86d8b6', l: '#c7f0de', d: '#45a983', tc: '#145c43', v: 40, lv: 4 },
};
const BASES = ['water', 'warm', 'cold', 'spark'];
const WEA = ['rain', 'sun', 'rainbow', 'snow', 'fog', 'storm', 'hail', 'aurora'];
const RCP = { 'warm+water': 'rain', 'cold+water': 'snow', 'warm+warm': 'sun', 'cold+warm': 'fog',
  'spark+water': 'storm', 'rain+sun': 'rainbow', 'snow+spark': 'hail', 'cold+spark': 'aurora' };
const pair = (a, b) => [a, b].sort().join('+');
const wn = k => t('w.' + k);
const recipe = w => Object.keys(RCP).find(k => RCP[k] === w).split('+').map(wn).join(' + ');
const MODS = ['monsoon', 'warm', 'cold', 'rainbow', 'harvest', 'storm', 'calm'];
const UPG = [
  { id: 'wind', b: 50, max: 6 }, { id: 'spring', b: 60, max: 6 },
  { id: 'build', b: 80, max: 6 }, { id: 'slow', b: 70, max: 4 }];
const LOGIN = [{ c: 30 }, { c: 50 }, { b: 1 }, { c: 80 }, { c: 120 }, { b: 2 }, { c: 200, b: 1 }];
const QN = { fulfill: [6, 12, 20], make: [2, 3, 5], combo: [3, 5, 8], coins: [80, 160, 300], merge: [8, 15, 25], multi: [1, 3, 5], balloon: [1, 1, 2] };
const QR = [30, 55, 90];
const BOTTLE_PRICE = 120;

const pad = n => String(n).padStart(2, '0');
const dk = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function rng(seed) { let s = 7; for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) % 2147483647; s = s || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }
function wpick(o) { let s = 0; for (const k in o) s += o[k]; let r = rand() * s, last; for (const k in o) { last = k; r -= o[k]; if (r <= 0) return k; } return last; }

const fresh = () => ({ coins: 40, xp: 0, lv: 1, up: { wind: 0, spring: 0, build: 0, slow: 0 }, bottle: 1, found: {}, made: {},
  lots: [0, 0, 0, 0, 0], daily: null, login: { last: '', streak: 0, claimed: '' }, seen: Date.now(), tut: 0, gold: 0, bestCombo: 0, total: 0 });
let S = fresh();

/* ---------- canvas & runtime ---------- */
const cv = $('#cv'), g = cv.getContext('2d'), box = $('#stage');
const bg = document.createElement('canvas'), bx = bg.getContext('2d');
const DPR = Math.min(2, window.devicePixelRatio || 1);
let W = 600, H = 420, gT = 300, N = 5, lw = 120, sc = 1, relY = 200, baseY = 380;
let clouds = [], parts = [], floats = [], fx = [], pend = [], trail = [];
let L = [0, 1, 2, 3, 4].map(i => ({ req: null, cool: i === 1 || i === 3 ? 0.3 : 3 + i * 1.5 }));
let combo = 0, spawnT = 0.4, evT = 40, balloon = null, ptr = null, clock = 0, tipT = 0, panelDirty = true, tab = 'today';
let changed = () => {};

const need = lv => Math.round(30 * lv ** 1.4);
const lotLv = i => Math.min(5, Math.floor(Math.sqrt(S.lots[i] || 0)));
const lotX = i => (i + 0.5) * lw;
const mod = () => (S.daily ? MODS[S.daily.mod] : '');
const unlockedW = () => WEA.filter(w => T[w].lv <= S.lv);
const income = () => 1 + S.lv * 0.6 + S.up.build * 1.2;
const goldOn = () => S.gold > Date.now();
const mark = () => { panelDirty = true; changed(); };

function glyphFont() {
  const l = lang();
  return l === 'zh-TW' ? '"LXGW WenKai TC","Ma Shan Zheng",serif' : l === 'ko' ? '"Gaegu",sans-serif'
    : l === 'en' || l === 'ms' ? '"Caveat",cursive' : '"Ma Shan Zheng","LXGW WenKai TC",serif';
}

function resize() {
  W = box.clientWidth; H = box.clientHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  bg.width = cv.width; bg.height = cv.height;
  g.setTransform(DPR, 0, 0, DPR, 0, 0); bx.setTransform(DPR, 0, 0, DPR, 0, 0);
  N = W < 560 ? 4 : 5; lw = W / N; sc = clamp(Math.min(lw / 130, H / 470), 0.6, 1.15);
  gT = H * 0.72; baseY = H * 0.91; relY = gT - 92 * sc;
  for (const c of clouds) { c.x = clamp(c.x, -80, W + 80); c.y = Math.min(c.y, relY); }
  paintBG();
}

function ridge(c, base, amp, ph, col) {
  c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, base - amp * (0.55 + 0.45 * Math.sin(x * 0.006 + ph)) * (0.75 + 0.25 * Math.sin(x * 0.021 + ph * 2)));
  c.lineTo(W, H); c.closePath(); c.fillStyle = col; c.fill();
}

function paintBG() {
  const c = bx, r = rng('wash');
  let gr = c.createLinearGradient(0, 0, 0, gT);
  gr.addColorStop(0, '#8fc2e3'); gr.addColorStop(0.6, '#c7e2ef'); gr.addColorStop(1, '#f3ead8');
  c.fillStyle = gr; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { // watercolour blooms
    const x = r() * W, y = r() * gT * 0.9, rr = 40 + r() * 120;
    const b = c.createRadialGradient(x, y, 0, x, y, rr);
    b.addColorStop(0, r() < 0.7 ? 'rgba(120,175,215,.16)' : 'rgba(255,220,190,.18)'); b.addColorStop(1, 'rgba(120,175,215,0)');
    c.fillStyle = b; c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  const sx = W * 0.84, sy = H * 0.14, sr = Math.min(W, H) * 0.2;
  gr = c.createRadialGradient(sx, sy, 0, sx, sy, sr);
  gr.addColorStop(0, 'rgba(255,226,160,.75)'); gr.addColorStop(0.35, 'rgba(255,214,150,.35)'); gr.addColorStop(1, 'rgba(255,214,150,0)');
  c.fillStyle = gr; c.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  ridge(c, gT - 10, 70 * sc, 1.3, 'rgba(146,176,170,.45)');
  ridge(c, gT - 4, 60 * sc, 2.9, 'rgba(146,176,170,.35)');
  ridge(c, gT + 10, 38 * sc, 4.2, 'rgba(132,180,104,.6)');
  gr = c.createLinearGradient(0, gT, 0, H);
  gr.addColorStop(0, 'rgba(160,201,122,.9)'); gr.addColorStop(1, 'rgba(126,176,96,.95)');
  c.fillStyle = gr; c.fillRect(0, gT + 22 * sc, W, H);
  ridge(c, gT + 26 * sc, 10 * sc, 0.7, 'rgba(150,196,112,.9)');
  c.strokeStyle = 'rgba(80,120,64,.22)'; c.lineWidth = 1.2;
  for (let i = 0; i < 60; i++) { const x = r() * W, y = gT + 30 * sc + r() * (H - gT); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 2, y - 5, x + 1, y - 9); c.stroke(); }
  c.fillStyle = 'rgba(90,70,50,.035)';
  for (let i = 0; i < 1800; i++) c.fillRect(r() * W, r() * H, 1, 1);
}

/* ---------- daily ---------- */
function mkQuest(k, tier, r) {
  const q = { k, tier, n: QN[k][tier], p: 0, done: false, got: false };
  if (k === 'make') {
    const av = unlockedW(); q.w = av[Math.floor(r() * av.length)];
    if (q.w === 'rainbow' || q.w === 'aurora') q.n = Math.max(1, q.n - 1);
  }
  return q;
}
function rollDay() {
  const d = dk();
  if (S.daily && S.daily.date === d) return false;
  const r = rng(d), keys = Object.keys(QN), q = [];
  while (q.length < 3) { const k = keys[Math.floor(r() * keys.length)]; if (!q.some(x => x.k === k)) q.push(mkQuest(k, Math.floor(r() * 3), r)); }
  S.daily = { date: d, mod: Math.floor(r() * MODS.length), q, rr: 1, chest: null };
  if (S.login.last !== d) {
    S.login.streak = S.login.last === dk(new Date(Date.now() - 864e5)) ? S.login.streak + 1 : 1;
    S.login.last = d;
  }
  mark(); return true;
}
function qText(q) { return t('q.' + q.k, { n: q.n, w: q.w ? wn(q.w) : '' }); }
function bump(k, v = 1, x) {
  if (!S.daily) return;
  for (const q of S.daily.q) {
    if (q.done || q.k !== k || (k === 'make' && x !== q.w)) continue;
    q.p = k === 'combo' ? Math.max(q.p, v) : q.p + v;
    if (q.p >= q.n) { q.p = q.n; q.done = true; toast(t('taskDone') + ': ' + qText(q), t('taskDoneD')); }
    mark();
  }
}
const chestTxt = c => (typeof c === 'object' && c.g ? t('chestGold') : typeof c === 'object' ? rtxt(c) : String(c));
const rtxt = r => [r.c ? t('coinsN', { n: r.c }) : '', r.b ? t('bottleN', { n: r.b }) : ''].filter(Boolean).join(' + ');

/* ---------- clouds ---------- */
const PUFF = [[-0.62, 0.12, 0.55], [-0.25, -0.22, 0.7], [0.22, -0.18, 0.66], [0.62, 0.1, 0.52], [0, 0.18, 0.62]];
const puffs = () => PUFF.map(p => [p[0] + (rand() - 0.5) * 0.12, p[1] + (rand() - 0.5) * 0.12, p[2] * (0.92 + rand() * 0.16)]);
function baseWeights() {
  const w = { water: 1.2, warm: 1, cold: 0.8, spark: 0.6 }, m = mod();
  if (m === 'warm') w.warm = 2; if (m === 'cold') w.cold = 2; if (m === 'storm') w.spark = 1.8;
  for (const l of L) if (l.req) { // nudge towards what villagers want
    const k = Object.keys(RCP).find(k => RCP[k] === l.req.type);
    for (const b of k.split('+')) if (w[b] != null) w[b] += 0.3;
  }
  for (const b of BASES) if (T[b].lv > S.lv) delete w[b];
  return w;
}
function spawnBase(type, x, y) {
  const left = x == null ? rand() < 0.5 : x < W / 2, dir = left ? 1 : -1;
  clouds.push({ x: x ?? (left ? -40 : W + 40), y, vx: dir * (16 + rand() * 12), vy: 0, dr: dir * (7 + rand() * 9),
    r: (28 + rand() * 6) * Math.max(0.8, sc), type, w: false, age: 0, ph: rand() * 6, p: puffs() });
}
function spawnWeather(type, x, y) {
  clouds.push({ x, y, vx: 0, vy: 0, dr: 0, r: 40 * Math.max(0.8, sc), type, w: true, age: 0, ph: rand() * 6, p: puffs() });
}
function merge(a, b, res) {
  a.dead = b.dead = true;
  clouds.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2, dr: 0,
    r: Math.min(52 * sc + 8, Math.max(a.r, b.r) * 1.15), type: res, w: true, age: 0, ph: rand() * 6, p: puffs() });
  burst((a.x + b.x) / 2, (a.y + b.y) / 2, T[res].d, 16);
  S.made[res] = (S.made[res] || 0) + 1;
  bump('merge'); bump('make', 1, res);
  if (!S.found[res]) { S.found[res] = 1; toast(t('newW', { w: wn(res) }), recipe(res) + ' = ' + wn(res)); }
  if (S.tut === 0) S.tut = 1;
  mark();
}
function release(c) {
  c.dead = true;
  const i = clamp(Math.floor(c.x / lw), 0, N - 1);
  const snow = c.type === 'snow' || c.type === 'hail' || c.type === 'fog';
  for (let k = 0; k < 28; k++) parts.push({ x: c.x + (rand() - 0.5) * c.r * 1.6, y: c.y + c.r * 0.3, vx: (rand() - 0.5) * (snow ? 30 : 10),
    vy: snow ? 90 + rand() * 50 : 230 + rand() * 90, t: 0, max: 0.7 + rand() * 0.3, c: T[c.type].d, k: snow ? 'dot' : 'line', sz: 2 + rand() * 2 });
  if (c.type === 'storm') fx.push({ k: 'bolt', x: c.x, y: c.y, i, t: 0, max: 0.35 });
  pend.push({ i, type: c.type, t: 0.6 });
}
function resolve(p) {
  const l = L[p.i], x = lotX(p.i), y = reqY(p.i);
  if (l.req && l.req.type === p.type) {
    const m = mod();
    let mul = 1;
    if (m === 'harvest') mul = 1.5;
    if (m === 'warm' && p.type === 'sun') mul = 2;
    if (m === 'cold' && (p.type === 'snow' || p.type === 'fog')) mul = 2;
    if (m === 'rainbow' && p.type === 'rainbow') mul = 3;
    if (m === 'storm' && (p.type === 'storm' || p.type === 'hail')) mul = 2;
    const v = Math.round(T[p.type].v * (1 + lotLv(p.i) * 0.1) * (1 + S.up.build * 0.1) * mul * (1 + Math.min(combo, 10) * 0.1) * (goldOn() ? 2 : 1));
    combo++; S.bestCombo = Math.max(S.bestCombo, combo);
    S.coins += v; S.total += v; S.lots[p.i]++;
    gainXP(T[p.type].v);
    floatT(x, y - 8, '+' + v, '#b0760c', 22); floatT(x, y + 18, t('th.' + p.type), '#3b3228', 14);
    burst(x, y, '#f2cf5b', 18);
    if (p.type === 'rainbow') fx.push({ k: 'bow', x, y: baseY, t: 0, max: 2.4 });
    bump('fulfill'); bump('coins', v); bump('combo', combo);
    l.req = null; l.cool = 2 + rand() * 4;
    if (S.tut === 1) { S.tut = 2; tipT = 7; }
  } else if (l.req) { floatT(x, y, t('wrong'), '#9a4a3a', 14); combo = 0; }
  else floatT(x, y, t('notNeed'), '#6b5f52', 14);
  mark();
}
function gainXP(x) {
  S.xp += x;
  while (S.xp >= need(S.lv)) {
    S.xp -= need(S.lv); S.lv++;
    const b = S.lv * 15; S.coins += b;
    toast(t('lvUp', { n: S.lv }), S.lv === 2 ? t('unlockCold') : S.lv === 4 ? t('unlockSpark') : t('lvUpD', { n: b }));
  }
}
function newReq(i) {
  const w = { rain: 3, sun: 3, rainbow: 1, snow: 2, fog: 1.6, storm: 1.4, hail: 1, aurora: 0.6 };
  if (mod() === 'rainbow') w.rainbow = 3;
  for (const k in w) if (T[k].lv > S.lv) delete w[k];
  const type = wpick(w), dur = 32 + rand() * 18 + (['rainbow', 'aurora', 'hail'].includes(type) ? 15 : 0);
  L[i].req = { type, t: dur, max: dur };
}

/* ---------- effects ---------- */
function burst(x, y, c, n) {
  for (let k = 0; k < n; k++) { const a = rand() * 6.283, s = 40 + rand() * 90;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: 0.6 + rand() * 0.4, c, k: 'dot', sz: 2 + rand() * 2.5, drag: 1 }); }
}
function floatT(x, y, txt, c, size) { floats.push({ x, y, txt, c, size, t: 0 }); }
function toast(title, sub) {
  const el = document.createElement('div'); el.className = 'toast';
  const b = document.createElement('b'); b.textContent = title; el.append(b);
  if (sub) { const s = document.createElement('span'); s.textContent = sub; el.append(s); }
  $('#toasts').append(el); setTimeout(() => el.remove(), 3600);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
}

/* ---------- update ---------- */
function update(dt) {
  clock += dt;
  spawnT -= dt;
  if (spawnT <= 0) {
    spawnT = Math.max(1.3, 3.4 - S.up.spring * 0.33) * (0.7 + rand() * 0.6);
    if (clouds.filter(c => !c.w).length < 5 + S.up.spring && clouds.length < 14) spawnBase(wpick(baseWeights()), null, H * 0.07 + rand() * Math.max(20, relY - 70 - H * 0.07));
  }
  const fall = Math.max(4, (13 - S.up.slow * 2.2) * (mod() === 'calm' ? 0.6 : 1));
  for (const c of clouds) {
    c.age += dt;
    if (!c.w) {
      c.vx += (c.dr - c.vx) * Math.min(1, 0.9 * dt); c.vy += -c.vy * Math.min(1, 1.1 * dt);
      if (c.y > relY - 60) c.vy -= 70 * dt; if (c.y < H * 0.06) c.vy += 70 * dt;
    } else {
      c.vx += -c.vx * Math.min(1, 0.7 * dt); c.vy += (fall - c.vy) * Math.min(1, 0.8 * dt);
      if (c.x < c.r) { c.x = c.r; c.vx = Math.abs(c.vx) * 0.5; }
      if (c.x > W - c.r) { c.x = W - c.r; c.vx = -Math.abs(c.vx) * 0.5; }
      if (c.y < c.r) { c.y = c.r; c.vy = Math.abs(c.vy); }
    }
    c.x += c.vx * dt; c.y += c.vy * dt;
    if (c.w && c.y >= relY) release(c);
    if (!c.w && c.age > 4 && (c.x < -100 || c.x > W + 100)) c.dead = true;
  }
  for (let i = 0; i < clouds.length; i++) for (let j = i + 1; j < clouds.length; j++) {
    const a = clouds[i], b = clouds[j];
    if (a.dead || b.dead) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = (a.r + b.r) * 0.72;
    if (d >= m) continue;
    const res = RCP[pair(a.type, b.type)];
    if (res && a.age > 0.4 && b.age > 0.4) { merge(a, b, res); continue; }
    const nx = d ? dx / d : 1, ny = d ? dy / d : 0, ov = (m - d) / 2;
    a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn < 0) { a.vx += nx * vn * 0.9; a.vy += ny * vn * 0.9; b.vx -= nx * vn * 0.9; b.vy -= ny * vn * 0.9; }
  }
  clouds = clouds.filter(c => !c.dead);
  for (let i = 0; i < N; i++) {
    const l = L[i];
    if (!l.req) { l.cool -= dt; if (l.cool <= 0) newReq(i); }
    else if ((l.req.t -= dt) <= 0) { floatT(lotX(i), reqY(i), t('tooLate'), '#6b5f52', 14); combo = 0; l.req = null; l.cool = 3 + rand() * 4; }
  }
  for (const p of pend) if ((p.t -= dt) <= 0) resolve(p);
  pend = pend.filter(p => p.t > 0);
  for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { p.vx *= 0.96; p.vy *= 0.96; } }
  parts = parts.filter(p => p.t < p.max && p.y < H);
  for (const f of floats) f.t += dt; floats = floats.filter(f => f.t < 1.8);
  for (const f of fx) f.t += dt; fx = fx.filter(f => f.t < f.max);
  evT -= dt;
  if (!balloon && evT <= 0) { balloon = { x: -40, y: H * (0.12 + rand() * 0.18), vx: 28 + rand() * 14 }; evT = 50 + rand() * 50; }
  if (balloon) { balloon.x += balloon.vx * dt; if (balloon.x > W + 60) balloon = null; }
  const now = performance.now(); trail = trail.filter(p => now - p.t < 450);
  if (tipT > 0 && (tipT -= dt) <= 0 && S.tut === 2) { S.tut = 3; changed(); }
}

/* ---------- painting ---------- */
const HH = [lv => 36 + lv * 4, lv => 58 + lv * 9, lv => 82 + lv * 6, lv => 44 + lv * 5, lv => 70 + lv * 6];
const reqY = i => baseY - HH[i % 5](lotLv(i)) * sc - 30 * sc;

function inkPath(fill, path) { g.fillStyle = fill; g.beginPath(); path(); g.fill(); g.stroke(); }

function drawLot(i) {
  const k = i % 5, lv = lotLv(i), cx = lotX(i);
  g.save(); g.translate(cx, baseY); g.scale(sc, sc);
  g.fillStyle = 'rgba(60,90,40,.18)'; g.beginPath(); g.ellipse(0, 2, 56, 8, 0, 0, 6.283); g.fill();
  g.strokeStyle = 'rgba(70,55,40,.55)'; g.lineWidth = 1.3; g.lineJoin = 'round';
  if (k === 0) {
    for (let r = 0; r < 4; r++) inkPath(r % 2 ? '#c8cf6a' : '#e2bf5e', () => g.ellipse(-12, -3 - r * 6, 40 - r * 4, 4, 0, 0, 6.283));
    g.strokeStyle = 'rgba(90,120,50,.7)';
    for (let j = 0; j < 6 + lv * 2; j++) { const x = -46 + j * (68 / (6 + lv * 2)), h = 6 + lv * 1.5; g.beginPath(); g.moveTo(x, -6); g.lineTo(x + 1, -6 - h); g.stroke(); }
    g.strokeStyle = 'rgba(70,55,40,.55)';
    const h = 22 + lv * 4;
    inkPath('#c9573f', () => g.rect(24, -h, 26, h));
    inkPath('#8e3a2a', () => { g.moveTo(20, -h); g.lineTo(37, -h - 14); g.lineTo(54, -h); g.closePath(); });
    inkPath('#f3e4cc', () => g.rect(32, -12, 10, 12));
  } else if (k === 1) {
    const h = 34 + lv * 9;
    inkPath('#f3e4cc', () => g.rect(-22, -h, 44, h));
    g.fillStyle = 'rgba(120,90,60,.12)'; g.fillRect(8, -h, 14, h);
    for (let f = 0; f < Math.floor(h / 22); f++) for (const x of [-15, 5]) inkPath(lv >= 3 ? '#ffd98a' : '#a9cde6', () => g.rect(x, -h + 8 + f * 20, 10, 9));
    inkPath('#d9694f', () => { g.moveTo(-28, -h); g.lineTo(0, -h - 24); g.lineTo(28, -h); g.closePath(); });
    inkPath('#9a6a4a', () => g.rect(-5, -14, 10, 14));
    inkPath('#b8574a', () => g.rect(12, -h - 20, 7, 12));
  } else if (k === 2) {
    const h = 56 + lv * 6;
    inkPath('#eadcc2', () => { g.moveTo(-15, 0); g.lineTo(15, 0); g.lineTo(9, -h); g.lineTo(-9, -h); g.closePath(); });
    inkPath('#9a6a4a', () => g.rect(-5, -14, 10, 14));
    inkPath('#d9694f', () => { g.moveTo(-12, -h); g.lineTo(0, -h - 12); g.lineTo(12, -h); g.closePath(); });
    g.save(); g.translate(0, -h - 2); g.rotate(clock * (0.7 + lv * 0.15));
    for (let b = 0; b < 4; b++) { g.rotate(1.5708); inkPath('rgba(250,244,232,.92)', () => g.rect(2, -4, 26 + lv, 8)); }
    g.restore();
    inkPath('#6b5f52', () => g.arc(0, -h - 2, 3, 0, 6.283));
  } else if (k === 3) {
    const h = 44 + lv * 5;
    inkPath('rgba(176,224,210,.8)', () => { g.moveTo(-28, 0); g.lineTo(-28, -h + 26); g.quadraticCurveTo(0, -h - 14, 28, -h + 26); g.lineTo(28, 0); g.closePath(); });
    g.strokeStyle = 'rgba(70,55,40,.35)';
    for (const x of [-14, 0, 14]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, -h + 12 + Math.abs(x) * 0.6); g.stroke(); }
    const cols = ['#e86f8a', '#f2b64a', '#9b7fd1', '#e8584a'];
    for (let j = 0; j < 4 + lv * 2; j++) { g.fillStyle = cols[j % 4]; g.beginPath(); g.arc(-22 + (j * 37) % 44, -6 - (j * 7) % 14, 3, 0, 6.283); g.fill(); }
  } else {
    const h = 40 + lv * 6;
    inkPath('#f0cf7a', () => g.rect(-28, -h, 56, h));
    inkPath('#4f7fae', () => { g.moveTo(-34, -h); g.lineTo(-24, -h - 14); g.lineTo(24, -h - 14); g.lineTo(34, -h); g.closePath(); });
    inkPath('#fffaf0', () => g.arc(0, -h + 14, 7, 0, 6.283));
    for (const x of [-20, 12]) inkPath('#a9cde6', () => g.rect(x, -h + 26, 8, 8));
    inkPath('#9a6a4a', () => g.rect(-6, -16, 12, 16));
    g.beginPath(); g.moveTo(24, -h - 14); g.lineTo(24, -h - 32); g.stroke();
    const wv = Math.sin(clock * 4) * 2;
    inkPath('#d9694f', () => { g.moveTo(24, -h - 32); g.quadraticCurveTo(32, -h - 30 + wv, 38, -h - 28); g.lineTo(24, -h - 22); g.closePath(); });
  }
  g.fillStyle = 'rgba(59,50,40,.75)'; g.font = '12px "Noto Sans SC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
  g.fillText(t('lot.' + k), 0, 6);
  g.restore();
}

function glyph(type, x, y, size, col) {
  const s = t('g.' + type);
  let fs = size;
  g.font = fs + 'px ' + glyphFont();
  const w = g.measureText(s).width, max = size * 2.1;
  if (w > max) { fs = Math.max(10, fs * max / w); g.font = fs + 'px ' + glyphFont(); }
  g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(s, x, y);
}

function drawBubble(i) {
  const r = L[i].req; if (!r) return;
  const x = lotX(i), y = reqY(i), rad = 19 * sc + 4, f = r.t / r.max, urgent = r.t < 8;
  g.save();
  g.fillStyle = 'rgba(255,250,240,.95)'; g.strokeStyle = 'rgba(70,55,40,.5)'; g.lineWidth = 1.3;
  g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.moveTo(x - 6, y + rad - 2); g.lineTo(x, y + rad + 9); g.lineTo(x + 6, y + rad - 2); g.fill(); g.stroke();
  g.strokeStyle = urgent && Math.sin(clock * 10) > 0 ? '#c0392b' : T[r.type].d; g.lineWidth = 3.2; g.lineCap = 'round';
  g.beginPath(); g.arc(x, y, rad + 3.5, -1.5708, -1.5708 + 6.283 * f); g.stroke();
  glyph(r.type, x, y + 1, 22 * sc + 4, T[r.type].tc);
  g.restore();
}

function drawCloud(c) {
  const k = T[c.type], bob = Math.sin(clock * 1.3 + c.ph) * 2;
  g.save(); g.translate(c.x, c.y + bob);
  g.fillStyle = 'rgba(60,80,100,.08)'; g.beginPath(); g.ellipse(0, c.r * 0.78, c.r * 1.2, c.r * 0.2, 0, 0, 6.283); g.fill();
  for (const p of c.p) {
    const px = p[0] * c.r, py = p[1] * c.r, rr = p[2] * c.r;
    const gr = g.createRadialGradient(px - rr * 0.25, py - rr * 0.3, rr * 0.1, px, py, rr);
    gr.addColorStop(0, k.l); gr.addColorStop(0.72, k.c + 'ee'); gr.addColorStop(0.94, k.c + '99'); gr.addColorStop(1, k.c + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, rr, 0, 6.283); g.fill();
  }
  g.globalAlpha = 0.32; g.strokeStyle = k.d; g.lineWidth = 1.6;
  for (const p of c.p) { g.beginPath(); g.arc(p[0] * c.r, p[1] * c.r, p[2] * c.r * 0.93, 3.4, 6.0); g.stroke(); }
  g.globalAlpha = 1;
  if (c.type === 'rainbow') {
    ['#e8584a', '#f2b64a', '#7cc06a', '#5a9ad6'].forEach((col, j) => { g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.arc(0, c.r * 0.55, c.r * 0.9 - j * 3, 3.6, 5.8); g.stroke(); });
  }
  if (c.w) {
    g.strokeStyle = k.d; g.globalAlpha = 0.45; g.lineWidth = 1.5;
    for (let j = -1; j <= 1; j++) { const o = (clock * 30 + j * 13) % 14; g.beginPath(); g.moveTo(j * c.r * 0.4, c.r * 0.5 + o); g.lineTo(j * c.r * 0.4 - 1, c.r * 0.5 + o + 5); g.stroke(); }
    g.globalAlpha = 1;
  }
  glyph(c.type, 0, c.r * 0.06, c.r * 0.72, k.tc);
  g.restore();
}

function drawBalloon(b) {
  const y = b.y + Math.sin(clock * 1.6) * 6;
  g.save(); g.translate(b.x, y);
  g.strokeStyle = 'rgba(70,55,40,.55)'; g.lineWidth = 1.2;
  g.beginPath(); g.ellipse(0, 0, 20, 24, 0, 0, 6.283); g.fillStyle = '#d9694f'; g.fill();
  g.save(); g.clip(); g.fillStyle = '#f6efe2'; for (const x of [-12, 4]) g.fillRect(x, -26, 7, 52); g.restore();
  g.beginPath(); g.ellipse(0, 0, 20, 24, 0, 0, 6.283); g.stroke();
  g.beginPath(); g.moveTo(-9, 20); g.lineTo(-6, 32); g.moveTo(9, 20); g.lineTo(6, 32); g.stroke();
  g.fillStyle = '#a07048'; g.fillRect(-7, 32, 14, 9); g.strokeRect(-7, 32, 14, 9);
  g.restore();
}

function draw() {
  g.drawImage(bg, 0, 0, W, H);
  for (const c of clouds) if (c.w) { // aim guide
    const i = clamp(Math.floor(c.x / lw), 0, N - 1), ok = L[i].req && L[i].req.type === c.type;
    g.save(); g.setLineDash([4, 6]); g.strokeStyle = ok ? 'rgba(80,150,70,.6)' : 'rgba(70,55,40,.22)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(c.x, c.y + c.r * 0.8); g.lineTo(lotX(i), reqY(i) - 26 * sc); g.stroke(); g.restore();
    if (ok) { g.fillStyle = 'rgba(140,200,110,.22)'; g.beginPath(); g.ellipse(lotX(i), baseY, 60 * sc, 12 * sc, 0, 0, 6.283); g.fill(); }
  }
  for (let i = 0; i < N; i++) drawLot(i);
  for (const f of fx) if (f.k === 'bow') {
    const a = Math.min(1, (f.max - f.t) * 1.5) * Math.min(1, f.t * 3);
    ['#e8584a', '#f29a4a', '#f2d24a', '#7cc06a', '#5a9ad6', '#8a6ac8'].forEach((col, j) => {
      g.strokeStyle = col; g.globalAlpha = a * 0.55; g.lineWidth = 5 * sc; g.beginPath(); g.arc(f.x, f.y, (70 - j * 5) * sc, 3.3, 6.12); g.stroke(); });
    g.globalAlpha = 1;
  }
  for (let i = 0; i < N; i++) drawBubble(i);
  for (const c of clouds) if (!c.w) drawCloud(c);
  for (const c of clouds) if (c.w) drawCloud(c);
  if (balloon) drawBalloon(balloon);
  for (const f of fx) if (f.k === 'bolt') {
    g.strokeStyle = 'rgba(255,230,120,' + (1 - f.t / f.max) + ')'; g.lineWidth = 3; g.beginPath();
    let x = f.x, y = f.y; g.moveTo(x, y);
    while (y < baseY - 30 * sc) { y += 22; x += (Math.sin(y * 7.3) * 14); g.lineTo(x, y); }
    g.stroke();
  }
  if (trail.length > 1) {
    const now = performance.now();
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let j = 1; j < trail.length; j++) {
      const a = trail[j - 1], b = trail[j], al = Math.max(0, 1 - (now - b.t) / 450);
      g.strokeStyle = 'rgba(255,255,255,' + 0.55 * al + ')'; g.lineWidth = 10 * al + 2;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
  }
  for (const p of parts) {
    const a = 1 - p.t / p.max; g.globalAlpha = a;
    if (p.k === 'line') { g.strokeStyle = p.c; g.lineWidth = 1.6; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.y + 8); g.stroke(); }
    else { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.sz, 0, 6.283); g.fill(); }
  }
  g.globalAlpha = 1;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const f of floats) {
    const a = Math.min(1, (1.8 - f.t) * 2);
    g.font = '700 ' + f.size + 'px "Noto Sans SC","Noto Sans KR",sans-serif'; g.globalAlpha = a;
    g.strokeStyle = 'rgba(255,250,240,.9)'; g.lineWidth = 4; g.strokeText(f.txt, f.x, f.y - f.t * 22);
    g.fillStyle = f.c; g.fillText(f.txt, f.x, f.y - f.t * 22);
  }
  g.globalAlpha = 1;
  if (combo >= 2) {
    g.font = (28 * sc + 6) + 'px ' + glyphFont(); g.textAlign = 'right'; g.textBaseline = 'top';
    g.strokeStyle = 'rgba(255,250,240,.9)'; g.lineWidth = 5; g.strokeText(t('combo', { n: combo }), W - 14, 12);
    g.fillStyle = '#b0760c'; g.fillText(t('combo', { n: combo }), W - 14, 12);
  }
}

/* ---------- input ---------- */
function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function wind(x1, y1, x2, y2, hit) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
  if (L2 < 1) return;
  const R = 70 + S.up.wind * 12, k = (5.5 + S.up.wind * 0.8) * (mod() === 'monsoon' ? 1.4 : 1);
  for (const c of clouds) {
    const u = clamp(((c.x - x1) * dx + (c.y - y1) * dy) / L2, 0, 1);
    const d = Math.hypot(c.x - (x1 + dx * u), c.y - (y1 + dy * u)), reach = R + c.r * 0.5;
    if (d > reach) continue;
    const w = 1 - d / reach;
    c.vx += dx * k * w; c.vy += dy * k * w;
    const sp = Math.hypot(c.vx, c.vy); if (sp > 320) { c.vx *= 320 / sp; c.vy *= 320 / sp; }
    hit.add(c);
  }
}
function tap(p) {
  if (balloon && Math.hypot(p.x - balloon.x, p.y - balloon.y) < 36) {
    const gift = rand() < 0.75 ? { c: 20 + Math.floor(rand() * 40) } : { b: 1 };
    if (gift.c) S.coins += gift.c; if (gift.b) S.bottle += gift.b;
    burst(balloon.x, balloon.y, '#d9694f', 18); floatT(balloon.x, balloon.y - 30, rtxt(gift), '#b0760c', 16);
    toast(t('balloon'), rtxt(gift)); bump('balloon'); balloon = null; mark(); return;
  }
  let best = null, bd = 1e9;
  for (const c of clouds) if (c.w) { const d = Math.hypot(p.x - c.x, p.y - c.y); if (d < c.r * 1.1 && d < bd) { best = c; bd = d; } }
  if (best) release(best);
}
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const p = pos(e); ptr = { ...p, t0: performance.now(), moved: 0, hit: new Set() };
  trail.push({ ...p, t: performance.now() });
});
cv.addEventListener('pointermove', e => {
  if (!ptr) return;
  const p = pos(e);
  ptr.moved += Math.hypot(p.x - ptr.x, p.y - ptr.y);
  wind(ptr.x, ptr.y, p.x, p.y, ptr.hit);
  ptr.x = p.x; ptr.y = p.y; trail.push({ ...p, t: performance.now() });
});
const endPtr = e => {
  if (!ptr) return;
  if (ptr.moved < 10 && performance.now() - ptr.t0 < 450) tap(pos(e));
  if (ptr.hit.size >= 3) bump('multi');
  ptr = null;
};
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', () => { ptr = null; });

$('#bottle').addEventListener('click', () => {
  if (S.bottle <= 0) { toast(t('noBottle')); return; }
  S.bottle--; spawnWeather('rainbow', W / 2, H * 0.12); burst(W / 2, H * 0.12, '#d68fb0', 20); mark();
});

/* ---------- panel ---------- */
const pane = $('#pane');
for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => {
  tab = b.dataset.t; for (const x of document.querySelectorAll('.tabs button')) x.classList.toggle('on', x === b); renderPanel();
});

function cloudSVG(type, known) {
  const k = T[type], fill = known ? k.c : '#ddd5c6', ink = known ? k.tc : '#8a7f70';
  const s = known ? t('g.' + type) : '?';
  const fs = s.length > 3 ? 13 : s.length > 1 ? 16 : 22;
  return `<svg viewBox="0 0 84 54" aria-hidden="true"><g fill="${fill}" opacity=".92"><circle cx="24" cy="31" r="16"/><circle cx="42" cy="22" r="19"/><circle cx="60" cy="31" r="15"/><rect x="20" y="29" width="44" height="18" rx="9"/></g><text x="42" y="36" text-anchor="middle" font-family='${glyphFont()}' font-size="${fs}" fill="${ink}">${s}</text></svg>`;
}

function todayHTML() {
  const d = S.daily, idx = (S.login.streak - 1) % 7, claimed = S.login.claimed === d.date, m = MODS[d.mod];
  const got = d.q.filter(q => q.got).length;
  const chest = d.chest ? `<div class="chest">${t('chestDone', { r: chestTxt(d.chest) })}</div>`
    : got === 3 ? `<div class="chest ready"><button class="pri" data-a="chest">${t('chestOpen')}</button></div>`
    : `<div class="chest">${t('chestWait', { n: got })}</div>`;
  return `<div class="mod"><span>${t('modLabel')}</span><b>${t('mod.' + m)}</b><p>${t('modd.' + m)}</p></div>
  <h3>${t('streak')} <small>${t('streakN', { n: S.login.streak })}</small></h3>
  <div class="week">${LOGIN.map((r, i) => `<div class="day${i < idx || (i === idx && claimed) ? ' got' : ''}${i === idx ? ' now' : ''}"><small>${t('day', { n: i + 1 })}</small><span>${rtxt(r)}</span></div>`).join('')}</div>
  <button class="${claimed ? '' : 'pri '}wide" data-a="login" ${claimed ? 'disabled' : ''}>${claimed ? t('claimedLogin') : t('claimLogin')}</button>
  <h3>${t('quests')} <small>${t('rerollLeft', { n: d.rr })}</small></h3>
  ${d.q.map((q, i) => `<div class="q${q.got ? ' got' : ''}"><p>${qText(q)}</p><div class="pb"><i style="width:${q.p / q.n * 100}%"></i></div>
    <div class="qr"><span>${q.p}/${q.n} · ${t('coinsN', { n: QR[q.tier] })}${q.tier === 2 ? t('plusBottle') : ''}</span>
    ${q.got ? `<em>${t('claimed')}</em>` : q.done ? `<button class="pri" data-a="claim" data-i="${i}">${t('claim')}</button>` : d.rr > 0 ? `<button data-a="reroll" data-i="${i}">${t('reroll')}</button>` : ''}</div></div>`).join('')}
  ${chest}
  <p class="cd" id="cd"></p>`;
}

function dexHTML() {
  const n = WEA.filter(w => S.found[w]).length;
  const base = BASES.map(b => { const on = T[b].lv <= S.lv;
    return `<div class="dc${on ? '' : ' unk'}">${cloudSVG(b, on)}<b>${on ? wn(b) : t('unknown')}</b><small>${on ? '' : t('lockLv', { n: T[b].lv })}</small></div>`; }).join('');
  const wea = WEA.map(w => { const k = !!S.found[w];
    const hint = k ? recipe(w) + '<br>' + t('made', { n: S.made[w] || 0 }) : T[w].lv > S.lv ? t('lockLv', { n: T[w].lv }) : w === 'rainbow' ? t('tryWeather') : t('tryMix');
    return `<div class="dc${k ? '' : ' unk'}">${cloudSVG(w, k)}<b>${k ? wn(w) : t('unknown')}</b><small>${hint}</small></div>`; }).join('');
  return `<h3>${t('weathers')} <small>${t('found', { n, m: WEA.length })}</small></h3><div class="dex">${wea}</div>
  <h3>${t('baseClouds')}</h3><div class="dex">${base}</div>`;
}

function shopHTML() {
  const rows = UPG.map(u => { const lv = S.up[u.id], cost = Math.round(u.b * 2.1 ** lv), max = lv >= u.max;
    return `<div class="up"><div><b>${t('up.' + u.id)}</b> <small>${t('lvOf', { a: lv, b: u.max })}</small><p>${t('upd.' + u.id)}</p>
      <div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div>
      <button data-a="buy" data-id="${u.id}" ${max || S.coins < cost ? 'disabled' : ''}>${max ? t('maxed') : t('coinsN', { n: cost })}</button></div>`; }).join('');
  return `<h3>${t('tab.shop')} <small>${t('youHave', { n: S.coins })}</small></h3>${rows}
  <div class="up"><div><b>${t('bottleItem')}</b> <small>×${S.bottle}</small><p>${t('bottleD')}</p></div>
    <button data-a="bottle" ${S.coins < BOTTLE_PRICE ? 'disabled' : ''}>${t('coinsN', { n: BOTTLE_PRICE })}</button></div>
  <p class="info">${t('income', { n: income().toFixed(1) })}</p>
  <p class="info">${t('stats', { a: S.total, b: S.bestCombo })}</p>`;
}

function renderPanel() {
  const st = pane.scrollTop;
  pane.innerHTML = tab === 'today' ? todayHTML() : tab === 'dex' ? dexHTML() : shopHTML();
  pane.scrollTop = st; updCD(); panelDirty = false;
}

pane.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
  const a = b.dataset.a, d = S.daily, i = +b.dataset.i;
  if (a === 'login' && S.login.claimed !== d.date) {
    const r = LOGIN[(S.login.streak - 1) % 7]; S.coins += r.c || 0; S.bottle += r.b || 0; S.login.claimed = d.date; toast(t('claimLogin'), rtxt(r));
  } else if (a === 'claim' && d.q[i].done && !d.q[i].got) {
    const q = d.q[i]; q.got = true; S.coins += QR[q.tier]; if (q.tier === 2) S.bottle++;
  } else if (a === 'reroll' && d.rr > 0) {
    const used = d.q.map(q => q.k), keys = Object.keys(QN).filter(k => !used.includes(k));
    d.q[i] = mkQuest(keys[Math.floor(rand() * keys.length)], Math.floor(rand() * 3), rand); d.rr--;
  } else if (a === 'chest' && !d.chest) {
    const r = rand();
    if (r < 0.5) { const c = 80 + Math.floor(rand() * 100); S.coins += c; d.chest = { c }; }
    else if (r < 0.8) { S.bottle += 2; d.chest = { b: 2 }; }
    else { S.gold = Date.now() + 90000; d.chest = { g: 1 }; }
    toast(t('chestOpen'), chestTxt(d.chest));
  } else if (a === 'buy') {
    const u = UPG.find(x => x.id === b.dataset.id), lv = S.up[u.id], cost = Math.round(u.b * 2.1 ** lv);
    if (lv < u.max && S.coins >= cost) { S.coins -= cost; S.up[u.id]++; }
  } else if (a === 'bottle' && S.coins >= BOTTLE_PRICE) { S.coins -= BOTTLE_PRICE; S.bottle++; }
  mark(); renderPanel();
});

function updCD() {
  const el = $('#cd'); if (!el) return;
  const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n, s = Math.floor(m / 1000);
  el.textContent = t('reset', { t: pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) });
}

let lastTop = '';
function renderTop() {
  const m = mod(), key = [S.lv, S.xp, S.coins, S.bottle, m, goldOn(), lang()].join('|');
  if (key === lastTop) return; lastTop = key;
  $('#lvTxt').textContent = t('lvl', { n: S.lv });
  $('#xpb').style.width = Math.min(100, S.xp / need(S.lv) * 100) + '%';
  $('#coins').textContent = S.coins;
  const mc = $('#modc'); mc.textContent = '';
  if (m) { const b = document.createElement('b'); b.textContent = t('mod.' + m); mc.append(t('modLabel') + ' · ', b); }
  if (goldOn()) mc.append(' · ' + t('chestGold'));
  $('#bottle').textContent = t('bottle', { n: S.bottle });
}
function renderTip() {
  const el = $('#tip'), k = S.tut < 3 ? 'tip' + S.tut : '';
  el.hidden = !k; if (k && el.textContent !== t(k)) el.textContent = t(k);
}

/* ---------- loop ---------- */
let last = performance.now(), lastPanel = 0, paneDown = false;
pane.addEventListener('pointerdown', () => { paneDown = true; });
window.addEventListener('pointerup', () => { paneDown = false; });
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw();
  if (panelDirty && !paneDown && now - lastPanel > 400) { lastPanel = now; renderPanel(); }
  renderTop(); renderTip();
  requestAnimationFrame(frame);
}

function showModal(html, onClose) {
  const m = $('#modal'); m.innerHTML = html; m.hidden = false;
  const b = m.querySelector('button'); b.focus({ preventScroll: true });
  b.addEventListener('click', () => { m.hidden = true; onClose && onClose(); });
}

/* ---------- public API ---------- */
function normalise(d) {
  const s = Object.assign(fresh(), d || {});
  s.up = Object.assign(fresh().up, (d && d.up) || {});
  s.login = Object.assign(fresh().login, (d && d.login) || {});
  if (!Array.isArray(s.lots) || s.lots.length < 5) s.lots = [0, 0, 0, 0, 0];
  return s;
}

export const Game = {
  start(saved) {
    S = normalise(saved);
    const ro = new ResizeObserver(resize); ro.observe(box); resize();
    rollDay();
    spawnBase('water', W * 0.22, H * 0.22); spawnBase('warm', W * 0.62, H * 0.3); spawnBase('water', W * 0.85, H * 0.16);
    for (const c of clouds) { c.vx *= 0.2; c.age = 5; }
    setInterval(() => { if (rollDay()) renderPanel(); updCD(); }, 1000);
    onLang(() => { paintBG(); lastTop = ''; renderPanel(); });
    window.claude?.hot?.snapshot?.(() => S);
    requestAnimationFrame(frame);
  },
  state: () => S,
  adopt(d) { S = normalise(d); rollDay(); lastTop = ''; renderPanel(); },
  onChange(f) { changed = f; },
  offlineIncome(sinceMs) {
    const min = (Date.now() - sinceMs) / 60000;
    if (!(min > 2)) return;
    const amt = Math.floor(Math.min(min, 480) * income()); if (amt < 1) return;
    const h = Math.floor(Math.min(min, 480) / 60), m = Math.floor(Math.min(min, 480) % 60);
    showModal(`<div class="card"><h2>${t('back')}</h2><p>${t('away', { t: t('dur', { h, m }) })}</p><span class="big">+${amt}</span><button class="pri wide" type="button">${t('collect')}</button></div>`,
      () => { S.coins += amt; S.total += amt; mark(); });
  },
  toast,
};
