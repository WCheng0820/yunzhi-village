// Cloudweave Village: game state, simulation, canvas painting and side panel.
import { t, lang, onLang } from './i18n.js';
import { sfx, sound } from './audio.js';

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
  dust:    { c: '#d9b77e', l: '#f1dfbd', d: '#b08a4e', tc: '#6b4a1c', lv: 6 },
  glow:    { c: '#f7a8a0', l: '#ffd9cf', d: '#d9736a', tc: '#8a2f3a', v: 30, lv: 6 },
  heat:    { c: '#f08a4b', l: '#fbc49a', d: '#c85d22', tc: '#5c2406', v: 18, lv: 6 },
  star:    { c: '#7d7fc4', l: '#c3c4ee', d: '#4f519a', tc: '#fff4c2', lv: 8 },
  meteor:  { c: '#5f6ab0', l: '#a7aee0', d: '#3b4486', tc: '#ffe58a', v: 45, lv: 8 },
  moonbow: { c: '#cfd6f5', l: '#f4f6ff', d: '#8f9ad6', tc: '#4b3f9a', v: 90, lv: 8 },
  // legendary weathers (leg): a third layer of recipes, two hard weathers bumped together
  mirage:  { c: '#f3c79c', l: '#fff1de', d: '#cf8550', tc: '#7a3a10', v: 120, lv: 15, leg: 1 },
  galaxy:  { c: '#5c51aa', l: '#a99de8', d: '#372c7c', tc: '#fff2b8', v: 140, lv: 16, leg: 1 },
  diamond: { c: '#cfe8f6', l: '#ffffff', d: '#7fb3d4', tc: '#24577c', v: 160, lv: 17, leg: 1 },
  neon:    { c: '#e8a4d4', l: '#ffe2f3', d: '#b0569a', tc: '#561650', v: 180, lv: 18, leg: 1 },
  brocade: { c: '#f0d48a', l: '#fff6d8', d: '#c08e26', tc: '#7c1f30', v: 400, lv: 20, leg: 1 },
};
const BASES = ['water', 'warm', 'cold', 'spark', 'dust', 'star'];
const WEA = ['rain', 'sun', 'rainbow', 'snow', 'fog', 'storm', 'hail', 'aurora', 'glow', 'heat', 'meteor', 'moonbow'];
const RCP = { 'warm+water': 'rain', 'cold+water': 'snow', 'warm+warm': 'sun', 'cold+warm': 'fog',
  'spark+water': 'storm', 'rain+sun': 'rainbow', 'snow+spark': 'hail', 'cold+spark': 'aurora',
  'dust+sun': 'glow', 'dust+warm': 'heat', 'star+water': 'meteor', 'rainbow+star': 'moonbow',
  'heat+rainbow': 'mirage', 'aurora+meteor': 'galaxy', 'aurora+hail': 'diamond', 'glow+moonbow': 'neon', 'galaxy+neon': 'brocade' };
const LEG = ['mirage', 'galaxy', 'diamond', 'neon', 'brocade'];
const ALLW = [...WEA, ...LEG]; // WEA stays the twelve everyday weathers (the dex count and achievements go by it)
const isLeg = w => !!(T[w] && T[w].leg);
const SLOW_W = ['rainbow', 'aurora', 'hail', 'meteor', 'moonbow']; // multi-step weathers get extra time
const STARRY = ['star', 'meteor', 'moonbow', 'galaxy', 'brocade'];
const pair = (a, b) => [a, b].sort().join('+');
const wn = k => t('w.' + k);
const ingr = w => Object.keys(RCP).find(k => RCP[k] === w).split('+');
const recipe = w => ingr(w).map(wn).join(' + ');
const MODS = ['monsoon', 'warm', 'cold', 'rainbow', 'harvest', 'storm', 'calm'];
const UPG = [
  { id: 'wind', b: 50, max: 6 }, { id: 'spring', b: 60, max: 6 },
  { id: 'build', b: 80, max: 6 }, { id: 'slow', b: 70, max: 4 }];
const LOGIN = [{ c: 30 }, { c: 50 }, { b: 1 }, { c: 80 }, { c: 120 }, { b: 2 }, { c: 200, b: 1 }];
const QN = { fulfill: [6, 12, 20], make: [2, 3, 5], combo: [3, 5, 8], coins: [80, 160, 300], merge: [8, 15, 25], multi: [1, 3, 5], balloon: [1, 1, 2] };
const QR = [30, 55, 90];
const BOTTLE_PRICE = 200;
// the hard weathers (multi-step or rare: rainbow, aurora, hail, meteor shower, moonbow) take two weather jars
const jarCost = w => (isLeg(w) ? 3 : SLOW_W.includes(w) ? 2 : 1); // a legendary weather takes three

const pad = n => String(n).padStart(2, '0');
const dk = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function rng(seed) { let s = 7; for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) % 2147483647; s = s || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }
function wpick(o) { let s = 0; for (const k in o) s += o[k]; let r = rand() * s, last; for (const k in o) { last = k; r -= o[k]; if (r <= 0) return k; } return last; }

const fresh = () => ({ coins: 40, xp: 0, lv: 1, up: { wind: 0, spring: 0, build: 0, slow: 0 }, bottle: 1, found: {}, made: {},
  lots: [0, 0, 0, 0, 0], guided: 0, daily: null, login: { last: '', streak: 0, claimed: '' }, seen: Date.now(), tut: 0, hint: {}, gold: 0, bestCombo: 0, total: 0, dexSeen: {},
  stat: {}, ach: {}, title: '', deco: {}, boss: {} });
let S = fresh();

/* ---------- canvas & runtime ---------- */
const cv = $('#cv'), mainG = cv.getContext('2d'), box = $('#stage');
let g = mainG; // painting target: the screen, or the world layer that gets tinted at dusk and night
const wl = document.createElement('canvas'), wg = wl.getContext('2d');
const bg = document.createElement('canvas'), bx = bg.getContext('2d');
const DPR = Math.min(2, window.devicePixelRatio || 1);
let mirC = null; // the mirage town, painted on first use
let W = 600, H = 420, gT = 300, N = 5, lw = 120, sc = 1, cs = 1, relY = 200, baseY = 380, skyTop = 100, comboY = 170;
// keep clouds out from under the status pills, and the combo label under the right-hand buttons
function measureHud() {
  const c = cv.getBoundingClientRect(), p = $('.tl').getBoundingClientRect(), j = $('.bl').getBoundingClientRect();
  skyTop = Math.min(Math.max(p.bottom - c.top + 34, H * 0.1), relY - 60);
  comboY = j.bottom - c.top + 10;
}
let clouds = [], parts = [], floats = [], fx = [], pend = [], trail = [];
let L = [0, 1, 2, 3, 4].map(i => ({ req: null, cool: i === 1 || i === 3 ? 0.3 : 3 + i * 1.5 }));
let combo = 0, spawnT = 0.4, evT = 40, balloon = null, clock = 0, tipT = 0, panelDirty = true, tab = 'today';
let birds = [], birdT = 8, coinsFly = [], flyingAmt = 0, shownCoins = null, banner = null;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  bg.width = wl.width = cv.width; bg.height = wl.height = cv.height;
  mainG.setTransform(DPR, 0, 0, DPR, 0, 0); bx.setTransform(DPR, 0, 0, DPR, 0, 0); wg.setTransform(DPR, 0, 0, DPR, 0, 0);
  N = W < 560 ? 4 : 5; lw = W / N;
  const short = H < 520;
  sc = clamp(Math.min(lw / 115, H / (short ? 470 : 540)), 0.6, 1.6);
  cs = clamp(Math.min(W, H) / 520, 0.9, 1.35);
  gT = H * (short ? 0.76 : 0.72); baseY = H * (short ? 0.95 : 0.92); relY = gT - 92 * sc;
  measureHud(); mirC = null;
  for (const c of clouds) { c.x = clamp(c.x, -80, W + 80); c.y = Math.min(c.y, relY); }
  const r = rng('stars');
  stars = Array.from({ length: Math.round(W * H / 9000) }, () => ({ x: r() * W, y: r() * gT * 0.62, s: 0.6 + r() * 1.4, ph: r() * 6 }));
  wisps = Array.from({ length: 7 }, (_, i) => ({ x: r() * W, y: H * 0.08 + r() * gT * 0.45, rx: (110 + r() * 150) * cs, ry: (26 + r() * 26) * cs, v: (5 + r() * 9) * (i % 2 ? 1 : -1) }));
  paintBG();
}

function ridge(c, base, amp, ph, col) {
  c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, base - amp * (0.55 + 0.45 * Math.sin(x * 0.006 + ph)) * (0.75 + 0.25 * Math.sin(x * 0.021 + ph * 2)));
  c.lineTo(W, H); c.closePath(); c.fillStyle = col; c.fill();
}

const PAL = {
  spring: { sky: ['#8fc2e3', '#c7e2ef', '#f3ead8'], hills: ['rgba(146,176,170,.45)', 'rgba(146,176,170,.35)', 'rgba(132,180,104,.6)'],
    g0: 'rgba(160,201,122,.9)', g1: 'rgba(126,176,96,.95)', top: 'rgba(150,196,112,.9)', grass: 'rgba(80,120,64,.22)', dots: ['#f4b6c8', '#fff4f6', '#f7d06a'] },
  summer: { sky: ['#6fb3e6', '#b8e0f2', '#f6ecd2'], hills: ['rgba(120,170,150,.5)', 'rgba(110,165,140,.4)', 'rgba(104,170,84,.7)'],
    g0: 'rgba(130,190,96,.95)', g1: 'rgba(92,156,72,.95)', top: 'rgba(120,184,90,.95)', grass: 'rgba(60,110,50,.28)', dots: ['#f2d24a', '#e8584a', '#fff6d0'] },
  autumn: { sky: ['#9cc0d8', '#d6e2e6', '#f4e2c4'], hills: ['rgba(176,160,130,.45)', 'rgba(190,150,110,.4)', 'rgba(200,150,80,.6)'],
    g0: 'rgba(214,180,104,.92)', g1: 'rgba(184,140,74,.95)', top: 'rgba(206,166,88,.92)', grass: 'rgba(120,80,40,.25)', dots: ['#d9694f', '#e89a3c', '#b5562f'] },
  winter: { sky: ['#a9c6dc', '#d9e6ee', '#f2f2ee'], hills: ['rgba(170,190,205,.5)', 'rgba(190,205,218,.5)', 'rgba(225,233,240,.85)'],
    g0: 'rgba(236,242,246,.97)', g1: 'rgba(214,224,232,.98)', top: 'rgba(244,248,250,.98)', grass: 'rgba(130,150,170,.18)', dots: ['#ffffff', '#e6eef5', '#c9d8e4'] },
};
function paintBG() {
  const c = bx, r = rng('wash'), P = PAL[season()];
  let gr = c.createLinearGradient(0, 0, 0, gT);
  gr.addColorStop(0, P.sky[0]); gr.addColorStop(0.6, P.sky[1]); gr.addColorStop(1, P.sky[2]);
  c.fillStyle = gr; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { // watercolour blooms
    const x = r() * W, y = r() * gT * 0.9, rr = 40 + r() * 120;
    const b = c.createRadialGradient(x, y, 0, x, y, rr);
    b.addColorStop(0, r() < 0.7 ? 'rgba(120,175,215,.16)' : 'rgba(255,220,190,.18)'); b.addColorStop(1, 'rgba(120,175,215,0)');
    c.fillStyle = b; c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  ridge(c, gT - 10, 70 * sc, 1.3, P.hills[0]);
  if (season() === 'winter') ridge(c, gT - 8, 70 * sc * 0.92, 1.3, 'rgba(250,252,255,.55)'); // snowy caps
  ridge(c, gT - 4, 60 * sc, 2.9, P.hills[1]);
  ridge(c, gT + 10, 38 * sc, 4.2, P.hills[2]);
  gr = c.createLinearGradient(0, gT, 0, H);
  gr.addColorStop(0, P.g0); gr.addColorStop(1, P.g1);
  c.fillStyle = gr; c.fillRect(0, gT + 22 * sc, W, H);
  ridge(c, gT + 26 * sc, 10 * sc, 0.7, P.top);
  c.strokeStyle = P.grass; c.lineWidth = 1.2;
  for (let i = 0; i < 60; i++) { const x = r() * W, y = gT + 30 * sc + r() * (H - gT); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 2, y - 5, x + 1, y - 9); c.stroke(); }
  for (let i = 0; i < 70; i++) { // blossoms, summer flowers, fallen leaves or snow drifts
    const x = r() * W, y = gT + 34 * sc + r() * (H - gT - 40 * sc), s = (1.6 + r() * 2.4) * sc;
    c.fillStyle = P.dots[i % 3]; c.globalAlpha = 0.75;
    c.beginPath(); c.ellipse(x, y, s * (season() === 'winter' ? 3 : 1.3), s, r() * 3, 0, 6.283); c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = 'rgba(90,70,50,.035)';
  for (let i = 0; i < 1800; i++) c.fillRect(r() * W, r() * H, 1, 1);
}

/* ---------- daily ---------- */
function mkQuest(k, tier, r) {
  const q = { k, tier, n: QN[k][tier], p: 0, done: false, got: false };
  if (k === 'make') {
    const av = unlockedW(); q.w = av[Math.floor(r() * av.length)];
    if (SLOW_W.includes(q.w)) q.n = Math.max(1, q.n - 1);
    if (q.w === 'moonbow') q.n = Math.min(q.n, 2);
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
  const w = { water: 1.2, warm: 1, cold: 0.8, spark: 0.6, dust: 0.7, star: 0.5 }, m = mod();
  if (m === 'warm') w.warm = 2; if (m === 'cold') w.cold = 2; if (m === 'storm') w.spark = 1.8;
  const want = new Set(); // lean hard towards what villagers want
  for (const l of L.slice(0, N)) if (l.req) for (const b of basesOf(l.req.type)) want.add(b);
  for (const b in w) w[b] = want.has(b) ? w[b] + 1.6 : want.size ? w[b] * 0.3 : w[b];
  for (const b of BASES) if (T[b].lv > S.lv) delete w[b];
  envBase(w);
  return w;
}
// every cloud type the current wishes can use: each wished weather and everything it is made from, all the way down
let useful = new Set();
function usefulTypes() {
  const s = new Set(), add = w => { if (s.has(w)) return; s.add(w); const k = Object.keys(RCP).find(k => RCP[k] === w); if (k) k.split('+').forEach(add); };
  for (const l of L.slice(0, N)) if (l.req) add(l.req.type);
  return s;
}
// a cloud nobody can use right now (only once some house is wishing)
const idle = c => useful.size > 0 && !useful.has(c.type);
// the base clouds a weather is made from, all the way down (rainbow → rain + sun → water, warm, warm, warm)
function basesOf(w) { const k = Object.keys(RCP).find(k => RCP[k] === w); return k ? k.split('+').flatMap(basesOf) : [w]; }
// base clouds still missing from the sky before this weather can be made (weather already made counts as done)
function missingFor(w) {
  const made = new Set(clouds.filter(c => c.w && !c.dead).map(c => c.type));
  if (made.has(w)) return [];
  const k = Object.keys(RCP).find(k => RCP[k] === w);
  const need = k.split('+').flatMap(p => made.has(p) ? [] : basesOf(p));
  const have = {};
  for (const c of clouds) if (!c.w && !c.dead && c.x > -30 && c.x < W + 30) have[c.type] = (have[c.type] || 0) + 1;
  return need.filter(b => !(have[b]-- > 0));
}
// helper clouds fade in near the edge of the sky and drift inwards, instead of a long trip from off-screen
let helpT = 2;
function spawnHelp(type, k = 0) {
  const left = rand() < 0.5, y = skyTop + 10 + rand() * Math.max(20, relY - 80 - skyTop);
  spawnBase(type, left ? W * (0.08 + k * 0.05) : W * (0.92 - k * 0.05), y);
}
function helpTick(dt) {
  if ((helpT -= dt) > 0) return;
  helpT = 2.2;
  // the most urgent wish that cannot be made from what is in the sky gets one missing cloud
  const wishes = L.slice(0, N).filter(l => l.req).sort((a, b) => a.req.t - b.req.t);
  for (const l of wishes) { const miss = missingFor(l.req.type); if (miss.length) { if (clouds.length < 14) spawnHelp(miss[0]); return; } }
}
// a weather was wasted on the wrong house: if someone still wants it, send everything needed to make it again
function refill(type) {
  if (!L.slice(0, N).some(l => l.req && l.req.type === type)) return;
  missingFor(type).slice(0, 4).forEach((b, k) => { if (clouds.length < 15) spawnHelp(b, k); });
  helpT = 2.2;
}
function spawnBase(type, x, y) {
  const left = x == null ? rand() < 0.5 : x < W / 2, dir = left ? 1 : -1;
  clouds.push({ x: x ?? (left ? -40 : W + 40), y, vx: dir * (16 + rand() * 12), vy: 0, dr: dir * (7 + rand() * 9),
    r: (28 + rand() * 6) * cs, type, w: false, age: 0, ph: rand() * 6, p: puffs() });
}
function spawnWeather(type, x, y) {
  clouds.push({ x, y, vx: 0, vy: 0, dr: 0, r: 40 * cs, type, w: true, age: 0, ph: rand() * 6, p: puffs() });
}
function merge(a, b, res) {
  a.dead = b.dead = true;
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const leg = isLeg(res);
  clouds.push({ x: mx, y: my, vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2, dr: 0, born: true,
    r: leg ? Math.min(58 * cs, Math.max(a.r, b.r) * 1.25) : Math.min(50 * cs, Math.max(a.r, b.r) * 1.15), type: res, w: true, age: 0, ph: rand() * 6, p: puffs() });
  burst(mx, my, T[res].d, 16); sfx('merge', { tier: Math.round(T[res].v / 10) });
  fx.push({ k: 'ring', x: mx, y: my, t: 0, max: 0.6, c: T[res].d, r: 60 * sc });
  if (leg) { // a legendary weather: gold sparks, a second wide ring and its own chime
    burst(mx, my, '#f2c94c', 30); burst(mx, my, '#fff4c2', 14);
    fx.push({ k: 'ring', x: mx, y: my, t: 0, max: 1, c: '#e0a52a', r: 110 * sc });
    if (S.found[res]) sfx('legend', { short: true, w: res });
  }
  S.made[res] = (S.made[res] || 0) + 1;
  bump('merge'); bump('make', 1, res);
  if (!S.found[res]) { S.found[res] = 1; discover(res, false); }
  if (S.tut === 0) S.tut = 1;
  if (!bossFight() && !L.slice(0, N).some(l => l.req && l.req.type === res)) {
    const act = L.slice(0, N).filter(l => l.req).length, free = L.slice(0, N).filter(l => !l.req && !l.shield);
    if (act < maxActive() && free.length) { const l = free[Math.floor(rand() * free.length)]; l.cool = Math.min(l.cool, 0.5); }
  }
  mark();
}
function release(c) {
  c.dead = true;
  const i = clamp(Math.floor(c.x / lw), 0, N - 1);
  const snow = c.type === 'snow' || c.type === 'hail' || c.type === 'fog';
  for (let k = 0; k < 28; k++) parts.push({ x: c.x + (rand() - 0.5) * c.r * 1.6, y: c.y + c.r * 0.3, vx: (rand() - 0.5) * (snow ? 30 : 10),
    vy: snow ? 90 + rand() * 50 : 230 + rand() * 90, t: 0, max: 0.7 + rand() * 0.3, c: T[c.type].d, k: snow ? 'dot' : 'line', sz: 2 + rand() * 2 });
  if (c.type === 'storm') fx.push({ k: 'bolt', x: c.x, y: c.y, i, t: 0, max: 0.35 });
  if (isLeg(c.type)) { // the whole sky shows it for a while
    for (const f of fx) if (f.k === 'leg') f.t = Math.max(f.t, f.max - 1.2); // an earlier one fades out
    fx.push({ k: 'leg', w: c.type, x: lotX(i), t: 0, max: c.type === 'brocade' ? 15 : 12 });
    for (let k = 0; k < 60; k++) { const a = rand() * 6.283, s = 60 + rand() * 260; // a gold burst where it breaks
      parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: 1 + rand() * 0.9, c: k % 3 ? '#f2c94c' : '#fff4c2', k: 'dot', sz: 1.5 + rand() * 2.5, drag: 1 }); }
    for (let k = 0; k < 30; k++) parts.push({ x: lotX(i) + (rand() - 0.5) * 90 * sc, y: baseY - rand() * 20, vx: (rand() - 0.5) * 30, vy: -40 - rand() * 120, // sparks rising from the house
      t: 0, max: 1.6 + rand(), c: k % 2 ? '#ffe08a' : '#fffaf0', k: 'dot', sz: 1.2 + rand() * 2 });
    sfx('legend', { w: c.type }); sound.legBed(c.type, c.type === 'brocade' ? 15 : 12); confettiSmall(); // its own sting, then its own bed of sound
  }
  pend.push({ i, type: c.type, t: 0.6 }); sfx('drop');
}
function resolve(p) {
  const l = L[p.i], x = lotX(p.i), y = reqY(p.i);
  if (l.req && l.req.type === p.type && l.shield) { breakShield(p.i); mark(); return; } // the boss's shield takes the first one
  if (l.req && l.req.type === p.type) {
    const m = mod();
    if (l.req.boss && bossFight()) bossStrike(p.i, p.type);
    let mul = 1;
    if (m === 'harvest') mul = 1.5;
    if (m === 'warm' && p.type === 'sun') mul = 2;
    if (m === 'cold' && (p.type === 'snow' || p.type === 'fog')) mul = 2;
    if (m === 'rainbow' && p.type === 'rainbow') mul = 3;
    if (m === 'storm' && (p.type === 'storm' || p.type === 'hail')) mul = 2;
    if (rushOn()) mul *= rushPay();
    if (wakeOn()) mul *= WAKE_MUL;
    const v = Math.round(T[p.type].v * (1 + lotLv(p.i) * 0.1) * (1 + S.up.build * 0.1) * mul * (1 + Math.min(combo, 10) * 0.1) * (goldOn() ? 2 : 1));
    combo++; S.bestCombo = Math.max(S.bestCombo, combo); sfx('deliver', { combo });
    S.coins += v; S.total += v; S.lots[p.i]++;
    wakeDeliver();
    gainXP(T[p.type].v);
    floatT(x, y - 8, '+' + v, '#b0760c', 22); floatT(x, y + 18, t('th.' + p.type), '#3b3228', 14);
    burst(x, y, '#f2cf5b', 18);
    flyCoins(x, y, v);
    l.bounce = 1;
    fx.push({ k: 'ring', x, y: baseY, t: 0, max: 0.7, c: '#f2cf5b', r: 70 * sc, flat: true });
    if (p.type === 'rainbow') fx.push({ k: 'bow', x, y: baseY, t: 0, max: 2.4 });
    if (isLeg(p.type)) { S.bottle++; floatT(x, y + 40, t('bottleN', { n: 1 }), '#3a6fa8', 14); } // a legendary wish also gives a weather jar
    bump('fulfill'); bump('coins', v); bump('combo', combo);
    l.req = null; l.cool = (2 + rand() * 4) * coolMul();
    if (S.tut === 1) { S.tut = 2; tipT = 9; }
  } else if (l.req) { floatT(x, y, t('wrong'), '#9a4a3a', 14); combo = 0; l.shake = 1; sfx('wrong'); refill(p.type); }
  else { floatT(x, y, t('notNeed'), '#6b5f52', 14); refill(p.type); }
  mark();
}
function gainXP(x) {
  S.xp += x;
  while (S.xp >= need(S.lv)) {
    S.xp -= need(S.lv); S.lv++;
    const b = S.lv * 15; S.coins += b;
    banner = { txt: t('lvUp', { n: S.lv }), t: 0, max: 2.4 }; sfx('level');
    confetti();
    toast(t('lvUp', { n: S.lv }), t('lvUpD', { n: b }));
    for (const base of BASES) if (T[base].lv === S.lv) discover(base, true);
    if (LEG.some(w => T[w].lv === S.lv)) setTimeout(() => toast(t('legOpen'), t('legOpenD')), 2600); // a new legendary recipe can be found now
  }
}
function newReq(i) {
  if (bossFight()) return bossReq(i); // a boss turns every wish into a weather it fears
  const w = { rain: 3, sun: 3, rainbow: 1, snow: 2, fog: 1.6, storm: 1.4, hail: 1, aurora: 0.6, glow: 1.2, heat: 1.4, meteor: 0.8, moonbow: 0.3 };
  if (mod() === 'rainbow') w.rainbow = 3;
  for (const k in w) if (T[k].lv > S.lv) delete w[k];
  envWish(w);
  // now and then a legendary wish: only for one already found, and one house at a time
  const legs = LEG.filter(k => S.found[k] && T[k].lv <= S.lv);
  const leg = legs.length && !L.slice(0, N).some(l => l.req && isLeg(l.req.type)) && rand() < 0.08;
  const wanted = new Set(L.slice(0, N).filter(l => l.req).map(l => l.req.type));
  const ready = clouds.filter(c => c.w && !c.dead && !wanted.has(c.type) && c.y < relY - 40
    && (w[c.type] != null || (legs.includes(c.type) && !L.slice(0, N).some(l => l.req && isLeg(l.req.type))))).sort((a, b) => b.y - a.y);
  let type;
  if (ready.length && rand() < 0.8) type = ready[0].type; // the one closest to falling
  else {
    for (const k in w) { const m = missingFor(k).length; w[k] *= m === 0 ? 4 : m === 1 ? 1.8 : 1; }
    type = leg ? legs[Math.floor(rand() * legs.length)] : wpick(w);
  }
  const isL = isLeg(type);
  // higher village level: wishes run out faster (down to 55% of the time); a legendary wish waits twice as long
  const dur = (32 + rand() * 18 + (SLOW_W.includes(type) ? 15 : 0) + (type === 'moonbow' ? 10 : 0)) * Math.max(0.55, 1 - (S.lv - 1) * 0.045) * (isL ? 2 : 1);
  L[i].req = { type, t: dur, max: dur, age: 0 };
  helpT = Math.min(helpT, 0.8); // check soon whether the sky has what this wish needs
}
// how many houses may be wishing at the same time
const maxActive = () => Math.min(N, 1 + Math.ceil(S.lv / 2) + (rushOn() || bossFight() ? 1 : 0)); // a cloud rush or a boss fight gets one more house wishing
const coolMul = () => Math.max(0.5, 1 - S.lv * 0.04);

/* ---------- effects ---------- */
function burst(x, y, c, n) {
  for (let k = 0; k < n; k++) { const a = rand() * 6.283, s = 40 + rand() * 90;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: 0.6 + rand() * 0.4, c, k: 'dot', sz: 2 + rand() * 2.5, drag: 1 }); }
}
function floatT(x, y, txt, c, size) { floats.push({ x, y, txt, c, size, t: 0 }); }
function confetti() {
  if (calm) return;
  const cols = ['#e8584a', '#f2b64a', '#7cc06a', '#5a9ad6', '#e86f8a', '#f6efe2'];
  for (let k = 0; k < 90; k++) parts.push({ x: W * (0.2 + rand() * 0.6), y: H * 0.35, vx: (rand() - 0.5) * 520, vy: -180 - rand() * 380, g: 520,
    t: 0, max: 1.8 + rand(), c: cols[k % cols.length], k: 'conf', sz: 4 + rand() * 4, rot: rand() * 6 });
}
/* ---------- discovery card: pauses the game ---------- */
let paused = false;
const discQ = [];
function discover(type, isBase) { discQ.push({ type, isBase }); if (!paused) nextDisc(); }
function nextDisc() {
  const el = $('#disc'), d = discQ.shift();
  if (!d) { paused = false; el.hidden = true; return; }
  paused = true; dropPtrs(); trail = [];
  const k = T[d.type], reward = d.isBase ? 20 : k.v * 2;
  const rec = d.isBase ? null : Object.keys(RCP).find(x => RCP[x] === d.type).split('+');
  const ing = (w, cls) => `<span class="ing ${cls}">${cloudSVG(w, true)}<small>${wn(w)}</small></span>`;
  const stars = [1, 2, 3, 4, 5, 6].map(i => `<i class="sp s${i}"></i>`).join('');
  el.innerHTML = `<div class="dcard${k.leg ? ' leg' : ''}" role="dialog" aria-modal="true" aria-labelledby="discT" style="--c:${k.c};--d:${k.d}">
    <div class="dkick">${t(d.isBase ? 'discBase' : k.leg ? 'discLeg' : 'discNew')}</div>
    <div class="dhero"><div class="rays"></div>${cloudSVG(d.type, true)}${stars}</div>
    <h2 id="discT">${wn(d.type)}</h2>
    ${rec ? `<div class="drec">${ing(rec[0], 'a')}<b class="plus">+</b>${ing(rec[1], 'b')}<b class="eq">=</b>${ing(d.type, 'r')}</div>`
      : `<div class="drec"><small>${t('lockLv', { n: k.lv })}</small></div>`}
    <p class="ddesc">${t('desc.' + d.type)}</p>
    <div class="drew">${t('discReward', { n: reward })}</div>
    <button class="pri wide" type="button">${t('discGo')}</button></div>`;
  el.classList.remove('closing'); el.hidden = false;
  setTimeout(() => (k.leg ? sfx('legend', { w: d.type }) : sfx('disc')), 120);
  if (!calm) for (let k2 = 0; k2 < 40; k2++) parts.push({ x: W / 2, y: H / 2, vx: (rand() - 0.5) * 600, vy: (rand() - 0.5) * 600, t: 0, max: 0.9, c: k.d, k: 'dot', sz: 2 + rand() * 3, drag: 1 });
  if (k.leg) { confetti(); if (!calm) for (let k2 = 0; k2 < 50; k2++) { const a = rand() * 6.283, s = 120 + rand() * 380;
    parts.push({ x: W / 2, y: H / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: 1.4, c: k2 % 3 ? '#f2c94c' : '#fff4c2', k: 'dot', sz: 2 + rand() * 3, drag: 1 }); } }
  const b = el.querySelector('button');
  setTimeout(() => b.focus({ preventScroll: true }), 300);
  b.addEventListener('click', () => {
    S.coins += reward; S.total += reward; flyCoins(W / 2, H / 2, reward); mark();
    el.classList.add('closing');
    setTimeout(nextDisc, 240);
  }, { once: true });
}

let justUp = null;
function confettiSmall() {
  if (calm) return;
  const cols = ['#5f9a4c', '#f2b64a', '#5a9ad6', '#e86f8a'];
  for (let k = 0; k < 28; k++) parts.push({ x: W * 0.5, y: H * 0.3, vx: (rand() - 0.5) * 360, vy: -120 - rand() * 220, g: 480,
    t: 0, max: 1.2 + rand() * 0.6, c: cols[k % cols.length], k: 'conf', sz: 4 + rand() * 3, rot: rand() * 6 });
}
function flyCoins(x, y, v) {
  const n = clamp(Math.round(v / 4), 3, 10);
  for (let k = 0; k < n; k++) coinsFly.push({ x0: x + (rand() - 0.5) * 30, y0: y + (rand() - 0.5) * 20, t: -k * 0.06, amt: v / n });
  flyingAmt += v;
}
function coinTarget() {
  const r = $('#coinPill').getBoundingClientRect(), c = cv.getBoundingClientRect();
  return { x: r.left - c.left + 18, y: r.top - c.top + r.height / 2 };
}
function retrigger(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
// notices sit in the sky just under the top bar, centred, and clear of any right-hand button that hangs down that far
function placeToasts() {
  const p = $('.tl').getBoundingClientRect(), st = $('#toasts').style, top = p.bottom + 6;
  let side = 16;
  for (const b of document.querySelectorAll('.tr .ib, .bl .ib')) { const r = b.getBoundingClientRect(); if (r.width && r.bottom > top) side = Math.max(side, innerWidth - r.left + 6); }
  st.top = top + 'px'; st.left = st.right = side + 'px';
  // an open panel: on a wide screen it sits on the right, so keep toasts to its left;
  // on a phone it covers the sky, so move them to the bottom where they don't hide its header or claim buttons
  const sh = $('#sheet'), low = !sh.hidden && sh.querySelector('.panel').getBoundingClientRect().left < 260;
  $('#toasts').classList.toggle('low', low);
  if (low) st.left = st.right = '16px';
  else if (!sh.hidden) st.right = Math.max(side, innerWidth - sh.querySelector('.panel').getBoundingClientRect().left + 8) + 'px';
}
function toast(title, sub) {
  const el = document.createElement('div'); el.className = 'toast';
  const b = document.createElement('b'); b.textContent = title; el.append(b);
  if (sub) { const s = document.createElement('span'); s.textContent = sub; el.append(s); }
  placeToasts(); $('#toasts').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 520); }, 3400);
  while ($('#toasts').children.length > 2) $('#toasts').firstChild.remove();
}

/* ---------- weather mischief: turbulence (lv3+) and gloom clouds (lv5+) ---------- */
let misT = 45, turbs = [], gloom = null;
const GLOOM_PAY = 15;
// how many gusts at once: one at first, up to two from lv5 and three from lv9
const turbMax = () => (S.lv >= 9 ? 3 : S.lv >= 5 ? 2 : 1);
function spawnTurb(o = {}) {
  const top = skyTop + 20, bot = Math.max(top + 10, relY - 70), r = 120 * cs, max = turbMax();
  const n = max === 1 ? 1 : rand() < 0.7 ? max : max - 1;
  for (let k = 0; k < n; k++) {
    // spread them out so each gust hits a different part of the sky
    let best = null, bd = -1;
    for (let a = 0; a < 24; a++) {
      const x = W * (0.12 + rand() * 0.76), y = top + rand() * (bot - top);
      const d = Math.min(1e9, ...turbs.map(u => Math.hypot(u.x - x, (u.y - y) * 1.5)));
      if (d > bd) { bd = d; best = { x, y }; }
      if (d > r * 1.8) break;
    }
    // later gusts start a moment after the first, so the warnings pop up one by one
    turbs.push({ ...best, r, t: -k * 0.45, phase: 'warn', dir: rand() < 0.5 ? 1 : -1, vx: (rand() - 0.5) * 50, chase: !!o.chase });
  }
  if (o.chase) toast(t('gStorm'), t('gStormD')); else toast(t('turbWarn'), t('turbWarnD'));
  sfx('turb');
}
// the higher the village, the harder the sky: mischief comes sooner, gloom clouds are likelier, faster, stay longer,
// and from lv8 they can bring turbulence along
const lvOver = n => Math.max(0, S.lv - n);
const misGap = () => Math.max(12, 55 - S.lv * 3.5) + rand() * Math.max(8, 20 - lvOver(5) * 1.5); // lv5 ≈ 38–58 s, lv10 ≈ 20–33 s, lv13+ ≈ 12–20 s
const gloomOdds = () => Math.min(0.75, 0.45 + lvOver(5) * 0.05);                                // lv5 45% → lv11+ 75%
const comboOdds = () => (S.lv >= 8 ? Math.min(0.5, 0.2 + lvOver(8) * 0.06) : 0);                 // gloom + turbulence together
// bigger and tougher with the village: 3 taps at lv5–7, 4 at lv8–10, 5 at lv11–13 … up to 7
const gloomHp = () => Math.min(7, 3 + Math.floor(lvOver(5) / 3));
const gloomSize = () => 1 + Math.min(0.45, lvOver(5) * 0.05); // up to 45% larger
// the zippy gloom cloud (lv7+): smaller and fast, darts about the sky, takes twice the taps,
// slips away after ZIP_LIFE seconds if not caught, and pays three times as much
const zipOdds = () => (S.lv >= 7 ? Math.min(0.35, 0.2 + lvOver(7) * 0.025) : 0); // lv7 20% → lv13+ 35% of gloom clouds
const ZIP_LIFE = 20, ZIP_JAR = 0.25;
function spawnGloom(o = {}) {
  const left = rand() < 0.5, top = skyTop + 20, bot = Math.max(top + 10, relY - 90), sp = 1 + Math.min(0.6, lvOver(5) * 0.08);
  const zip = !!o.zip, hp = gloomHp() * (zip ? 2 : 1), big = gloomSize() * (zip ? 0.8 : 1);
  gloom = { x: left ? -70 * big : W + 70 * big, y: top + rand() * (bot - top), vx: (left ? 1 : -1) * (zip ? 160 : 26) * sp, vy: 0, dir: left ? 1 : -1, sp, big,
    r: 46 * cs * big, hp, max: hp, t: 0, life: zip ? ZIP_LIFE : 28 + rand() * 8 + Math.min(10, lvOver(5) * 1.2), hit: 0, ph: rand() * 6, p: puffs(), inside: false,
    zip, wt: 0, tx: 0, ty: 0, tr: [] };
  if (zip) { toast(t('zipWarn'), t('zipWarnD', { n: hp, s: ZIP_LIFE })); sfx('zip'); }
  else { toast(t('gloomWarn'), t('gloomWarnD', { n: hp })); sfx('gloom'); }
}
// the first zippy cloud stops the sky and explains itself
function introZip() {
  modalHold = true; dropPtrs(); trail = [];
  showModal(`<div class="card zipc"><div class="zhero" aria-hidden="true"><i></i><i></i><i></i><b><svg viewBox="0 0 64 40"><path d="M14 36a10 10 0 0 1-1-20 13 13 0 0 1 24-6 11 11 0 0 1 17 9 9 9 0 0 1-2 17z" fill="#7a5aa8"/><ellipse cx="27" cy="23" rx="2.6" ry="3.2" fill="#fff2c8"/><ellipse cx="39" cy="23" rx="2.6" ry="3.2" fill="#fff2c8"/><path d="M26 29q7 6 14 0" stroke="#1f1a26" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="34" cy="32" rx="2.2" ry="1.8" fill="#e87a8a"/></svg></b></div><h2>${t('zipT')}</h2>
    <p>${t('zipIntro', { n: gloomHp() * 2, s: ZIP_LIFE })}</p><button class="pri wide" type="button">${t('zipGo')}</button></div>`,
    () => { modalHold = false; S.hint.zip = 1; mark(); spawnGloom({ zip: true }); });
}
function mischief(dt) {
  if (S.lv >= 3 && !turbs.length && !gloom && !boss && (misT -= dt) <= 0) {
    misT = misGap();
    // a storm: the gloom cloud comes first, then once it is well into the sky the gusts arrive and hunt it down
    if (S.lv >= 5 && rand() < gloomOdds()) {
      if (rand() < zipOdds()) { if (S.hint.zip) spawnGloom({ zip: true }); else introZip(); } // never a storm as well: one surprise at a time
      else { spawnGloom(); if (rand() < comboOdds()) { gloom.storm = true; gloom.stormIn = 5 + rand() * 3; } }
    }
    else spawnTurb();
  }
  for (const u of turbs) {
    u.t += dt;
    if (u.t < 0) continue; // not started yet
    if (u.phase === 'warn') { if (u.t >= 1.4) { u.phase = 'blow'; u.t = 0; } }
    else {
      // storm gusts drift towards the gloom cloud
      if (u.chase && gloom) { const k = Math.min(1, 0.9 * dt); u.x += (gloom.x - u.x) * k; u.y += (gloom.y - u.y) * k; }
      u.x = clamp(u.x + u.vx * dt, u.r * 0.4, W - u.r * 0.4);
      const ramp = Math.min(1, u.t * 3, (2.5 - u.t) * 3);
      // a gust that catches the gloom cloud tears a piece off it (never the last one: that tap is the player's)
      const q = gloom;
      if (q && !u.tore && q.hp > 1 && ramp > 0.5 && Math.hypot(q.x - u.x, q.y - u.y) < u.r * 0.8 + q.r * 0.5) { u.tore = true; tearGloom(q, u); }
      for (const c of clouds) {
        const dx = c.x - u.x, dy = c.y - u.y, d = Math.hypot(dx, dy) || 1;
        if (d > u.r + c.r * 0.5) continue;
        const f = (1 - d / (u.r + c.r * 0.5)) * ramp;
        c.vx += (-dy / d * u.dir * 520 + dx / d * 160 + (rand() - 0.5) * 900) * f * dt;
        c.vy += (dx / d * u.dir * 520 + dy / d * 160 + (rand() - 0.5) * 900) * f * dt;
        const sp = Math.hypot(c.vx, c.vy); if (sp > 340) { c.vx *= 340 / sp; c.vy *= 340 / sp; }
      }
      if (!calm && rand() < 0.4) { const a = rand() * 6.283, rr = u.r * (0.3 + rand() * 0.6);
        parts.push({ x: u.x + Math.cos(a) * rr, y: u.y + Math.sin(a) * rr, vx: -Math.sin(a) * u.dir * 160, vy: Math.cos(a) * u.dir * 160, t: 0, max: 0.8,
          k: 'leaf', c: rand() < 0.5 ? '#8fbf6c' : '#c9b48a', sz: 3.5, rot: rand() * 6, drag: 1 }); }
      if (u.t >= 2.5) u.done = true;
    }
  }
  if (turbs.length) turbs = turbs.filter(u => !u.done);
  if (gloom) {
    const q = gloom;
    q.t += dt; q.hit = Math.max(0, q.hit - dt * 3);
    const leaving = q.t > q.life;
    if (q.stormIn > 0 && (q.stormIn -= dt) <= 0 && !leaving) spawnTurb({ chase: true });
    // lazily drift towards the nearest cloud so it is a real threat
    let near = null, nd = 1e9;
    if (!leaving) for (const c of clouds) { const d = Math.hypot(c.x - q.x, c.y - q.y); if (d < nd) { nd = d; near = c; } }
    const sp = q.sp || 1, want = leaving ? q.dir * 70 : (q.dir * 22 + (near ? (near.x - q.x) / (nd || 1) * 18 : 0)) * sp;
    if (q.zip && leaving && !q.fled) { q.fled = true; q.dir = q.x < W / 2 ? -1 : 1; floatT(q.x, q.y - q.r, t('zipBye'), '#7a5aa8', 16); toast(t('zipGone'), t('zipGoneD')); sfx('zipGone'); }
    if (q.zip) { // keep a short trail of where it has been, drawn as after-images
      if ((q.trT = (q.trT || 0) - dt) <= 0) { q.trT = 0.05; q.tr.unshift([q.x, q.y]); q.tr.length = Math.min(q.tr.length, 6); }
    }
    if (q.stun > 0) { q.stun -= dt; if (q.zip) { const k = Math.max(0, 1 - 4 * dt); q.vx *= k; q.vy *= k; } }
    else if (q.zip) {
      const vmax = (150 + Math.min(80, lvOver(7) * 8)) * cs;
      if (leaving) { q.vx += (q.dir * vmax * 1.6 - q.vx) * Math.min(1, 3 * dt); q.vy += (-40 - q.vy) * Math.min(1, 3 * dt); }
      else {
        if ((q.wt -= dt) <= 0 || Math.hypot(q.tx - q.x, q.ty - q.y) < q.r) {
          q.wt = 0.7 + rand() * 0.9;
          if (near && rand() < 0.4) { q.tx = near.x; q.ty = near.y; }
          else { q.tx = q.r + rand() * (W - q.r * 2); q.ty = skyTop + 10 + rand() * Math.max(10, relY - 60 - skyTop); }
        }
        const dx = q.tx - q.x, dy = q.ty - q.y, d = Math.hypot(dx, dy) || 1;
        q.vx += (dx / d * vmax - q.vx) * Math.min(1, 2.6 * dt); q.vy += (dy / d * vmax * 0.8 - q.vy) * Math.min(1, 2.6 * dt);
      }
    } else {
      q.vx += (want - q.vx) * Math.min(1, 0.6 * sp * dt);
      q.vy += ((near && !leaving ? (near.y - q.y) / (nd || 1) * 14 * sp : 0) - q.vy) * Math.min(1, 0.6 * sp * dt);
    }
    q.x += q.vx * dt; q.y += q.vy * dt;
    const top = skyTop, bot = relY - 50;
    if (q.y < top) { q.y = top; q.vy = Math.abs(q.vy) * 0.5; }
    if (q.y > bot) { q.y = bot; q.vy = -Math.abs(q.vy) * 0.5; }
    if (!leaving) {
      if (q.x > q.r && q.x < W - q.r) q.inside = true;
      if (q.inside) {
        if (q.x < q.r) { q.x = q.r; q.vx = Math.abs(q.vx); q.dir = 1; }
        if (q.x > W - q.r) { q.x = W - q.r; q.vx = -Math.abs(q.vx); q.dir = -1; }
      }
      for (const c of clouds) {
        if (c.dead || Math.hypot(c.x - q.x, c.y - q.y) >= (q.r + c.r) * 0.7) continue;
        c.dead = true;
        for (let k = 0; k < 14; k++) { const a = rand() * 6.283, s = 30 + rand() * 60;
          parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * s + (q.x - c.x), vy: Math.sin(a) * s + (q.y - c.y), t: 0, max: 0.6, c: '#4a4458', k: 'dot', sz: 2 + rand() * 2.5, drag: 1 }); }
        floatT(c.x, c.y - c.r, t('eaten'), '#4a4458', 14); sfx('eat');
        q.r = Math.min(70 * cs * (q.big || 1), q.r + 4 * cs); q.hit = 0.6;
      }
    } else if (q.x < -q.r * 2 || q.x > W + q.r * 2) gloom = null;
  }
}
let gloomTune = false; // keep the gloom theme in step with whether a gloom cloud is about
function syncGloomTune() { if (!!gloom !== gloomTune) { gloomTune = !!gloom; sound.setGloom(gloomTune, { fast: !!(gloom && gloom.zip) }); } }
let rushTune = false; // and the rush tune with whether a cloud rush is on
function syncRushTune() { if (rushOn() !== rushTune) { rushTune = rushOn(); sound.setRush(rushTune); } }
const shrinkGloom = q => { q.hp--; q.hit = 1; q.r = Math.max(28 * cs, q.r * 0.64 ** (1 / (q.max || 3))); }; // about the same size at the last tap, however tough
// a storm gust rips into the gloom cloud and spins it
function tearGloom(q, u) {
  shrinkGloom(q);
  const dx = q.x - u.x, dy = q.y - u.y, d = Math.hypot(dx, dy) || 1;
  q.vx = -dy / d * u.dir * 120; q.vy = dx / d * u.dir * 120; q.stun = 0.9;
  burst(q.x, q.y, '#6e6780', 16); burst(q.x, q.y, '#bfe0f5', 10);
  floatT(q.x, q.y - q.r - 6, t('torn'), '#3f7fb5', 16);
  sfx('gloomTear');
}
function hitGloom(p) {
  const q = gloom;
  if (!q || Math.hypot(p.x - q.x, p.y - q.y) > q.r * (q.zip ? 1.3 : 1.1) + (q.zip ? 18 : 12)) return false; // a moving target gets a bigger tap area
  const max = q.max || 3;
  shrinkGloom(q);
  if (q.zip) { const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1; q.vx = dx / d * 150 * cs; q.vy = dy / d * 150 * cs; q.stun = 0.6; q.wt = 0; }
  else { q.vx *= 0.2; q.vy *= 0.2; q.stun = 0.8; } // a tap stops it for a moment so the next tap lands
  burst(q.x, q.y, '#6e6780', 12);
  sfx(q.hp <= 0 ? 'gloomGone' : 'gloomHit', { hp: q.hp, max });
  // phones also feel each tap: a tick per hit, a longer buzz when it flees (off along with sound effects)
  if (sound.sfx && navigator.vibrate) try { navigator.vibrate(q.hp <= 0 ? [25, 40, 60] : 15); } catch (e) { /* not allowed */ }
  if (q.hp <= 0) {
    const tamed = q.storm && !(q.stormIn > 0);
    addSt('gloom'); if (tamed) addSt('storm'); if (q.zip) addSt('zip');
    // tougher clouds pay more; taming it once the storm gusts have come pays double;
    // the zippy one pays 1.5× on top of its double taps (three times a plain one), more again in a cloud rush, and may drop a jar
    let pay = Math.round(GLOOM_PAY * max / 3) * (tamed ? 2 : 1);
    const jar = q.zip && rand() < ZIP_JAR;
    if (q.zip) { pay = Math.round(pay * 1.5 * (rushOn() ? rushPay() : 1)); if (jar) S.bottle++; }
    burst(q.x, q.y, '#f2cf5b', 20); burst(q.x, q.y, '#6e6780', 26);
    fx.push({ k: 'ring', x: q.x, y: q.y, t: 0, max: 0.6, c: '#f2cf5b', r: 80 * sc * (q.big || 1) });
    S.coins += pay; S.total += pay; flyCoins(q.x, q.y, pay);
    toast(t(q.zip ? 'zipCaught' : q.storm && !(q.stormIn > 0) ? 'stormGone' : 'gloomGone'), t('coinsN', { n: pay }) + (jar ? ' · ' + t('bottleN', { n: 1 }) : ''));
    gloom = null; mark();
  }
  return true;
}

/* ---------- sky: seasons, time of day and background weather ---------- */
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
// a new season every real day at local midnight; players can also hurry it along (S.seaOff counts the skips)
const dayNum = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const seasonIdx = () => ((dayNum() + (S.seaOff || 0)) % 4 + 4) % 4;
const season = () => SEASONS[seasonIdx()];
const nextSeason = () => SEASONS[(seasonIdx() + 1) % 4];
function seasonLeft() { // time until midnight, when the season turns by itself
  const n = new Date(), ms = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n;
  return t('dur', { h: Math.floor(ms / 36e5), m: Math.floor(ms / 6e4) % 60 });
}
// skipping a season: the first one each day is free, after that it costs coins
// (40 + 10 per village level, doubling with every further paid skip that day)
const seaUsed = () => (S.seaDay && S.seaDay.d === dk() ? S.seaDay.n : 0);
const seaCost = () => { const n = seaUsed(); return n === 0 ? 0 : (40 + S.lv * 10) * 2 ** (n - 1); };
// hurry the season: pause the sky and ask first, since the weather and wishes change with it
function askSeason() {
  if (modalHold || paused) return;
  const cost = seaCost();
  if (cost > S.coins) { toast(t('seaPoor', { n: cost })); sfx('wrong'); return; }
  closePanel();
  const cur = season(), nx = nextSeason(), m = $('#modal');
  modalHold = true; dropPtrs(); trail = []; sfx('open');
  m.innerHTML = `<div class="card seaask" role="dialog" aria-modal="true" aria-labelledby="seaQ" data-s="${nx}">
    <div class="seaflip" aria-hidden="true"><b data-s="${cur}">${t('sea.' + cur)}</b><i></i><b data-s="${nx}">${t('sea.' + nx)}</b></div>
    <h2 id="seaQ">${t('seaAskT', { s: t('sea.' + nx) })}</h2><p>${t('seaAskD', { a: t('sea.' + cur), b: t('sea.' + nx) })}</p>
    <div class="seacost${cost ? '' : ' free'}">${cost ? t('seaCostD', { n: cost, have: S.coins }) : t('seaFreeD')}</div>
    <div class="row2"><button type="button" data-k="no">${t('seaNo')}</button><button type="button" class="pri" data-k="yes">${cost ? t('seaPay', { n: cost }) : t('seaGo')}</button></div></div>`;
  m.hidden = false;
  const done = yes => {
    m.hidden = true; modalHold = false; removeEventListener('keydown', key, true); m.onclick = null;
    if (!yes) return;
    const c = seaCost(); if (c > S.coins) return; // cannot happen while the sky is paused, but never go negative
    if (c) { S.coins -= c; retrigger($('#coinPill'), 'bump'); sfx('buy'); }
    S.seaDay = { d: dk(), n: seaUsed() + 1 };
    S.seaOff = (S.seaOff || 0) + 1; sfx('level'); mark(); // the sky notices the new season on the next frame
  };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } };
  addEventListener('keydown', key, true);
  m.onclick = e => { const b = e.target.closest('[data-k]'); if (b) done(b.dataset.k === 'yes'); else if (e.target === m) done(false); };
  m.querySelector('[data-k=no]').focus({ preventScroll: true });
}
const CYCLE = 600; // one village day lasts ten minutes, on the same clock for every device
const dayP = () => (Date.now() / 1000 % CYCLE) / CYCLE;
// [position in the day, light colour, how dark]
const SKYK = [[0, [255, 214, 196], 0.35], [0.06, [255, 255, 255], 0], [0.52, [255, 255, 255], 0], [0.6, [255, 190, 145], 0.15],
  [0.66, [165, 148, 205], 0.6], [0.72, [100, 112, 176], 1], [0.94, [100, 112, 176], 1], [1, [255, 214, 196], 0.35]];
function skyAt(p) {
  for (let i = 1; i < SKYK.length; i++) if (p <= SKYK[i][0]) {
    const a = SKYK[i - 1], b = SKYK[i], f = (p - a[0]) / (b[0] - a[0] || 1);
    return { c: a[1].map((v, j) => v + (b[1][j] - v) * f), n: a[2] + (b[2] - a[2]) * f };
  }
  return { c: [255, 255, 255], n: 0 };
}
const tod = (p = dayP()) => p < 0.06 || p >= 0.95 ? 'dawn' : p < 0.55 ? 'day' : p < 0.68 ? 'dusk' : 'night';
const night = () => skyAt(dayP()).n;

const AMB_W = {
  spring: { clear: 3, cloudy: 2, drizzle: 3, windy: 1.5, fog: 1, storm: 0.5 },
  summer: { clear: 4, cloudy: 1.5, storm: 2, drizzle: 1, windy: 1 },
  autumn: { clear: 3, cloudy: 2, windy: 3, fog: 2, drizzle: 1, storm: 0.5 },
  winter: { clear: 2.5, cloudy: 2.5, snow: 3.5, fog: 1.5, windy: 1 } };
const AMB_T = { clear: {}, cloudy: { cloudy: 1 }, drizzle: { cloudy: 0.6, rain: 0.5 }, storm: { cloudy: 1, rain: 1, storm: 1, wind: 0.7 },
  snow: { cloudy: 0.5, snow: 1 }, fog: { fog: 1, cloudy: 0.3 }, windy: { wind: 1 } };
const AI = { cloudy: 0, rain: 0, storm: 0, snow: 0, fog: 0, wind: 0 }; // eased intensities
let amb = 'clear', ambT = 0, windDir = 1, ambP = [], flash = 0, boltX = 0, thunderT = 6, gustT = 3, curSeason = -1, envT = 0;
let stars = [], wisps = [];
function rollAmb(first) {
  const w = { ...AMB_W[season()] };
  if (!first) delete w[amb]; else w.clear = (w.clear || 0) + 2;
  amb = wpick(w); ambT = 50 + rand() * 60; windDir = rand() < 0.5 ? 1 : -1;
  if (amb === 'storm') toast(t('stormWarn'), t('stormWarnD'));
}
function updateSky(dt) {
  const si = seasonIdx();
  if (si !== curSeason) {
    const first = curSeason < 0; curSeason = si; paintBG(); rollAmb(true);
    if (!first) toast(t('seasonNew', { s: t('sea.' + season()) }), t('seasonD.' + season()));
    if (first) for (const k in AI) AI[k] = AMB_T[amb][k] || 0;
    mark();
  }
  if ((ambT -= dt) <= 0) rollAmb();
  const tg = AMB_T[amb];
  for (const k in AI) AI[k] += ((tg[k] || 0) - AI[k]) * Math.min(1, dt * 0.35);
  for (const w of wisps) { w.x += w.v * (1 + AI.wind * 2) * dt; if (w.x > W + w.rx) w.x = -w.rx; if (w.x < -w.rx) w.x = W + w.rx; }
  // wind and storm gusts push the clouds a little
  if (AI.wind > 0.05) for (const c of clouds) c.vx += windDir * AI.wind * (c.w ? 6 : 14) * dt;
  if (AI.storm > 0.5 && (gustT -= dt) <= 0) {
    gustT = 3 + rand() * 4;
    for (const c of clouds) c.vx += windDir * (30 + rand() * 40) * AI.storm;
  }
  if (AI.storm > 0.6 && (thunderT -= dt) <= 0) {
    thunderT = 5 + rand() * 8; boltX = W * (0.1 + rand() * 0.8); flash = calm ? 0 : 1;
    setTimeout(() => sfx('thunder'), 200 + rand() * 600);
  }
  flash = Math.max(0, flash - dt * 2.6);
  // falling things
  const k = calm ? 0.35 : 1, s = season(), n = night(), sx = windDir * (40 + AI.wind * 160);
  const add = (rate, f) => { let m = rate * dt; while (m > 0) { if (m >= 1 || rand() < m) f(); m -= 1; } };
  if (ambP.length < 420) {
    add(AI.rain * W * 0.7 * k, () => ambP.push({ k: 'r', x: rand() * (W + 300) - 150, y: -10, vx: sx, vy: 650 + rand() * 250, end: gT + rand() * (H - gT) }));
    add(AI.snow * W * 0.09 * k, () => ambP.push({ k: 's', x: rand() * (W + 200) - 100, y: -6, vx: sx * 0.3, vy: 28 + rand() * 30, ph: rand() * 6, sz: 1.4 + rand() * 2.2, end: gT + rand() * (H - gT) }));
    if (s === 'spring') add((0.35 + AI.wind) * W / 700 * k, () => ambP.push({ k: 'p', x: rand() * W, y: -8, vx: sx * 0.5 + 10, vy: 26 + rand() * 20, rot: rand() * 6, ph: rand() * 6, c: rand() < 0.6 ? '#f4b6c8' : '#fbe1ea', end: gT + rand() * (H - gT) }));
    if (s === 'autumn') add((0.4 + AI.wind * 1.5) * W / 700 * k, () => ambP.push({ k: 'p', x: rand() * W, y: -8, vx: sx * 0.6, vy: 34 + rand() * 24, rot: rand() * 6, ph: rand() * 6, c: ['#d9694f', '#e89a3c', '#c4813a'][Math.floor(rand() * 3)], big: 1, end: gT + rand() * (H - gT) }));
    const flies = ambP.filter(p => p.k === 'f').length, want = (s === 'summer' ? 16 : s === 'spring' ? 7 : 0) * Math.max(0, n - 0.4) / 0.6;
    if (flies < want && rand() < dt * 4) ambP.push({ k: 'f', x: rand() * W, y: gT - 30 + rand() * (H - gT), vx: 0, vy: 0, ph: rand() * 6, t: 0, life: 6 + rand() * 6 });
  }
  for (const p of ambP) {
    if (p.k === 'f') { p.t += dt; p.vx += (rand() - 0.5) * 60 * dt; p.vy += (rand() - 0.5) * 60 * dt; p.vx *= 0.98; p.vy *= 0.98; }
    if (p.k === 's' || p.k === 'p') p.x += Math.sin(clock * 1.6 + p.ph) * (p.k === 'p' ? 30 : 14) * dt;
    if (p.rot != null) p.rot += dt * 2.5;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  ambP = ambP.filter(p => p.k === 'f' ? p.t < p.life : p.y < p.end && p.x > -200 && p.x < W + 200);
  if ((envT -= dt) <= 0) { envT = 0.5; sound.setEnv({ rain: AI.rain, wind: Math.max(AI.wind, AI.storm * 0.8), night: n > 0.6, season: SEASONS[seasonIdx()] }); }
}
// how each season, time of day and sky nudges which clouds appear and what villagers wish for
function envBase(w) {
  const s = season();
  if (s === 'spring' && w.water != null) w.water += 0.6;
  if (s === 'summer') { if (w.warm != null) w.warm += 0.6; if (w.spark != null) w.spark += 0.3; }
  if (s === 'autumn') { if (w.dust != null) w.dust += 0.5; if (w.cold != null) w.cold += 0.2; }
  if (s === 'winter' && w.cold != null) w.cold += 0.8;
  if (w.star != null && night() > 0.5) w.star *= 2.5;
  if (AI.rain > 0.3 && w.water != null) w.water += 0.5;
  if (AI.snow > 0.3 && w.cold != null) w.cold += 0.6;
  if (AI.storm > 0.3 && w.spark != null) w.spark += 0.5;
}
function envWish(w) {
  const s = season(), td = tod(), add = (k, v) => { if (w[k] != null) w[k] += v; };
  if (s === 'spring') { add('rain', 1.5); add('rainbow', 0.5); }
  if (s === 'summer') { add('sun', 1.5); add('storm', 1); add('heat', 0.8); }
  if (s === 'autumn') { add('fog', 1.2); add('glow', 1); }
  if (s === 'winter') { add('snow', 2); add('hail', 0.6); }
  if (td === 'night') { if (w.sun != null) w.sun *= 0.3; if (w.meteor != null) w.meteor *= 2; if (w.moonbow != null) w.moonbow *= 2; }
  if (td === 'dusk' && w.glow != null) w.glow *= 2.5;
}

/* ---------- update ---------- */
function update(dt) {
  clock += dt;
  updateSky(dt);
  spawnT -= dt;
  if (spawnT <= 0) {
    const rush = rushOn(); // during a cloud rush clouds pour in more than twice as fast, with room for more
    spawnT = Math.max(1.3, 3.4 - S.up.spring * 0.33) * (0.7 + rand() * 0.6) * (rush ? 0.4 : 1);
    const maxBase = Math.min(4 + S.up.spring, W < 560 ? 5 : 9) + (rush ? 7 : 0);
    if (clouds.filter(c => !c.w).length < maxBase && clouds.length < (rush ? 20 : 12)) spawnBase(wpick(baseWeights()), null, skyTop + rand() * Math.max(20, relY - 60 - skyTop));
  }
  const fall = Math.max(4, (13 - S.up.slow * 2.2) * (mod() === 'calm' ? 0.6 : 1));
  useful = usefulTypes();
  const tidy = !rushOn() && !(coachOn && S.tut < 2);
  for (const c of clouds) {
    c.age += dt;
    const off = tidy && idle(c);
    c.dim = (c.dim || 0) + ((off ? 1 : 0) - (c.dim || 0)) * Math.min(1, dt * 2.5);
    if (c.frozen > 0) { if ((c.frozen -= dt) <= 0) thaw(c); else { c.vx = c.vy = 0; continue; } } // frozen by the frost giant
    if (!c.w) {
      const dr = off && c.age > 6 ? Math.sign(c.dr || 1) * 48 : c.dr; // an unused cloud keeps going the way it was, three times as fast, and leaves the sky
      c.vx += (dr - c.vx) * Math.min(1, 0.9 * dt); c.vy += -c.vy * Math.min(1, 1.1 * dt);
      if (c.y > relY - 50) c.vy -= 70 * dt; if (c.y < skyTop - 10) c.vy += 110 * dt;
    } else {
      c.vx += -c.vx * Math.min(1, 0.7 * dt); c.vy += (fall * (T[c.type].leg ? 0.6 : 1) - c.vy) * Math.min(1, 0.8 * dt); // a legendary cloud sinks slower
      if (c.x < c.r) { c.x = c.r; c.vx = Math.abs(c.vx) * 0.5; }
      if (c.x > W - c.r) { c.x = W - c.r; c.vx = -Math.abs(c.vx) * 0.5; }
      const ceil = Math.max(c.r, skyTop - 30);
      if (c.y < ceil) { c.y = ceil; c.vy = Math.abs(c.vy) * 0.5; }
    }
    c.x += c.vx * dt; c.y += c.vy * dt;
    if (c.w && T[c.type].leg && rand() < dt * 16) { const a = rand() * 6.283; // a legendary cloud sheds gold glints as it goes
      parts.push({ x: c.x + Math.cos(a) * c.r, y: c.y + Math.sin(a) * c.r * 0.6, vx: (rand() - 0.5) * 20, vy: 15 + rand() * 25, t: 0, max: 0.9 + rand() * 0.6, c: rand() < 0.5 ? '#f2c94c' : '#fff4c2', k: 'dot', sz: 1.2 + rand() * 1.6 }); }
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
  let active = 0;
  for (let i = 0; i < N; i++) if (L[i].req) active++;
  for (let i = 0; i < N; i++) {
    const l = L[i];
    if (l.bounce) l.bounce = Math.max(0, l.bounce - dt * 1.4);
    if (l.shake) l.shake = Math.max(0, l.shake - dt * 2.2);
    if (l.req) l.req.age += dt;
    if (!l.req) {
      l.cool -= dt * (rushOn() ? 3 : bossFight() ? 2 : 1);
      if (l.cool <= 0) { if (active < maxActive()) { newReq(i); active++; } else l.cool = 1 + rand() * 2; }
    // wishes wait patiently while a beginner is being coached
    // a boss wish lasts as long as the fight: the boss's own clock is the timer
    } else if (!l.req.boss && !(coachOn && S.tut < 2) && (l.req.t -= dt * (rushOn() ? rushPace() : 1)) <= 0) { floatT(lotX(i), reqY(i), t('tooLate'), '#6b5f52', 14); sfx('late'); combo = 0; l.req = null; l.cool = (3 + rand() * 4) * coolMul(); }
  }
  helpTick(dt); rushTick(dt); wakeTick(dt); achTick(dt);
  mischief(dt); bossTick(dt); syncGloomTune(); syncRushTune(); syncBossTune();
  for (const p of pend) if ((p.t -= dt) <= 0) resolve(p);
  pend = pend.filter(p => p.t > 0);
  for (const p of parts) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.drag) { p.vx *= 0.96; p.vy *= 0.96; }
    if (p.g) { p.vy += p.g * dt; p.vx *= 0.99; }
    if (p.rot != null) p.rot += dt * (p.k === 'leaf' ? 5 : 9);
  }
  parts = parts.filter(p => p.t < p.max && p.y < H + 20);
  // birds
  if ((birdT -= dt) <= 0 && !calm && night() < 0.4 && AI.rain < 0.4 && AI.snow < 0.4) {
    birdT = 22 + rand() * 30;
    const y = Math.max(100, H * (0.12 + rand() * 0.14)), vx = 55 + rand() * 35, n = 3 + Math.floor(rand() * 4);
    for (let k = 0; k < n; k++) birds.push({ x: -30 - k * 26, y: y + (k % 2 ? 14 : -6) * (k / 2 + 1) * 0.6, vx, ph: rand() * 6, s: 0.8 + rand() * 0.4 });
  }
  for (const b of birds) { b.x += b.vx * dt; b.y += Math.sin(clock * 1.5 + b.ph) * 6 * dt; }
  birds = birds.filter(b => b.x < W + 40);
  // coins flying to the purse
  if (coinsFly.length) {
    const tg = coinTarget();
    for (const c of coinsFly) {
      c.t += dt; c.tx = tg.x; c.ty = tg.y;
      if (c.t >= 0.75 && !c.done) { c.done = true; flyingAmt = Math.max(0, flyingAmt - c.amt); retrigger($('#coinPill'), 'bump'); sfx('coin'); }
    }
    coinsFly = coinsFly.filter(c => !c.done);
  }
  if (banner && (banner.t += dt) > banner.max) banner = null;
  for (const f of floats) f.t += dt; floats = floats.filter(f => f.t < 1.8);
  for (const f of fx) f.t += dt; fx = fx.filter(f => f.t < f.max);
  evT -= dt;
  // the balloon flies below the top-left panels (skyTop) so the labels never cover it or swallow the tap
  const bTop = skyTop + 36, bBot = Math.max(bTop, relY - 80);
  if (!balloon && evT <= 0) { balloon = { x: -40, y: bTop + rand() * (bBot - bTop), vx: 28 + rand() * 14 }; evT = 50 + rand() * 50; }
  if (balloon) { balloon.y = clamp(balloon.y, bTop, bBot); balloon.x += balloon.vx * dt; if (balloon.x > W + 60) balloon = null; }
  const now = performance.now(); trail = trail.filter(p => now - p.t < 450);
  if (tipT > 0 && (tipT -= dt) <= 0 && S.tut === 2) { S.tut = 3; changed(); }
  coachTick(dt);
}

/* ---------- painting ---------- */
const HH = [lv => 36 + lv * 4, lv => 58 + lv * 9, lv => 82 + lv * 6, lv => 44 + lv * 5, lv => 70 + lv * 6];
const reqY = i => baseY - HH[i % 5](lotLv(i)) * sc - 30 * sc;

function inkPath(fill, path) { g.fillStyle = fill; g.beginPath(); path(); g.fill(); g.stroke(); }

function drawLot(i) {
  const k = i % 5, lv = lotLv(i), cx = lotX(i), b = L[i].bounce || 0, sh = L[i].shake || 0;
  const sq = 1 + Math.sin(b * Math.PI * 4) * b * 0.14;
  g.save(); g.translate(cx + Math.sin(clock * 45) * sh * 5, baseY); g.scale(sc / Math.sqrt(sq), sc * sq);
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
    const sail = decoOn('gold') ? '#f2c94c' : 'rgba(250,244,232,.92)';
    for (let b = 0; b < 4; b++) { g.rotate(1.5708); inkPath(sail, () => g.rect(2, -4, 26 + lv, 8)); }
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
  g.restore();
  // name tag drawn unscaled so it stays readable on small screens
  g.fillStyle = 'rgba(59,50,40,.8)'; g.font = (W < 560 ? 11 : 12) + 'px "Noto Sans SC","Noto Sans KR",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
  g.fillText(t('lot.' + k), cx, Math.min(baseY + 6 * sc, H - 14));
}

/* ---------- village decorations: bought in the workshop, each has its own spot in the village ---------- */
// at() is the ground point it stands on; drawings are in house units, scaled by sc × k.
// Spots are picked to fit a phone, where houses are only ~115 units apart:
// the front row sits in the gaps between houses, the back row (smaller, for depth) up near the hills.
// layer: back = behind everything, front = beside the houses, over = in front of the houses
const backY = f => gT + (baseY - gT) * f;
const DECO = [
  { id: 'flower', c: 300, layer: 'front', at: () => [lotX(1) + 60 * sc, baseY], d: drawFlowerBed },
  { id: 'scare', c: 400, layer: 'front', at: () => [lotX(0) - 30 * sc, baseY - 9 * sc], d: drawScarecrow },
  { id: 'chime', c: 600, layer: 'front', at: () => [lotX(2) + 34 * sc, baseY], d: drawChime },
  { id: 'snow', c: 700, layer: 'front', k: 1.05, at: () => [lotX(3) - 45 * sc, baseY], d: drawSnowman, only: () => season() === 'winter' },
  { id: 'lamp', c: 800, layer: 'front', at: () => [lotX(0) + 70 * sc, baseY], d: drawLamp },
  { id: 'pond', c: 1200, layer: 'back', k: 1, at: () => [lotX(0) + 4 * sc, backY(0.36)], d: drawPond },
  { id: 'lantern', c: 2000, layer: 'over', raw: true, d: drawLanterns },
  { id: 'bridge', c: 3500, layer: 'back', k: 1, at: () => [(lotX(2) + lotX(3)) / 2, backY(0.3)], d: drawBridge },
  { id: 'tree', c: 6000, layer: 'back', k: 1.15, at: () => [(lotX(1) + lotX(2)) / 2, backY(0.22)], d: drawTree },
  { id: 'star', c: 12000, layer: 'back', k: 0.9, at: () => [Math.min(W - 22 * sc, lotX(N - 1) + lw * 0.34), backY(0.1)], d: drawObservatory },
  { id: 'gold', c: 20000, layer: 'none', d: () => {} }, // paints the windmill's sails gold, see drawLot
  // achievement rewards: not for sale, they arrive when that tier of the goal is claimed
  { id: 'arch', ach: ['found', 3], layer: 'sky', raw: true, d: drawArch },
  { id: 'flag', ach: ['gloom', 2], layer: 'back', k: 1, at: () => [lotX(1) - lw * 0.3, backY(0.42)], d: drawFlag },
  { id: 'aurora', ach: ['master', 2], layer: 'back', k: 1.1, at: () => [lotX(3) + lw * 0.3, backY(0.45)], d: drawAuroraLamp },
  { id: 'stars', ach: ['combo', 2], layer: 'over', raw: true, d: drawStarChime },
  { id: 'cup', ach: ['rush', 2], layer: 'front', at: () => [lotX(3) + lw * 0.33, baseY], d: drawCup },
  // a boss reward: raised the first time the chaos cloud king is beaten
  { id: 'banner', boss: 'chaos', layer: 'back', k: 1, at: () => [lotX(N - 1) - lw * 0.42, backY(0.4)], d: drawVictory },
];
const DECO_BY = Object.fromEntries(DECO.map(o => [o.id, o]));
const decoOwn = id => {
  const o = DECO_BY[id]; if (!o) return false;
  if (o.ach) { const a = ACH.find(x => x.id === o.ach[0]); return claimed(a) >= o.ach[1]; }
  if (o.boss) return !!(S.boss && S.boss[o.boss] && S.boss[o.boss].n);
  return !!(S.deco && S.deco[id]);
};
const decoOn = id => decoOwn(id) && !(S.deco && S.deco[id] === 2);
function drawDecos(layer) {
  for (const o of DECO) if (o.layer === layer && decoOn(o.id) && (!o.only || o.only())) {
    g.save();
    g.strokeStyle = 'rgba(70,55,40,.55)'; g.lineWidth = 1.3; g.lineJoin = 'round'; g.lineCap = 'round';
    if (!o.raw) { const [x, y] = o.at(), k = sc * (o.k || 1.2); g.translate(x, y); g.scale(k, k); }
    o.d(); g.restore();
  }
}
// lamps, lanterns and the observatory light up after dark
function drawDecoGlow(n) {
  if (n < 0.25) return;
  const a = Math.min(1, (n - 0.25) / 0.5);
  const glow = (x, y, r, al, col = '255,206,120') => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${col},${al})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  g.save(); g.globalCompositeOperation = 'lighter';
  if (decoOn('lamp')) {
    const [x, y] = DECO.find(o => o.id === 'lamp').at(), k = sc * 1.2;
    glow(x, y - 62 * k, 34 * k, 0.55 * a); glow(x, y - 4 * k, 30 * k, 0.22 * a);
  }
  if (decoOn('aurora')) {
    const o = DECO_BY.aurora, [x, y] = o.at(), k = sc * o.k;
    glow(x, y - 30 * k, 30 * k, 0.6 * a, auroraCol());
  }
  if (decoOn('stars')) for (const p of starPts()) glow(p.x, p.y, 9 * sc, 0.55 * a * (0.6 + 0.4 * Math.sin(clock * 3 + p.i)), '255,230,140');
  if (decoOn('lantern')) for (const p of lanternPts().pts) glow(p.x, p.y + 4 * sc, 16 * sc, 0.5 * a, '255,150,100');
  if (decoOn('star')) {
    const o = DECO.find(d => d.id === 'star'), [x, y] = o.at(), k = sc * o.k;
    glow(x, y - 22 * k, 14 * k, 0.5 * a, '200,220,255');
    const tw = 0.5 + Math.sin(clock * 3) * 0.5; // starlight caught by the telescope
    glow(x + 15 * k, y - 46 * k, 10 * k, 0.6 * a * tw, '230,240,255');
  }
  g.restore();
}
const sway = (sp, ph = 0) => Math.sin(clock * sp + ph) + windDir * AI.wind * 1.5;
const FLOWERS = { spring: ['#f4a6c0', '#fff4f6', '#f7d06a'], summer: ['#e8584a', '#f2b64a', '#9b7fd1'], autumn: ['#e89a3c', '#d9694f', '#f2c94c'] };
function drawFlowerBed() {
  const s = season();
  g.fillStyle = 'rgba(60,90,40,.18)'; g.beginPath(); g.ellipse(0, 2, 28, 5, 0, 0, 6.283); g.fill();
  inkPath('#a8794e', () => g.ellipse(0, -3, 25, 7, 0, 0, 6.283));
  g.fillStyle = '#6b4a32'; g.beginPath(); g.ellipse(0, -4, 21, 4.6, 0, 0, 6.283); g.fill();
  if (s === 'winter') { // asleep under the snow, a few holly berries poking out
    inkPath('#fbfdff', () => { g.moveTo(-22, -4); g.quadraticCurveTo(-10, -13, 0, -10); g.quadraticCurveTo(12, -14, 22, -4); g.closePath(); });
    g.strokeStyle = '#4f7a46';
    for (const x of [-9, 6]) { g.beginPath(); g.moveTo(x, -10); g.lineTo(x - 3, -15); g.moveTo(x, -10); g.lineTo(x + 3, -15); g.stroke(); }
    g.fillStyle = '#d6453a'; for (const [x, y] of [[-9, -11], [-7, -12], [6, -11], [8, -12]]) { g.beginPath(); g.arc(x, y, 1.6, 0, 6.283); g.fill(); }
    return;
  }
  const cols = FLOWERS[s];
  for (let j = 0; j < 7; j++) {
    const x = -16 + j * 5.3, h = 9 + ((j * 5) % 4) * 2, a = sway(1.6, j) * 0.06, tx = x + Math.sin(a) * h, ty = -5 - h;
    g.strokeStyle = '#5f8a4a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, -5); g.quadraticCurveTo(x, -5 - h * 0.6, tx, ty); g.stroke();
    if (j % 2) { g.fillStyle = '#7fae5c'; g.beginPath(); g.ellipse(x + 2, -8, 2.6, 1.2, -0.5, 0, 6.283); g.fill(); }
    g.fillStyle = cols[j % 3];
    for (let p = 0; p < 5; p++) { const r = p * 1.2566; g.beginPath(); g.arc(tx + Math.cos(r) * 2.3, ty + Math.sin(r) * 2.3, 1.9, 0, 6.283); g.fill(); }
    g.fillStyle = s === 'autumn' ? '#8a4a20' : '#f7d06a'; g.beginPath(); g.arc(tx, ty, 1.4, 0, 6.283); g.fill();
  }
  g.strokeStyle = 'rgba(70,55,40,.55)'; g.lineWidth = 1.3;
}
function drawScarecrow() {
  const win = season() === 'winter';
  g.rotate(sway(1.1) * 0.035);
  g.lineWidth = 1.3;
  inkPath('#9a6a4a', () => g.rect(-1.6, -50, 3.2, 52));
  inkPath('#9a6a4a', () => g.rect(-19, -38, 38, 3));
  // shirt and sleeves, a yellow patch, straw sticking out of the cuffs
  inkPath('#d9694f', () => { g.moveTo(-9, -40); g.lineTo(9, -40); g.lineTo(7, -20); g.lineTo(-7, -20); g.closePath(); });
  inkPath('#d9694f', () => g.rect(-17, -40, 9, 7));
  inkPath('#d9694f', () => g.rect(8, -40, 9, 7));
  inkPath('#f2c94c', () => g.rect(1, -32, 4.5, 4.5));
  g.strokeStyle = '#d9b25a';
  for (const sx of [-1, 1]) for (const dy of [-3, 0, 3]) { g.beginPath(); g.moveTo(sx * 17, -37); g.lineTo(sx * 21.5, -37 + dy); g.stroke(); }
  for (const dx of [-4, 0, 4]) { g.beginPath(); g.moveTo(dx, -20); g.lineTo(dx * 1.3, -15); g.stroke(); }
  g.strokeStyle = 'rgba(70,55,40,.55)';
  inkPath('#f0dcb4', () => g.arc(0, -46, 6, 0, 6.283));
  g.fillStyle = '#5a4636'; g.beginPath(); g.arc(-2.2, -47, 0.9, 0, 6.283); g.arc(2.2, -47, 0.9, 0, 6.283); g.fill();
  g.beginPath(); g.moveTo(-2.5, -43.5); g.quadraticCurveTo(0, -42, 2.5, -43.5); g.stroke();
  inkPath('#d9b25a', () => g.ellipse(0, -51, 11, 2.6, 0, 0, 6.283));
  inkPath('#c79a40', () => { g.moveTo(-6, -51); g.quadraticCurveTo(-5, -58, 0, -58); g.quadraticCurveTo(5, -58, 6, -51); g.closePath(); });
  if (win) inkPath('#fbfdff', () => { g.moveTo(-10, -52); g.quadraticCurveTo(-4, -61, 0, -59); g.quadraticCurveTo(5, -61, 10, -52); g.closePath(); });
  else { g.fillStyle = '#e8584a'; g.fillRect(-5.5, -53.5, 11, 2); }
  // now and then a little bird stops on the arm
  if (Math.sin(clock * 0.21) > 0.55) {
    const hop = Math.max(0, Math.sin(clock * 5)) * 1.5;
    g.save(); g.translate(13, -39 - hop);
    inkPath(win ? '#d6453a' : '#6a8fb8', () => g.ellipse(0, -3, 4, 3, 0, 0, 6.283));
    inkPath(win ? '#d6453a' : '#6a8fb8', () => g.arc(3, -6, 2.3, 0, 6.283));
    g.fillStyle = '#f2b64a'; g.beginPath(); g.moveTo(5, -6.5); g.lineTo(7.5, -5.8); g.lineTo(5, -5); g.fill();
    g.restore();
  }
}
function drawChime() {
  inkPath('#9a6a4a', () => g.rect(-2, -52, 4, 54));
  inkPath('#9a6a4a', () => g.rect(-2, -52, 22, 3));
  inkPath('#4f7fae', () => { g.moveTo(9, -45); g.quadraticCurveTo(15, -53, 21, -45); g.closePath(); });
  // tubes swing on their strings; the more wind, the livelier
  const amp = 0.08 + AI.wind * 0.35 + AI.storm * 0.2;
  [[11, 12], [13.5, 16], [16, 19], [18.5, 14]].forEach(([x, len], i) => {
    const a = Math.sin(clock * (2.2 + i * 0.37) + i * 1.7) * amp + windDir * AI.wind * 0.15;
    g.save(); g.translate(x, -45); g.rotate(a);
    g.strokeStyle = 'rgba(70,55,40,.45)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 4); g.stroke();
    g.lineWidth = 1; g.strokeStyle = 'rgba(70,55,40,.5)';
    inkPath(['#d8e4ec', '#f2d9a0', '#d8e4ec', '#f2d9a0'][i], () => g.rect(-1.1, 4, 2.2, len));
    g.restore();
  });
  const a = Math.sin(clock * 1.7) * amp * 1.6 + windDir * AI.wind * 0.3;
  g.save(); g.translate(15, -45); g.rotate(a);
  g.strokeStyle = 'rgba(70,55,40,.45)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 24); g.stroke();
  g.lineWidth = 1; g.strokeStyle = 'rgba(70,55,40,.5)';
  inkPath('#e8584a', () => g.rect(-2.5, 24, 5, 10));
  g.restore();
}
function drawSnowman() {
  g.fillStyle = 'rgba(60,80,110,.16)'; g.beginPath(); g.ellipse(0, 1, 15, 3.5, 0, 0, 6.283); g.fill();
  g.strokeStyle = '#7a5a3e'; g.lineWidth = 1.4;
  const w = sway(1.3) * 0.08;
  g.beginPath(); g.moveTo(-7, -27); g.lineTo(-17, -33 + w * 20); g.moveTo(-14, -31 + w * 16); g.lineTo(-17, -28); g.stroke();
  g.beginPath(); g.moveTo(7, -27); g.lineTo(17, -34 - w * 20); g.moveTo(14, -32 - w * 16); g.lineTo(18, -36); g.stroke();
  g.strokeStyle = 'rgba(70,80,100,.45)'; g.lineWidth = 1.2;
  inkPath('#fbfdff', () => g.arc(0, -10, 11, 0, 6.283));
  inkPath('#fbfdff', () => g.arc(0, -26, 8, 0, 6.283));
  inkPath('#fbfdff', () => g.arc(0, -38.5, 6.2, 0, 6.283));
  g.fillStyle = '#3b3530';
  for (const y of [-29, -24, -14, -8]) { g.beginPath(); g.arc(0, y, 1.1, 0, 6.283); g.fill(); }
  g.beginPath(); g.arc(-2.2, -40, 0.95, 0, 6.283); g.arc(2.2, -40, 0.95, 0, 6.283); g.fill();
  g.fillStyle = '#ee8a3a'; g.beginPath(); g.moveTo(0, -38.6); g.lineTo(6.5, -37.4); g.lineTo(0, -36.6); g.fill();
  // red scarf whose tail flaps in the wind, and a little bucket hat
  g.strokeStyle = 'rgba(70,55,40,.5)'; g.lineWidth = 1;
  inkPath('#d6453a', () => g.ellipse(0, -33, 7, 2.4, 0, 0, 6.283));
  inkPath('#d6453a', () => { g.moveTo(3, -33); g.lineTo(5 + w * 30, -25); g.lineTo(8 + w * 30, -26); g.lineTo(6, -33); g.closePath(); });
  inkPath('#4f7fae', () => { g.moveTo(-5, -43); g.lineTo(5, -43); g.lineTo(4, -50); g.lineTo(-4, -50); g.closePath(); });
  inkPath('#4f7fae', () => g.rect(-7, -44, 14, 2));
}
function drawLamp() {
  g.fillStyle = 'rgba(60,90,40,.18)'; g.beginPath(); g.ellipse(0, 1, 9, 2.5, 0, 0, 6.283); g.fill();
  const lit = night() > 0.25;
  inkPath('#4a4a56', () => g.rect(-4, -5, 8, 5));
  inkPath('#4a4a56', () => g.rect(-1.5, -56, 3, 52));
  inkPath('#4a4a56', () => { g.moveTo(-5.5, -56); g.lineTo(5.5, -56); g.lineTo(4, -59); g.lineTo(-4, -59); g.closePath(); });
  inkPath(lit ? '#ffe8a0' : '#f3ead0', () => { g.moveTo(-4, -59); g.lineTo(4, -59); g.lineTo(5.5, -68); g.lineTo(-5.5, -68); g.closePath(); });
  inkPath('#4a4a56', () => { g.moveTo(-7, -68); g.lineTo(7, -68); g.lineTo(0, -74); g.closePath(); });
  inkPath('#4a4a56', () => g.arc(0, -75, 1.4, 0, 6.283));
  if (season() === 'winter') inkPath('#fbfdff', () => { g.moveTo(-7, -68); g.quadraticCurveTo(0, -76, 7, -68); g.closePath(); });
}
function drawPond() {
  const win = season() === 'winter';
  inkPath('rgba(150,140,120,.6)', () => g.ellipse(0, 0, 36, 10, 0, 0, 6.283));
  g.fillStyle = win ? '#e4f0f7' : '#8cc4de'; g.beginPath(); g.ellipse(0, 0, 32, 8, 0, 0, 6.283); g.fill();
  g.fillStyle = win ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.4)';
  const sh = Math.sin(clock * 0.9) * 6;
  g.beginPath(); g.ellipse(-8 + sh, -2, 10, 1.2, 0, 0, 6.283); g.fill();
  if (win) { // frozen, with skate marks
    g.strokeStyle = 'rgba(120,150,170,.5)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-18, 2); g.quadraticCurveTo(0, -4, 16, 3); g.moveTo(-10, 4); g.quadraticCurveTo(4, -1, 20, 0); g.stroke();
  } else {
    const r = (clock % 3) / 3; // a ripple spreading now and then
    g.strokeStyle = `rgba(255,255,255,${0.6 * (1 - r)})`; g.lineWidth = 0.9;
    g.beginPath(); g.ellipse(10, 1, 3 + r * 10, 1 + r * 2.5, 0, 0, 6.283); g.stroke();
    g.strokeStyle = 'rgba(70,90,50,.4)'; g.lineWidth = 0.8;
    for (const [x, y, s] of [[-16, 2, 1], [-4, 4, 0.8], [17, -2, 0.9]]) inkPath('#7fae5c', () => g.ellipse(x, y, 4.5 * s, 1.8 * s, 0, 0.4, 6.0));
    if (season() !== 'autumn') { g.fillStyle = '#f4a6c0'; g.beginPath(); g.arc(-16, 1, 1.6, 0, 6.283); g.fill(); }
  }
  // reeds and stones round the edge
  g.strokeStyle = win ? '#9a8a6a' : '#5f8a4a'; g.lineWidth = 1.1;
  for (const [x, h] of [[-34, 11], [-31, 15], [-28, 9]]) { g.beginPath(); g.moveTo(x, 2); g.quadraticCurveTo(x + sway(1.4, x) * 1.2, 2 - h / 2, x + sway(1.4, x) * 2, 2 - h); g.stroke(); }
  g.strokeStyle = 'rgba(70,55,40,.4)'; g.lineWidth = 0.8;
  for (const [x, y, r] of [[26, 7, 3], [31, 4, 2.4], [-22, 8, 2.6]]) inkPath('#c9c0b0', () => g.ellipse(x, y, r * 1.4, r, 0, 0, 6.283));
}
function drawBridge() {
  const win = season() === 'winter';
  // a little stream running across, with stepping stones coming down to the village
  const sg = g.createLinearGradient(-52, 0, 52, 0), sc0 = win ? '228,240,247' : '140,196,222'; // fades out at both ends
  sg.addColorStop(0, `rgba(${sc0},0)`); sg.addColorStop(0.25, `rgba(${sc0},1)`); sg.addColorStop(0.75, `rgba(${sc0},1)`); sg.addColorStop(1, `rgba(${sc0},0)`);
  g.fillStyle = sg;
  g.beginPath(); g.moveTo(-50, -3); g.quadraticCurveTo(0, -9, 50, -2); g.lineTo(50, 6); g.quadraticCurveTo(0, 1, -50, 5); g.closePath(); g.fill();
  if (!win) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 0.9; const f = (clock * 12) % 30;
    for (const x of [-34 + f, -4 + f, 26 + f]) if (x < 36) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 5, -0.4); g.stroke(); } }
  g.strokeStyle = 'rgba(70,55,40,.4)'; g.lineWidth = 0.8;
  for (const [x, y, r] of [[4, 12, 4], [-3, 20, 4.4], [5, 29, 4.8], [-2, 39, 5.2]]) inkPath(win ? '#e8edf1' : '#cfc6b4', () => g.ellipse(x, y, r * 1.5, r * 0.6, 0, 0, 6.283));
  g.strokeStyle = 'rgba(70,55,40,.55)'; g.lineWidth = 1.2;
  inkPath('#d8cfbd', () => { g.moveTo(-20, 4); g.quadraticCurveTo(0, -18, 20, 4); g.lineTo(15, 4); g.quadraticCurveTo(0, -9, -15, 4); g.closePath(); });
  g.strokeStyle = 'rgba(70,55,40,.35)';
  for (const x of [-10, -3, 4, 11]) { g.beginPath(); g.moveTo(x, -8 + Math.abs(x) * 0.35); g.lineTo(x, -3 + Math.abs(x) * 0.5); g.stroke(); }
  g.strokeStyle = 'rgba(70,55,40,.55)';
  g.beginPath(); g.moveTo(-19, -1); g.quadraticCurveTo(0, -24, 19, -1); g.stroke();
  for (const x of [-17, 0, 17]) { g.beginPath(); g.moveTo(x, x ? -3 : -11.5); g.lineTo(x, x ? 2 : -7); g.stroke(); }
  if (win) inkPath('#fbfdff', () => { g.moveTo(-19, 2); g.quadraticCurveTo(0, -20, 19, 2); g.quadraticCurveTo(0, -17, -19, 2); g.closePath(); });
}
// one big tree that dresses for every season
const TREE = { spring: ['#f6c4d4', '#f4a6c0', '#fde8ef'], summer: ['#7fb86a', '#5f9e52', '#9acb7e'], autumn: ['#e8963c', '#d9694f', '#f2c14c'] };
function drawTree() {
  const s = season(), w = sway(0.8) * 0.015;
  g.fillStyle = 'rgba(60,90,40,.15)'; g.beginPath(); g.ellipse(0, 1, 30, 5, 0, 0, 6.283); g.fill();
  g.rotate(w);
  inkPath('#8a6448', () => { g.moveTo(-5, 0); g.quadraticCurveTo(-3, -22, -4, -40); g.lineTo(4, -40); g.quadraticCurveTo(3, -22, 6, 0); g.closePath(); });
  g.strokeStyle = '#8a6448'; g.lineWidth = 2.4;
  for (const [x1, y1, x2, y2] of [[-2, -32, -18, -50], [2, -34, 19, -52], [0, -40, -4, -62], [1, -40, 9, -64]]) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  g.strokeStyle = 'rgba(70,55,40,.4)'; g.lineWidth = 1;
  const blobs = [[-18, -52, 15], [18, -54, 15], [0, -64, 18], [-8, -46, 12], [10, -44, 12], [-24, -42, 9], [24, -44, 9]];
  if (s === 'winter') { // bare branches holding snow
    g.strokeStyle = '#8a6448'; g.lineWidth = 1.4;
    for (const [x, y] of [[-18, -50], [19, -52], [-4, -62], [9, -64]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y - 8); g.moveTo(x, y); g.lineTo(x + 6, y - 9); g.stroke(); }
    g.fillStyle = '#fbfdff';
    for (const [x, y, r] of [[-18, -51, 4], [19, -53, 4], [-4, -63, 3.5], [9, -65, 3.5], [-24, -58, 2.5], [25, -61, 2.5]]) { g.beginPath(); g.ellipse(x, y, r * 1.4, r * 0.7, 0, 3.14, 6.283); g.fill(); }
    return;
  }
  const c = TREE[s];
  blobs.forEach(([x, y, r], i) => inkPath(c[i % 3], () => g.arc(x, y, r, 0, 6.283)));
  g.fillStyle = s === 'summer' ? '#e8584a' : s === 'spring' ? '#fff' : '#b5532a';
  for (const [x, y] of [[-14, -56], [12, -58], [2, -70], [-6, -46], [16, -46], [-22, -44]]) { g.beginPath(); g.arc(x, y, s === 'autumn' ? 1.2 : 1.7, 0, 6.283); g.fill(); }
  if (s !== 'summer') { // a few petals or leaves drifting down
    g.fillStyle = s === 'spring' ? '#f4a6c0' : '#d9694f';
    for (let j = 0; j < 3; j++) { const t = (clock * 0.25 + j / 3) % 1, x = -14 + j * 13 + Math.sin(clock * 2 + j) * 5 + t * 10;
      g.globalAlpha = 1 - t; g.beginPath(); g.ellipse(x, -40 + t * 40, 2, 1, t * 6, 0, 6.283); g.fill(); }
    g.globalAlpha = 1;
  }
}
function drawObservatory() {
  const lit = night() > 0.25;
  g.fillStyle = 'rgba(60,90,40,.15)'; g.beginPath(); g.ellipse(0, 1, 20, 4, 0, 0, 6.283); g.fill();
  inkPath('#e6dccb', () => { g.moveTo(-14, 0); g.lineTo(14, 0); g.lineTo(12, -22); g.lineTo(-12, -22); g.closePath(); });
  g.strokeStyle = 'rgba(70,55,40,.25)';
  for (const y of [-7, -14]) { g.beginPath(); g.moveTo(-13 + y * -0.1, y); g.lineTo(13 + y * 0.1, y); g.stroke(); }
  g.strokeStyle = 'rgba(70,55,40,.55)';
  inkPath('#9a6a4a', () => { g.moveTo(-3.5, 0); g.lineTo(-3.5, -8); g.quadraticCurveTo(0, -11, 3.5, -8); g.lineTo(3.5, 0); g.closePath(); });
  inkPath(lit ? '#ffe6a0' : '#a9cde6', () => g.arc(0, -16, 2.8, 0, 6.283));
  inkPath('#6f86b4', () => { g.moveTo(-13, -22); g.quadraticCurveTo(-13, -38, 0, -38); g.quadraticCurveTo(13, -38, 13, -22); g.closePath(); });
  inkPath('#4b5f8a', () => { g.moveTo(-1.5, -37.5); g.lineTo(3.5, -37); g.lineTo(5, -23); g.lineTo(0, -23); g.closePath(); });
  // the telescope peeks out and slowly sweeps the sky
  g.save(); g.translate(2, -32); g.rotate(-0.75 + Math.sin(clock * 0.15) * 0.25);
  inkPath('#c9a24a', () => g.rect(0, -2.2, 17, 4.4));
  inkPath('#8a6a2a', () => g.rect(15, -3, 3.5, 6));
  g.restore();
  if (season() === 'winter') inkPath('#fbfdff', () => { g.moveTo(-12, -28); g.quadraticCurveTo(-11, -39, 0, -39); g.quadraticCurveTo(-6, -33, -12, -28); g.closePath(); });
}
// a soft rainbow that always arches over the village, behind the hills and the clouds
function drawArch() {
  const cx = W * 0.5, cy = gT + 8 * sc, r = Math.min(W * 0.38, (gT - skyTop) * 0.8), n = night();
  const a = (0.24 + Math.sin(clock * 0.6) * 0.04) * (1 - n * 0.6);
  // thin pastel bands that fade out before they reach the hills
  [[232, 88, 74], [242, 154, 74], [242, 210, 74], [124, 192, 106], [90, 154, 214], [138, 106, 200]].forEach((col, j) => {
    const rr = r - j * 4.2 * sc, gr = g.createLinearGradient(0, cy - rr, 0, cy);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.6, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.strokeStyle = gr; g.lineWidth = 4.4 * sc;
    g.beginPath(); g.arc(cx, cy, rr, Math.PI, 0); g.stroke();
  });
  // a few sparkles drifting along the bow
  g.fillStyle = 'rgba(255,255,255,.85)';
  for (let j = 0; j < 4; j++) {
    const t2 = 0.15 + ((clock * 0.04 + j / 4) % 1) * 0.7, ang = Math.PI + t2 * Math.PI, rr = r - 10 * sc, s = (1 - Math.abs(t2 - 0.5) * 2) * 2.4 * sc;
    g.beginPath(); g.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, s, 0, 6.283); g.fill();
  }
}
// the gloom buster's flag: a grumpy cloud with a star stamped on it, flying behind the cottage
function drawFlag() {
  g.scale(-1, 1); // flies to the left, away from the cottage's wish bubble
  g.fillStyle = 'rgba(60,90,40,.15)'; g.beginPath(); g.ellipse(0, 1, 8, 2, 0, 0, 6.283); g.fill();
  inkPath('#8a6448', () => g.rect(-1.3, -52, 2.6, 52));
  inkPath('#f2c94c', () => g.arc(0, -53, 2.4, 0, 6.283));
  const wv = (x, y) => [x, y + Math.sin(clock * 4 - x * 0.25) * (1.2 + AI.wind * 2) * (x / 26)];
  const pts = [[1, -50], [27, -50], [27, -34], [1, -34]].map(([x, y]) => wv(x, y));
  inkPath('#5b6fb0', () => { g.moveTo(...pts[0]); g.quadraticCurveTo(...wv(14, -51), ...pts[1]); g.lineTo(...pts[2]); g.quadraticCurveTo(...wv(14, -35), ...pts[3]); g.closePath(); });
  const [fx, fy] = wv(13, -42);
  g.fillStyle = '#7d7f93'; g.beginPath(); g.arc(fx - 3, fy, 3.2, 0, 6.283); g.arc(fx + 1, fy - 1.6, 3.8, 0, 6.283); g.arc(fx + 4.5, fy + 0.3, 3, 0, 6.283); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 0.8;
  g.beginPath(); g.moveTo(fx - 2, fy - 1); g.lineTo(fx, fy); g.moveTo(fx + 3, fy - 1); g.lineTo(fx + 1, fy); g.stroke();
  g.fillStyle = '#f2c94c'; g.beginPath();
  for (let k = 0; k < 10; k++) { const r = k % 2 ? 1.6 : 3.6, an = -Math.PI / 2 + k * Math.PI / 5; g.lineTo(fx + 8 + Math.cos(an) * r, fy - 4 + Math.sin(an) * r); }
  g.fill();
}
// the victory banner: a tall swallowtail pennant in crimson and gold with a crown, for beating the chaos cloud king
function drawVictory() {
  g.fillStyle = 'rgba(60,90,40,.15)'; g.beginPath(); g.ellipse(0, 1, 9, 2.2, 0, 0, 6.283); g.fill();
  inkPath('#7a5a3a', () => g.rect(-1.4, -66, 2.8, 66));
  inkPath('#f2c94c', () => { g.moveTo(0, -73); g.lineTo(3, -67); g.lineTo(-3, -67); g.closePath(); });
  const wv = (x, y) => [x, y + Math.sin(clock * 3.5 - x * 0.2) * (1.4 + AI.wind * 2) * (x / 30)];
  const p = [[1, -64], [34, -62], [26, -53], [34, -44], [1, -42]].map(([x, y]) => wv(x, y));
  inkPath('#b8282f', () => { g.moveTo(...p[0]); g.quadraticCurveTo(...wv(17, -65), ...p[1]); g.lineTo(...p[2]); g.lineTo(...p[3]); g.quadraticCurveTo(...wv(17, -42), ...p[4]); g.closePath(); });
  g.strokeStyle = '#f2c94c'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(...wv(2, -61.5)); g.quadraticCurveTo(...wv(17, -63), ...wv(30, -60.5)); g.moveTo(...wv(2, -44.5)); g.quadraticCurveTo(...wv(17, -44.5), ...wv(30, -46)); g.stroke();
  const [cx, cy] = wv(14, -53); // the crown
  g.fillStyle = '#f2c94c'; g.strokeStyle = '#a8700c'; g.lineWidth = 0.8; g.beginPath();
  g.moveTo(cx - 6, cy + 3.5); g.lineTo(cx - 6, cy - 2); g.lineTo(cx - 3, cy + 0.5); g.lineTo(cx, cy - 4); g.lineTo(cx + 3, cy + 0.5); g.lineTo(cx + 6, cy - 2); g.lineTo(cx + 6, cy + 3.5); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(cx, cy + 1.5, 1, 0, 6.283); g.fill();
  const tw = Math.max(0, Math.sin(clock * 2.2)); if (tw > 0.6) sparkle(...wv(30, -60), 2.6 * tw, '#fff4c2');
}
// the weather master's stone lantern, its light slowly turning through aurora colours
const auroraCol = () => { const p = clock * 0.35; return [Math.round(110 + 60 * Math.sin(p + 2)), Math.round(200 + 50 * Math.sin(p)), Math.round(190 + 60 * Math.sin(p + 4))].join(','); };
function drawAuroraLamp() {
  g.fillStyle = 'rgba(60,90,40,.15)'; g.beginPath(); g.ellipse(0, 1, 12, 2.6, 0, 0, 6.283); g.fill();
  inkPath('#cfc8ba', () => g.rect(-9, -4, 18, 4));
  inkPath('#cfc8ba', () => g.rect(-3.5, -20, 7, 16));
  inkPath('#cfc8ba', () => g.rect(-8, -23, 16, 3));
  inkPath('#cfc8ba', () => g.rect(-6, -35, 12, 12));
  inkPath(`rgb(${auroraCol()})`, () => g.rect(-3.5, -33, 7, 8));
  inkPath('#b7ae9e', () => { g.moveTo(-12, -35); g.lineTo(12, -35); g.lineTo(4, -42); g.lineTo(-4, -42); g.closePath(); });
  inkPath('#b7ae9e', () => g.arc(0, -43.5, 2.2, 0, 6.283));
  if (season() === 'winter') inkPath('#fbfdff', () => { g.moveTo(-11, -36); g.quadraticCurveTo(0, -44, 11, -36); g.closePath(); });
}
// the combo star's chime: little gold stars hanging from the cottage's eave
function starPts() {
  const x0 = lotX(1) - 24 * sc, y0 = baseY - (34 + lotLv(1) * 9) * sc;
  return [[-5, 14], [0, 22], [5, 17]].map(([dx, len], i) => {
    const a = Math.sin(clock * (1.8 + i * 0.4) + i) * (0.1 + AI.wind * 0.3) + windDir * AI.wind * 0.2;
    return { i, sx: x0 + dx * sc, sy: y0, x: x0 + dx * sc + Math.sin(a) * len * sc, y: y0 + Math.cos(a) * len * sc };
  });
}
function drawStarChime() {
  const x0 = lotX(1) - 24 * sc, y0 = baseY - (34 + lotLv(1) * 9) * sc;
  g.strokeStyle = 'rgba(70,55,40,.55)'; g.lineWidth = 1.2 * sc;
  g.beginPath(); g.moveTo(x0 - 7 * sc, y0 + 1 * sc); g.lineTo(x0 + 7 * sc, y0 + 1 * sc); g.stroke();
  for (const p of starPts()) {
    g.strokeStyle = 'rgba(70,55,40,.4)'; g.lineWidth = 0.8 * sc;
    g.beginPath(); g.moveTo(p.sx, p.sy + 1 * sc); g.lineTo(p.x, p.y); g.stroke();
    g.save(); g.translate(p.x, p.y + 3 * sc); g.rotate(Math.sin(clock * 2 + p.i) * 0.3); g.scale(sc, sc);
    g.strokeStyle = 'rgba(150,100,20,.7)'; g.lineWidth = 0.8;
    inkPath(p.i === 1 ? '#ffd65a' : '#f2c94c', () => { for (let k = 0; k < 10; k++) { const r = k % 2 ? 1.8 : 4.2, an = -Math.PI / 2 + k * Math.PI / 5; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.closePath(); });
    g.restore();
  }
}
// the cloud rush trophy: a gold cup on a stone plinth, catching the light now and then
function drawCup() {
  g.fillStyle = 'rgba(60,90,40,.18)'; g.beginPath(); g.ellipse(0, 1, 11, 2.6, 0, 0, 6.283); g.fill();
  inkPath('#cfc8ba', () => g.rect(-8, -9, 16, 9));
  inkPath('#b7ae9e', () => g.rect(-9.5, -11, 19, 2.5));
  g.strokeStyle = 'rgba(150,100,20,.75)';
  inkPath('#e0a92e', () => g.rect(-4.5, -14, 9, 3));
  inkPath('#e0a92e', () => g.rect(-1.5, -19, 3, 5));
  g.lineWidth = 1.6; g.beginPath(); g.arc(-8, -26, 3.4, Math.PI * 0.5, Math.PI * 1.5); g.stroke(); g.beginPath(); g.arc(8, -26, 3.4, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
  g.lineWidth = 1.1;
  inkPath('#f2c94c', () => { g.moveTo(-8, -31); g.lineTo(8, -31); g.quadraticCurveTo(8, -19, 0, -19); g.quadraticCurveTo(-8, -19, -8, -31); g.closePath(); });
  g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(-5.5, -29.5, 1.6, 7);
  g.strokeStyle = 'rgba(150,100,20,.7)'; g.lineWidth = 0.9; // two little chevrons, the rush's sign
  g.beginPath(); g.moveTo(-3, -28); g.lineTo(0, -25.5); g.lineTo(-3, -23); g.moveTo(1, -28); g.lineTo(4, -25.5); g.lineTo(1, -23); g.stroke();
  const tw = Math.max(0, Math.sin(clock * 1.3)) ** 8; // a glint every few seconds
  if (tw > 0.05) { g.strokeStyle = `rgba(255,255,255,${tw})`; g.lineWidth = 1; g.beginPath(); g.moveTo(5, -34); g.lineTo(5, -28); g.moveTo(2, -31); g.lineTo(8, -31); g.stroke(); }
}
// a string of paper lanterns from the cottage's roof to the windmill, drawn in screen units
function lanternPts() {
  const x1 = lotX(1) + 22 * sc, y1 = baseY - (34 + lotLv(1) * 9) * sc - 4 * sc;
  const x2 = lotX(2) - 8 * sc, y2 = baseY - (56 + lotLv(2) * 6) * sc * 0.62;
  const cx = (x1 + x2) / 2, cy = Math.max(y1, y2) + 22 * sc;
  const pt = t => ({ x: (1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t * t * x2, y: (1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t * t * y2 });
  return { x1, y1, x2, y2, cx, cy, pts: [0.18, 0.38, 0.58, 0.78].map(pt) };
}
function drawLanterns() {
  const L2 = lanternPts(), k = sc;
  g.strokeStyle = 'rgba(70,55,40,.55)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(L2.x1, L2.y1); g.quadraticCurveTo(L2.cx, L2.cy, L2.x2, L2.y2); g.stroke();
  const cols = ['#e8584a', '#f2a03c', '#e8584a', '#f2a03c'];
  L2.pts.forEach((p, i) => {
    g.save(); g.translate(p.x, p.y); g.rotate(sway(1.8, i * 1.3) * 0.08); g.scale(k, k);
    g.lineWidth = 1; g.strokeStyle = 'rgba(70,55,40,.5)';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 2); g.stroke();
    inkPath(night() > 0.25 ? '#ffb070' : cols[i], () => g.ellipse(0, 7, 4.5, 5.5, 0, 0, 6.283));
    g.fillStyle = '#5a3a2a'; g.fillRect(-2.5, 1.5, 5, 1.5); g.fillRect(-2.5, 11.5, 5, 1.5);
    g.strokeStyle = '#f2c94c'; g.beginPath(); g.moveTo(0, 13); g.lineTo(0, 17); g.stroke();
    g.restore();
  });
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
  const fight = r.boss && boss, x = lotX(i), y = reqY(i), rad = 19 * sc + 4;
  const f = fight ? boss.left / boss.time : r.t / r.max, urgent = fight ? boss.left < 10 : r.t < 8; // a boss wish shows the fight's clock
  const a = Math.min(1, r.age / 0.5), pop = a < 1 ? 1 - Math.cos(a * Math.PI * 2.5) * (1 - a) : 1;
  g.save();
  g.translate(x, y + Math.sin(clock * 2 + i) * 2); g.rotate(urgent ? Math.sin(clock * 14) * 0.08 : 0); g.scale(pop, pop); g.translate(-x, -y);
  const leg = isLeg(r.type); // a legendary wish: a golden bubble with a glint going round
  if (leg) { const gl = g.createRadialGradient(x, y, rad * 0.6, x, y, rad * 1.9); gl.addColorStop(0, 'rgba(255,214,94,.55)'); gl.addColorStop(1, 'rgba(255,214,94,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(x, y, rad * 1.9, 0, 6.283); g.fill(); }
  g.fillStyle = leg ? 'rgba(255,246,220,.97)' : 'rgba(255,250,240,.95)'; g.strokeStyle = leg ? '#c9961c' : 'rgba(70,55,40,.5)'; g.lineWidth = leg ? 2 : 1.3;
  g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.moveTo(x - 6, y + rad - 2); g.lineTo(x, y + rad + 9); g.lineTo(x + 6, y + rad - 2); g.fill(); g.stroke();
  if (leg) { const a = clock * 2.2; sparkle(x + Math.cos(a) * (rad + 9), y + Math.sin(a) * (rad + 9), 3.2, '#f2c94c'); sparkle(x + Math.cos(a + 3.1) * (rad + 9), y + Math.sin(a + 3.1) * (rad + 9), 2.2, '#fff4c2'); }
  g.strokeStyle = urgent && Math.sin(clock * 10) > 0 ? '#c0392b' : T[r.type].d; g.lineWidth = 3.2; g.lineCap = 'round';
  g.beginPath(); g.arc(x, y, rad + 3.5, -1.5708, -1.5708 + 6.283 * f); g.stroke();
  glyph(r.type, x, y + 1, 22 * sc + 4, T[r.type].tc);
  if (r.boss) drawBossMark(i, x, y, rad);
  g.restore();
}

function drawCloud(c) {
  const k = T[c.type], bob = c.frozen > 0 ? 0 : Math.sin(clock * 1.3 + c.ph) * 2;
  g.save(); g.translate(c.x, c.y + bob);
  if (c.born && c.age < 1.2) { const s = 1 + 0.45 * Math.exp(-c.age * 5) * Math.cos(c.age * 16); g.scale(s, Math.max(0.4, 2 - s)); }
  else { const br = 1 + Math.sin(clock * 2 + c.ph) * 0.02; g.scale(br, 2 - br); }
  if (!c.born && c.age < 0.6) g.globalAlpha = c.age / 0.6;
  if (c.dim) g.globalAlpha *= 1 - c.dim * 0.45; // nobody can use it right now: fade it back
  g.fillStyle = 'rgba(60,80,100,.08)'; g.beginPath(); g.ellipse(0, c.r * 0.78, c.r * 1.2, c.r * 0.2, 0, 0, 6.283); g.fill();
  if (k.leg) drawLegHalo(c);
  for (const p of c.p) {
    const px = p[0] * c.r, py = p[1] * c.r, rr = p[2] * c.r;
    const gr = g.createRadialGradient(px - rr * 0.25, py - rr * 0.3, rr * 0.1, px, py, rr);
    gr.addColorStop(0, k.l); gr.addColorStop(0.72, k.c + 'ee'); gr.addColorStop(0.94, k.c + '99'); gr.addColorStop(1, k.c + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, rr, 0, 6.283); g.fill();
  }
  const al = g.globalAlpha;
  g.globalAlpha = 0.32 * al; g.strokeStyle = k.d; g.lineWidth = 1.6;
  for (const p of c.p) { g.beginPath(); g.arc(p[0] * c.r, p[1] * c.r, p[2] * c.r * 0.93, 3.4, 6.0); g.stroke(); }
  g.globalAlpha = al;
  if (c.type === 'rainbow') {
    ['#e8584a', '#f2b64a', '#7cc06a', '#5a9ad6'].forEach((col, j) => { g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.arc(0, c.r * 0.55, c.r * 0.9 - j * 3, 3.6, 5.8); g.stroke(); });
  }
  if (STARRY.includes(c.type)) { // twinkling stars inside the cloud
    g.fillStyle = c.type === 'moonbow' ? '#fff8d6' : '#fff4c2';
    for (let j = 0; j < 5; j++) {
      const tw = Math.max(0, Math.sin(clock * 3 + c.ph + j * 1.9)), s = 1.2 + tw * 2.4;
      const sx = Math.cos(j * 2.4 + c.ph) * c.r * 0.7, sy = Math.sin(j * 1.7 + c.ph) * c.r * 0.35 - c.r * 0.1;
      g.globalAlpha = (0.3 + tw * 0.7) * al;
      g.beginPath(); g.moveTo(sx, sy - s * 2); g.lineTo(sx + s * 0.5, sy); g.lineTo(sx, sy + s * 2); g.lineTo(sx - s * 0.5, sy); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(sx - s * 2, sy); g.lineTo(sx, sy + s * 0.5); g.lineTo(sx + s * 2, sy); g.lineTo(sx, sy - s * 0.5); g.closePath(); g.fill();
    }
    g.globalAlpha = al;
  }
  if (c.type === 'moonbow') {
    ['#c9b8f0', '#b8d4f5', '#c8f0e0', '#f5ecc0'].forEach((col, j) => { g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.arc(0, c.r * 0.55, c.r * 0.9 - j * 3, 3.6, 5.8); g.stroke(); });
  }
  if (k.leg) drawLegCloud(c, k, al);
  if (c.w) {
    g.strokeStyle = k.d; g.globalAlpha = 0.45; g.lineWidth = 1.5;
    for (let j = -1; j <= 1; j++) { const o = (clock * 30 + j * 13) % 14; g.beginPath(); g.moveTo(j * c.r * 0.4, c.r * 0.5 + o); g.lineTo(j * c.r * 0.4 - 1, c.r * 0.5 + o + 5); g.stroke(); }
    g.globalAlpha = 1;
  }
  glyph(c.type, 0, c.r * 0.06, c.r * 0.72, k.tc);
  if (c.frozen > 0) drawIce(c);
  g.restore();
}

/* ---------- legendary weathers: the cloud, and what the sky does when one is sent down ---------- */
// a four-pointed glint
function sparkle(x, y, s, col) {
  g.fillStyle = col; g.beginPath();
  g.moveTo(x, y - s * 2); g.quadraticCurveTo(x, y, x + s * 2, y); g.quadraticCurveTo(x, y, x, y + s * 2); g.quadraticCurveTo(x, y, x - s * 2, y); g.quadraticCurveTo(x, y, x, y - s * 2);
  g.fill();
}
const hash = n => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
function drawLegCloud(c, k, al) {
  const r = c.r;
  if (c.type === 'mirage') { // heat haze rippling through it, and a pale rainbow underneath
    g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 1.6;
    for (let j = 0; j < 3; j++) {
      const y0 = r * (0.02 + j * 0.16); g.globalAlpha = (0.5 - j * 0.1) * al; g.beginPath();
      for (let x = -r * 0.7; x <= r * 0.7; x += 4) g.lineTo(x, y0 + Math.sin(x * 0.12 + clock * 4 + j * 2) * 2.2);
      g.stroke();
    }
    g.globalAlpha = 0.6 * al;
    ['#e8584a', '#f2b64a', '#7cc06a', '#5a9ad6'].forEach((col, j) => { g.strokeStyle = col; g.lineWidth = 1.8; g.beginPath(); g.arc(0, r * 0.95, r * 0.62 - j * 2.4, 3.75, 5.67); g.stroke(); });
  }
  if (c.type === 'galaxy') { // a little milky way running through it
    g.save(); g.rotate(-0.35); g.globalAlpha = 0.85 * al;
    const gr = g.createLinearGradient(0, -r * 0.22, 0, r * 0.22);
    gr.addColorStop(0, 'rgba(255,190,240,0)'); gr.addColorStop(0.5, 'rgba(255,205,245,.55)'); gr.addColorStop(1, 'rgba(160,190,255,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r * 0.85, r * 0.22, 0, 0, 6.283); g.fill();
    g.fillStyle = '#fffaf0';
    for (let j = 0; j < 14; j++) { g.globalAlpha = (0.4 + 0.6 * Math.max(0, Math.sin(clock * 3 + j * 1.7))) * al;
      g.beginPath(); g.arc((hash(j + 1) - 0.5) * r * 1.5, (hash(j + 9) - 0.5) * r * 0.3, 0.7 + hash(j + 4) * 1.1, 0, 6.283); g.fill(); }
    g.restore();
  }
  if (c.type === 'diamond') { // little ice crystals turning and flashing every colour
    for (let j = 0; j < 8; j++) {
      const tw = Math.max(0, Math.sin(clock * 2.6 + j * 1.9 + c.ph)), x = (hash(j + 20) - 0.5) * r * 1.4, y = (hash(j + 30) - 0.5) * r * 0.7, s = (2 + hash(j + 40) * 3) * (0.6 + 0.5 * tw);
      g.globalAlpha = (0.55 + 0.45 * tw) * al; g.fillStyle = `hsl(${(clock * 80 + j * 47) % 360},80%,68%)`; g.strokeStyle = '#ffffff'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y - s * 1.5); g.lineTo(x + s, y); g.lineTo(x, y + s * 1.5); g.lineTo(x - s, y); g.closePath(); g.fill(); g.stroke();
      if (tw > 0.9) sparkle(x, y, 2.4, '#ffffff');
    }
  }
  if (c.type === 'neon') { // three silk ribbons flowing through it
    ['#ff86cc', '#b088ff', '#ffcf6e'].forEach((col, j) => {
      g.globalAlpha = 0.8 * al; g.strokeStyle = col; g.lineWidth = 3.2; g.lineCap = 'round'; g.beginPath();
      for (let x = -r * 0.8; x <= r * 0.8; x += 3) g.lineTo(x, r * (-0.16 + j * 0.16) + Math.sin(x * 0.09 + clock * 2.4 + j * 1.3) * r * 0.08);
      g.stroke();
    });
  }
  if (c.type === 'brocade') { // woven threads in silk colours, a gold weft and a rainbow hem
    const cols = ['#c0303a', '#e0a52a', '#2f5aa0', '#e0a52a', '#2e8a5a', '#e0a52a', '#7d3fb0'];
    g.lineWidth = 2.4;
    cols.forEach((col, j) => { const y = (j - 3) * r * 0.11, half = r * 0.78 * Math.sqrt(Math.max(0, 1 - (y / (r * 0.55)) ** 2));
      g.globalAlpha = 0.6 * al; g.strokeStyle = col; g.beginPath(); g.moveTo(-half, y); g.lineTo(half, y); g.stroke(); });
    g.globalAlpha = 0.45 * al; g.strokeStyle = '#fff2b8'; g.lineWidth = 1;
    for (let x = -r * 0.6; x <= r * 0.6; x += r * 0.15) { g.beginPath(); g.moveTo(x - r * 0.08, -r * 0.33); g.lineTo(x + r * 0.08, r * 0.33); g.stroke(); }
    g.globalAlpha = 0.7 * al;
    ['#e8584a', '#f2b64a', '#7cc06a', '#5a9ad6', '#8a6ac8'].forEach((col, j) => { g.strokeStyle = col; g.lineWidth = 1.8; g.beginPath(); g.arc(0, r * 0.95, r * 0.66 - j * 2.2, 3.75, 5.67); g.stroke(); });
  }
  // every legendary cloud: a breathing gold rim and three glints circling it
  g.globalAlpha = (0.55 + 0.25 * Math.sin(clock * 3 + c.ph)) * al; g.strokeStyle = '#f2c94c'; g.lineWidth = 2.4;
  for (const p of c.p) { g.beginPath(); g.arc(p[0] * r, p[1] * r, p[2] * r * 0.98, 3.3, 6.1); g.stroke(); }
  for (let j = 0; j < 3; j++) {
    const a = clock * 1.2 + j * 2.094 + c.ph, z = Math.sin(a);
    g.globalAlpha = (0.55 + 0.45 * z) * al;
    sparkle(Math.cos(a) * r * 1.12, z * r * 0.5 - r * 0.05, 1.8 + z * 0.9, j ? '#fff4c2' : '#f2c94c');
  }
  g.globalAlpha = al;
}
// the mirage: a far-off town drawn once as a silhouette (again after a resize), then shown in rippling slices above the hills
function mirageTown() {
  const h = Math.round(110 * sc), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * DPR)); c.height = Math.max(1, Math.round(h * DPR));
  const x = c.getContext('2d'), r = rng('mirage'); x.scale(DPR, DPR); x.fillStyle = '#000';
  for (let px = W * 0.06; px < W * 0.94;) {
    const kind = r(), w = (18 + r() * 26) * sc, bh = (28 + r() * 48) * sc;
    if (kind < 0.35) { // domed house with a little finial
      x.fillRect(px, h - bh * 0.6, w, bh * 0.6); x.beginPath(); x.arc(px + w / 2, h - bh * 0.6 + 1, w / 2, Math.PI, 0); x.fill();
      x.fillRect(px + w / 2 - 1, h - bh * 0.6 - w / 2 - 7 * sc, 2, 8 * sc);
    } else if (kind < 0.6) { // slim tower with a pointed roof
      const tw = w * 0.5; x.fillRect(px, h - bh, tw, bh);
      x.beginPath(); x.moveTo(px - 2, h - bh); x.lineTo(px + tw / 2, h - bh - 16 * sc); x.lineTo(px + tw + 2, h - bh); x.fill();
    } else if (kind < 0.8) { // palm tree
      const tx = px + w / 2, ty = h - bh * 0.75; x.fillRect(tx - 1.5, ty, 3, bh * 0.75);
      for (let k = 0; k < 6; k++) { const a = 3.4 + k * 0.52; x.beginPath(); x.ellipse(tx + Math.cos(a) * 8 * sc, ty + Math.sin(a) * 3 * sc + 3, 10 * sc, 2.4 * sc, a, 0, 6.283); x.fill(); }
    } else { // long wall with arches
      const ww = w * 1.5, wh = bh * 0.38; x.fillRect(px, h - wh, ww, wh);
      x.globalCompositeOperation = 'destination-out';
      for (let ax = px + 5 * sc; ax < px + ww - 8 * sc; ax += 11 * sc) { x.beginPath(); x.arc(ax + 3 * sc, h - wh * 0.45, 3 * sc, Math.PI, 0); x.rect(ax, h - wh * 0.45, 6 * sc, wh * 0.45); x.fill(); }
      x.globalCompositeOperation = 'source-over';
    }
    px += w + (3 + r() * 12) * sc;
  }
  x.globalCompositeOperation = 'source-in';
  const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#b4785e'); gr.addColorStop(1, '#e9b88e');
  x.fillStyle = gr; x.fillRect(0, 0, W, h);
  return (mirC = { c, h });
}
// behind a legendary cloud: a warm glow and slowly turning rays of light
function drawLegHalo(c) {
  const r = c.r;
  g.save();
  const gl = g.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.1);
  gl.addColorStop(0, 'rgba(255,220,120,.55)'); gl.addColorStop(1, 'rgba(255,220,120,0)');
  g.fillStyle = gl; g.beginPath(); g.arc(0, 0, r * 2.1, 0, 6.283); g.fill();
  g.rotate(clock * 0.4 + c.ph);
  for (let j = 0; j < 10; j++) {
    g.rotate(0.6283); const len = r * (1.7 + 0.35 * Math.sin(clock * 2 + j * 1.3));
    const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, 'rgba(255,230,150,.5)'); gr.addColorStop(1, 'rgba(255,230,150,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(r * 0.3, -r * 0.09); g.lineTo(len, 0); g.lineTo(r * 0.3, r * 0.09); g.fill();
  }
  g.restore();
}
const legA = f => Math.max(0, Math.min(1, f.t / 1.2, (f.max - f.t) / 2));
// the sky while a legendary weather is out (drawn behind the village)
function drawLegSky() {
  for (const f of fx) {
    if (f.k !== 'leg') continue;
    const a = legA(f);
    g.save();
    if (f.w === 'galaxy') {
      // the sky darkens to a deep night, even at noon, so the galaxy can shine
      let gr = g.createLinearGradient(0, 0, 0, gT + 20 * sc);
      gr.addColorStop(0, `rgba(16,14,52,${0.72 * a})`); gr.addColorStop(1, `rgba(52,36,104,${0.45 * a})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, gT + 20 * sc);
      for (let j = 0; j < 90; j++) { // the night's own stars all over
        g.globalAlpha = a * (0.3 + 0.7 * Math.max(0, Math.sin(clock * 2.4 + j * 2.1)));
        g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(hash(j + 300) * W, hash(j + 400) * gT * 0.95, 0.6 + hash(j + 500) * 1.1, 0, 6.283); g.fill();
      }
      g.globalAlpha = 1;
      g.translate(W / 2, gT * 0.42); g.rotate(-0.32);
      const L2 = Math.hypot(W, gT) * 0.8, bh = 70 * sc + 34;
      // a wide soft glow, then the bright core of the band
      gr = g.createLinearGradient(0, -bh * 1.6, 0, bh * 1.6);
      gr.addColorStop(0, 'rgba(110,90,210,0)'); gr.addColorStop(0.5, `rgba(140,120,240,${0.4 * a})`); gr.addColorStop(1, 'rgba(110,90,210,0)');
      g.fillStyle = gr; g.fillRect(-L2, -bh * 1.6, L2 * 2, bh * 3.2);
      gr = g.createLinearGradient(0, -bh * 0.6, 0, bh * 0.6);
      gr.addColorStop(0, 'rgba(255,200,240,0)'); gr.addColorStop(0.35, `rgba(255,190,235,${0.55 * a})`); gr.addColorStop(0.5, `rgba(255,248,230,${0.75 * a})`);
      gr.addColorStop(0.65, `rgba(170,200,255,${0.55 * a})`); gr.addColorStop(1, 'rgba(170,200,255,0)');
      g.fillStyle = gr; g.fillRect(-L2, -bh * 0.6, L2 * 2, bh * 1.2);
      for (let j = 0; j < 6; j++) { // coloured nebulae along it
        const nx = (hash(j + 40) * 2 - 1) * L2 * 0.8, ny = (hash(j + 50) - 0.5) * bh, nr = (40 + hash(j + 60) * 60) * sc;
        const ng = g.createRadialGradient(nx, ny, 0, nx, ny, nr);
        ng.addColorStop(0, j % 2 ? `rgba(255,140,210,${0.35 * a})` : `rgba(120,200,255,${0.35 * a})`); ng.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = ng; g.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
      }
      g.strokeStyle = `rgba(40,30,80,${0.3 * a})`; g.lineWidth = 5 * sc; g.beginPath(); // a dark dust lane down the middle
      for (let x = -L2; x <= L2; x += 12) g.lineTo(x, Math.sin(x * 0.02) * 6 * sc + Math.sin(x * 0.007) * 10 * sc);
      g.stroke();
      for (let j = 0; j < 240; j++) { // stars crowd towards the middle of the band
        const tw = 0.5 + 0.5 * Math.sin(clock * (2 + hash(j + 7) * 3) + j);
        g.globalAlpha = a * (0.35 + 0.65 * tw);
        const sx = (hash(j + 1) * 2 - 1) * L2, sy = (hash(j + 2) + hash(j + 3) - 1) * bh * 1.1;
        if (j % 16 === 0) sparkle(sx, sy, 2 + tw * 2.2, j % 32 ? '#fffaf0' : '#ffe6a8');
        else { g.fillStyle = j % 6 ? '#fffaf0' : '#ffe6a8'; g.beginPath(); g.arc(sx, sy, 0.6 + hash(j + 4) * 1.6, 0, 6.283); g.fill(); }
      }
      g.setTransform(DPR, 0, 0, DPR, 0, 0); g.globalAlpha = 1;
      // shooting stars, three at a time
      if (f.t > 0.8 && f.t < f.max - 1.5) for (let s = 0; s < 3; s++) {
        const per = 1.3 + s * 0.4, n = Math.floor((f.t + s * 0.7) / per), p = ((f.t + s * 0.7) % per) / per;
        if (p > 0.6) continue;
        const q = p / 0.6, x0 = hash(n * 7 + s) * W * 1.1, y0 = hash(n * 13 + s) * gT * 0.5, dx = -170 * sc, dy = 90 * sc;
        const hx = x0 + dx * q, hy = y0 + dy * q, tl = 0.35;
        const sg = g.createLinearGradient(hx, hy, hx - dx * tl, hy - dy * tl);
        sg.addColorStop(0, `rgba(255,250,230,${a * Math.sin(q * Math.PI)})`); sg.addColorStop(1, 'rgba(255,250,230,0)');
        g.strokeStyle = sg; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - dx * tl, hy - dy * tl); g.stroke();
        g.globalAlpha = a * Math.sin(q * Math.PI); sparkle(hx, hy, 2.2, '#fffaf0'); g.globalAlpha = 1;
      }
    } else if (f.w === 'mirage') {
      // the whole sky turns golden and hazy, the sun flares on the horizon
      const m = mirC || mirageTown(), yb = gT - 58 * sc, step = 2;
      let gr = g.createLinearGradient(0, 0, 0, gT + 20 * sc);
      gr.addColorStop(0, `rgba(255,196,120,${0.22 * a})`); gr.addColorStop(0.7, `rgba(255,186,120,${0.38 * a})`); gr.addColorStop(1, `rgba(255,226,170,${0.6 * a})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, gT + 20 * sc);
      const fr = Math.max(W, H) * 0.55, fx0 = W * 0.5, fy0 = yb - 30 * sc;
      gr = g.createRadialGradient(fx0, fy0, 0, fx0, fy0, fr);
      gr.addColorStop(0, `rgba(255,248,220,${0.7 * a})`); gr.addColorStop(0.3, `rgba(255,220,160,${0.3 * a})`); gr.addColorStop(1, 'rgba(255,220,160,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, gT + 20 * sc);
      // the far town, rippling, with its upside-down reflection
      for (let sy = 0; sy < m.h; sy += step) {
        const wob = Math.sin(sy * 0.13 + clock * 3.2) * 4 * sc, k = sy / m.h;
        g.globalAlpha = a * 0.78 * (0.45 + 0.55 * k);
        g.drawImage(m.c, 0, sy * DPR, m.c.width, step * DPR, wob, yb - m.h + sy, W, step);
        g.globalAlpha = a * 0.38 * k * k;
        g.drawImage(m.c, 0, sy * DPR, m.c.width, step * DPR, -wob * 1.6, yb + (m.h - sy) * 0.5, W, step * 0.5 + 0.5);
      }
      g.globalAlpha = 1;
      gr = g.createLinearGradient(0, yb - 10 * sc, 0, yb + 12 * sc); // a bright shimmering line where town meets reflection
      gr.addColorStop(0, 'rgba(255,244,220,0)'); gr.addColorStop(0.5, `rgba(255,244,220,${0.85 * a})`); gr.addColorStop(1, 'rgba(255,244,220,0)');
      g.fillStyle = gr; g.fillRect(0, yb - 10 * sc, W, 22 * sc);
      g.strokeStyle = `rgba(255,255,255,${0.35 * a})`; g.lineWidth = 1.5; // heat shimmer running across the sky
      for (let j = 0; j < 9; j++) {
        const y0 = yb - 20 * sc - j * 18 * sc; g.beginPath();
        for (let x = 0; x <= W; x += 6) g.lineTo(x, y0 + Math.sin(x * 0.03 + clock * (2 + j * 0.3) + j) * 3 * sc);
        g.stroke();
      }
      for (let j = 0; j < 50; j++) { // golden motes drifting up
        const yy = ((hash(j + 70) * gT - clock * (12 + hash(j + 80) * 18)) % gT + gT) % gT;
        g.globalAlpha = a * (0.4 + 0.6 * Math.max(0, Math.sin(clock * 3 + j)));
        g.fillStyle = j % 3 ? '#ffe08a' : '#fffaf0'; g.beginPath(); g.arc(hash(j + 90) * W + Math.sin(clock + j) * 8, yy, 1 + hash(j + 95) * 1.6, 0, 6.283); g.fill();
      }
    } else if (f.w === 'diamond') {
      // a crisp icy sky, a sun with a ring halo and two sun dogs, and the air full of rainbow-flashing ice
      let gr = g.createLinearGradient(0, 0, 0, gT + 20 * sc);
      gr.addColorStop(0, `rgba(190,225,255,${0.45 * a})`); gr.addColorStop(1, `rgba(245,252,255,${0.6 * a})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, gT + 20 * sc);
      const sx = W * 0.7, sy = Math.max(skyTop + 40, gT * 0.3), R = 92 * sc;
      gr = g.createRadialGradient(sx, sy, 0, sx, sy, R * 0.7);
      gr.addColorStop(0, `rgba(255,255,250,${a})`); gr.addColorStop(0.25, `rgba(255,250,230,${0.8 * a})`); gr.addColorStop(1, 'rgba(255,250,230,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, R * 0.7, 0, 6.283); g.fill();
      gr = g.createLinearGradient(sx, sy - R * 1.8, sx, sy + R * 1.8); // a pillar of light through the sun
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${0.55 * a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(sx - 5 * sc, sy - R * 1.8, 10 * sc, R * 3.6);
      [['255,170,170', 0], ['255,236,160', 3.5], ['170,220,255', 7]].forEach(([col, o]) => { // the ring halo, red on the inside edge
        g.strokeStyle = `rgba(${col},${0.45 * a})`; g.lineWidth = 4 * sc; g.beginPath(); g.arc(sx, sy, R + o * sc, 0, 6.283); g.stroke(); });
      for (const d of [-1, 1]) { // sun dogs, each with a short rainbow tail
        const dx = sx + d * (R + 4 * sc);
        gr = g.createRadialGradient(dx, sy, 0, dx, sy, 14 * sc); gr.addColorStop(0, `rgba(255,255,240,${0.95 * a})`); gr.addColorStop(1, 'rgba(255,240,200,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(dx, sy, 9 * sc, 14 * sc, 0, 0, 6.283); g.fill();
        gr = g.createLinearGradient(dx, 0, dx + d * 40 * sc, 0); gr.addColorStop(0, `rgba(255,190,170,${0.5 * a})`); gr.addColorStop(0.5, `rgba(190,230,200,${0.35 * a})`); gr.addColorStop(1, 'rgba(170,200,255,0)');
        g.fillStyle = gr; g.fillRect(Math.min(dx, dx + d * 40 * sc), sy - 2.5 * sc, 40 * sc, 5 * sc);
      }
      for (let j = 0; j < 200; j++) { // ice crystals drifting down, each flashing its own colour as it turns
        const yy = (hash(j + 600) * gT + clock * (6 + hash(j + 700) * 12)) % (gT + 30 * sc), xx = hash(j + 800) * W + Math.sin(clock * 0.8 + j) * 10;
        const fl = Math.max(0, Math.sin(clock * (1.6 + hash(j + 900) * 2.4) + j)) ** 6;
        g.globalAlpha = a * (0.35 + 0.65 * fl);
        if (fl > 0.55 && j % 3 === 0) sparkle(xx, yy, 1.6 + fl * 2.6, `hsl(${(clock * 90 + j * 37) % 360},90%,85%)`);
        else { g.fillStyle = fl > 0.3 ? `hsl(${(clock * 90 + j * 37) % 360},90%,88%)` : '#ffffff'; g.beginPath(); g.arc(xx, yy, 0.8 + hash(j + 950) * 1.4, 0, 6.283); g.fill(); }
      }
    } else if (f.w === 'neon') {
      // a dusk of rose, violet and gold, and silk ribbons of light rolling across it
      const gr = g.createLinearGradient(0, 0, 0, gT + 20 * sc);
      gr.addColorStop(0, `rgba(110,56,150,${0.5 * a})`); gr.addColorStop(0.55, `rgba(236,110,170,${0.38 * a})`); gr.addColorStop(1, `rgba(255,190,120,${0.5 * a})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, gT + 20 * sc);
      silkRibbons(a, 4, 1);
    } else if (f.w === 'brocade') {
      // the ultimate: a deep dusk sky with stars and silk light, and a brocade woven across it from end to end
      const gr = g.createLinearGradient(0, 0, 0, gT + 20 * sc);
      gr.addColorStop(0, `rgba(40,28,96,${0.68 * a})`); gr.addColorStop(0.6, `rgba(150,70,130,${0.42 * a})`); gr.addColorStop(1, `rgba(255,176,110,${0.55 * a})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, gT + 20 * sc);
      for (let j = 0; j < 110; j++) {
        g.globalAlpha = a * (0.3 + 0.7 * Math.max(0, Math.sin(clock * 2.2 + j * 2.3)));
        g.fillStyle = j % 5 ? '#fffaf0' : '#ffe6a8'; g.beginPath(); g.arc(hash(j + 300) * W, hash(j + 400) * gT * 0.9, 0.6 + hash(j + 500) * 1.2, 0, 6.283); g.fill();
      }
      g.globalAlpha = 1;
      silkRibbons(a * 0.6, 3, 0);
      brocadeBand(f, a);
      for (let j = 0; j < 40; j++) { // gold petals drifting down
        const yy = (hash(j + 1100) * H + clock * (20 + hash(j + 1200) * 25)) % (gT + 20 * sc), xx = hash(j + 1300) * W + Math.sin(clock * 1.3 + j) * 14;
        g.save(); g.translate(xx, yy); g.rotate(clock * (1 + hash(j + 1400)) + j); g.globalAlpha = a * 0.85;
        g.fillStyle = j % 3 ? '#f2c94c' : '#ffb3c8'; g.beginPath(); g.ellipse(0, 0, 3.4 * sc, 1.6 * sc, 0, 0, 6.283); g.fill(); g.restore();
      }
    }
    g.restore();
  }
}
// silk ribbons of light rolling across the sky, twisting as they go (neon dusk, and fainter behind the brocade)
const SILK = [['#ff86cc', '#b088ff', '#ffcf6e'], ['#ffd27a', '#ff8fb8', '#a58cff'], ['#9fd4ff', '#d58cff', '#ffb0d8'], ['#ffcf6e', '#ff86cc', '#7fd6c0']];
function silkRibbons(a, n, k0) {
  for (let i = 0; i < n; i++) {
    const k = i + k0, y0 = Math.max(skyTop + 10, gT * (0.12 + 0.19 * k)), amp = (22 + 9 * k) * sc, fq = 0.006 + k * 0.0015, sp = 0.6 + k * 0.25, th0 = (13 + 4 * (k % 2)) * sc;
    const mid = x => y0 + Math.sin(x * fq + clock * sp + k * 1.7) * amp, th = x => th0 * Math.abs(Math.sin(x * 0.007 + clock * 0.7 + k)) + 1.5;
    const gr = g.createLinearGradient(0, 0, W, 0);
    SILK[k % 4].forEach((c, j) => gr.addColorStop(j / 2, c));
    g.globalAlpha = 0.6 * a; g.fillStyle = gr; g.beginPath();
    for (let x = -8; x <= W + 8; x += 8) g.lineTo(x, mid(x) - th(x));
    for (let x = W + 8; x >= -8; x -= 8) g.lineTo(x, mid(x) + th(x));
    g.closePath(); g.fill();
    g.globalAlpha = 0.5 * a; g.strokeStyle = '#fffaf0'; g.lineWidth = 1.2; g.beginPath();
    for (let x = -8; x <= W + 8; x += 8) g.lineTo(x, mid(x) - th(x));
    g.stroke();
    for (let m = 0; m < 3; m++) { const x = ((clock * 70 * sc + m * W / 3 + k * 50) % (W + 40)) - 20; g.globalAlpha = a; sparkle(x, mid(x), 2.6, '#fffaf0'); }
  }
  g.globalAlpha = 1;
}
// the sky brocade: silk stripes woven in from the left by a glowing shuttle, with gold lozenges and cloud scrolls
const BROC = ['#b8282f', '#e0a52a', '#2f5aa0', '#e0a52a', '#c0303a', '#e0a52a', '#2e8a5a', '#e0a52a', '#7d3fb0'];
function brocadeBand(f, a) {
  const prog = Math.min(1, f.t / 3.2), ww = W * prog, yc = Math.max(skyTop + 70 * sc, gT * 0.4), hh = 40 * sc + 14, n = BROC.length, sh = 2 * hh / n;
  const wy = x => Math.sin(x * 0.011 + clock * 0.9) * 9 * sc + Math.sin(x * 0.004 - clock * 0.5) * 6 * sc;
  const edge = (y, back) => { const xs = []; for (let x = 0; x <= ww + 8; x += 8) xs.push(x); if (back) xs.reverse(); for (const x of xs) g.lineTo(x, y + wy(x)); };
  g.save(); g.globalAlpha = a;
  g.fillStyle = 'rgba(255,220,140,.35)'; g.beginPath(); edge(yc - hh - 12 * sc); edge(yc + hh + 12 * sc, true); g.closePath(); g.fill(); // its glow
  g.lineWidth = sh + 0.8;
  BROC.forEach((col, s) => { g.strokeStyle = col; g.beginPath(); edge(yc - hh + (s + 0.5) * sh); g.stroke(); });
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; // the weft, a fine texture across the stripes
  for (let x = 0; x < ww; x += 5 * sc) { g.beginPath(); g.moveTo(x, yc - hh + wy(x)); g.lineTo(x + 3 * sc, yc + hh + wy(x)); g.stroke(); }
  for (let m = 0, x = 30 * sc; x < ww; x += 37 * sc, m++) { // motifs: gold lozenges and auspicious cloud scrolls, taking turns
    const y = yc + wy(x) + (m % 2 ? hh * 0.45 : -hh * 0.45) * (m % 4 < 2 ? 1 : -1), s = 8 * sc;
    if (m % 2) { g.fillStyle = '#f6d77a'; g.strokeStyle = '#8a5a08'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.8, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.8, y); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#b8282f'; g.beginPath(); g.arc(x, y, s * 0.28, 0, 6.283); g.fill(); }
    else { g.strokeStyle = '#fff2b8'; g.lineWidth = 2.2 * sc; g.lineCap = 'round';
      g.beginPath(); g.arc(x - s * 0.7, y, s * 0.7, 0.2, 5.6); g.stroke(); g.beginPath(); g.arc(x + s * 0.7, y, s * 0.7, Math.PI + 0.2, Math.PI + 5.6); g.stroke(); }
  }
  for (const [y, c, w] of [[yc - hh, '#8a5a08', 5], [yc - hh, '#f2c94c', 2.6], [yc + hh, '#8a5a08', 5], [yc + hh, '#f2c94c', 2.6]]) { // gold hems
    g.strokeStyle = c; g.lineWidth = w * sc; g.beginPath(); edge(y); g.stroke(); }
  if (prog >= 1) { // once woven, a light runs along it now and then
    const p = ((f.t - 3.2) * 0.3) % 1, sx = p * (W + 240) - 120;
    const gr = g.createLinearGradient(sx - 50, 0, sx + 50, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,240,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); edge(yc - hh); edge(yc + hh, true); g.closePath(); g.save(); g.clip(); g.fillRect(sx - 50, 0, 100, H); g.restore();
  } else { // the shuttle at the weaving edge, trailing its thread
    const x = ww, y = yc + wy(x), gr = g.createRadialGradient(x, y, 0, x, y, 30 * sc);
    gr.addColorStop(0, 'rgba(255,250,220,.95)'); gr.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 30 * sc, 0, 6.283); g.fill();
    sparkle(x, y, 5 * sc, '#ffffff');
    g.strokeStyle = 'rgba(255,240,190,.8)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 18 * sc, y - 22 * sc, x + 6 * sc, y - 46 * sc); g.stroke();
  }
  g.restore();
}
// in front of everything when it lands: a flash, a pillar of light onto the house, and the weather's name in gold
function drawLegFront() {
  for (const f of fx) {
    if (f.k !== 'leg') continue;
    g.save();
    if (f.t < 0.7) { g.fillStyle = `rgba(255,246,215,${(0.7 - f.t) / 0.7 * 0.6})`; g.fillRect(0, 0, W, H); }
    if (f.t < 3) {
      const p = Math.min(1, f.t * 4) * (1 - f.t / 3), pw = 46 * sc;
      let gr = g.createLinearGradient(f.x - pw, 0, f.x + pw, 0);
      gr.addColorStop(0, 'rgba(255,226,140,0)'); gr.addColorStop(0.5, `rgba(255,244,205,${0.75 * p})`); gr.addColorStop(1, 'rgba(255,226,140,0)');
      g.fillStyle = gr; g.fillRect(f.x - pw, 0, pw * 2, baseY);
      gr = g.createRadialGradient(f.x, baseY - 10 * sc, 0, f.x, baseY - 10 * sc, 110 * sc);
      gr.addColorStop(0, `rgba(255,236,170,${0.7 * p})`); gr.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(f.x, baseY - 10 * sc, 110 * sc, 50 * sc, 0, 0, 6.283); g.fill();
    }
    if (f.t > 0.25 && f.t < 4.6) {
      const tt = f.t - 0.25, s = tt < 0.6 ? 1 - Math.cos(tt / 0.6 * Math.PI * 2.5) * (1 - tt / 0.6) : 1, out = Math.min(1, (4.35 - tt) * 2.5);
      g.globalAlpha = out; g.translate(W / 2, Math.max(skyTop + 90, H * 0.38)); g.scale(s, s); // below the notices at the top
      const fs = clamp(W / 7, 44, 92), name = wn(f.w);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      // rays behind the name
      g.save(); g.rotate(clock * 0.3);
      for (let j = 0; j < 14; j++) { g.rotate(0.4488); const gr = g.createLinearGradient(0, 0, fs * 2.6, 0);
        gr.addColorStop(0, 'rgba(255,224,130,.55)'); gr.addColorStop(1, 'rgba(255,224,130,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, -fs * 0.08); g.lineTo(fs * 2.6, -fs * 0.3); g.lineTo(fs * 2.6, fs * 0.3); g.lineTo(0, fs * 0.08); g.fill(); }
      g.restore();
      g.font = Math.round(fs * 0.36) + 'px ' + glyphFont();
      g.strokeStyle = 'rgba(80,50,10,.55)'; g.lineWidth = 4; g.strokeText(t('discLeg'), 0, -fs * 0.82);
      g.fillStyle = '#fff4c2'; g.fillText(t('discLeg'), 0, -fs * 0.82);
      g.font = fs + 'px ' + glyphFont();
      let w = g.measureText(name).width; if (w > W * 0.86) { g.font = Math.round(fs * W * 0.86 / w) + 'px ' + glyphFont(); w = W * 0.86; }
      g.strokeStyle = 'rgba(80,50,10,.6)'; g.lineWidth = 9; g.strokeText(name, 0, 0);
      g.strokeStyle = '#fffaf0'; g.lineWidth = 4; g.strokeText(name, 0, 0);
      const sh = (clock * 0.8) % 2 - 0.5, gr = g.createLinearGradient(-w / 2, 0, w / 2, 0); // a light sweeping through the gold
      gr.addColorStop(0, '#a86a08'); gr.addColorStop(clamp(sh - 0.12, 0, 1), '#d99a1c'); gr.addColorStop(clamp(sh, 0, 1), '#fff2b8'); gr.addColorStop(clamp(sh + 0.12, 0, 1), '#d99a1c'); gr.addColorStop(1, '#a86a08');
      g.fillStyle = gr; g.fillText(name, 0, 0);
      for (let j = 0; j < 6; j++) { const an = clock * 1.4 + j * 1.047, z = Math.sin(an * 1.7 + j);
        g.globalAlpha = out * (0.5 + 0.5 * z); sparkle(Math.cos(an) * (w / 2 + fs * 0.4), Math.sin(an) * fs * 0.7, 3 + z * 2, j % 2 ? '#fffaf0' : '#ffe08a'); }
    }
    g.restore();
  }
}

function drawTurb(u) {
  const warn = u.phase === 'warn', p = warn ? u.t / 1.4 : 1;
  const a = warn ? 0.25 + 0.35 * Math.abs(Math.sin(u.t * 9)) : Math.min(1, u.t * 3, (2.5 - u.t) * 3);
  g.save(); g.translate(u.x, u.y); g.lineCap = 'round';
  if (warn) {
    g.setLineDash([8, 8]); g.strokeStyle = 'rgba(150,70,60,' + a + ')'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(0, 0, u.r * (0.4 + 0.6 * p), 0, 6.283); g.stroke(); g.setLineDash([]);
    g.font = '700 ' + Math.round(26 * cs) + 'px "Noto Sans SC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(150,70,60,' + a + ')'; g.fillText('!', 0, 0);
  } else {
    g.rotate(clock * 5 * u.dir);
    for (let j = 0; j < 4; j++) {
      const rr = u.r * (0.25 + j * 0.2);
      g.strokeStyle = 'rgba(90,110,140,' + (0.42 - j * 0.07) * a + ')'; g.lineWidth = 5 - j;
      g.beginPath(); g.arc(0, 0, rr, j * 1.6, j * 1.6 + 2.4); g.stroke();
      g.beginPath(); g.arc(0, 0, rr, j * 1.6 + 3.14, j * 1.6 + 4.9); g.stroke();
    }
  }
  g.restore();
}
function drawGloom(q) {
  const fade = Math.min(1, q.t / 0.8), bob = Math.sin(clock * 1.6 + q.ph) * 3, sh = q.hit * Math.sin(clock * 50) * 5;
  if (q.zip) q.tr.forEach(([x, y], i) => { // after-images trailing behind it
    g.fillStyle = `rgba(122,90,168,${0.16 * (1 - i / 6) * fade})`; g.beginPath(); g.arc(x, y + bob, q.r * (0.9 - i * 0.08), 0, 6.283); g.fill(); });
  g.save(); g.translate(q.x + sh, q.y + bob); g.globalAlpha = fade;
  const br = 1 + Math.sin(clock * 2.6 + q.ph) * 0.04; g.scale(br, 2 - br);
  g.fillStyle = 'rgba(40,30,50,.12)'; g.beginPath(); g.ellipse(0, q.r * 0.8, q.r * 1.25, q.r * 0.22, 0, 0, 6.283); g.fill();
  for (const p of q.p) {
    const px = p[0] * q.r, py = p[1] * q.r, rr = p[2] * q.r;
    const gr = g.createRadialGradient(px - rr * 0.25, py - rr * 0.3, rr * 0.1, px, py, rr);
    if (q.zip) { gr.addColorStop(0, '#9a7ac8'); gr.addColorStop(0.72, '#6a4c98ee'); gr.addColorStop(0.94, '#6a4c9899'); gr.addColorStop(1, '#6a4c9800'); }
    else { gr.addColorStop(0, '#6e6780'); gr.addColorStop(0.72, '#4a4458ee'); gr.addColorStop(0.94, '#4a445899'); gr.addColorStop(1, '#4a445800'); }
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, rr, 0, 6.283); g.fill();
  }
  g.globalAlpha = fade * 0.5; g.strokeStyle = '#2c2836'; g.lineWidth = 1.8;
  for (const p of q.p) { g.beginPath(); g.arc(p[0] * q.r, p[1] * q.r, p[2] * q.r * 0.93, 3.4, 6.0); g.stroke(); }
  g.globalAlpha = fade;
  // angry face
  const e = q.r * 0.28, ey = -q.r * 0.02, blink = Math.sin(clock * 0.9 + q.ph) > 0.97 ? 0.15 : 1;
  g.fillStyle = '#fff2c8';
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * e, ey, q.r * 0.09, q.r * 0.11 * blink, 0, 0, 6.283); g.fill(); }
  g.strokeStyle = '#1f1a26'; g.lineWidth = Math.max(2, q.r * 0.06); g.lineCap = 'round';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * (e + q.r * 0.14), ey - q.r * 0.2); g.lineTo(s * (e - q.r * 0.12), ey - q.r * 0.1); g.stroke(); }
  if (q.zip) { // a cheeky grin with its tongue out
    g.beginPath(); g.arc(0, ey + q.r * 0.12, q.r * 0.2, 0.3, 2.84); g.stroke();
    g.fillStyle = '#e87a8a'; g.beginPath(); g.ellipse(q.r * 0.06, ey + q.r * 0.33, q.r * 0.07, q.r * 0.06, 0, 0, 6.283); g.fill();
  } else { g.beginPath(); g.arc(0, ey + q.r * 0.34, q.r * 0.16, 3.6, 5.8); g.stroke(); }
  // taps left (smaller and two rows when there are many)
  const mx = q.max || 3, per = mx > 8 ? Math.ceil(mx / 2) : mx, gap = mx > 8 ? 8 : 10, pr = mx > 8 ? 2.8 : 3.5;
  for (let k = 0; k < mx; k++) { const row = Math.floor(k / per), col = k % per, n = Math.min(per, mx - row * per);
    g.fillStyle = k < q.hp ? '#e8584a' : 'rgba(255,255,255,.35)'; g.beginPath(); g.arc((col - (n - 1) / 2) * gap, -q.r * 0.82 - row * gap, pr, 0, 6.283); g.fill(); }
  g.restore();
  if (!calm && rand() < 0.15) parts.push({ x: q.x + (rand() - 0.5) * q.r, y: q.y + q.r * 0.4, vx: 0, vy: 160, t: 0, max: 0.5, c: '#5a5468', k: 'line', sz: 2 });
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

// sun rises at dawn and sets at dusk; the moon crosses the night
function arcPos(s) {
  const hz = gT - 30 * sc, top = H * 0.1;
  return { x: W * (0.06 + 0.88 * s), y: hz - Math.sin(Math.PI * s) * (hz - top) };
}
function drawSun(p) {
  const s = (p + 0.02) / 0.68; if (s <= 0 || s >= 1) return;
  const { x, y } = arcPos(s), vis = Math.min(1, Math.sin(Math.PI * s) * 4) * (1 - AI.cloudy * 0.85);
  if (vis <= 0.02) return;
  const R = Math.min(W, H) * 0.2, low = 1 - Math.sin(Math.PI * s);
  const gr = g.createRadialGradient(x, y, 0, x, y, R);
  gr.addColorStop(0, `rgba(255,${226 - low * 50},${160 - low * 60},${0.8 * vis})`); gr.addColorStop(0.35, `rgba(255,214,150,${0.35 * vis})`); gr.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2);
  if (calm) return;
  const RR = Math.min(W, H) * 0.32;
  g.save(); g.translate(x, y); g.rotate(clock * 0.04); g.fillStyle = `rgba(255,232,170,${0.08 * vis})`;
  for (let k = 0; k < 12; k++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(RR, -RR * 0.07); g.lineTo(RR, RR * 0.07); g.closePath(); g.fill(); }
  g.restore();
}
function drawNightSky(p, n) {
  const clear = 1 - AI.cloudy * 0.9;
  if (n > 0.25 && clear > 0.05) {
    const a = (n - 0.25) / 0.75 * clear;
    g.fillStyle = '#fffbe8';
    for (const st of stars) {
      g.globalAlpha = a * (0.45 + 0.55 * Math.abs(Math.sin(clock * 1.3 + st.ph)));
      g.beginPath(); g.arc(st.x, st.y, st.s, 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
  }
  const s = ((p - 0.64 + 1) % 1) / 0.4; if (s <= 0 || s >= 1) return;
  const { x, y } = arcPos(s), a = Math.min(1, Math.sin(Math.PI * s) * 4) * (1 - AI.cloudy * 0.8), r = 17 * cs;
  if (a <= 0.02) return;
  const gr = g.createRadialGradient(x, y, r * 0.5, x, y, r * 5);
  gr.addColorStop(0, `rgba(255,248,215,${0.35 * a})`); gr.addColorStop(1, 'rgba(255,248,215,0)');
  g.fillStyle = gr; g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
  g.globalAlpha = a; g.fillStyle = '#fbf4d8'; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  g.fillStyle = 'rgba(200,190,160,.45)';
  for (const [dx, dy, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.25, 0.16], [0.1, -0.4, 0.1]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, rr * r, 0, 6.283); g.fill(); }
  g.globalAlpha = 1;
}
function drawWisps() {
  const a = AI.cloudy * 0.5; if (a < 0.02) return;
  const dark = AI.storm, col = `rgba(${200 - dark * 70},${206 - dark * 66},${216 - dark * 56},`;
  for (const w of wisps) {
    g.fillStyle = col + a + ')';
    g.beginPath(); g.ellipse(w.x, w.y, w.rx, w.ry, 0, 0, 6.283); g.fill();
    g.beginPath(); g.ellipse(w.x - w.rx * 0.45, w.y + w.ry * 0.3, w.rx * 0.6, w.ry * 0.8, 0, 0, 6.283); g.fill();
    g.beginPath(); g.ellipse(w.x + w.rx * 0.5, w.y + w.ry * 0.2, w.rx * 0.55, w.ry * 0.9, 0, 0, 6.283); g.fill();
  }
}
// light colour for the whole scene: time of day times grey weather
function lightNow() {
  const sk = skyAt(dayP()), grey = 1 - AI.cloudy * 0.14 - AI.storm * 0.22;
  const m = sk.c.map((v, j) => Math.min(1, v / 255 * grey * (j === 2 ? 1.03 : 1)));
  return { m, n: sk.n, warm: clamp((sk.c[0] - sk.c[2]) / 110, 0, 1) * (1 - sk.n) };
}
function drawAmbFront() {
  if (AI.fog > 0.02) { // drifting mist bands
    for (let j = 0; j < 4; j++) {
      const y = gT - 70 * sc + j * 48 * sc, off = ((clock * (6 + j * 3) * (j % 2 ? 1 : -1)) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * 0.2;
      g.fillStyle = `rgba(238,241,243,${AI.fog * 0.26})`;
      for (const dx of [0, -W * 0.7, W * 0.7]) { g.beginPath(); g.ellipse(off + dx, y, W * 0.42, 34 * sc, 0, 0, 6.283); g.fill(); }
    }
  }
  g.lineCap = 'round';
  for (const p of ambP) {
    if (p.k === 'r') {
      g.strokeStyle = 'rgba(170,190,215,.55)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022); g.stroke();
    } else if (p.k === 's') {
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(p.x, p.y, p.sz, 0, 6.283); g.fill();
    } else if (p.k === 'p') {
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c;
      g.beginPath(); g.ellipse(0, 0, p.big ? 5 : 3.5, p.big ? 2.6 : 2.2, 0, 0, 6.283); g.fill(); g.restore();
    } else if (p.k === 'f') {
      const a = Math.min(1, p.t, p.life - p.t) * (0.5 + 0.5 * Math.sin(clock * 3 + p.ph));
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 9);
      gr.addColorStop(0, `rgba(230,255,140,${a})`); gr.addColorStop(1, 'rgba(230,255,140,0)');
      g.fillStyle = gr; g.fillRect(p.x - 9, p.y - 9, 18, 18); g.restore();
    }
  }
  if (flash > 0) {
    if (flash > 0.55) {
      g.strokeStyle = `rgba(255,250,210,${flash})`; g.lineWidth = 2.5; g.beginPath();
      let x = boltX, y = H * 0.05; g.moveTo(x, y);
      while (y < gT - 40 * sc) { y += 26; x += Math.sin(y * 5.1 + boltX) * 16; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = `rgba(255,255,255,${flash * 0.32})`; g.fillRect(0, 0, W, H);
  }
}
function drawBirds() {
  g.strokeStyle = 'rgba(59,50,40,.6)'; g.lineWidth = 1.6; g.lineCap = 'round';
  for (const b of birds) {
    const w = Math.sin(clock * 10 + b.ph) * 5 * b.s, s = 7 * b.s;
    g.beginPath(); g.moveTo(b.x - s, b.y - w); g.quadraticCurveTo(b.x - s / 2, b.y - 2, b.x, b.y); g.quadraticCurveTo(b.x + s / 2, b.y - 2, b.x + s, b.y - w); g.stroke();
  }
}
function drawCoins() {
  for (const c of coinsFly) {
    if (c.t < 0) continue;
    const p = Math.min(1, c.t / 0.75), e = p * p * (3 - 2 * p), cx = c.x0, cy = Math.min(c.y0, c.ty) - 120;
    const x = (1 - e) ** 2 * c.x0 + 2 * (1 - e) * e * cx + e * e * c.tx, y = (1 - e) ** 2 * c.y0 + 2 * (1 - e) * e * cy + e * e * c.ty;
    const r = 8 - p * 2, sq = Math.abs(Math.cos(c.t * 12));
    g.fillStyle = '#e0a52a'; g.strokeStyle = '#a8700c'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(x, y, r * Math.max(0.25, sq), r, 0, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,240,190,.9)'; g.beginPath(); g.ellipse(x - r * 0.25 * sq, y - r * 0.3, r * 0.3 * Math.max(0.25, sq), r * 0.3, 0, 0, 6.283); g.fill();
  }
}
function drawBanner() {
  if (!banner || banner.t < 0) return;
  const a = banner.t, s = a < 0.5 ? 1 - Math.cos(a / 0.5 * Math.PI * 2.5) * (1 - a / 0.5) : 1, out = Math.min(1, (banner.max - a) * 3);
  g.save(); g.globalAlpha = out; g.translate(W / 2, H * 0.4); g.scale(s, s); g.rotate(Math.sin(a * 3) * 0.03);
  const fs = clamp(W / 12, 36, 76);
  g.font = fs + 'px ' + glyphFont(); g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(banner.txt).width + fs;
  g.fillStyle = 'rgba(255,250,240,.94)'; g.strokeStyle = banner.c || 'rgba(201,138,18,.8)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(-w / 2, -fs * 0.75, w, fs * 1.5, fs * 0.4); g.fill(); g.stroke();
  g.fillStyle = banner.c || '#b0760c'; g.fillText(banner.txt, 0, fs * 0.05);
  g.restore();
}

function draw() {
  if (shake > 0 && !calm) { mainG.save(); const k = Math.min(1, shake) * 7; mainG.translate((rand() - 0.5) * k, (rand() - 0.5) * k); drawAll(); mainG.restore(); }
  else drawAll();
}
function drawAll() {
  const p = dayP(), lt = lightNow(), m = lt.m, mn = Math.min(...m);
  g.drawImage(bg, 0, 0, W, H);
  if (mn < 0.995) { // dusk, night or grey weather over the painted sky
    g.save(); g.globalCompositeOperation = 'multiply';
    g.fillStyle = `rgb(${m.map(v => Math.round(v * 255)).join(',')})`; g.fillRect(0, 0, W, H); g.restore();
  }
  if (lt.warm > 0.02) { // glowing horizon at dawn and dusk
    const gr = g.createLinearGradient(0, gT * 0.25, 0, gT + 20 * sc);
    gr.addColorStop(0, 'rgba(255,150,110,0)'); gr.addColorStop(1, `rgba(255,150,110,${0.4 * lt.warm * (1 - AI.cloudy * 0.6)})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, gT + 20 * sc);
  }
  drawSun(p); drawNightSky(p, lt.n); drawWisps(); drawLegSky(); drawBossSky(); drawBoss();
  drawBirds();
  for (const c of clouds) if (c.w) { // aim guide
    const i = clamp(Math.floor(c.x / lw), 0, N - 1), ok = L[i].req && L[i].req.type === c.type;
    g.save(); g.setLineDash([4, 6]); g.strokeStyle = ok ? 'rgba(80,150,70,.6)' : 'rgba(70,55,40,.22)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(c.x, c.y + c.r * 0.8); g.lineTo(lotX(i), reqY(i) - 26 * sc); g.stroke(); g.restore();
    if (ok) { g.fillStyle = 'rgba(140,200,110,.22)'; g.beginPath(); g.ellipse(lotX(i), baseY, 60 * sc, 12 * sc, 0, 0, 6.283); g.fill(); }
  }
  // the village and its clouds go on their own layer so dusk and night can tint them too
  const tint = mn < 0.97;
  if (tint) { g = wg; wg.save(); wg.setTransform(1, 0, 0, 1, 0, 0); wg.clearRect(0, 0, wl.width, wl.height); wg.restore(); }
  drawDecos('sky'); drawDecos('back'); drawDecos('front');
  for (let i = 0; i < N; i++) drawLot(i);
  drawDecos('over');
  for (const f of fx) if (f.k === 'bow') {
    const a = Math.min(1, (f.max - f.t) * 1.5) * Math.min(1, f.t * 3);
    ['#e8584a', '#f29a4a', '#f2d24a', '#7cc06a', '#5a9ad6', '#8a6ac8'].forEach((col, j) => {
      g.strokeStyle = col; g.globalAlpha = a * 0.55; g.lineWidth = 5 * sc; g.beginPath(); g.arc(f.x, f.y, (70 - j * 5) * sc, 3.3, 6.12); g.stroke(); });
    g.globalAlpha = 1;
  }
  for (const u of turbs) if (u.t >= 0) drawTurb(u);
  for (const c of clouds) if (!c.w && !c.dead && c.dim > 0.5) drawCloud(c); // clouds no wish needs sit behind the rest
  for (const c of clouds) if (!c.w && !c.dead && !(c.dim > 0.5)) drawCloud(c);
  for (const c of clouds) if (c.w && !c.dead && !T[c.type].leg) drawCloud(c);
  if (gloom) drawGloom(gloom);
  if (balloon) drawBalloon(balloon);
  if (tint) {
    const a = (1 - mn) * 0.82, k = m.map(v => Math.round(200 * (v - mn) / (1 - mn)));
    wg.save(); wg.globalCompositeOperation = 'source-atop';
    wg.fillStyle = `rgba(${k.join(',')},${a})`; wg.fillRect(0, 0, W, H); wg.restore();
    g = mainG; g.drawImage(wl, 0, 0, W, H);
  }
  for (const c of clouds) if (c.w && !c.dead && T[c.type].leg) drawCloud(c); // legendary clouds shine through dusk and night
  if (lt.n > 0.3) { // lamps in the windows
    g.save(); g.globalCompositeOperation = 'lighter';
    const a = (lt.n - 0.3) / 0.7 * 0.38;
    for (let i = 0; i < N; i++) {
      const x = lotX(i), y = baseY - HH[i % 5](lotLv(i)) * sc * 0.42, r = 38 * sc;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,196,110,${a})`); gr.addColorStop(1, 'rgba(255,196,110,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.restore();
  }
  drawDecoGlow(lt.n);
  drawAmbFront();
  for (let i = 0; i < N; i++) drawBubble(i);
  for (const f of fx) if (f.k === 'bolt') {
    g.strokeStyle = 'rgba(255,230,120,' + (1 - f.t / f.max) + ')'; g.lineWidth = 3; g.beginPath();
    let x = f.x, y = f.y; g.moveTo(x, y);
    while (y < baseY - 30 * sc) { y += 22; x += (Math.sin(y * 7.3) * 14); g.lineTo(x, y); }
    g.stroke();
  }
  for (const f of fx) if (f.k === 'ring') {
    const p = f.t / f.max, e = 1 - (1 - p) ** 3;
    g.strokeStyle = f.c; g.globalAlpha = (1 - p) * 0.7; g.lineWidth = 3 * (1 - p) + 1;
    g.beginPath(); g.ellipse(f.x, f.y, f.r * e, f.r * e * (f.flat ? 0.22 : 1), 0, 0, 6.283); g.stroke();
    g.globalAlpha = 1;
  }
  if (trail.length) {
    const now = performance.now();
    g.lineCap = 'round'; g.lineJoin = 'round';
    // each point remembers where its own finger was before, so two fingers draw two separate trails
    for (const b of trail) {
      if (b.px === undefined) continue;
      const al = Math.max(0, 1 - (now - b.t) / 450);
      g.strokeStyle = 'rgba(255,255,255,' + 0.55 * al + ')'; g.lineWidth = 10 * al + 2;
      g.beginPath(); g.moveTo(b.px, b.py); g.lineTo(b.x, b.y); g.stroke();
    }
  }
  for (const p of parts) {
    const a = 1 - p.t / p.max; g.globalAlpha = p.k === 'conf' ? Math.min(1, a * 3) : a;
    if (p.k === 'line') { g.strokeStyle = p.c; g.lineWidth = 1.6; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.y + 8); g.stroke(); }
    else if (p.k === 'conf' || p.k === 'leaf') {
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c;
      if (p.k === 'conf') g.fillRect(-p.sz / 2, -p.sz / 4, p.sz, p.sz / 2 * (0.4 + Math.abs(Math.sin(p.rot))));
      else { g.beginPath(); g.ellipse(0, 0, p.sz, p.sz / 2.2, 0, 0, 6.283); g.fill(); }
      g.restore();
    } else { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.sz, 0, 6.283); g.fill(); }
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
    const cy = comboY, pulse = 1 + Math.max(0, Math.sin(clock * 6)) * 0.06;
    g.save(); g.translate(W - 16, cy); g.scale(pulse, pulse);
    g.font = (24 * sc + 8) + 'px ' + glyphFont(); g.textAlign = 'right'; g.textBaseline = 'top';
    g.strokeStyle = 'rgba(255,250,240,.9)'; g.lineWidth = 5; g.strokeText(t('combo', { n: combo }), 0, 0);
    g.fillStyle = '#b0760c'; g.fillText(t('combo', { n: combo }), 0, 0);
    g.restore();
  }
  drawLegFront();
  drawRush();
  drawBossFront();
  drawWake();
  drawCoach();
  drawCoins();
  drawBanner();
}

/* ---------- cloud rush: every so often the whole village wishes at once ---------- */
// Wishes run out faster, more houses wish, clouds pour in and every delivery pays more.
// Every level gets it; higher levels get it more often, for longer, with a faster pace and a bigger payout.
let rushLeft = 0, rushLen = 0, rushNext = 110 + rand() * 40, modalHold = false;
const rushOn = () => rushLeft > 0;
const rushGap = () => Math.max(55, 150 - S.lv * 8) + rand() * Math.max(25, 45 - S.lv * 1.5); // lv1 ≈ 142–186 s, lv6 ≈ 102–138 s, lv12+ ≈ 55–82 s
const rushDur = () => Math.min(32, 20 + S.lv);                // lv1 21 s … lv12+ 32 s
const rushPace = () => 1.35 + Math.min(0.75, S.lv * 0.06);    // wishes run out lv1 ×1.4 … lv13+ ×2.1 faster
const rushPay = () => 1.5 + Math.min(0.5, S.lv * 0.04);       // coins lv1 ×1.5 … lv13+ ×2
const payTxt = () => (Math.round(rushPay() * 10) / 10).toString();
function rushTick(dt) {
  if (rushLeft > 0) { if ((rushLeft -= dt) <= 0) endRush(); return; }
  if (S.tut < 3 || boss || (rushNext -= dt) > 0) return; // not while a beginner is still being coached, nor during a boss fight
  rushNext = rushGap();
  if (!S.hint.rush) introRush(); else startRush();
}
function startRush() {
  rushLen = rushLeft = rushDur(); spawnT = 0; addSt('rush');
  for (let k = 0; k < 4; k++) if (clouds.length < 20) spawnHelp(wpick(baseWeights()), k % 2); // a burst of clouds sweeps in
  for (const l of L.slice(0, N)) if (!l.req) l.cool = Math.min(l.cool, 0.3 + rand() * 1.5); // wishes start pouring in
  banner = { txt: t('rush'), t: 0, max: 2.4 }; sfx('rush');
  toast(t('rush'), t('rushD', { n: payTxt() }));
}
function endRush() {
  rushLeft = 0;
  floatT(W / 2, skyTop + 30, t('rushEnd'), '#b0760c', 18); sfx('rushEnd');
}
// the first time: stop the sky and explain, then start the rush when they are ready
function introRush() {
  modalHold = true; dropPtrs(); trail = [];
  showModal(`<div class="card rushc"><div class="rbolt" aria-hidden="true">${'<i></i>'.repeat(5)}</div><h2>${t('rushT')}</h2>
    <p>${t('rushIntro', { s: rushDur(), n: payTxt() })}</p><button class="pri wide" type="button">${t('rushGo')}</button></div>`,
    () => { modalHold = false; S.hint.rush = 1; mark(); startRush(); });
}
// a golden glow round the sky and a countdown pill while it lasts
function drawRush() {
  if (!rushOn()) return;
  const left = rushLeft, a = Math.min(1, (rushLen - left) * 2, left * 1.5), pulse = 0.75 + Math.sin(clock * 6) * 0.25;
  g.save(); g.globalAlpha = a;
  const e = Math.min(W, H) * 0.09;
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 0, e, 0, 0, W, e], [0, H, 0, H - e, 0, H - e, W, e], [0, 0, e, 0, 0, 0, e, H], [W, 0, W - e, 0, W - e, 0, e, H]]) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, `rgba(255,196,80,${0.32 * pulse})`); gr.addColorStop(1, 'rgba(255,196,80,0)');
    g.fillStyle = gr; g.fillRect(rx, ry, rw, rh);
  }
  // countdown pill under the status panels
  const label = `${t('rushHud')} ×${payTxt()} · ${Math.ceil(left)}s`;
  const small = W < 560; // a slimmer banner on phones
  g.font = `700 ${small ? 12 : clamp(Math.round(13 * cs + 2), 14, 18)}px "Noto Sans SC","Noto Sans KR",sans-serif`;
  const tw = g.measureText(label).width, pw = tw + (small ? 24 : 34), ph = small ? 22 : 30, px = W / 2 - pw / 2, py = Math.max(8, skyTop - (small ? 24 : 30));
  g.fillStyle = 'rgba(255,248,230,.92)'; g.strokeStyle = 'rgba(201,138,18,.85)'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fill(); g.stroke();
  g.save(); g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.clip();
  g.fillStyle = 'rgba(242,182,74,.35)'; g.fillRect(px, py, pw * (left / rushLen), ph); g.restore();
  g.fillStyle = '#8a5a08'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, W / 2, py + ph / 2 + 1);
  g.restore();
}

/* ---------- weather bosses: now and then a great weather beast comes, and the village has a time limit to drive it off ---------- */
// While it is here every wish becomes one of the weathers it fears, and each one delivered strikes it once: strike it
// enough times before the time runs out and it is beaten, for coins and weather jars (more for a quick win).
// It fights back: it shields a house (one more delivery to break through) and uses its own move on the clouds.
// Running out of time costs nothing: it just laughs and leaves. Never alongside a gloom cloud, a cloud rush or the coaching.
const BOSSES = [
  { id: 'scorch', lv: 1, weak: ['rain', 'snow'], col: '#d9502a', lt: '#ffd36a', tint: '150,50,15', move: 'fire' },
  { id: 'frost', lv: 3, weak: ['sun', 'fog', 'heat'], col: '#3a86c8', lt: '#e6f6ff', tint: '30,90,170', move: 'ice' },
  { id: 'thunder', lv: 5, weak: ['rainbow', 'aurora'], col: '#6a4fc0', lt: '#fff4a8', tint: '40,30,95', move: 'bolt' },
  { id: 'sand', lv: 7, weak: ['rain', 'glow'], col: '#b0742a', lt: '#f6dca0', tint: '165,118,50', move: 'dust' },
  { id: 'night', lv: 9, weak: ['meteor', 'moonbow'], col: '#4b3f9a', lt: '#c9c2ff', tint: '15,10,45', move: 'dark' },
  // the last boss: weak to legendary weathers (and the hardest everyday ones until two legendaries are found),
  // uses every other boss's move in turn, gets more time and pays double
  { id: 'chaos', lv: 15, weak: ['aurora', 'meteor', 'moonbow'], col: '#8a2f8f', lt: '#ffd27a', tint: '55,15,65', move: 'all', long: 1.4, pay: 2 },
];
const BOSS_BY = Object.fromEntries(BOSSES.map(b => [b.id, b]));
const CHAOS_MOVES = ['fire', 'ice', 'bolt', 'dust', 'dark'];
let haze = [], murk = 0, murkMax = 1; // the sand scorpion's dust clouds, and the nightmare's darkness
let boss = null, bossNext = 420 + rand() * 60, bossTune = false, bossRush = false, shake = 0;
const bn = b => t('bs.' + b.id);
const bossGap = () => 360 + rand() * 120;                                       // about every 6–8 minutes
const bossHp = () => clamp(3 + Math.floor((S.lv - 1) / 2), 3, 10);              // lv1–2: 3 strikes … lv15+: 10
const bossTime = (hp, b) => Math.round(clamp(60 + hp * 4 + Math.max(0, 8 - S.lv) * 3, 60, 100) * (b.long || 1)); // looser at low levels: lv1 ≈ 93 s
const bossAtkGap = () => Math.max(6, 15 - S.lv * 0.6) + rand() * 3;             // lv1 ≈ 14–17 s between attacks … lv15+ ≈ 6–9 s
const bossWeak = b => {
  const w = b.weak.filter(x => T[x].lv <= S.lv);
  if (b.id === 'chaos') { const leg = LEG.filter(x => S.found[x] && T[x].lv <= S.lv); return leg.length >= 2 ? leg : [...leg, ...w]; }
  return w.length ? w : ['rain'];
};
const bossR = () => 56 * cs;
const bossFight = () => !!(boss && boss.phase === 'fight' && boss.hp > 0);
const bossHome = () => ({ x: W / 2 + Math.sin(clock * 0.45) * Math.min(W * 0.18, 120), y: skyTop + bossR() * 0.85 });
function bossTick(dt) {
  shake = Math.max(0, shake - dt); murk = Math.max(0, murk - dt);
  if (haze.length) { for (const h of haze) h.t += dt; haze = haze.filter(h => h.t < h.life); }
  if (!boss) {
    if (S.tut < 3 || coachOn || (bossNext -= dt) > 0) return;
    if (gloom || rushOn() || turbs.length) { bossNext = 4; return; } // wait for the sky to clear
    bossNext = bossGap();
    const pool = BOSSES.filter(b => b.lv <= S.lv), unmet = pool.filter(b => !S.hint['b_' + b.id]);
    const b = unmet.length ? unmet[unmet.length - 1] : pool[Math.floor(rand() * pool.length)]; // a new boss shows itself first
    if (!S.hint['b_' + b.id]) introBoss(b); else startBoss(b);
    return;
  }
  const q = boss, home = bossHome(), r = bossR();
  q.t += dt; q.hit = Math.max(0, q.hit - dt * 2.2); q.cast = Math.max(0, q.cast - dt * 1.4);
  if (q.phase === 'come') {
    const p = Math.min(1, q.t / 2.2), e = 1 - (1 - p) ** 3;
    q.x = home.x; q.y = -r * 2 + (home.y + r * 2) * e;
    if (q.t >= 2.5) bossBegin();
  } else if (q.phase === 'fight') {
    q.x += (home.x - q.x) * Math.min(1, 3 * dt); q.y += (home.y - q.y) * Math.min(1, 3 * dt);
    if (q.hp > 0) {
      if ((q.left -= dt) <= 0) { q.left = 0; bossFlee(); }
      else if ((q.atk -= dt) <= 0) { q.atk = bossAtkGap(); bossAttack(); }
    }
  } else if (q.phase === 'win') {
    if (q.t > 1.4 && !q.gone) { q.gone = true; bossBoom(q); }
    if (q.t > 2.2) boss = null;
  } else if (q.phase === 'flee') {
    q.y -= (40 + q.t * 120) * dt; q.x += Math.sin(q.t * 9) * 40 * dt;
    if (q.t > 3) boss = null;
  }
  if (!boss) return;
  // its sky: embers rising round the fire beast, snow swirling round the frost giant
  if (!calm && q.phase !== 'win' && rand() < dt * 14) {
    const id = q.b.id === 'chaos' ? ['scorch', 'frost', 'thunder', 'sand', 'night'][Math.floor(rand() * 5)] : q.b.id;
    if (id === 'scorch') parts.push({ x: rand() * W, y: gT - rand() * 60, vx: (rand() - 0.5) * 20, vy: -40 - rand() * 50, t: 0, max: 2 + rand() * 1.5, c: rand() < 0.5 ? '#ffb347' : '#ff7a3a', k: 'dot', sz: 1.2 + rand() * 1.8 });
    else if (id === 'frost') parts.push({ x: rand() * W * 1.2 - W * 0.1, y: skyTop - 20, vx: 30 + rand() * 30, vy: 40 + rand() * 40, t: 0, max: 4, c: '#ffffff', k: 'dot', sz: 1.4 + rand() * 1.8 });
    else if (id === 'thunder') parts.push({ x: rand() * W, y: skyTop + rand() * (gT - skyTop), vx: (rand() - 0.5) * 120, vy: (rand() - 0.5) * 120, t: 0, max: 0.25, c: rand() < 0.5 ? '#fff4a8' : '#c9b8ff', k: 'dot', sz: 1 + rand() * 1.5 });
    else if (id === 'sand') parts.push({ x: -10, y: skyTop + rand() * (gT - skyTop), vx: 160 + rand() * 140, vy: (rand() - 0.5) * 30, t: 0, max: 3, c: rand() < 0.5 ? '#d9b77e' : '#b08a4e', k: 'dot', sz: 1 + rand() * 1.6 });
    else parts.push({ x: rand() * W, y: gT - rand() * 40, vx: (rand() - 0.5) * 10, vy: -20 - rand() * 20, t: 0, max: 3 + rand() * 2, c: rand() < 0.5 ? '#8a7ad8' : '#c9c2ff', k: 'dot', sz: 1.4 + rand() * 2.2 });
  }
  if (!calm && q.phase === 'fight' && (q.b.id === 'thunder' || q.b.id === 'chaos') && rand() < dt * 0.12) { flash = Math.max(flash, 0.35); sfx('thunder'); } // far thunder
  for (const s of q.shots) {
    s.t += dt;
    if (!calm && s.k !== 'shield' && rand() < 0.8) { const p = shotPos(s); // a trail behind each shot
      parts.push({ x: p.x, y: p.y, vx: (rand() - 0.5) * 30, vy: (rand() - 0.5) * 30, t: 0, max: 0.4, k: 'dot', sz: 2 + rand() * 2,
        c: s.k === 'fire' ? (rand() < 0.5 ? '#ffcf4a' : '#f07a2a') : s.k === 'ice' ? '#dff4ff' : s.k === 'bolt' ? '#fff4a8' : s.k === 'dust' ? '#c9a46a' : s.k === 'dark' ? '#3a2f7a' : T[s.w].d }); }
    if (s.t >= s.max) { s.done = true; shotLand(s); }
  }
  if (boss) boss.shots = boss.shots.filter(s => !s.done);
}
function startBoss(b) {
  const hp = bossHp(), time = bossTime(hp, b), r = bossR();
  boss = { b, phase: 'come', t: 0, hp, max: hp, time, left: time, atk: 5 + rand() * 2, shots: [], hit: 0, cast: 0, x: W / 2, y: -r * 2 };
  shake = 1.4; dropPtrs(); trail = [];
  banner = { txt: t('bossCome', { b: bn(b) }), t: 0, max: 2.6, c: b.col };
  toast(t('bossCome', { b: bn(b) }), t('bossComeD', { n: hp, s: time }));
  sfx('bossCome');
  if (sound.sfx && navigator.vibrate) try { navigator.vibrate([60, 60, 120]); } catch (e) { /* not allowed */ }
}
// the fight proper: every wish turns into a weather it fears
function bossBegin() {
  boss.phase = 'fight'; boss.t = 0;
  for (let i = 0; i < N; i++) { const l = L[i]; if (l.req) bossReq(i); else l.cool = Math.min(l.cool, 0.3 + i * 0.35); }
}
function bossReq(i) {
  const w = bossWeak(boss.b), have = L.slice(0, N).filter(l => l.req && l.req.boss).map(l => l.req.type);
  const fresh = w.filter(x => !have.includes(x)), pool = fresh.length && rand() < 0.6 ? fresh : w; // mix the weathers up
  L[i].req = { type: pool[Math.floor(rand() * pool.length)], t: 1, max: 1, age: 0, boss: 1 };
  helpT = Math.min(helpT, 0.8);
}
// a delivery that strikes the boss: a bolt of that weather flies up from the house
function bossStrike(i, w) {
  boss.hp--; boss.shots.push({ k: 'hit', i, w, t: 0, max: 0.55 });
}
function bossAttack() {
  const q = boss, b = q.b, move = b.move === 'all' ? CHAOS_MOVES[(q.n = (q.n || 0) + 1) % CHAOS_MOVES.length] : b.move;
  const open = [...Array(N).keys()].filter(i => L[i].req && L[i].req.boss && !L[i].shield);
  const shields = L.slice(0, N).filter(l => l.shield).length, maxSh = S.lv >= 8 ? 2 : 1;
  let s = null;
  if (move === 'dust') { if (haze.length < 2) s = { k: 'dust', x: W * (0.18 + rand() * 0.64), y: skyTop + 40 + rand() * Math.max(10, relY - skyTop - 130), t: 0, max: 0.8 }; }
  else if (move === 'dark') { if (murk <= 0) s = { k: 'dark', x: W / 2, y: (skyTop + relY) / 2, t: 0, max: 0.7 }; }
  else { const c = bossTarget(move); if (c) s = { k: move, c, t: 0, max: move === 'bolt' ? 0.3 : 0.8 }; }
  if (open.length && shields < maxSh && (!s || rand() < 0.4)) s = { k: 'shield', i: open[Math.floor(rand() * open.length)], t: 0, max: 0.7 };
  if (!s) return;
  if (s.c) s.c.marked = true;
  q.shots.push(s); q.cast = 1; sfx('bossAtk', { k: s.k });
}
// which cloud it goes for: the fire beast dries out water clouds (and, from lv4, the rain and snow you are making),
// the frost giant freezes weather clouds first
// and the thunder dragon splits a weather cloud back into the two clouds it was made from (never a legendary one)
function bossTarget(move) {
  const on = c => !c.dead && !c.marked && !(c.frozen > 0) && c.x > 30 && c.x < W - 30 && c.y > skyTop - 20;
  let pool;
  if (move === 'fire') { pool = clouds.filter(c => on(c) && !c.w && c.type === 'water');
    if (S.lv >= 4) pool.push(...clouds.filter(c => on(c) && c.w && bossWeak(boss.b).includes(c.type))); }
  else if (move === 'bolt') pool = clouds.filter(c => on(c) && c.w && !isLeg(c.type));
  else { pool = clouds.filter(c => on(c) && c.w); if (!pool.length) pool = clouds.filter(c => on(c) && !c.w); }
  return pool.length ? pool[Math.floor(rand() * pool.length)] : null;
}
function shotEnds(s) {
  const q = boss, from = { x: q.x, y: q.y + bossR() * 0.25 };
  if (s.k === 'hit') return [{ x: lotX(s.i), y: reqY(s.i) }, { x: q.x, y: q.y }];
  if (s.k === 'shield') return [from, { x: lotX(s.i), y: reqY(s.i) }];
  if (s.k === 'dust' || s.k === 'dark') return [from, { x: s.x, y: s.y }];
  return [from, { x: s.c.x, y: s.c.y }];
}
function shotPos(s) {
  const [a, b] = shotEnds(s), p = Math.min(1, s.t / s.max), e = s.k === 'hit' ? p * p : 1 - (1 - p) ** 2;
  const lift = s.k === 'hit' ? -60 : s.k === 'bolt' ? 0 : 40; // a little arc
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e + Math.sin(p * Math.PI) * lift * sc, p };
}
function shotLand(s) {
  const q = boss;
  if (s.k === 'hit') {
    q.hit = 1; shake = Math.max(shake, 0.25);
    burst(q.x, q.y, T[s.w].d, 22); burst(q.x, q.y, '#fffaf0', 10);
    fx.push({ k: 'ring', x: q.x, y: q.y, t: 0, max: 0.5, c: T[s.w].d, r: bossR() * 1.6 });
    floatT(q.x + (rand() - 0.5) * 40, q.y - bossR() * 0.9, '-1', '#c0392b', 26); sfx('bossHit');
    if (sound.sfx && navigator.vibrate) try { navigator.vibrate(30); } catch (e) { /* not allowed */ }
    if (q.hp <= 0 && q.phase === 'fight' && !q.shots.some(o => o.k === 'hit' && !o.done)) bossWin();
    return;
  }
  if (q.phase !== 'fight') return;
  if (s.k === 'shield') {
    const l = L[s.i]; if (!l.req || !l.req.boss) return;
    l.shield = 1; fx.push({ k: 'ring', x: lotX(s.i), y: reqY(s.i), t: 0, max: 0.6, c: q.b.col, r: 50 * sc });
    floatT(lotX(s.i), reqY(s.i) - 34 * sc, t('shieldOn'), q.b.col, 15); sfx('shield');
    return;
  }
  if (s.k === 'dust' || s.k === 'dark') { landArea(s); return; }
  const c = s.c; c.marked = false;
  if (c.dead) return;
  if (s.k === 'fire') { // dried out: a water cloud turns into warm air, a weather cloud goes up in steam
    for (let k = 0; k < 18; k++) parts.push({ x: c.x + (rand() - 0.5) * c.r, y: c.y, vx: (rand() - 0.5) * 40, vy: -40 - rand() * 60, t: 0, max: 1 + rand() * 0.6, c: 'rgba(255,255,255,.8)', k: 'dot', sz: 3 + rand() * 4 });
    burst(c.x, c.y, '#f07a2a', 14);
    if (c.w) c.dead = true; else { c.type = 'warm'; c.age = Math.min(c.age, 0.2); }
    floatT(c.x, c.y - c.r, t('dried'), q.b.col, 15); sfx('dry');
  } else if (s.k === 'ice') { // frozen still for a few seconds: no wind moves it and it will not fall
    c.frozen = 3.5 + Math.min(2.5, S.lv * 0.15); c.vx = c.vy = 0;
    burst(c.x, c.y, '#dff4ff', 16); floatT(c.x, c.y - c.r, t('frozen'), q.b.col, 15); sfx('freeze');
  } else if (s.k === 'bolt' && c.w) { // struck by lightning: back into the two clouds it was made from, flung apart
    c.dead = true;
    const [p1, p2] = ingr(c.type);
    [p1, p2].forEach((k, j) => { const x = c.x + (j ? 1 : -1) * c.r * 0.6;
      if (BASES.includes(k)) spawnBase(k, x, c.y); else spawnWeather(k, x, c.y);
      const n = clouds[clouds.length - 1]; n.vx = (j ? 1 : -1) * 170; n.vy = -60; n.age = 0; });
    burst(c.x, c.y, '#fff4a8', 20); flash = Math.max(flash, 0.5);
    floatT(c.x, c.y - c.r, t('split'), q.b.col, 15); sfx('thunder');
  }
}
function landArea(s) {
  const q = boss;
  if (s.k === 'dust') { // a sand cloud hangs in the sky and hides what is behind it
    haze.push({ x: s.x, y: s.y, r: (95 + Math.min(40, S.lv * 3)) * cs, t: 0, life: 6 + Math.min(3, S.lv * 0.2), ph: rand() * 6 });
    burst(s.x, s.y, '#c9a46a', 24); floatT(s.x, s.y, t('dusty'), q.b.col, 16); sfx('sandstorm');
  } else { // the whole sky goes dark for a few seconds
    murkMax = murk = 4 + Math.min(2, S.lv * 0.12);
    floatT(W / 2, skyTop + 40, t('darkness'), '#c9c2ff', 18); sfx('darken');
  }
}
function thaw(c) {
  c.frozen = 0;
  for (let k = 0; k < 10; k++) { const a = rand() * 6.283; parts.push({ x: c.x + Math.cos(a) * c.r, y: c.y + Math.sin(a) * c.r * 0.6, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 + 30, t: 0, max: 0.6, c: '#dff4ff', k: 'dot', sz: 2 + rand() * 1.5, drag: 1 }); }
  sfx('thaw');
}
// a shield takes the first right delivery
function breakShield(i) {
  const l = L[i], x = lotX(i), y = reqY(i);
  l.shield = 0; l.bounce = 1;
  burst(x, y, boss ? boss.b.col : '#8a8a8a', 16); burst(x, y, '#fffaf0', 10);
  floatT(x, y - 10, t('shieldBreak'), '#3b3228', 15); sfx('shieldBreak');
}
function bossEnd() {
  for (let i = 0; i < L.length; i++) { const l = L[i]; l.shield = 0; if (l.req && l.req.boss) { l.req = null; l.cool = 2 + rand() * 3; } }
  boss.shots = boss.shots.filter(s => s.k === 'hit');
  for (const c of clouds) c.marked = false;
  bossNext = bossGap();
}
function bossWin() {
  const q = boss, b = q.b, used = Math.max(1, Math.ceil(q.time - q.left)), quick = q.left / q.time;
  q.phase = 'win'; q.t = 0; shake = 1;
  const pay = Math.round((50 + S.lv * 30) * q.max / 3 * (1 + quick * 0.8) * (b.pay || 1)); // faster wins pay up to 80% more
  const jars = 1 + (quick >= 0.4 ? 1 : 0) + (S.lv >= 9 ? 1 : 0) + (b.pay ? 1 : 0);
  const first = !(S.boss[b.id] && S.boss[b.id].n);
  S.coins += pay; S.total += pay; S.bottle += jars;
  const rec = S.boss[b.id] || (S.boss[b.id] = { n: 0, b: 0 });
  rec.n++; rec.b = rec.b ? Math.min(rec.b, used) : used;
  addSt('boss');
  q.pay = pay;
  setTimeout(() => flyCoins(W / 2, H * 0.4, pay), 1400);
  banner = { txt: t('bossWin', { b: bn(b) }), t: -1.3, max: 3, c: b.col };
  setTimeout(() => toast(t('bossWin', { b: bn(b) }), t('bossWinD', { s: used }) + ' · ' + t('coinsN', { n: pay }) + ' · ' + t('bottleN', { n: jars })), 3200); // after the banner
  const deco = DECO.find(o => o.boss === b.id);
  if (first && deco) setTimeout(() => { toast(t('decoUnlock', { d: t('dn.' + deco.id) }), t('dd.' + deco.id)); sfx('claim'); }, 5200);
  bossEnd(); mark();
}
// the final blow lands: it bursts apart in a shower of light
function bossBoom(q) {
  const r = bossR();
  for (let k = 0; k < 80; k++) { const a = rand() * 6.283, s = 80 + rand() * 320;
    parts.push({ x: q.x, y: q.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: 1 + rand(), c: k % 3 === 0 ? '#fffaf0' : k % 3 === 1 ? q.b.col : q.b.lt, k: 'dot', sz: 2 + rand() * 3, drag: 1 }); }
  fx.push({ k: 'ring', x: q.x, y: q.y, t: 0, max: 0.9, c: q.b.col, r: r * 3 }); fx.push({ k: 'ring', x: q.x, y: q.y, t: 0, max: 1.3, c: '#f2c94c', r: r * 4.5 });
  shake = 0.6; confetti(); sfx('bossWin');
}
function bossFlee() {
  const q = boss; q.phase = 'flee'; q.t = 0;
  floatT(q.x, q.y - bossR() * 1.2, t('bossLaugh'), q.b.col, 22);
  toast(t('bossFlee', { b: bn(q.b) }), t('bossFleeD')); sfx('bossFlee');
  bossEnd(); mark();
}
// keep the battle theme in step
function syncBossTune() {
  const on = !!(boss && (boss.phase === 'come' || boss.phase === 'fight'));
  if (on !== bossTune) { bossTune = on; sound.setBoss(on, { id: boss ? boss.b.id : '' }); }
  const hurry = on && boss.phase === 'fight' && boss.left < 15 && boss.hp > 0;
  if (hurry !== bossRush) { bossRush = hurry; sound.bossHurry(hurry); }
}
// its portrait for the first-meeting card, painted with the same brush as in the sky
function bossPortrait(b) {
  const c = document.createElement('canvas'), w = 200, h = 160, k = 2, x = c.getContext('2d');
  c.width = w * k; c.height = h * k; x.scale(k, k);
  const old = g; g = x;
  try { g.translate(w / 2, h / 2 + 8); drawBossBody(b, 46, { mood: 'angry', hit: 0, cast: 0 }); } finally { g = old; }
  return c.toDataURL();
}
const portC = {};
const portrait = b => portC[b.id] || (portC[b.id] = bossPortrait(b));
function introBoss(b) {
  modalHold = true; dropPtrs(); trail = [];
  const hp = bossHp(), s = bossTime(hp, b);
  const weak = bossWeak(b).map(w => `<span class="bw" style="--c:${T[w].d}">${wn(w)}</span>`).join('');
  showModal(`<div class="card bossc" style="--bc:${b.col}"><small class="bk">${t('bossKick')}</small><img class="bimg" src="${portrait(b)}" alt="">
    <h2>${bn(b)}</h2><p class="bdesc">${t('bd.' + b.id)}</p><div class="bweak"><b>${t('bossWeak')}</b>${weak}</div>
    <ul class="brules"><li>${t('bossRule1', { n: hp, s })}</li><li>${t('bm.' + b.id)}</li><li>${t('bossRule2')}</li><li>${t('bossRule3')}</li></ul>
    <button class="pri wide" type="button">${t('bossGo')}</button></div>`,
    () => { modalHold = false; S.hint['b_' + b.id] = 1; mark(); startBoss(b); });
}

/* painting the bosses (at the origin, radius r) */
function drawBossBody(b, r, o) {
  ({ scorch: drawScorch, frost: drawFrost, thunder: drawThunder, sand: drawSand, night: drawNight, chaos: drawChaos })[b.id](r, o);
}
// shared brushes for the bosses: a glow round them, burning slanted eyes, rows of fangs, glowing cracks, armour plates
const rgba = (c, a) => `rgba(${c},${a})`;
function aura(r, k, c, a) {
  const gl = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * k); gl.addColorStop(0, rgba(c, a)); gl.addColorStop(1, rgba(c, 0));
  g.fillStyle = gl; g.beginPath(); g.arc(0, 0, r * k, 0, 6.283); g.fill();
}
const eyesShut = o => o.hit > 0.3 || o.mood === 'hurt';
// how far the jaw hangs open: a little while it glares, wide when it attacks, wider (and shaking) when it laughs
const jawOf = o => Math.min(1, (o.mood === 'laugh' ? 0.7 + Math.abs(Math.sin(clock * 12)) * 0.25 : 0.2) + o.cast * 0.6);
// a narrow eye that burns, its inner corner pulled down in a scowl (s: 1 for the right eye, -1 for the left)
function fierceEye(x, y, w, h, s, c, o, slit) {
  g.save(); g.translate(x, y); g.scale(s, 1);
  const gl = g.createRadialGradient(0, 0, 0, 0, 0, w * 2.2); gl.addColorStop(0, rgba(c, 0.65)); gl.addColorStop(1, rgba(c, 0));
  g.fillStyle = gl; g.beginPath(); g.arc(0, 0, w * 2.2, 0, 6.283); g.fill();
  if (eyesShut(o)) {
    g.strokeStyle = rgba(c, 1); g.lineWidth = Math.max(1.5, h * 0.5); g.lineCap = 'round';
    g.beginPath(); g.moveTo(-w, h * 0.3); g.lineTo(w, -h * 0.4); g.stroke();
  } else {
    const ey = g.createRadialGradient(0, 0, 0, 0, 0, w); ey.addColorStop(0, '#fffef2'); ey.addColorStop(0.4, rgba(c, 1)); ey.addColorStop(1, rgba(c, 0.8));
    g.fillStyle = ey; g.beginPath();
    g.moveTo(-w, h * 0.25); g.quadraticCurveTo(0, -h * 1.05, w, -h * 0.5); g.quadraticCurveTo(w * 0.25, h * 1.15, -w, h * 0.25); g.fill();
    if (slit) { g.fillStyle = 'rgba(12,6,18,.9)'; g.beginPath(); g.ellipse(w * 0.05, 0, w * 0.11, h * 0.8, 0, 0, 6.283); g.fill(); }
  }
  g.restore();
}
// a row of teeth from x0 to x1 (dir 1 points down), the outer two long fangs
function teeth(x0, x1, y, n, len, dir, col = '#f2ead6') {
  const w = (x1 - x0) / n;
  g.fillStyle = col; g.strokeStyle = 'rgba(30,14,8,.45)'; g.lineWidth = 0.8;
  for (let k = 0; k < n; k++) {
    const x = x0 + w * k, l = len * (k === 0 || k === n - 1 ? 1.9 : 0.6 + 0.25 * (k % 2));
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w * 0.35, y + dir * l * 0.6, x + w * 0.5, y + dir * l); g.quadraticCurveTo(x + w * 0.65, y + dir * l * 0.6, x + w, y); g.closePath(); g.fill(); g.stroke();
  }
}
// glowing cracks: a wide soft glow under a thin bright line (points in units of r)
function cracks(r, lines, c, w, a = 1) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [al, lw] of [[0.22, w * 3.2], [1, w]]) {
    g.strokeStyle = rgba(c, al * a); g.lineWidth = lw; g.beginPath();
    for (const pts of lines) pts.forEach(([x, y], i) => (i ? g.lineTo(x * r, y * r) : g.moveTo(x * r, y * r)));
    g.stroke();
  }
}
// a polygon in units of r
function poly(r, pts, fill, stroke, lw = 1.5) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * r, y * r) : g.moveTo(x * r, y * r))); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
// a glossy armour plate (the scorpion's chitin)
function plate(x, y, rx, ry, rot, dark = '#24130a', mid = '#6e4218', hi = '#d49a5a') {
  g.save(); g.translate(x, y); g.rotate(rot || 0);
  const gr = g.createRadialGradient(-rx * 0.3, -ry * 0.45, 0, 0, 0, Math.max(rx, ry) * 1.05);
  gr.addColorStop(0, hi); gr.addColorStop(0.4, mid); gr.addColorStop(1, dark);
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 6.283); g.fill();
  g.strokeStyle = 'rgba(14,7,3,.75)'; g.lineWidth = 1.2; g.stroke();
  g.fillStyle = 'rgba(255,236,200,.3)'; g.beginPath(); g.ellipse(-rx * 0.28, -ry * 0.5, rx * 0.42, ry * 0.16, -0.25, 0, 6.283); g.fill();
  g.restore();
}

// the fire beast: a magma lion. A charred skull-like head split by glowing cracks, great ridged horns,
// a mane of real flames, burning eyes under a heavy brow and a snarling jaw full of fangs over a molten throat
function drawScorch(r, o) {
  aura(r, 1.9, '255,100,25', 0.5);
  const jaw = jawOf(o);
  for (const [n, len, c0, c1, c2] of [[19, 1.6, '#6a0e04', '#d8381a', 'rgba(255,150,50,0)'], [17, 1.2, '#b82a0c', '#ff7e1c', 'rgba(255,215,110,0)']]) {
    for (let k = 0; k < n; k++) { // the flame mane, two layers
      const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 5.1, fl = 1 + 0.15 * Math.sin(clock * 8 + k * 2.3) + 0.06 * Math.sin(clock * 13 + k);
      const r0 = r * 0.45, r1 = r * len * fl * Math.max(0.5, 0.72 - 0.28 * Math.sin(a)), w = 0.2, tip = a + 0.22 * Math.sin(clock * 5 + k * 1.7);
      const gr = g.createLinearGradient(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(tip) * r1, Math.sin(tip) * r1);
      gr.addColorStop(0, c0); gr.addColorStop(0.55, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.beginPath();
      g.moveTo(Math.cos(a - w) * r0, Math.sin(a - w) * r0);
      g.bezierCurveTo(Math.cos(a - w * 0.8) * r1 * 0.6, Math.sin(a - w * 0.8) * r1 * 0.6, Math.cos(tip - 0.16) * r1 * 0.86, Math.sin(tip - 0.16) * r1 * 0.86, Math.cos(tip) * r1, Math.sin(tip) * r1);
      g.bezierCurveTo(Math.cos(tip + 0.06) * r1 * 0.7, Math.sin(tip + 0.06) * r1 * 0.7, Math.cos(a + w * 0.9) * r1 * 0.55, Math.sin(a + w * 0.9) * r1 * 0.55, Math.cos(a + w) * r0, Math.sin(a + w) * r0);
      g.closePath(); g.fill();
    }
  }
  for (const s of [-1, 1]) { // great ridged horns sweeping up and back from the temples
    g.save(); g.scale(s, 1);
    const hg = g.createLinearGradient(r * 0.3, -r * 0.4, r * 1.0, -r * 1.25);
    hg.addColorStop(0, '#1e120c'); hg.addColorStop(0.65, '#4a3222'); hg.addColorStop(1, '#ffb050');
    g.fillStyle = hg; g.beginPath(); g.moveTo(r * 0.26, -r * 0.44);
    g.bezierCurveTo(r * 0.58, -r * 0.8, r * 1.08, -r * 0.72, r * 1.0, -r * 1.26);
    g.bezierCurveTo(r * 0.9, -r * 0.84, r * 0.62, -r * 0.62, r * 0.48, -r * 0.3); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(140,96,60,.75)'; g.lineWidth = 1.2;
    for (let k = 1; k < 6; k++) { const u = k / 6, v = 1 - u, x = (v * v * 0.37 + 2 * v * u * 0.88 + u * u * 1.0) * r, y = (v * v * -0.37 + 2 * v * u * -0.7 + u * u * -1.24) * r, w = (1 - u) * 0.1 * r + 1;
      g.beginPath(); g.moveTo(x - w, y + w * 0.4); g.quadraticCurveTo(x, y - w * 0.3, x + w, y - w * 0.3); g.stroke(); }
    g.restore();
  }
  g.save(); g.translate(0, jaw * 0.2 * r); // the lower jaw, hanging open
  g.fillStyle = '#26100a'; g.beginPath(); g.moveTo(-r * 0.36, r * 0.36); g.quadraticCurveTo(-r * 0.3, r * 0.74, 0, r * 0.78); g.quadraticCurveTo(r * 0.3, r * 0.74, r * 0.36, r * 0.36); g.fill();
  g.restore();
  const head = g.createRadialGradient(0, -r * 0.15, r * 0.05, 0, 0, r * 0.75); // the head: charred stone
  head.addColorStop(0, '#6e3018'); head.addColorStop(0.55, '#3a170c'); head.addColorStop(1, '#1a0805');
  g.fillStyle = head; g.beginPath(); g.moveTo(0, -r * 0.66);
  g.bezierCurveTo(r * 0.34, -r * 0.66, r * 0.58, -r * 0.5, r * 0.64, -r * 0.12);
  g.bezierCurveTo(r * 0.68, r * 0.15, r * 0.5, r * 0.36, r * 0.34, r * 0.5);
  g.bezierCurveTo(r * 0.22, r * 0.62, -r * 0.22, r * 0.62, -r * 0.34, r * 0.5);
  g.bezierCurveTo(-r * 0.5, r * 0.36, -r * 0.68, r * 0.15, -r * 0.64, -r * 0.12);
  g.bezierCurveTo(-r * 0.58, -r * 0.5, -r * 0.34, -r * 0.66, 0, -r * 0.66); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,130,40,.3)'; g.lineWidth = 1.5; g.stroke(); // lit by its own mane
  const hot = 0.75 + 0.25 * Math.sin(clock * 3);
  cracks(r, [[[0, -0.64], [0.04, -0.46], [-0.03, -0.34], [0.02, -0.22]], [[-0.56, -0.22], [-0.44, -0.06], [-0.48, 0.12], [-0.4, 0.26]],
    [[0.56, -0.24], [0.45, -0.05], [0.5, 0.13], [0.41, 0.3]], [[-0.32, -0.54], [-0.22, -0.4], [-0.26, -0.3]], [[0.33, -0.55], [0.23, -0.42]]], '255,140,40', Math.max(1, r * 0.025), hot);
  g.fillStyle = '#4e200e'; g.beginPath(); g.ellipse(0, r * 0.2, r * 0.3, r * 0.22, 0, 0, 6.283); g.fill(); // the muzzle
  g.strokeStyle = '#120403'; g.lineWidth = Math.max(1.2, r * 0.025); // snarl wrinkles up the nose
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(s * r * 0.05, r * (0.0 + k * 0.05)); g.quadraticCurveTo(s * r * 0.14, r * (-0.02 + k * 0.05), s * r * 0.23, r * (0.05 + k * 0.06)); g.stroke(); }
  for (const s of [-1, 1]) fierceEye(s * r * 0.27, -r * 0.14, r * 0.13, r * 0.075, s, '255,190,50', o, true);
  for (const s of [-1, 1]) { // the heavy brow
    poly(r, [[s * 0.06, -0.2], [s * 0.5, -0.36], [s * 0.47, -0.22], [s * 0.1, -0.1]], '#140604');
    g.strokeStyle = 'rgba(255,150,60,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(s * r * 0.06, -r * 0.2); g.lineTo(s * r * 0.5, -r * 0.36); g.stroke();
  }
  g.fillStyle = '#0c0302'; g.beginPath(); g.moveTo(-r * 0.12, r * 0.15); g.lineTo(r * 0.12, r * 0.15); g.lineTo(0, r * 0.27); g.closePath(); g.fill(); // the nose
  g.fillStyle = rgba('255,120,30', hot); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.05, r * 0.19, r * 0.025, r * 0.015, 0, 0, 6.283); g.fill(); }
  const y0 = r * 0.36, h = r * (0.07 + jaw * 0.22); // the snarl: a molten throat behind the fangs
  const th = g.createRadialGradient(0, y0 + h * 0.6, 0, 0, y0 + h * 0.6, r * 0.32);
  th.addColorStop(0, '#ffd25a'); th.addColorStop(0.45, '#c8320c'); th.addColorStop(1, '#2a0804');
  g.fillStyle = th; g.beginPath(); g.moveTo(-r * 0.3, y0); g.quadraticCurveTo(0, y0 - r * 0.06, r * 0.3, y0); g.quadraticCurveTo(r * 0.22, y0 + h * 1.25, 0, y0 + h * 1.3); g.quadraticCurveTo(-r * 0.22, y0 + h * 1.25, -r * 0.3, y0); g.fill();
  teeth(-r * 0.27, r * 0.27, y0 - r * 0.03, 7, r * 0.07, 1);
  teeth(-r * 0.21, r * 0.21, y0 + h * 1.2, 5, r * 0.06, -1);
  for (let k = 0; k < 5; k++) { const p = (clock * 0.5 + k * 0.2) % 1; // embers drifting off the mane
    g.fillStyle = rgba('255,190,80', 1 - p); g.beginPath(); g.arc(Math.sin(k * 2.1 + clock) * r * 0.9, r * 0.2 - p * r * 1.6, 1.2 + (1 - p) * 1.5, 0, 6.283); g.fill(); }
}

// the frost giant: a craggy head of faceted ice on armoured shoulders, a crown of jagged shards,
// deep-set burning blue eyes under a heavy brow, and a long beard of icicles
function drawFrost(r, o) {
  aura(r, 1.95, '170,225,255', 0.5);
  const jaw = jawOf(o);
  const shard = (xb, yb, xt, yt, w) => { // a two-tone ice shard from its base to its tip
    const dx = xt - xb, dy = yt - yb, d = Math.hypot(dx, dy) || 1, nx = -dy / d * w, ny = dx / d * w;
    poly(r, [[xb - nx, yb - ny], [xt, yt], [xb, yb]], '#eef9ff'); poly(r, [[xb + nx, yb + ny], [xt, yt], [xb, yb]], '#7fb4dc');
    poly(r, [[xb - nx, yb - ny], [xt, yt], [xb + nx, yb + ny]], null, '#2c6496', 1.2);
  };
  poly(r, [[-1.42, 1.12], [-1.28, 0.55], [-0.78, 0.36], [0, 0.48], [0.78, 0.36], [1.28, 0.55], [1.42, 1.12]], '#4f86b8', '#1f4a74', 2); // shoulders
  poly(r, [[-1.28, 0.55], [-0.78, 0.36], [-0.52, 0.64], [-1.02, 0.78]], 'rgba(255,255,255,.4)');
  poly(r, [[1.28, 0.55], [0.78, 0.36], [0.52, 0.64], [1.02, 0.78]], 'rgba(16,44,84,.35)');
  poly(r, [[-0.52, 0.64], [0, 0.48], [0.52, 0.64], [0, 0.9]], 'rgba(200,235,255,.25)');
  for (const s of [-1, 1]) { shard(s * 0.95, 0.5, s * 1.08, -0.35, 0.09); shard(s * 1.2, 0.6, s * 1.52, 0.02, 0.08); shard(s * 0.72, 0.42, s * 0.66, -0.12, 0.06); }
  [[-0.5, 0.35, -0.62], [-0.32, 0.62, -0.4], [-0.14, 0.5, -0.12], [0, 1.0, 0], [0.14, 0.55, 0.14], [0.32, 0.7, 0.42], [0.5, 0.4, 0.64]] // the crown of shards
    .forEach(([x, h, tx]) => shard(x, -0.5, tx * 1.05, -0.5 - h, 0.07));
  const HD = [[0, -0.72], [0.3, -0.66], [0.52, -0.48], [0.61, -0.18], [0.56, 0.12], [0.44, 0.36], [0.26, 0.5], [0, 0.56], [-0.26, 0.5], [-0.44, 0.36], [-0.56, 0.12], [-0.61, -0.18], [-0.52, -0.48], [-0.3, -0.66]];
  const hg = g.createLinearGradient(-r * 0.5, -r * 0.7, r * 0.5, r * 0.5); hg.addColorStop(0, '#d6eeff'); hg.addColorStop(0.5, '#8cbde2'); hg.addColorStop(1, '#33689a');
  poly(r, HD, hg, '#1c4672', 2.2);
  poly(r, [[-0.3, -0.66], [0, -0.72], [-0.1, -0.4], [-0.52, -0.48]], 'rgba(255,255,255,.45)'); // facets
  poly(r, [[0.3, -0.66], [0.52, -0.48], [0.2, -0.36], [0, -0.72]], 'rgba(255,255,255,.18)');
  poly(r, [[0.61, -0.18], [0.56, 0.12], [0.34, 0.08], [0.4, -0.12]], 'rgba(14,40,80,.3)');
  poly(r, [[-0.61, -0.18], [-0.56, 0.12], [-0.36, 0.06], [-0.42, -0.14]], 'rgba(255,255,255,.28)');
  poly(r, [[0.44, 0.36], [0.26, 0.5], [0.18, 0.3]], 'rgba(14,40,80,.3)');
  for (const s of [-1, 1]) { g.fillStyle = '#0a2038'; g.beginPath(); g.ellipse(s * r * 0.26, -r * 0.1, r * 0.17, r * 0.09, s * -0.2, 0, 6.283); g.fill(); } // sockets
  for (const s of [-1, 1]) fierceEye(s * r * 0.26, -r * 0.1, r * 0.12, r * 0.06, s, '120,236,255', o, false);
  poly(r, [[-0.6, -0.24], [-0.1, -0.12], [0, -0.18], [0.1, -0.12], [0.6, -0.24], [0.52, -0.38], [0, -0.3], [-0.52, -0.38]], '#28557f', '#163a5e', 1.5); // the brow
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-r * 0.52, -r * 0.38); g.lineTo(0, -r * 0.3); g.lineTo(r * 0.52, -r * 0.38); g.stroke();
  poly(r, [[0, -0.14], [0.08, 0.15], [0, 0.19]], 'rgba(14,40,80,.4)'); poly(r, [[0, -0.14], [-0.08, 0.15], [0, 0.19]], 'rgba(255,255,255,.4)'); // the nose
  const y0 = r * 0.29, h = r * (0.035 + jaw * 0.17); // a grim mouth with teeth of ice
  poly(r, [[-0.24, y0 / r], [0.24, y0 / r], [0.18, (y0 + h) / r], [-0.18, (y0 + h) / r]], '#061426');
  teeth(-r * 0.22, r * 0.22, y0, 6, r * 0.05, 1, '#e6f7ff'); teeth(-r * 0.17, r * 0.17, y0 + h, 5, r * 0.04, -1, '#e6f7ff');
  const by = y0 + h + r * 0.04; // the icicle beard
  for (let k = 0; k < 9; k++) { const x = (k - 4) * 0.095, len = 0.28 + ((k * 5) % 4) * 0.09 + (4 - Math.abs(k - 4)) * 0.05;
    poly(r, [[x - 0.05, by / r], [x + 0.005, by / r + len], [x, by / r]], '#f2fbff'); poly(r, [[x + 0.05, by / r], [x + 0.005, by / r + len], [x, by / r]], '#9cc8e8');
    poly(r, [[x - 0.05, by / r], [x + 0.005, by / r + len], [x + 0.05, by / r]], null, '#3a76a8', 1); }
  if (o.cast > 0.1) for (let k = 0; k < 3; k++) { // frost breath
    const y = y0 + r * (0.1 + k * 0.18), gr = g.createRadialGradient(0, y, 0, 0, y, r * (0.2 + k * 0.08));
    gr.addColorStop(0, `rgba(235,250,255,${0.6 * o.cast})`); gr.addColorStop(1, 'rgba(235,250,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, y, r * (0.2 + k * 0.08), 0, 6.283); g.fill(); }
  for (let k = 0; k < 4; k++) { const a = clock * 0.7 + k * 1.57; sparkle(Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.8 - r * 0.2, 2.5 + (k % 2) * 1.5, '#ffffff'); }
}

// the thunder dragon: a long dark scaled body coiling behind, a horned head with spined frills,
// burning slit eyes, long whiskers, and a jaw of fangs that crackles with lightning
function drawThunder(r, o) {
  aura(r, 1.95, '110,100,255', 0.45);
  const jaw = jawOf(o);
  const P = u => [(u - 0.5) * r * 3.5, r * 0.55 + Math.sin(u * 7 + clock * 2) * r * 0.3 - Math.sin(u * Math.PI) * r * 0.3];
  const rib = (w, col, dy) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
    for (let k = 0; k <= 30; k++) { const [x, y] = P(k / 30); k ? g.lineTo(x, y + dy) : g.moveTo(x, y + dy); } g.stroke(); };
  for (let k = 1; k < 14; k++) { // dorsal fins
    const [x, y0] = P(k / 14), y = y0 - r * 0.16;
    g.fillStyle = '#16123e'; g.beginPath(); g.moveTo(x - r * 0.09, y + r * 0.04); g.quadraticCurveTo(x - r * 0.02, y - r * 0.12, x + r * 0.07, y - r * 0.24); g.quadraticCurveTo(x + r * 0.03, y - r * 0.06, x + r * 0.08, y + r * 0.04); g.fill();
    g.strokeStyle = '#d8b050'; g.lineWidth = 1; g.stroke();
  }
  rib(r * 0.46, '#0e0c2c', 0); rib(r * 0.38, '#2a2670', 0); rib(r * 0.1, '#5a54c0', -r * 0.1); rib(r * 0.11, '#b89048', r * 0.11);
  g.strokeStyle = 'rgba(150,140,240,.45)'; g.lineWidth = 1; // scales
  for (let k = 0; k < 40; k++) { const u = (k + 0.5) / 40, [x, y] = P(u); for (const dy of [-0.05, 0.05]) { g.beginPath(); g.arc(x, y + dy * r, r * 0.05, 0.2, 2.9); g.stroke(); } }
  for (const s of [-1, 1]) { // antlers, swept back and branching, gold-tipped
    g.save(); g.scale(s, 1); g.lineCap = 'round';
    const ag = g.createLinearGradient(r * 0.2, -r * 0.4, r * 0.8, -r * 1.25); ag.addColorStop(0, '#2a2030'); ag.addColorStop(1, '#e8c25a');
    g.strokeStyle = ag; g.lineWidth = r * 0.09; g.beginPath(); g.moveTo(r * 0.2, -r * 0.42); g.bezierCurveTo(r * 0.36, -r * 0.8, r * 0.6, -r * 0.9, r * 0.82, -r * 1.25); g.stroke();
    g.lineWidth = r * 0.05; g.beginPath(); g.moveTo(r * 0.44, -r * 0.82); g.lineTo(r * 0.78, -r * 0.78); g.moveTo(r * 0.33, -r * 0.66); g.lineTo(r * 0.2, -r * 0.98); g.moveTo(r * 0.62, -r * 0.98); g.lineTo(r * 0.58, -r * 1.2); g.stroke();
    g.fillStyle = 'rgba(60,40,150,.75)'; g.beginPath(); g.moveTo(r * 0.48, -r * 0.1); // the spined frill on the cheek
    g.lineTo(r * 1.02, -r * 0.42); g.quadraticCurveTo(r * 0.92, -r * 0.24, r * 1.08, -r * 0.12); g.quadraticCurveTo(r * 0.9, -r * 0.02, r * 0.98, r * 0.18); g.lineTo(r * 0.44, r * 0.14); g.closePath(); g.fill();
    g.strokeStyle = '#d8b050'; g.lineWidth = 1.4; g.beginPath();
    for (const [x, y] of [[1.02, -0.42], [1.08, -0.12], [0.98, 0.18]]) { g.moveTo(r * 0.47, -r * 0.0); g.lineTo(r * x, r * y); } g.stroke();
    g.restore();
  }
  g.save(); g.translate(0, jaw * 0.18 * r); // the lower jaw
  g.fillStyle = '#16123e'; g.beginPath(); g.moveTo(-r * 0.32, r * 0.3); g.quadraticCurveTo(-r * 0.22, r * 0.72, 0, r * 0.76); g.quadraticCurveTo(r * 0.22, r * 0.72, r * 0.32, r * 0.3); g.fill();
  teeth(-r * 0.2, r * 0.2, r * 0.54, 6, r * 0.05, -1);
  g.restore();
  const hg = g.createLinearGradient(0, -r * 0.6, 0, r * 0.7); hg.addColorStop(0, '#6a64d0'); hg.addColorStop(0.5, '#2e2a7a'); hg.addColorStop(1, '#14103e');
  g.fillStyle = hg; g.beginPath(); g.moveTo(0, -r * 0.6); // the head, long in the snout
  g.bezierCurveTo(r * 0.42, -r * 0.58, r * 0.58, -r * 0.3, r * 0.52, -r * 0.04);
  g.bezierCurveTo(r * 0.46, r * 0.22, r * 0.3, r * 0.34, r * 0.25, r * 0.52); g.quadraticCurveTo(r * 0.16, r * 0.66, 0, r * 0.67);
  g.quadraticCurveTo(-r * 0.16, r * 0.66, -r * 0.25, r * 0.52); g.bezierCurveTo(-r * 0.3, r * 0.34, -r * 0.46, r * 0.22, -r * 0.52, -r * 0.04);
  g.bezierCurveTo(-r * 0.58, -r * 0.3, -r * 0.42, -r * 0.58, 0, -r * 0.6); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(190,180,255,.6)'; g.lineWidth = 1.6; g.stroke();
  g.strokeStyle = 'rgba(160,150,255,.35)'; g.lineWidth = 1; // forehead scales
  for (let row = 0; row < 3; row++) for (let k = -2; k <= 2; k++) { g.beginPath(); g.arc(k * r * 0.12 + (row % 2) * r * 0.06, -r * (0.48 - row * 0.08), r * 0.06, 0.2, 2.9); g.stroke(); }
  g.fillStyle = 'rgba(140,130,230,.35)'; g.beginPath(); g.ellipse(0, r * 0.3, r * 0.13, r * 0.3, 0, 0, 6.283); g.fill(); // snout ridge
  for (const s of [-1, 1]) fierceEye(s * r * 0.25, -r * 0.16, r * 0.13, r * 0.07, s, '255,236,110', o, true);
  for (const s of [-1, 1]) { poly(r, [[s * 0.06, -0.24], [s * 0.5, -0.34], [s * 0.62, -0.5], [s * 0.44, -0.22], [s * 0.1, -0.12]], '#0e0a2e'); }
  g.fillStyle = '#05030f'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.08, r * 0.58, r * 0.035, r * 0.02, s * 0.5, 0, 6.283); g.fill(); }
  const y0 = r * 0.42, h = r * (0.04 + jaw * 0.16); // the jaw line, glowing when it calls the lightning
  const mg = g.createLinearGradient(0, y0, 0, y0 + h); mg.addColorStop(0, '#0a0620'); mg.addColorStop(1, o.cast > 0.1 ? '#fff4a8' : '#2a1040');
  g.fillStyle = mg; g.beginPath(); g.moveTo(-r * 0.3, y0 - r * 0.1); g.quadraticCurveTo(0, y0 + h * 0.3, r * 0.3, y0 - r * 0.1); g.quadraticCurveTo(r * 0.18, y0 + h * 1.5, 0, y0 + h * 1.6); g.quadraticCurveTo(-r * 0.18, y0 + h * 1.5, -r * 0.3, y0 - r * 0.1); g.fill();
  teeth(-r * 0.27, r * 0.27, y0 - r * 0.04, 7, r * 0.06, 1);
  g.strokeStyle = 'rgba(240,220,150,.85)'; g.lineWidth = Math.max(1.2, r * 0.025); g.lineCap = 'round'; // whiskers
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * 0.2, r * 0.5);
    g.bezierCurveTo(s * r * 0.7, r * (0.4 + Math.sin(clock * 3) * 0.15), s * r * 1.05, r * (0.85 + Math.sin(clock * 3 + 1) * 0.15), s * r * 1.5, r * (0.55 + Math.sin(clock * 3 + 2) * 0.18)); g.stroke(); }
  if (Math.sin(clock * 6) > 0.1 || o.cast > 0.1) { // lightning crackling between the antlers
    zigzag(-r * 0.82, -r * 1.25, -r * 0.2, -r * 0.95, '#fff4a8', 2); zigzag(r * 0.82, -r * 1.25, r * 0.2, -r * 0.95, '#fff4a8', 2);
    if (o.cast > 0.1) zigzag(-r * 0.82, -r * 1.25, r * 0.82, -r * 1.25, '#ffffff', 1.5);
  }
}

// the sandstorm scorpion: armoured in glossy chitin, eight jointed legs, two great serrated pincers,
// a segmented tail arching over its head to a venom-dripping sting, and a cluster of small red eyes
function drawSand(r, o) {
  aura(r, 1.9, '210,160,80', 0.45);
  const jaw = jawOf(o);
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { // legs
    const m = Math.sin(clock * 6 + k * 1.7 + s) * r * 0.04, hip = [s * r * 0.4, r * (0.12 + k * 0.1)];
    const knee = [s * r * (0.78 + k * 0.06), r * (-0.12 + k * 0.14) + m], foot = [s * r * (1.02 + k * 0.08), r * (0.34 + k * 0.12)];
    for (const [w, c] of [[r * 0.08, '#1e1006'], [r * 0.035, '#8a5a28']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...hip); g.lineTo(...knee); g.lineTo(...foot); g.stroke(); }
  }
  const sw = Math.sin(clock * 2) * 0.08; // the tail: plates along a curve, then the sting
  const C = [[0, 0.5], [1.45 + sw, 0.32], [1.2 + sw, -1.55], [0.14 + sw, -1.1]], pts = [];
  for (let k = 0; k <= 12; k++) { const u = k / 12, v = 1 - u; pts.push([0, 1].map(j => (v ** 3 * C[0][j] + 3 * v * v * u * C[1][j] + 3 * v * u * u * C[2][j] + u ** 3 * C[3][j]) * r)); }
  pts.forEach(([x, y], k) => { if (k === 0) return; const [px, py] = pts[k - 1]; plate(x, y, r * (0.21 - k * 0.008), r * (0.16 - k * 0.006), Math.atan2(y - py, x - px)); });
  const [tx, ty] = pts[12], ven = 0.6 + 0.4 * Math.sin(clock * 4);
  plate(tx - r * 0.04, ty + r * 0.08, r * 0.13, r * 0.11, 0.6, '#2a0e06', '#7a2a12', '#d8704a'); // the venom bulb
  g.fillStyle = '#120604'; g.beginPath(); g.moveTo(tx - r * 0.12, ty + r * 0.1); g.quadraticCurveTo(tx - r * 0.3, ty + r * 0.2, tx - r * 0.24, ty + r * 0.44); g.quadraticCurveTo(tx - r * 0.16, ty + r * 0.22, tx - r * 0.02, ty + r * 0.16); g.fill();
  const vg = g.createRadialGradient(tx - r * 0.24, ty + r * 0.46, 0, tx - r * 0.24, ty + r * 0.46, r * 0.12); vg.addColorStop(0, rgba('190,255,90', ven)); vg.addColorStop(1, rgba('120,220,60', 0));
  g.fillStyle = vg; g.beginPath(); g.arc(tx - r * 0.24, ty + r * 0.46, r * 0.12, 0, 6.283); g.fill();
  for (const s of [-1, 1]) { // the pincers
    plate(s * r * 0.62, -r * 0.02, r * 0.24, r * 0.1, s * -0.25);
    plate(s * r * 0.95, -r * 0.3, r * 0.22, r * 0.1, s * -1.1);
    const hx = s * r * 1.12, hy = -r * 0.62, op = 0.18 + 0.15 * Math.sin(clock * 3 + s) + o.cast * 0.35 + (o.mood === 'laugh' ? Math.abs(Math.sin(clock * 14)) * 0.3 : 0);
    g.save(); g.translate(hx, hy); g.rotate(s * 0.35); g.scale(1.45, 1.45);
    for (const [j, rot] of [[-1, 0], [1, op]]) { // the fixed finger, then the moving one
      g.save(); g.translate(j * r * 0.06, -r * 0.08); g.rotate(j * rot);
      const fg = g.createLinearGradient(0, 0, 0, -r * 0.36); fg.addColorStop(0, '#5a3614'); fg.addColorStop(1, '#140a04');
      g.fillStyle = fg; g.beginPath(); g.moveTo(-j * r * 0.06, 0); g.quadraticCurveTo(j * r * 0.1, -r * 0.2, -j * r * 0.02 + j * r * 0.02, -r * 0.38); g.quadraticCurveTo(-j * r * 0.02, -r * 0.18, j * r * 0.06, 0); g.fill();
      g.fillStyle = '#e8c890'; for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(-j * r * 0.005, -r * 0.08 * k, r * 0.012, 0, 6.283); g.fill(); } // serrations
      g.restore();
    }
    g.restore();
    plate(hx, hy + r * 0.02, r * 0.27, r * 0.19, s * 0.35);
  }
  for (let k = 3; k >= 1; k--) plate(0, r * (0.18 + k * 0.12), r * (0.5 - k * 0.04), r * 0.16, 0); // the body plates
  plate(0, r * 0.06, r * 0.5, r * 0.36, 0); // the head shield
  g.strokeStyle = 'rgba(10,5,2,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -r * 0.28); g.lineTo(0, r * 0.12); g.stroke();
  const glow = eyesShut(o) ? 0.35 : 1; // the eyes: two big ones in the middle, a cluster on each side
  for (const [x, y, rr] of [[-0.07, -0.12, 0.05], [0.07, -0.12, 0.05], [-0.28, -0.06, 0.025], [-0.33, -0.02, 0.022], [-0.3, 0.03, 0.02], [0.28, -0.06, 0.025], [0.33, -0.02, 0.022], [0.3, 0.03, 0.02]]) {
    const gl = g.createRadialGradient(x * r, y * r, 0, x * r, y * r, rr * r * 3); gl.addColorStop(0, rgba('255,70,30', 0.7 * glow)); gl.addColorStop(1, rgba('255,70,30', 0));
    g.fillStyle = gl; g.beginPath(); g.arc(x * r, y * r, rr * r * 3, 0, 6.283); g.fill();
    g.fillStyle = rgba('255,110,60', glow); g.beginPath(); g.arc(x * r, y * r, rr * r, 0, 6.283); g.fill();
    g.fillStyle = rgba('255,240,220', glow); g.beginPath(); g.arc(x * r - rr * r * 0.3, y * r - rr * r * 0.3, rr * r * 0.35, 0, 6.283); g.fill();
  }
  for (const s of [-1, 1]) { // the little jaws at the front, working away
    const a = s * (0.2 + jaw * 0.5 + Math.sin(clock * 9) * 0.08);
    g.save(); g.translate(s * r * 0.08, r * 0.38); g.rotate(a);
    g.fillStyle = '#1a0c04'; g.beginPath(); g.moveTo(-r * 0.04, 0); g.quadraticCurveTo(s * r * 0.05, r * 0.12, -s * r * 0.03, r * 0.2); g.quadraticCurveTo(s * r * 0.0, r * 0.1, r * 0.04, 0); g.fill();
    g.restore();
  }
}

// the nightmare: a tall wraith in a torn, smoking cloak, two black horns, a bone-white skull deep in its hood
// with burning eye sockets and a gaping jaw, and skeletal claws reaching out of the dark
function drawNight(r, o) {
  aura(r, 2, '70,40,150', 0.55);
  const jaw = jawOf(o);
  for (let k = 0; k < 5; k++) { const p = (clock * 0.25 + k * 0.2) % 1, x = Math.sin(k * 2.7 + clock * 0.6) * r * 0.9; // smoke rising off it
    const gr = g.createRadialGradient(x, -r * 0.3 - p * r, 0, x, -r * 0.3 - p * r, r * (0.2 + p * 0.25));
    gr.addColorStop(0, `rgba(40,26,80,${0.5 * (1 - p)})`); gr.addColorStop(1, 'rgba(40,26,80,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, -r * 0.3 - p * r, r * (0.2 + p * 0.25), 0, 6.283); g.fill(); }
  for (const s of [-1, 1]) { // horns
    g.save(); g.scale(s, 1);
    const hg = g.createLinearGradient(r * 0.2, -r * 0.7, r * 0.7, -r * 1.45); hg.addColorStop(0, '#0c0818'); hg.addColorStop(1, '#8a80b0');
    g.fillStyle = hg; g.beginPath(); g.moveTo(r * 0.16, -r * 0.82); g.bezierCurveTo(r * 0.45, -r * 1.0, r * 0.55, -r * 1.25, r * 0.4, -r * 1.48);
    g.bezierCurveTo(r * 0.68, -r * 1.22, r * 0.6, -r * 0.88, r * 0.34, -r * 0.68); g.closePath(); g.fill();
    g.restore();
  }
  const cl = g.createLinearGradient(0, -r * 1.2, 0, r * 1.3); // the torn cloak
  cl.addColorStop(0, '#2c2260'); cl.addColorStop(0.5, '#120c2e'); cl.addColorStop(1, 'rgba(8,5,20,0)');
  g.fillStyle = cl; g.beginPath(); g.moveTo(0, -r * 1.18);
  g.quadraticCurveTo(r * 0.38, -r * 0.98, r * 0.55, -r * 0.55); g.quadraticCurveTo(r * 0.92, -r * 0.15, r * 0.98, r * 0.5);
  for (let k = 0; k <= 12; k++) { const x = r * (0.98 - k * 0.163), y = r * (k % 2 ? 0.72 : 1.22 + 0.1 * Math.sin(clock * 3 + k * 1.3)); g.lineTo(x + Math.sin(clock * 2 + k) * r * 0.03, y); }
  g.quadraticCurveTo(-r * 0.92, -r * 0.15, -r * 0.55, -r * 0.55); g.quadraticCurveTo(-r * 0.38, -r * 0.98, 0, -r * 1.18); g.fill();
  g.strokeStyle = 'rgba(150,130,255,.5)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-r * 0.55, -r * 0.55); g.quadraticCurveTo(-r * 0.38, -r * 0.98, 0, -r * 1.18); g.quadraticCurveTo(r * 0.38, -r * 0.98, r * 0.55, -r * 0.55); g.stroke();
  g.fillStyle = '#04020a'; g.beginPath(); g.ellipse(0, -r * 0.3, r * 0.44, r * 0.54, 0, 0, 6.283); g.fill(); // the dark inside the hood
  const sk = g.createLinearGradient(0, -r * 0.66, 0, r * 0.12); // the skull
  sk.addColorStop(0, '#e6e0f6'); sk.addColorStop(0.6, '#8a80b0'); sk.addColorStop(1, 'rgba(60,50,100,0)');
  g.fillStyle = sk; g.beginPath(); g.moveTo(0, -r * 0.66);
  g.bezierCurveTo(r * 0.26, -r * 0.66, r * 0.34, -r * 0.42, r * 0.3, -r * 0.24); g.quadraticCurveTo(r * 0.27, -r * 0.08, r * 0.16, -r * 0.04);
  g.lineTo(-r * 0.16, -r * 0.04); g.quadraticCurveTo(-r * 0.27, -r * 0.08, -r * 0.3, -r * 0.24); g.bezierCurveTo(-r * 0.34, -r * 0.42, -r * 0.26, -r * 0.66, 0, -r * 0.66); g.fill();
  for (const s of [-1, 1]) { g.fillStyle = '#05030c'; g.beginPath(); g.moveTo(s * r * 0.03, -r * 0.3); g.quadraticCurveTo(s * r * 0.12, -r * 0.44, s * r * 0.25, -r * 0.4); g.quadraticCurveTo(s * r * 0.24, -r * 0.24, s * r * 0.05, -r * 0.24); g.fill(); } // sockets
  for (const s of [-1, 1]) fierceEye(s * r * 0.14, -r * 0.32, r * 0.08, r * 0.045, s, '214,196,255', o, false);
  g.fillStyle = '#05030c'; g.beginPath(); g.moveTo(0, -r * 0.2); g.lineTo(r * 0.04, -r * 0.12); g.lineTo(-r * 0.04, -r * 0.12); g.closePath(); g.fill(); // nose
  const y0 = -r * 0.06, h = r * (0.06 + jaw * 0.24); // the gaping jaw
  g.fillStyle = '#05030c'; g.beginPath(); g.moveTo(-r * 0.15, y0); g.lineTo(r * 0.15, y0); g.lineTo(r * 0.11, y0 + h); g.lineTo(-r * 0.11, y0 + h); g.closePath(); g.fill();
  teeth(-r * 0.15, r * 0.15, y0, 8, r * 0.06, 1, '#ddd6f0');
  g.fillStyle = 'rgba(160,150,200,.8)'; g.beginPath(); g.moveTo(-r * 0.13, y0 + h); g.quadraticCurveTo(0, y0 + h + r * 0.1, r * 0.13, y0 + h); g.lineTo(r * 0.11, y0 + h + r * 0.02); g.quadraticCurveTo(0, y0 + h + r * 0.07, -r * 0.11, y0 + h + r * 0.02); g.fill();
  teeth(-r * 0.12, r * 0.12, y0 + h, 7, r * 0.05, -1, '#ddd6f0');
  for (const s of [-1, 1]) { // skeletal claws reaching out of the sleeves
    const cx = s * r * 0.92, cy = r * 0.18, curl = 0.2 + 0.15 * Math.sin(clock * 2 + s) + o.cast * 0.3;
    g.strokeStyle = '#cfc8e6'; g.lineCap = 'round';
    for (let f = 0; f < 4; f++) {
      const ang = (s > 0 ? -0.9 : Math.PI + 0.9) + s * f * 0.32;
      const l1 = r * (0.22 - Math.abs(f - 1.5) * 0.02), x1 = cx + Math.cos(ang) * l1, y1 = cy + Math.sin(ang) * l1;
      const a2 = ang + s * curl * 1.6, x2 = x1 + Math.cos(a2) * l1 * 0.9, y2 = y1 + Math.sin(a2) * l1 * 0.9;
      g.lineWidth = Math.max(1.5, r * 0.035); g.beginPath(); g.moveTo(cx, cy); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.fillStyle = '#3a3060'; g.beginPath(); g.arc(x1, y1, Math.max(1.2, r * 0.025), 0, 6.283); g.fill();
      g.fillStyle = '#f0ecff'; g.beginPath(); const a3 = a2 + s * 0.6; g.moveTo(x2 - Math.sin(a2) * 1.5, y2 + Math.cos(a2) * 1.5); g.lineTo(x2 + Math.cos(a3) * r * 0.1, y2 + Math.sin(a3) * r * 0.1); g.lineTo(x2 + Math.sin(a2) * 1.5, y2 - Math.cos(a2) * 1.5); g.fill();
    }
    g.fillStyle = '#cfc8e6'; g.beginPath(); g.ellipse(cx, cy, r * 0.07, r * 0.05, 0, 0, 6.283); g.fill();
  }
}

// the chaos cloud king: a towering storm cloud lit from inside by lightning, a face in the storm with
// blazing eyes and a maw of lightning teeth, a jagged iron crown, and an orb of every other boss's power circling it
function drawChaos(r, o) {
  aura(r, 2.1, `${Math.round(170 + 60 * Math.sin(clock))},70,${Math.round(200 + 40 * Math.sin(clock * 1.3))}`, 0.45);
  const jaw = jawOf(o), orbs = ['255,150,50', '190,232,255', '255,240,110', '217,183,126', '154,138,255'];
  const orb = (k, front) => { const a = clock * 0.9 + k * 1.2566, x = Math.cos(a) * r * 1.45, y = Math.sin(a) * r * 0.55 + r * 0.1;
    if ((Math.sin(a) >= 0) !== front) return;
    const gl = g.createRadialGradient(x, y, 0, x, y, r * 0.22); gl.addColorStop(0, '#ffffff'); gl.addColorStop(0.3, rgba(orbs[k], 1)); gl.addColorStop(1, rgba(orbs[k], 0));
    g.fillStyle = gl; g.beginPath(); g.arc(x, y, r * 0.22, 0, 6.283); g.fill(); };
  for (let k = 0; k < 5; k++) orb(k, false);
  const P = [[-0.95, 0.35, 0.4], [-0.7, -0.15, 0.48], [-0.38, -0.42, 0.5], [0, -0.5, 0.55], [0.38, -0.42, 0.5], [0.7, -0.15, 0.48], [0.95, 0.35, 0.4],
    [-0.6, 0.5, 0.45], [0.6, 0.5, 0.45], [-0.25, 0.62, 0.42], [0.25, 0.62, 0.42], [0, 0.1, 0.62]];
  for (const [x, y, rr0] of P) { // the storm body, each billow lit at its upper edge
    const rr = rr0 * r * (1 + 0.04 * Math.sin(clock * 2 + x * 5)), gr = g.createRadialGradient(x * r - rr * 0.3, y * r - rr * 0.35, rr * 0.1, x * r, y * r, rr);
    gr.addColorStop(0, '#5e4078'); gr.addColorStop(0.6, '#2a1638'); gr.addColorStop(0.92, '#170b22ee'); gr.addColorStop(1, '#170b2200');
    g.fillStyle = gr; g.beginPath(); g.arc(x * r, y * r, rr, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(210,170,255,.3)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x * r, y * r, rr * 0.9, 3.5, 5.3); g.stroke();
  }
  const fl = Math.sin(clock * 5) > 0.55; // lightning flickering through it
  if (fl) { const gl = g.createRadialGradient(-r * 0.5, r * 0.2, 0, -r * 0.5, r * 0.2, r * 0.6); gl.addColorStop(0, 'rgba(255,240,180,.35)'); gl.addColorStop(1, 'rgba(255,240,180,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(-r * 0.5, r * 0.2, r * 0.6, 0, 6.283); g.fill();
    zigzag(-r * 0.75, -r * 0.05, -r * 0.35, r * 0.6, '#fff4c8', 2); zigzag(r * 0.9, r * 0.1, r * 1.4, r * 0.9, '#fff4c8', 1.6); }
  const cy = -r * 0.82, cw = r * 0.5; // the jagged iron crown
  poly(r, [[-0.5, -0.7], [-0.56, -1.1], [-0.32, -0.88], [-0.18, -1.24], [0, -0.92], [0.18, -1.24], [0.32, -0.88], [0.56, -1.1], [0.5, -0.7]], '#26222c', '#e0b040', 2);
  g.fillStyle = '#e0b040'; g.fillRect(-cw, cy + r * 0.06, cw * 2, r * 0.06);
  [['255,60,50', -0.3], ['80,150,255', 0], ['70,220,120', 0.3]].forEach(([c, x]) => {
    const gl = g.createRadialGradient(x * r, cy - r * 0.02, 0, x * r, cy - r * 0.02, r * 0.1); gl.addColorStop(0, '#ffffff'); gl.addColorStop(0.35, rgba(c, 1)); gl.addColorStop(1, rgba(c, 0));
    g.fillStyle = gl; g.beginPath(); g.arc(x * r, cy - r * 0.02, r * 0.1, 0, 6.283); g.fill(); });
  poly(r, [[-0.62, -0.3], [-0.06, -0.08], [0, -0.14], [0.06, -0.08], [0.62, -0.3], [0.55, -0.44], [0, -0.24], [-0.55, -0.44]], '#0e0616'); // the brow
  for (const s of [-1, 1]) fierceEye(s * r * 0.3, -r * 0.14, r * 0.16, r * 0.085, s, '255,80,40', o, false);
  const y0 = r * 0.2, h = r * (0.1 + jaw * 0.26); // the maw, glowing from inside, with teeth of lightning
  const mg = g.createRadialGradient(0, y0 + h * 0.6, 0, 0, y0 + h * 0.6, r * 0.45);
  mg.addColorStop(0, '#ffe08a'); mg.addColorStop(0.4, '#d23a2a'); mg.addColorStop(1, '#14060e');
  g.fillStyle = mg; g.beginPath(); g.moveTo(-r * 0.42, y0 - r * 0.04); g.quadraticCurveTo(0, y0 + r * 0.04, r * 0.42, y0 - r * 0.04);
  g.quadraticCurveTo(r * 0.3, y0 + h * 1.4, 0, y0 + h * 1.5); g.quadraticCurveTo(-r * 0.3, y0 + h * 1.4, -r * 0.42, y0 - r * 0.04); g.fill();
  teeth(-r * 0.38, r * 0.38, y0, 9, r * 0.08, 1, '#fff4c8'); teeth(-r * 0.26, r * 0.26, y0 + h * 1.4, 7, r * 0.07, -1, '#fff4c8');
  for (let k = 0; k < 5; k++) orb(k, true);
}
// the sky darkens while it is here
function drawBossSky() {
  if (!boss) return;
  const q = boss, a = q.phase === 'come' ? Math.min(1, q.t / 1.2) : q.phase === 'fight' ? 1 : Math.max(0, 1 - q.t / 1.6);
  if (a <= 0) return;
  const gr = g.createLinearGradient(0, 0, 0, gT);
  gr.addColorStop(0, `rgba(${q.b.tint},${0.42 * a})`); gr.addColorStop(1, `rgba(${q.b.tint},${0.1 * a})`);
  g.fillStyle = gr; g.fillRect(0, 0, W, gT + 10);
}
// the boss itself, behind the clouds and untouched by the night
function drawBoss() {
  if (!boss) return;
  const q = boss, r = bossR();
  let sx = q.hit * Math.sin(clock * 60) * 6, al = 1, sc2 = 1 + q.cast * 0.06;
  if (q.phase === 'win') { sx = Math.sin(clock * 70) * 8 * Math.min(1, q.t); sc2 = 1 + q.t * 0.12; al = q.gone ? Math.max(0, 1 - (q.t - 1.4) * 3) : 1; }
  if (al <= 0) return;
  g.save(); g.globalAlpha = al; g.translate(q.x + sx, q.y + Math.sin(clock * 1.4) * 4); g.scale(sc2, sc2);
  drawBossBody(q.b, r, { hit: q.hit, cast: q.cast, mood: q.phase === 'flee' ? 'laugh' : q.phase === 'win' ? 'hurt' : '' });
  const fl = q.phase === 'win' ? Math.min(1, q.t / 1.4) * 0.8 : q.hit * 0.6;
  if (fl > 0.02) { g.globalCompositeOperation = 'lighter'; const w = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.2);
    w.addColorStop(0, `rgba(255,255,255,${fl})`); w.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = w; g.beginPath(); g.arc(0, 0, r * 1.2, 0, 6.283); g.fill(); }
  g.restore();
}
// shots in flight, the health bar with the time left, and a red pulse round the edges in the last seconds
function drawBossFront() {
  drawHaze();
  if (!boss) return;
  const q = boss;
  for (const s of q.shots) {
    const p = shotPos(s);
    if (s.k === 'bolt') { const [a] = shotEnds(s); zigzag(a.x, a.y, p.x, p.y, '#fff4a8', 4); zigzag(a.x, a.y, p.x, p.y, '#ffffff', 1.5); continue; }
    if (s.k === 'dust' || s.k === 'dark') {
      const dk = s.k === 'dark', gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 18 * cs);
      gr.addColorStop(0, dk ? '#c9c2ff' : '#f6dca0'); gr.addColorStop(0.5, dk ? '#3a2f7a' : '#c9a46a'); gr.addColorStop(1, dk ? 'rgba(20,15,50,0)' : 'rgba(176,116,42,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, 18 * cs, 0, 6.283); g.fill(); continue;
    }
    if (s.k === 'shield') {
      const [a] = shotEnds(s);
      g.save(); g.strokeStyle = q.b.col; g.globalAlpha = 0.7; g.lineWidth = 3; g.setLineDash([6, 6]); g.lineDashOffset = -clock * 60;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(p.x, p.y); g.stroke(); g.restore();
      g.fillStyle = q.b.col; g.beginPath(); g.arc(p.x, p.y, 6, 0, 6.283); g.fill();
    } else if (s.k === 'fire') {
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 14 * cs);
      gr.addColorStop(0, '#fff6c8'); gr.addColorStop(0.4, '#ffcf4a'); gr.addColorStop(1, 'rgba(240,110,40,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, 14 * cs, 0, 6.283); g.fill();
    } else if (s.k === 'ice') {
      g.save(); g.translate(p.x, p.y); g.rotate(clock * 10);
      g.fillStyle = '#e6f8ff'; g.strokeStyle = '#3a86c8'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, -11 * cs); g.lineTo(5 * cs, 0); g.lineTo(0, 11 * cs); g.lineTo(-5 * cs, 0); g.closePath(); g.fill(); g.stroke(); g.restore();
    } else {
      const c = T[s.w], gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 13 * cs);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, c.c); gr.addColorStop(1, c.c + '00');
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, 13 * cs, 0, 6.283); g.fill();
      sparkle(p.x, p.y, 5, '#ffffff');
    }
  }
  if (q.phase !== 'fight' && q.phase !== 'come') return;
  const a = q.phase === 'come' ? Math.min(1, q.t / 0.8) : 1, low = q.phase === 'fight' && q.left < 15 && q.hp > 0;
  if (low) { // the edges pulse red as time runs out
    const pu = 0.5 + 0.5 * Math.sin(clock * 8), e = Math.min(W, H) * 0.12;
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.5 - e, W / 2, H / 2, Math.hypot(W, H) / 2);
    vg.addColorStop(0, 'rgba(200,40,30,0)'); vg.addColorStop(1, `rgba(200,40,30,${0.22 + 0.2 * pu})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
  // the bar: name · one block per strike left · seconds left
  const small = W < 560, fs = small ? 12 : clamp(Math.round(13 * cs + 2), 14, 17), ph = small ? 24 : 30;
  const pw = small ? Math.min(W - 100, 300) : Math.min(W - 20, 400), px = W / 2 - pw / 2, py = Math.max(6, skyTop - ph - (small ? 6 : 10));
  g.save(); g.globalAlpha = a;
  g.fillStyle = 'rgba(255,250,240,.94)'; g.strokeStyle = q.b.col; g.lineWidth = 2;
  g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fill(); g.stroke();
  g.font = `700 ${fs}px "Noto Sans SC","Noto Sans KR",sans-serif`; g.textBaseline = 'middle';
  const name = bn(q.b), nw = g.measureText(name).width, secs = Math.ceil(q.left) + 's', tw = g.measureText(q.time >= 100 ? '000s' : '00s').width;
  g.fillStyle = q.b.col; g.textAlign = 'left'; g.fillText(name, px + ph * 0.5, py + ph / 2 + 1);
  g.fillStyle = low && Math.sin(clock * 10) > 0 ? '#c0392b' : '#3b3228'; g.textAlign = 'right'; g.fillText(secs, px + pw - ph * 0.5, py + ph / 2 + 1);
  const bx0 = px + ph * 0.5 + nw + 10, bx1 = px + pw - ph * 0.5 - tw - 10, gap = 3, n = q.max, sw = (bx1 - bx0 - gap * (n - 1)) / n, bh = ph * 0.42, by = py + (ph - bh) / 2;
  for (let k = 0; k < n; k++) {
    const on = k < q.hp, x = bx0 + k * (sw + gap);
    g.fillStyle = on ? q.b.col : 'rgba(59,50,40,.12)'; g.beginPath(); g.roundRect(x, by, Math.max(2, sw), bh, 3); g.fill();
    if (on) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 1, by + 1, Math.max(1, sw - 2), bh * 0.35); }
  }
  // the time left, as a thin line under the bar
  g.fillStyle = low ? '#c0392b' : q.b.col; g.globalAlpha = a * 0.6;
  g.fillRect(px + ph * 0.5, py + ph - 3, (pw - ph) * (q.left / q.time), 2);
  g.restore();
}
// a jagged lightning line
function zigzag(x0, y0, x1, y1, col, w) {
  const n = 8, dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, j = Math.floor(clock * 20);
  g.save(); g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x0, y0);
  for (let k = 1; k < n; k++) { const o = Math.sin(k * 12.9898 + j * 78.233) * 43758.5 % 1 * 18; g.lineTo(x0 + dx * k / n + nx * o, y0 + dy * k / n + ny * o); }
  g.lineTo(x1, y1); g.stroke(); g.restore();
}
// the sand scorpion's dust clouds hide the sky behind them; the nightmare's darkness covers the whole sky
function drawHaze() {
  for (const h of haze) {
    const a = Math.min(1, h.t * 2, (h.life - h.t) * 1.5) * 0.92;
    for (let k = 0; k < 6; k++) {
      const an = h.ph + k * 1.047 + clock * 0.5, x = h.x + Math.cos(an) * h.r * 0.38, y = h.y + Math.sin(an) * h.r * 0.25, rr = h.r * (0.62 + (k % 2) * 0.12);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, `rgba(214,180,118,${a})`); gr.addColorStop(0.6, `rgba(196,156,92,${a * 0.85})`); gr.addColorStop(1, 'rgba(196,156,92,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 6.283); g.fill();
    }
    g.fillStyle = `rgba(120,84,40,${a * 0.6})`;
    for (let k = 0; k < 14; k++) { const an = k * 2.4 + clock * (1 + k % 3), rr = h.r * (0.2 + (k % 5) * 0.15);
      g.beginPath(); g.arc(h.x + Math.cos(an) * rr, h.y + Math.sin(an) * rr * 0.6, 1.4, 0, 6.283); g.fill(); }
  }
  if (murk > 0) {
    const a = Math.min(1, murk * 1.5, (murkMax - murk) * 4) * 0.84;
    const gr = g.createLinearGradient(0, 0, 0, gT + 30);
    gr.addColorStop(0, `rgba(12,9,34,${a})`); gr.addColorStop(0.8, `rgba(12,9,34,${a})`); gr.addColorStop(1, 'rgba(12,9,34,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, gT + 30);
    for (let k = 0; k < 6; k++) { // pairs of eyes blinking in the dark
      const x = W * (0.1 + (k * 0.37 % 1) * 0.8), y = skyTop + (gT - skyTop) * (0.15 + (k * 0.53 % 1) * 0.6), bl = Math.sin(clock * 1.3 + k * 2) > 0.92 ? 0.15 : 1;
      g.fillStyle = `rgba(201,194,255,${a * 0.8})`;
      for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(x + sd * 7, y, 3.2, 2.2 * bl, 0, 0, 6.283); g.fill(); }
    }
  }
}
// the boss's mark on a wish bubble, and the shield round a shielded one
function drawBossMark(i, x, y, rad) {
  const l = L[i], col = boss ? boss.b.col : '#8a5a5a';
  g.fillStyle = col; g.beginPath(); g.arc(x + rad * 0.78, y - rad * 0.78, 7.5, 0, 6.283); g.fill();
  g.strokeStyle = '#fffaf0'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#fffaf0'; // two little horns and a frown
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + rad * 0.78 + s * 2.5, y - rad * 0.78 - 2); g.lineTo(x + rad * 0.78 + s * 4.5, y - rad * 0.78 - 7); g.lineTo(x + rad * 0.78 + s * 0.8, y - rad * 0.78 - 3); g.fill(); }
  g.fillRect(x + rad * 0.78 - 3, y - rad * 0.78 + 1, 6, 1.6);
  if (!l.shield) return;
  const rr = rad + 11, rot = clock * 0.8;
  g.save(); g.globalAlpha = 0.85;
  g.fillStyle = col + '33'; g.strokeStyle = col; g.lineWidth = 2.5;
  g.beginPath(); for (let k = 0; k < 6; k++) { const a = rot + k * 1.0472; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, rr * 0.86, 3.6 + rot, 4.4 + rot); g.stroke();
  g.restore();
}
// a frozen cloud wears a shell of ice
function drawIce(c) {
  const a = Math.min(1, c.frozen * 2);
  g.save(); g.globalAlpha = 0.75 * a;
  g.fillStyle = 'rgba(210,240,255,.55)'; g.strokeStyle = '#5a9ccc'; g.lineWidth = 2;
  g.beginPath(); for (let k = 0; k < 8; k++) { const an = k * 0.785 + 0.3, rr = c.r * (1.05 + (k % 2) * 0.12); g[k ? 'lineTo' : 'moveTo'](Math.cos(an) * rr * 1.1, Math.sin(an) * rr * 0.8); } g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(-c.r * 0.6, -c.r * 0.4); g.lineTo(-c.r * 0.2, -c.r * 0.6); g.moveTo(c.r * 0.3, c.r * 0.4); g.lineTo(c.r * 0.7, c.r * 0.1); g.stroke();
  g.restore();
}

/* ---------- welcome back: offline coins thin out the longer you are away, and half of them wait for you to play ---------- */
// S.wake = { c: coins still waiting, n: wishes granted so far, t: seconds left }. For those seconds every wish also pays ×1.5.
const WAKE_T = 180, WAKE_N = 3, WAKE_MUL = 1.5;
const wakeOn = () => !!(S.wake && S.wake.t > 0);
// minutes away that count: the first hour in full, the next two at half, then a fifth, and nothing past 8 hours
function awayMinutes(min) {
  const m = Math.min(min, 480);
  return Math.min(m, 60) + clamp(m - 60, 0, 120) * 0.5 + clamp(m - 180, 0, 300) * 0.2;
}
function wakeTick(dt) {
  if (!wakeOn()) return;
  if ((S.wake.t -= dt) > 0) return;
  const missed = S.wake.c; S.wake = null;
  if (missed) { toast(t('wakeMiss'), t('wakeMissD', { n: missed })); sfx('wrong'); } else toast(t('wakeEnd'));
  mark();
}
function wakeDeliver() {
  const w = S.wake;
  if (!wakeOn() || !w.c) return;
  if (++w.n < WAKE_N) return;
  const c = w.c; w.c = 0;
  S.coins += c; S.total += c; flyCoins(W / 2, Math.max(skyTop + 40, H * 0.3), c);
  banner = { txt: t('wakeGot'), t: 0, max: 2 }; toast(t('wakeGot'), t('coinsN', { n: c })); sfx('level');
}
function drawWake() {
  if (!wakeOn()) return;
  const w = S.wake, s = Math.ceil(w.t), time = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const label = (w.c ? t('wakeHud', { a: w.n, b: WAKE_N }) + ' · ' : '') + t('wakeBoost', { m: WAKE_MUL }) + ' · ' + time;
  g.save();
  const small = W < 560; // a slimmer banner on phones
  g.font = `700 ${small ? 12 : clamp(Math.round(13 * cs + 2), 14, 18)}px "Noto Sans SC","Noto Sans KR",sans-serif`;
  const tw = g.measureText(label).width, pw = tw + (small ? 24 : 34), ph = small ? 22 : 30, px = W / 2 - pw / 2, py = Math.max(8, skyTop - (small ? 24 : 30)) + (rushOn() ? (small ? 28 : 36) : 0);
  g.fillStyle = 'rgba(240,250,236,.94)'; g.strokeStyle = 'rgba(95,154,76,.85)'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fill(); g.stroke();
  g.save(); g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.clip();
  g.fillStyle = 'rgba(126,190,98,.3)'; g.fillRect(px, py, pw * (w.t / WAKE_T), ph); g.restore();
  g.fillStyle = '#3d6b2c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, W / 2, py + ph / 2 + 1);
  g.restore();
}

/* ---------- coach: arrows and floating words (no box) that walk a beginner through the first moves ---------- */
// S.tut: 0 merge two clouds → 1 deliver the weather → 2 well done → 3 finished.
// The first gloom cloud and the first balloon get an arrow too (S.hint remembers they were shown).
let coachOn = false, coach = null, cPair = null, cT = 0, cFade = 0, cKey = '';
const cLive = { gloom: false, balloon: false };
function coachTick(dt) {
  cT += dt;
  for (const k of ['gloom', 'balloon']) { // once the first one is gone (chased off, popped or flown away) stop pointing
    const live = k === 'gloom' ? gloom : balloon;
    if (live && !S.hint[k]) cLive[k] = true;
    else if (!live && cLive[k]) { cLive[k] = false; S.hint[k] = 1; mark(); }
  }
  coach = plan();
  if (coachOn && S.tut < 2) { // make sure some house wants the weather the beginner is making
    const c = clouds.filter(c => c.w && !c.dead).pop(), want = c ? c.type : cPair && RCP[pair(cPair[0].type, cPair[1].type)];
    const lots = L.slice(0, N);
    if (want && T[want].v && !lots.some(l => l.req && l.req.type === want)) {
      const l = lots.find(l => !l.req) || lots.find(l => l.req);
      l.req = { type: want, t: 45, max: 45, age: 0 };
    }
  }
  const key = coach ? coach.k : '';
  if (key !== cKey) { cKey = key; cFade = 0; }
  cFade = Math.min(1, cFade + dt * 2.5);
}
function plan() {
  if (gloom && !S.hint.gloom) return { k: 'gloom', at: gloom, r: gloom.r, pips: gloom.hp, max: gloom.max || 3 };
  if (balloon && !S.hint.balloon) return { k: 'balloon', at: balloon, r: 34 };
  if (!coachOn || S.tut >= 3) return null;
  if (S.tut === 0) {
    const ok = c => c && !c.dead && !c.w && c.age > 0.4 && c.x > c.r * 0.5 && c.x < W - c.r * 0.5;
    if (!cPair || !ok(cPair[0]) || !ok(cPair[1])) { // the closest pair that makes something, preferring what a house wants
      cPair = null; let bd = 1e9;
      const cs2 = clouds.filter(ok), wanted = new Set(L.slice(0, N).map(l => l.req && l.req.type));
      for (let i = 0; i < cs2.length; i++) for (let j = i + 1; j < cs2.length; j++) {
        const res = RCP[pair(cs2[i].type, cs2[j].type)];
        if (!res || T[res].lv > S.lv) continue;
        const d = Math.hypot(cs2[i].x - cs2[j].x, cs2[i].y - cs2[j].y) * (wanted.has(res) ? 1 : 2.5);
        if (d < bd) { bd = d; cPair = [cs2[i], cs2[j]]; }
      }
    }
    return cPair ? { k: 'merge', from: cPair[0], to: cPair[1] } : { k: 'wait' };
  }
  if (S.tut === 1) {
    const c = clouds.filter(c => c.w && !c.dead).pop();
    if (!c) { if (!pend.length) S.tut = 0; return null; } // it rained on the wrong house: make another
    const i = L.findIndex((l, j) => j < N && l.req && l.req.type === c.type);
    if (i < 0 || clamp(Math.floor(c.x / lw), 0, N - 1) === i) return { k: 'tap', at: c, r: c.r };
    return { k: 'push', from: c, to: { x: lotX(i), y: reqY(i) - 34 * sc }, w: c.type, home: i };
  }
  return { k: 'done' };
}
const CJK = /[⺀-鿿가-힯＀-￯　-〿]/;
function wrapText(txt, maxW) {
  const tokens = txt.match(/[⺀-鿿가-힯＀-￯　-〿]|[^\s⺀-鿿가-힯＀-￯　-〿]+|\s+/g) || [];
  const lines = []; let cur = '';
  for (const tk of tokens) {
    const next = cur + tk;
    if (cur && g.measureText(next.trim()).width > maxW && !/^[，。！？、」』）,.!?]$/.test(tk)) { lines.push(cur.trim()); cur = /\s/.test(tk) ? '' : tk; }
    else cur = next;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}
// words with a dark outline, readable on any sky; returns the block's size
function coachWords(txt, x, y, below, col = '#fffaf0') {
  const fs = clamp(Math.round(14 * cs + 3), 16, 22), lh = fs * 1.3;
  g.font = `400 ${fs}px "Noto Sans SC","Noto Sans KR",sans-serif`; // regular weight: light and airy over the sky
  const lines = wrapText(txt, Math.min(W - 32, CJK.test(txt) ? 300 : 340));
  const w = Math.max(...lines.map(l => g.measureText(l).width)), h = lines.length * lh;
  const cx = clamp(x, w / 2 + 14, W - w / 2 - 14), top = clamp(below ? y : y - h, 8, H - h - 8);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  lines.forEach((l, k) => {
    const ly = top + lh * (k + 0.5);
    g.strokeStyle = 'rgba(34,28,40,.72)'; g.lineWidth = fs * 0.3; g.strokeText(l, cx, ly);
    g.fillStyle = col; g.fillText(l, cx, ly);
  });
  return { x: cx, top, h, w };
}
// a fat, marching arrow along a gentle curve, with a fingertip sliding along it when it is a swipe
function coachArrow(x1, y1, x2, y2, bend, swipe) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const qx = (x1 + x2) / 2 - dy * bend, qy = (y1 + y2) / 2 + dx * bend;
  const curve = () => { g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(qx, qy, x2, y2); };
  g.save(); g.lineCap = 'round';
  curve(); g.strokeStyle = 'rgba(34,28,40,.55)'; g.lineWidth = 9; g.stroke();
  curve(); g.strokeStyle = '#fffaf0'; g.lineWidth = 5; g.setLineDash([14, 10]); g.lineDashOffset = -cT * 40; g.stroke();
  g.setLineDash([]);
  const tx = x2 - qx, ty = y2 - qy, tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl, hs = clamp(len * 0.35, 12, 18);
  g.beginPath(); g.moveTo(x2 + ux * 4, y2 + uy * 4);
  g.lineTo(x2 - ux * hs - uy * hs * 0.7, y2 - uy * hs + ux * hs * 0.7);
  g.lineTo(x2 - ux * hs + uy * hs * 0.7, y2 - uy * hs - ux * hs * 0.7); g.closePath();
  g.fillStyle = '#fffaf0'; g.strokeStyle = 'rgba(34,28,40,.6)'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.stroke(); g.fill();
  if (swipe) { // fingertip sliding along the path
    const p = (cT * 0.7) % 1, e = p < 0.8 ? p / 0.8 : 1, a = p < 0.8 ? Math.min(1, p * 6) : 1 - (p - 0.8) / 0.2;
    const fx2 = (1 - e) ** 2 * x1 + 2 * (1 - e) * e * qx + e * e * x2, fy2 = (1 - e) ** 2 * y1 + 2 * (1 - e) * e * qy + e * e * y2;
    g.globalAlpha *= a;
    g.beginPath(); g.arc(fx2, fy2, 15, 0, 6.283); g.fillStyle = 'rgba(255,250,240,.35)'; g.fill();
    g.beginPath(); g.arc(fx2, fy2, 9, 0, 6.283); g.fillStyle = '#fffaf0'; g.fill(); g.strokeStyle = 'rgba(34,28,40,.6)'; g.lineWidth = 2; g.stroke();
  }
  g.restore();
}
// a bobbing arrow pointing at something to tap, with a pulsing ring around it; words on the far side
function coachPoint(x, y, r, txt, col, pips, max = 3) {
  const bob = Math.sin(cT * 5) * 6, up = y - r - 130 > skyTop - 40, s = up ? -1 : 1;
  const tip = y + s * (r + 12), tail = tip + s * 52;
  g.save();
  const pr = r + 8 + Math.sin(cT * 4) * 4;
  g.beginPath(); g.arc(x, y, pr, 0, 6.283); g.strokeStyle = 'rgba(34,28,40,.4)'; g.lineWidth = 6; g.stroke();
  g.strokeStyle = col; g.lineWidth = 3; g.setLineDash([10, 8]); g.lineDashOffset = -cT * 30; g.stroke(); g.setLineDash([]);
  g.restore();
  coachArrow(x, tail + s * bob, x, tip + s * bob, 0, false);
  const b = coachWords(txt, x, tail + s * 10, !up, col);
  if (pips != null) { // taps still needed
    const py = up ? b.top - 14 : b.top + b.h + 14;
    for (let k = 0; k < max; k++) {
      g.beginPath(); g.arc(b.x + (k - (max - 1) / 2) * 20, py, 6, 0, 6.283);
      g.fillStyle = k < pips ? col : 'rgba(255,250,240,.25)'; g.fill(); g.strokeStyle = 'rgba(34,28,40,.7)'; g.lineWidth = 2; g.stroke();
    }
  }
}
function drawCoach() {
  const c = coach;
  if (!c || frozen()) return;
  g.save(); g.globalAlpha = cFade;
  if (c.k === 'gloom') coachPoint(c.at.x, c.at.y, c.r, t('co.gloom', { n: c.max }), '#ffe08a', c.pips, c.max);
  else if (c.k === 'balloon') coachPoint(c.at.x, c.at.y + Math.sin(clock * 1.6) * 6, c.r, t('co.balloon'), '#fffaf0');
  else if (c.k === 'tap') coachPoint(c.at.x, c.at.y, c.r, t('co.tap'), '#fffaf0');
  else if (c.k === 'wait') coachWords(t('co.wait'), W / 2, skyTop + 6, true);
  else if (c.k === 'merge' || c.k === 'push') {
    const a = c.from, b = c.to, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const ra = a.r * 0.95, rb = c.k === 'merge' ? b.r * 0.95 : 0;
    if (d > ra + rb + 16) coachArrow(a.x + ux * ra, a.y + uy * ra, b.x - ux * rb, b.y - uy * rb, c.k === 'merge' ? 0.18 : -0.12, true);
    if (c.k === 'push') { // light up the house that wants it, and ring its wish bubble
      const x = lotX(c.home), y = reqY(c.home), pr = 26 * sc + 6 + Math.sin(cT * 4) * 3;
      g.save(); g.globalAlpha *= 0.6 + Math.sin(cT * 4) * 0.3; g.fillStyle = 'rgba(255,236,150,.6)';
      g.beginPath(); g.ellipse(x, baseY, 66 * sc, 15 * sc, 0, 0, 6.283); g.fill(); g.restore();
      g.save(); g.beginPath(); g.arc(x, y, pr, 0, 6.283); g.strokeStyle = 'rgba(34,28,40,.4)'; g.lineWidth = 6; g.stroke();
      g.strokeStyle = '#fffaf0'; g.lineWidth = 3; g.setLineDash([10, 8]); g.lineDashOffset = -cT * 30; g.stroke(); g.restore();
    }
    if (c.k === 'merge') {
      const rTop = Math.max(a.r, b.r), top = Math.min(a.y, b.y) - rTop - 14, above = top - 60 > skyTop - 40;
      coachWords(t('co.merge'), (a.x + b.x) / 2, above ? top : Math.max(a.y, b.y) + rTop + 14, !above);
    } else { // words stay with the cloud being pushed, not down among the houses
      const above = a.y - a.r - 74 > skyTop - 40;
      coachWords(t('co.push', { w: wn(c.w) }), a.x, above ? a.y - a.r - 14 : a.y + a.r + 14, !above);
    }
  } else if (c.k === 'done') {
    const el = $('#guideBtn'), cr = cv.getBoundingClientRect();
    if (el && el.offsetParent) {
      const r = el.getBoundingClientRect(), x = r.left - cr.left + r.width / 2, y = r.bottom - cr.top, bob = Math.sin(cT * 5) * 5;
      // words sit below the status panels (skyTop) so nothing covers them; a straight arrow climbs to the button
      const top = Math.max(y + 80, skyTop);
      coachArrow(x, top - 8 + bob, x, y + 10 + bob, 0, false);
      coachWords(t('co.done'), x - 100, top, true, '#fffaf0');
    } else coachWords(t('co.done'), W / 2, skyTop + 6, true);
  }
  g.restore();
}

/* ---------- input ---------- */
function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function wind(x1, y1, x2, y2, hit) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
  if (L2 < 1) return;
  const R = (70 + S.up.wind * 12) * cs, k = (5.5 + S.up.wind * 0.8) * (mod() === 'monsoon' ? 1.4 : 1);
  for (const c of clouds) {
    const u = clamp(((c.x - x1) * dx + (c.y - y1) * dy) / L2, 0, 1);
    const d = Math.hypot(c.x - (x1 + dx * u), c.y - (y1 + dy * u)), reach = R + c.r * 0.5;
    if (d > reach || c.frozen > 0) continue;
    const w = 1 - d / reach;
    c.vx += dx * k * w; c.vy += dy * k * w;
    if (!calm && rand() < 0.08) parts.push({ x: c.x, y: c.y, vx: dx * 6, vy: dy * 6 - 20, g: 40, t: 0, max: 1.2, k: 'leaf',
      c: rand() < 0.5 ? '#8fbf6c' : '#f2a7b8', sz: 4, rot: rand() * 6 });
    const sp = Math.hypot(c.vx, c.vy); if (sp > 320) { c.vx *= 320 / sp; c.vy *= 320 / sp; }
    hit.add(c);
  }
  if (gloom) { // heavy: wind only nudges it
    const q = gloom, u = clamp(((q.x - x1) * dx + (q.y - y1) * dy) / L2, 0, 1);
    const d = Math.hypot(q.x - (x1 + dx * u), q.y - (y1 + dy * u)), reach = R + q.r * 0.5;
    if (d < reach) { const w = (1 - d / reach) * 0.35; q.vx += dx * k * w; q.vy += dy * k * w; }
  }
}
function tap(p) {
  if (balloon && Math.hypot(p.x - balloon.x, p.y - balloon.y) < 46) {
    const gift = rand() < 0.75 ? { c: 20 + Math.floor(rand() * 40) } : { b: 1 };
    if (gift.c) S.coins += gift.c; if (gift.b) S.bottle += gift.b;
    burst(balloon.x, balloon.y, '#d9694f', 18); floatT(balloon.x, balloon.y - 30, rtxt(gift), '#b0760c', 16);
    toast(t('balloon'), rtxt(gift)); sfx('balloon'); bump('balloon'); addSt('balloon'); balloon = null; mark(); return;
  }
  if (hitGloom(p)) return;
  let best = null, bd = 1e9;
  for (const c of clouds) if (c.w && !(c.frozen > 0)) { const d = Math.hypot(p.x - c.x, p.y - c.y); if (d < Math.max(c.r * 1.15, 36) && d < bd) { best = c; bd = d; } }
  if (best) release(best);
}
// up to two fingers blow wind at once, each from its own last position. (All pointers used to share one record,
// so with two fingers down each move measured the jump from one finger to the other and blew a huge, super-fast gust.)
// A third finger or more can still tap (a gloom cloud, the balloon, a finished cloud) but makes no wind.
const MAX_BLOW = 2, blow = new Map(), extra = new Map();
function dropPtrs() { blow.clear(); extra.clear(); }
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
  const p = pos(e), now = performance.now();
  // a primary pointer starts a fresh gesture, so a lost pointerup can never leave a finger that has gone stuck in the list
  if (e.isPrimary) dropPtrs();
  if (blow.size < MAX_BLOW) { blow.set(e.pointerId, { ...p, t0: now, moved: 0, hit: new Set() }); trail.push({ ...p, t: now }); }
  else extra.set(e.pointerId, { ...p, t0: now, moved: 0 });
});
cv.addEventListener('pointermove', e => {
  const x = extra.get(e.pointerId);
  if (x) { const p = pos(e); x.moved += Math.hypot(p.x - x.x, p.y - x.y); x.x = p.x; x.y = p.y; return; }
  const r = blow.get(e.pointerId);
  if (!r) return;
  const p = pos(e), d = Math.hypot(p.x - r.x, p.y - r.y);
  r.moved += d;
  wind(r.x, r.y, p.x, p.y, r.hit);
  sfx('wind', { d });
  trail.push({ ...p, px: r.x, py: r.y, t: performance.now() });
  r.x = p.x; r.y = p.y;
});
const endPtr = e => {
  const quick = x => x.moved < 10 && performance.now() - x.t0 < 450;
  const x = extra.get(e.pointerId);
  if (x) { extra.delete(e.pointerId); if (quick(x)) tap(pos(e)); return; }
  const r = blow.get(e.pointerId);
  if (!r) return;
  blow.delete(e.pointerId);
  if (quick(r)) tap(pos(e));
  if (r.hit.size >= 3) bump('multi');
};
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', e => { blow.delete(e.pointerId); extra.delete(e.pointerId); });

// the weather jar: the sky pauses and the player picks any weather they have already found.
// Weathers a villager is waiting for right now come first, tagged, most urgent first.
function openJar() {
  if (modalHold || paused || held) return;
  if (S.bottle <= 0) { toast(t('noBottle')); sfx('wrong'); return; }
  const found = ALLW.filter(w => S.found[w]);
  if (!found.length) { toast(t('jarNone')); sfx('wrong'); return; }
  const wants = L.slice(0, N).filter(l => l.req).sort((a, b) => a.req.t - b.req.t).map(l => l.req.type);
  const list = [...new Set(wants.filter(w => S.found[w])), ...found.filter(w => !wants.includes(w))];
  closePanel();
  const m = $('#modal');
  modalHold = true; dropPtrs(); trail = []; sfx('open');
  m.innerHTML = `<div class="card jarc" role="dialog" aria-modal="true" aria-labelledby="jarQ">
    <h2 id="jarQ">${t('jarT')}</h2><p>${t('jarD', { n: S.bottle })}</p>
    <div class="jarg">${list.map(w => { const n = jarCost(w), short = n > S.bottle;
      return `<button type="button" class="jw${wants.includes(w) ? ' want' : ''}${isLeg(w) ? ' leg' : ''}" data-w="${w}"${short ? ' disabled' : ''} aria-label="${wn(w)} · ${t('jarCost', { n })}">${n > 1 ? `<span class="jn">×${n}</span>` : ''}${cloudSVG(w, true)}<b>${wn(w)}</b>${wants.includes(w) ? `<em>${t('jarWant')}</em>` : ''}</button>`; }).join('')}</div>
    <button type="button" class="wide" data-k="no">${t('jarNo')}</button></div>`;
  m.hidden = false;
  const done = w => {
    m.hidden = true; modalHold = false; removeEventListener('keydown', key, true); m.onclick = null;
    if (!w || !S.found[w] || S.bottle < jarCost(w)) return;
    const x = W / 2, y = Math.max(skyTop + 40, H * 0.18);
    S.bottle -= jarCost(w); sfx('jar'); spawnWeather(w, x, y); clouds[clouds.length - 1].born = true;
    burst(x, y, T[w].d, 24); retrigger($('#bottle'), 'shake'); mark();
  };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
  addEventListener('keydown', key, true);
  m.onclick = e => { const b = e.target.closest('[data-w],[data-k]'); if (b) done(b.dataset.w || null); else if (e.target === m) done(null); };
  (m.querySelector('.jw:not(:disabled)') || m.querySelector('[data-k]')).focus({ preventScroll: true });
}
$('#bottle').addEventListener('click', openJar);
// the season pill at the top works as a shortcut to hurrying the season along
$('#envc').addEventListener('click', askSeason);
$('#envc').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); askSeason(); } });

/* ---------- panel ---------- */
const pane = $('#pane'), sheet = $('#sheet'), setPane = $('#settings');
let openTab = null;
function panelTitle() { return t(openTab === 'settings' ? 'settings' : 'tab.' + openTab); }
function openPanel(name) {
  if (openTab === name) { closePanel(); return; }
  openTab = name; tab = name; sfx('open');
  sheet.hidden = false; sheet.classList.remove('closing');
  for (const b of document.querySelectorAll('[data-open]')) b.classList.toggle('on', b.dataset.open === name);
  $('#panelT').textContent = panelTitle();
  setPane.hidden = name !== 'settings'; pane.hidden = name === 'settings';
  if (name === 'settings') retrigger(setPane, 'pane'); else renderPanel(true);
  if (name === 'dex') { for (const w of ALLW) if (S.found[w]) S.dexSeen[w] = 1; changed(); }
  $('#panelX').focus({ preventScroll: true });
}
function closePanel() {
  if (!openTab) return;
  openTab = null; sheet.classList.add('closing');
  for (const b of document.querySelectorAll('[data-open]')) b.classList.remove('on');
  setTimeout(() => { if (!openTab) { sheet.hidden = true; sheet.classList.remove('closing'); } }, 220);
}
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => openPanel(b.dataset.open));
$('#panelX').addEventListener('click', closePanel);
sheet.addEventListener('pointerdown', e => { if (e.target === sheet) closePanel(); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#auth').hidden) closePanel(); });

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
  const se = season();
  return `<div class="mod"><span>${t('modLabel')}</span><b>${t('mod.' + m)}</b><p>${t('modd.' + m)}</p></div>
  <div class="mod sea" data-s="${se}"><span>${t('seasonLbl')}</span><b>${t('sea.' + se)}</b> <small>${t('seasonLeft', { t: seasonLeft() })}</small>
    ${(() => { const c = seaCost(), poor = c > S.coins; // free once a day, then coins
      return `<button type="button" class="seago${c ? '' : ' free'}" data-a="season"${poor ? ' disabled' : ''}>${t('seaSkip', { s: t('sea.' + nextSeason()) })}<em>${c ? '🪙 ' + c : t('seaFree')}</em></button>${poor ? `<small class="seapoor">${t('seaPoor', { n: c })}</small>` : ''}`; })()}
    <p>${t('seasonD.' + se)}</p><p>${t('dayCycle')}</p></div>
  <h3>${t('streak')} <small>${t('streakN', { n: S.login.streak })}</small></h3>
  <div class="week">${LOGIN.map((r, i) => `<div class="day${i < idx || (i === idx && claimed) ? ' got' : ''}${i === idx ? ' now' : ''}"><small>${t('day', { n: i + 1 })}</small><span>${rtxt(r)}</span></div>`).join('')}</div>
  <button class="${claimed ? '' : 'pri '}wide" data-a="login" ${claimed ? 'disabled' : ''}>${claimed ? t('claimedLogin') : t('claimLogin')}</button>
  <h3>${t('quests')} <small>${t('rerollLeft', { n: d.rr })}</small></h3>
  ${d.q.map((q, i) => `<div class="q${q.got ? ' got' : q.done ? ' ready' : ''}"><p>${qText(q)}</p><div class="pb"><i style="width:${q.p / q.n * 100}%"></i></div>
    <div class="qr"><span>${q.p}/${q.n} · ${t('coinsN', { n: QR[q.tier] })}${q.tier === 2 ? t('plusBottle') : ''}</span>
    ${q.got ? `<em>${t('claimed')}</em>` : q.done ? `<button class="pri" data-a="claim" data-i="${i}">${t('claim')}</button>` : d.rr > 0 ? `<button data-a="reroll" data-i="${i}">${t('reroll')}</button>` : ''}</div></div>`).join('')}
  ${chest}
  <p class="cd" id="cd"></p>`;
}

// the recipe as pictures: the two clouds to bump together, and for two-step weathers what those clouds are made of
const chip = type => `<span class="rc">${cloudSVG(type, true)}<i>${wn(type)}</i></span>`;
const tiny = type => `<span class="rt" title="${wn(type)}">${cloudSVG(type, true)}</span>`;
function recipeHTML(w) {
  const [a, b] = ingr(w), deep = [a, b].filter(x => !BASES.includes(x));
  return `<div class="rcp" role="img" aria-label="${t('dexOf', { w: wn(w) })}: ${recipe(w)}">${chip(a)}<em>+</em>${chip(b)}</div>`
    + (deep.length ? `<div class="rcp2">${deep.map(x => `<span class="rl"><i>${wn(x)} =</i>${ingr(x).map(tiny).join('<em>+</em>')}</span>`).join('')}</div>` : '');
}
function dexHTML() {
  const n = WEA.filter(w => S.found[w]).length;
  const base = BASES.map(b => { const on = T[b].lv <= S.lv;
    // which weathers this cloud goes into (only the ones already found, so nothing is spoiled)
    const uses = on ? WEA.filter(w => S.found[w] && ingr(w).includes(b)) : [];
    const makes = uses.length ? `<div class="rmk"><small>${t('dexMakes')}</small>${uses.map(tiny).join('')}</div>` : '';
    return `<div class="dc${on ? '' : ' unk'}">${cloudSVG(b, on)}<b>${on ? wn(b) : t('unknown')}</b><small>${on ? '' : t('lockLv', { n: T[b].lv })}</small>${makes}</div>`; }).join('');
  const wea = WEA.map(w => { const k = !!S.found[w];
    const body = k ? recipeHTML(w) + `<small>${t('made', { n: S.made[w] || 0 })}</small>`
      : `<small>${T[w].lv > S.lv ? t('lockLv', { n: T[w].lv }) : w === 'rainbow' || w === 'moonbow' ? t('tryWeather') : t('tryMix')}</small>`;
    return `<div class="dc${k ? '' : ' unk'}${k && !S.dexSeen[w] ? ' new' : ''}">${cloudSVG(w, k)}<b>${k ? wn(w) : t('unknown')}</b>${body}</div>`; }).join('');
  // legendary: locked → level needed; open but not found → a riddle for the recipe; found → the recipe and how many made
  const ln = LEG.filter(w => S.found[w]).length;
  const leg = LEG.map(w => { const k = !!S.found[w], open = T[w].lv <= S.lv;
    const body = k ? recipeHTML(w) + `<small>${t('made', { n: S.made[w] || 0 })}</small>`
      : open ? `<small class="riddle">${t('rd.' + w)}</small>` : `<small>${t('lockLv', { n: T[w].lv })}</small>`;
    return `<div class="dc leg${k ? '' : ' unk'}${k && !S.dexSeen[w] ? ' new' : ''}${open ? '' : ' shut'}">${cloudSVG(w, k)}<b>${k ? wn(w) : t('unknown')}</b>${body}</div>`; }).join('');
  return `<h3>${t('weathers')} <small>${t('found', { n, m: WEA.length })}</small></h3><div class="dex">${wea}</div>
  <h3 class="legh">${t('legHead')} <small>${t('found', { n: ln, m: LEG.length })}</small></h3><p class="legp">${t('legHint')}</p><div class="dex">${leg}</div>
  <h3 class="bossh">${t('bossHead')} <small>${t('bossCount', { n: BOSSES.filter(b => S.boss[b.id] && S.boss[b.id].n).length, m: BOSSES.length })}</small></h3><p class="legp">${t('bossHint')}</p><div class="dex">${bossDex()}</div>
  <h3>${t('baseClouds')}</h3><div class="dex">${base}</div>`;
}
// each boss: its portrait once met, the weathers it fears, how often it was beaten and the fastest win
function bossDex() {
  return BOSSES.map(b => {
    const met = !!S.hint['b_' + b.id], rec = S.boss[b.id], open = b.lv <= S.lv;
    const body = !open ? `<small>${t('lockLv', { n: b.lv })}</small>` : !met ? `<small>${t('bossMeet')}</small>`
      : rec && rec.n ? `<small>${t('bossBeat', { n: rec.n })} · ${t('bossBest', { s: rec.b })}</small>` : `<small>${t('bossNone')}</small>`;
    const weak = met ? `<div class="bwk">${bossWeak(b).map(w => `<span class="bw" style="--c:${T[w].d}">${wn(w)}</span>`).join('')}</div>` : '';
    return `<div class="dc boss${met ? '' : ' unk'}" style="--bc:${b.col}"><img src="${portrait(b)}" alt=""><b>${met ? bn(b) : t('unknown')}</b>${body}${weak}</div>`;
  }).join('');
}

/* ---------- workshop ---------- */
const upCost = (u, lv = S.up[u.id]) => Math.round(u.b * 2.1 ** lv);
// each upgrade's own picture and colour
const UICON = {
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h7"/>',
  spring: '<path d="M7 19a4 4 0 0 1 .4-8 5 5 0 0 1 9.6 1.4A3.4 3.4 0 0 1 17 19z"/><path d="M12 3v5M9.8 5.2 12 3l2.2 2.2"/>',
  build: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  slow: '<path d="M4 11a8 8 0 0 1 16 0z"/><path d="M4 11l8 8 8-8M12 11v8"/>',
  jar: '<path d="M8 3h8v3l2 3v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9l2-3z"/><path d="M8.5 17a3.5 3.5 0 0 1 7 0"/>',
  flower: '<circle cx="12" cy="8" r="2"/><path d="M12 3.5c2 0 3 2.2 1.6 3.4 2-.4 3.4 1.6 2 3.1-1.4 1.4-3 .4-3.6-.6-.6 1-2.2 2-3.6.6-1.4-1.5 0-3.5 2-3.1C9 5.7 10 3.5 12 3.5z"/><path d="M12 12.5V20M12 16c-1.6-1.6-3.6-1.8-5-1M4 20h16"/>',
  scare: '<circle cx="12" cy="7" r="2.6"/><path d="M7 4.2h10M9 4.2C9 2.6 10.3 2 12 2s3 .6 3 2.2M12 9.6V22M4 11.5h16M8.5 11.5 9.5 17h5l1-5.5"/>',
  chime: '<path d="M3 4h13M6 4v2.5M9 6.5a3 3 0 0 1 6 0z"/><path d="M10 7v7M12 7v9M14 7v6"/><path d="M12 16v3M11 19h2v3h-2z"/>',
  snow: '<circle cx="12" cy="16" r="5"/><circle cx="12" cy="7.5" r="3.5"/><path d="M8.5 4h7M10 4V2h4v2M7 12 4 10M17 12l3-2"/>',
  lamp: '<path d="M12 10v11M9 21h6M9 4h6l1 6H8zM10 4l2-2 2 2"/>',
  pond: '<ellipse cx="12" cy="16" rx="9" ry="4"/><path d="M9 16a2.2 1.2 0 0 1 4.4 0M5 11V7M7 12V9"/>',
  lantern: '<path d="M2 4q10 8 20 0"/><ellipse cx="7" cy="11.5" rx="2.2" ry="2.8"/><ellipse cx="12" cy="13.5" rx="2.2" ry="2.8"/><ellipse cx="17" cy="11.5" rx="2.2" ry="2.8"/><path d="M7 14.5v2M12 16.5v2M17 14.5v2"/>',
  bridge: '<path d="M3 17q9-12 18 0M7 17q5-6 10 0M3 12q9-10 18 0"/><path d="M7 21h3M13 21h3"/>',
  tree: '<path d="M12 22v-8M12 17l-3-3M12 16l3-3"/><circle cx="12" cy="9" r="6"/>',
  star: '<path d="M5 21h14M7 21v-8h10v8M7 13a5 5 0 0 1 10 0"/><path d="M13 9l6-5M18 2l.5 1.5L20 4l-1.5.5L18 6"/>',
  gold: '<path d="M10 21l1-9h2l1 9"/><path d="M12 11 6.5 5.5M12 11l5.5-5.5M12 11l-5.5 5.5M12 11l5.5 5.5"/>',
  arch: '<path d="M3 19a9 9 0 0 1 18 0"/><path d="M6.5 19a5.5 5.5 0 0 1 11 0"/><path d="M10 19a2 2 0 0 1 4 0"/>',
  flag: '<path d="M6 21V3"/><path d="M6 4h12l-2.5 4L18 12H6"/><path d="M10 8.5h4"/>',
  aurora: '<path d="M7 21h10M10 21v-6h4v6M8 15h8M8.5 15V9h7v6M6 9h12l-3-4H9z"/><path d="M11 11h2v2h-2z"/>',
  stars: '<path d="M4 3h16M8 3v5M12 3v9M16 3v6"/><path d="m8 9 1 2 2 .3-1.5 1.4.4 2L8 13.8l-1.9.9.4-2L5 11.3 7 11z"/><path d="m16 10 .8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2z"/>',
  banner: '<path d="M6 21V3"/><path d="M6 4h13l-3 4.5L19 13H6"/><path d="m9.5 10.5 1-2.5 1.5 1.5L13.5 8l1 2.5z"/>',
  cup: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8 21h8M9 17h6v4H9z"/>',
};
const icon = k => `<span class="uic" data-k="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${UICON[k]}</svg></span>`;
// what each level actually does, worked out from the same numbers the game uses
const UFX = {
  wind: l => '+' + Math.round(l * 12 / 70 * 100) + '%',               // reach of a swipe
  spring: l => Math.max(1.3, 3.4 - l * 0.33).toFixed(1) + 's',         // average gap between new clouds
  build: l => '+' + l * 10 + '%',                                      // every reward
  slow: l => '-' + Math.round(Math.min(9, l * 2.2) / 13 * 100) + '%',  // how fast weather clouds fall
};
const price = n => `<span class="cdot" aria-hidden="true"></span>${n}`;
// today's deal: one thing on sale, the same all day, once per day
function deal() {
  const r = rng(dk() + '|deal'), k = r(), u = UPG[Math.floor(r() * UPG.length)];
  if (k < 0.4) return { k: 'jar', n: 3, was: BOTTLE_PRICE * 3, cost: Math.round(BOTTLE_PRICE * 3 * 0.75) };
  if (k < 0.65 || S.up[u.id] >= u.max) return { k: 'jar', n: 1, was: BOTTLE_PRICE, cost: Math.round(BOTTLE_PRICE * 0.7) };
  return { k: 'up', u: u.id, was: upCost(u), cost: Math.round(upCost(u) * 0.7) };
}
const dealGot = () => S.deal === dk();
function dealHTML() {
  const d = deal(), got = dealGot(), off = Math.round((1 - d.cost / d.was) * 100);
  const what = d.k === 'jar' ? t('bottleN', { n: d.n }) : t('dealUp', { u: t('up.' + d.u), lv: S.up[d.u] + 1 });
  const buy = got ? '' : `<div class="dbuy"><s>${d.was}</s><em>-${off}%</em><button class="pri" data-a="deal" ${S.coins < d.cost ? 'disabled' : ''} aria-label="${t('dealBuy')} · ${t('coinsN', { n: d.cost })}">${price(d.cost)}</button></div>`;
  return `<div class="deal${got ? ' got' : ''}"><span class="rib">${t('dealT')}</span>${icon(d.k === 'jar' ? 'jar' : d.u)}
    <div class="ub"><b>${what}</b><small>${got ? t('dealGot') : t('dealLeft', { t: seasonLeft() })}</small></div>${buy}</div>`;
}
function decoRow(o) {
  const own = decoOwn(o.id), on = decoOn(o.id), hot = justUp === 'deco.' + o.id;
  const ctl = own
    ? `<button type="button" class="sw" role="switch" data-a="decoT" data-id="${o.id}" aria-checked="${on}" aria-label="${t('dn.' + o.id)} · ${t('decoShow')}"><i></i></button>`
    : o.ach || o.boss ? `<span class="dlock" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>`
    : `<button data-a="deco" data-id="${o.id}" ${S.coins < o.c ? 'disabled' : ''} aria-label="${t('dn.' + o.id)} · ${t('coinsN', { n: o.c })}">${price(o.c)}</button>`;
  const ex = o.ach || o.boss;
  const need = !ex || own ? '' : `<small class="dneed">${o.boss ? t('decoBoss', { b: bn(BOSS_BY[o.boss]) }) : t('decoNeed', { a: t('an.' + o.ach[0]), t: t('achTier' + o.ach[1]) })}</small>`;
  return `<div class="uc deco${own ? ' own' : ''}${ex ? ' ex' : ''}${ex && !own ? ' locked' : ''}${hot ? ' just' : ''}">${icon(o.id)}<div class="ub"><div class="un"><b>${t('dn.' + o.id)}</b>${own ? `<small>${t(on ? 'decoOn' : 'decoOff')}</small>` : ''}</div><p class="ufx">${t('dd.' + o.id)}</p>${need}</div>${ctl}</div>`;
}
function shopHTML() {
  const rows = UPG.map(u => { const lv = S.up[u.id], cost = upCost(u), max = lv >= u.max, hot = justUp === u.id;
    const fx = max ? `<b>${UFX[u.id](lv)}</b>` : `${UFX[u.id](lv)} <i aria-hidden="true">→</i> <b>${UFX[u.id](lv + 1)}</b>`;
    return `<div class="uc${hot ? ' just' : ''}${max ? ' max' : ''}" data-k="${u.id}">${icon(u.id)}
      <div class="ub"><div class="un"><b>${t('up.' + u.id)}</b><small>${t('lvOf', { a: lv, b: u.max })}</small></div>
        <div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}${hot && i === lv - 1 ? ' new' : ''}"></i>`).join('')}</div>
        <p class="ufx"><span>${t('ul.' + u.id)}</span> ${fx}</p></div>
      <button data-a="buy" data-id="${u.id}" ${max || S.coins < cost ? 'disabled' : ''} aria-label="${t('up.' + u.id)} · ${max ? t('maxed') : t('coinsN', { n: cost })}">${max ? t('maxed') : price(cost)}</button></div>`; }).join('');
  return `<div class="shoph"><span>${t('wallet')}</span><b class="have">${price(S.coins)}</b></div>
  ${dealHTML()}
  <h3>${t('upHead')}</h3>${rows}
  <h3>${t('itemHead')}</h3>
  <div class="uc" data-k="jar">${icon('jar')}<div class="ub"><div class="un"><b>${t('bottleItem')}</b><small>×${S.bottle}</small></div><p class="ufx">${t('bottleD')}</p></div>
    <button data-a="bottle" ${S.coins < BOTTLE_PRICE ? 'disabled' : ''} aria-label="${t('bottleItem')} · ${t('coinsN', { n: BOTTLE_PRICE })}">${price(BOTTLE_PRICE)}</button></div>
  <h3>${t('decoHead')}</h3><p class="info dhint">${t('decoHint')}</p>
  ${DECO.filter(o => !o.ach && !o.boss).map(decoRow).join('')}
  <h3>${t('decoExHead')}</h3><p class="info dhint">${t('decoExHint')}</p>
  ${DECO.filter(o => o.ach || o.boss).map(decoRow).join('')}
  <p class="info">${t('income', { n: income().toFixed(1) })}</p>
  <p class="info">${t('stats', { a: S.total, b: S.bestCombo })}</p>`;
}

/* ---------- achievements: bronze, silver and gold goals; gold earns a title ---------- */
// v() reads the player's progress. Most come from what the save already keeps, so old villages start with credit;
// the S.stat counters (gloom clouds, storms, balloons, rushes, seasons) only count from now on.
const st = k => (S.stat && S.stat[k]) || 0;
const addSt = (k, n = 1) => { S.stat = S.stat || {}; S.stat[k] = st(k) + n; };
const bits = n => { let c = 0; for (; n; n &= n - 1) c++; return c; };
const ACH = [
  { id: 'wish', n: [100, 1000, 5000], v: () => S.lots.reduce((a, b) => a + b, 0) },
  { id: 'combo', n: [10, 20, 30], v: () => S.bestCombo },
  { id: 'gloom', n: [10, 100, 500], v: () => st('gloom') },
  { id: 'storm', n: [1, 10, 50], v: () => st('storm') },
  { id: 'zip', n: [1, 10, 50], v: () => st('zip') },
  { id: 'found', n: [6, 9, 12], v: () => WEA.filter(w => S.found[w]).length },
  { id: 'master', n: [1, 10, 30], v: () => Math.min(...WEA.map(w => S.made[w] || 0)) },
  { id: 'rich', n: [1e4, 1e5, 1e6], v: () => S.total },
  { id: 'balloon', n: [5, 25, 100], v: () => st('balloon') },
  { id: 'rush', n: [5, 25, 100], v: () => st('rush') },
  { id: 'seasons', n: [4], v: () => bits(st('sea')) },
  { id: 'collect', n: [5, 10, 16], v: () => DECO.filter(o => decoOwn(o.id)).length },
  { id: 'legend', n: [1, 3, 5], v: () => LEG.filter(w => S.found[w]).length },
  { id: 'boss', n: [5, 25, 100], v: () => st('boss') },
  { id: 'grand', n: [1], pay: 5000, v: () => (ACH.every(a => a.id === 'grand' || claimed(a) >= a.n.length) ? 1 : 0) },
];
const ACH_PAY = [150, 500, 1500], ACH_ONE = 800; // coins for bronze, silver, gold; a one-step goal pays ACH_ONE
const achPay = (a, k) => a.pay || (a.n.length === 1 ? ACH_ONE : ACH_PAY[k]);
const reached = a => a.n.filter(n => a.v() >= n).length;
const claimed = a => (S.ach && S.ach[a.id]) || 0;
const achReady = () => ACH.filter(a => reached(a) > claimed(a)).length;
// how rare each title is (1 fresh … 5 mythic): the harder the goal, the more the title shines
const RAR = { seasons: 1, found: 1, storm: 2, zip: 2, combo: 2, collect: 2, wish: 3, gloom: 3, balloon: 3, rush: 3, boss: 3, master: 4, rich: 4, legend: 4, grand: 5 };
const RAR_ICON = { 4: '<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  5: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>' };
const titleOk = id => { const a = ACH.find(x => x.id === id); return !!a && claimed(a) >= a.n.length; };
const fmt = n => (n >= 1e6 ? n / 1e6 + 'M' : n >= 1e4 ? n / 1e3 + 'k' : String(n));
// a tier coming within reach gets a notice right away; the reward waits in the achievements panel
let achSeen = null, achT = 0;
function achTick(dt) {
  if ((achT -= dt) > 0) return; achT = 1;
  const now = Object.fromEntries(ACH.map(a => [a.id, reached(a)]));
  if (achSeen) for (const a of ACH) if (now[a.id] > achSeen[a.id] && now[a.id] > claimed(a)) {
    toast(t('achNew'), t('an.' + a.id) + ' · ' + t('achTier' + (a.n.length === 1 ? 3 : now[a.id]))); sfx('claim'); mark();
  }
  achSeen = now;
}
const achDeco = a => DECO.find(o => o.ach && o.ach[0] === a.id);
function achDecoHTML(a) {
  const o = achDeco(a); if (!o) return '';
  const got = claimed(a) >= o.ach[1];
  return `<small class="arew${got ? ' got' : ''}">${t(got ? 'achDecoGot' : 'achDeco', { d: t('dn.' + o.id), t: t('achTier' + o.ach[1]) })}</small>`;
}
// each achievement's own painted medal: a little watercolour scene in a round frame whose rim shows the tier won
const PI2 = Math.PI * 2;
const ACH_SKY = {
  wish: ['#fff0e6', '#f4ad9a'], combo: ['#eeeaff', '#8d86d6'], gloom: ['#e6e9ef', '#8b93a6'], storm: ['#a9b3cc', '#434c6e'],
  zip: ['#e3f4ff', '#7db8e4'], found: ['#fff4d6', '#e5bb6e'], master: ['#ecf8ee', '#86c494'], rich: ['#fff8dc', '#eec453'],
  balloon: ['#e4f3ff', '#94caee'], rush: ['#fff0d8', '#ef9554'], seasons: ['#fff', '#fff'], collect: ['#ffeeda', '#efb27a'],
  legend: ['#3a3f86', '#161a3e'], boss: ['#8a3a34', '#2a1520'], grand: ['#fff5cc', '#e2a92e'],
};
// tier rims: not yet, bronze, silver, gold
const ACH_RIM = [['#efe6d4', '#c9bba2'], ['#f0b98a', '#94552a'], ['#ffffff', '#8c97a4'], ['#fff0a0', '#b17c08']];
function acCloud(x, cx, cy, s, fill, a = 1) {
  x.save(); x.globalAlpha *= a; x.fillStyle = fill; x.beginPath();
  for (const [dx, dy, r] of [[-0.55, 0.12, 0.42], [0, -0.18, 0.55], [0.55, 0.1, 0.4], [-0.2, 0.25, 0.4], [0.25, 0.25, 0.4]]) { x.moveTo(cx + dx * s + r * s, cy + dy * s); x.arc(cx + dx * s, cy + dy * s, r * s, 0, PI2); }
  x.fill(); x.restore();
}
function acStar(x, cx, cy, r, fill, n = 5, k = 0.45) {
  x.fillStyle = fill; x.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * k : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  x.closePath(); x.fill();
}
function acSpark(x, cx, cy, r, c = '#fff') { x.save(); x.globalAlpha *= 0.9; acStar(x, cx, cy, r, c, 4, 0.22); x.restore(); }
function acBolt(x, cx, cy, s, fill = '#ffd84a', edge = '#c98a12') {
  x.beginPath(); x.moveTo(cx + 2 * s, cy - 14 * s); x.lineTo(cx - 6 * s, cy + 1 * s); x.lineTo(cx - 0.5 * s, cy + 1 * s); x.lineTo(cx - 3 * s, cy + 14 * s);
  x.lineTo(cx + 7 * s, cy - 3 * s); x.lineTo(cx + 1 * s, cy - 3 * s); x.lineTo(cx + 4 * s, cy - 14 * s); x.closePath();
  x.fillStyle = fill; x.fill(); x.lineWidth = 1.2; x.strokeStyle = edge; x.stroke();
}
function acPoly(x, pts, fill, stroke, lw = 1.2) {
  x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath();
  if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.lineWidth = lw; x.strokeStyle = stroke; x.stroke(); }
}
function acCoin(x, cx, cy, r) {
  x.fillStyle = '#b9850f'; x.beginPath(); x.ellipse(cx, cy + 2, r, r * 0.42, 0, 0, PI2); x.fill();
  const gr = x.createLinearGradient(cx - r, cy, cx + r, cy); gr.addColorStop(0, '#ffe68a'); gr.addColorStop(1, '#e0a822');
  x.fillStyle = gr; x.beginPath(); x.ellipse(cx, cy, r, r * 0.42, 0, 0, PI2); x.fill();
  x.strokeStyle = 'rgba(150,100,10,.55)'; x.lineWidth = 0.8; x.beginPath(); x.ellipse(cx, cy, r * 0.62, r * 0.25, 0, 0, PI2); x.stroke();
}
function acHouse(x, cx, by, w, h, wall, roof) {
  x.fillStyle = wall; x.fillRect(cx - w / 2, by - h, w, h);
  acPoly(x, [[cx - w / 2 - 3, by - h], [cx, by - h - w * 0.55], [cx + w / 2 + 3, by - h]], roof);
  x.fillStyle = '#ffe9a8'; x.fillRect(cx - w * 0.16, by - h * 0.62, w * 0.32, h * 0.3);
}
const ACH_ART = {
  wish(x) {
    x.fillStyle = '#9cc98a'; x.beginPath(); x.ellipse(0, 50, 60, 24, 0, 0, PI2); x.fill();
    acHouse(x, -10, 34, 26, 18, '#fbf1df', '#d9694f');
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(-4, 4); x.quadraticCurveTo(4, -2, 10, -6); x.stroke(); x.setLineDash([]);
    x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.arc(14, -16, 17, 0, PI2); x.fill();
    x.strokeStyle = 'rgba(217,105,79,.35)'; x.lineWidth = 1.5; x.stroke();
    const heart = (cx, cy, s, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy + 6 * s); x.bezierCurveTo(cx - 12 * s, cy - 2 * s, cx - 6 * s, cy - 11 * s, cx, cy - 4 * s); x.bezierCurveTo(cx + 6 * s, cy - 11 * s, cx + 12 * s, cy - 2 * s, cx, cy + 6 * s); x.fill(); };
    heart(14, -15, 1, '#e0566a'); heart(-24, -22, 0.4, '#f08aa0'); heart(34, 8, 0.35, '#f08aa0');
    acSpark(x, -30, -4, 4); acSpark(x, 30, -32, 3.5);
  },
  combo(x) {
    acCloud(x, -24, 18, 13, '#fff', 0.85); acCloud(x, 22, -22, 12, '#fff', 0.85); acCloud(x, 26, 20, 10, '#fff', 0.6);
    x.strokeStyle = 'rgba(255,230,120,.8)'; x.lineWidth = 2; x.beginPath(); x.moveTo(-24, 14); x.lineTo(-6, 4); x.moveTo(6, -6); x.lineTo(20, -18); x.stroke();
    acBolt(x, 0, 0, 1.55);
    for (const [a, b, r] of [[-14, -20, 5], [16, 8, 4], [-30, -6, 3], [34, -4, 3.5]]) acSpark(x, a, b, r, '#fff6c0');
  },
  gloom(x) {
    acCloud(x, -8, 6, 26, '#5d6273'); acCloud(x, -14, 0, 14, '#71768a', 0.7);
    x.strokeStyle = '#2c2f3a'; x.lineWidth = 2.2; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-22, -2); x.lineTo(-14, 2); x.moveTo(2, -2); x.lineTo(-6, 2); x.stroke();
    x.beginPath(); x.arc(-10, 18, 5, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(-17, 6, 2, 0, PI2); x.arc(-3, 6, 2, 0, PI2); x.fill();
    acStar(x, 24, -16, 15, '#ffe27a', 8, 0.42); acStar(x, 24, -16, 7, '#fff', 8, 0.5);
    for (const [a, b] of [[34, 6], [8, -34], [38, -30]]) acSpark(x, a, b, 4, '#fff3b0');
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(8, -6); x.lineTo(14, -10); x.moveTo(12, 0); x.lineTo(18, -2); x.stroke();
  },
  storm(x) {
    x.strokeStyle = 'rgba(150,190,240,.8)'; x.lineWidth = 1.6; x.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const a = -34 + i * 8.5, b = 6 + (i % 3) * 6; x.beginPath(); x.moveTo(a, b); x.lineTo(a - 4, b + 12); x.stroke(); }
    acCloud(x, 0, -14, 30, '#3c4258'); acCloud(x, -10, -20, 16, '#555c78', 0.8);
    acBolt(x, 4, 14, 1.4);
    x.save(); x.globalAlpha = 0.25; x.fillStyle = '#fff6b0'; x.beginPath(); x.arc(4, 14, 22, 0, PI2); x.fill(); x.restore();
  },
  zip(x) {
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineCap = 'round';
    for (const [y, l, w] of [[-14, 30, 3], [-2, 40, 3.4], [10, 26, 2.6], [20, 18, 2]]) { x.lineWidth = w; x.beginPath(); x.moveTo(-40, y); x.lineTo(-40 + l, y); x.stroke(); }
    acCloud(x, 14, 0, 24, '#fff');
    x.fillStyle = '#7db8e4'; x.beginPath(); x.arc(8, -2, 2.2, 0, PI2); x.arc(20, -2, 2.2, 0, PI2); x.fill();
    x.strokeStyle = '#7db8e4'; x.lineWidth = 1.6; x.beginPath(); x.arc(14, 4, 4, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 1.5; x.beginPath(); x.arc(-20, 28, 9, Math.PI, Math.PI * 2.4); x.stroke();
  },
  found(x) {
    x.fillStyle = 'rgba(120,70,20,.25)'; x.beginPath(); x.ellipse(0, 30, 40, 7, 0, 0, PI2); x.fill();
    acPoly(x, [[0, -10], [-38, -16], [-38, 24], [0, 30]], '#fffaf0', '#b08a52');
    acPoly(x, [[0, -10], [38, -16], [38, 24], [0, 30]], '#fff5e2', '#b08a52');
    x.strokeStyle = '#b08a52'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(0, -10); x.lineTo(0, 30); x.stroke();
    acCloud(x, -19, 2, 9, '#8fc1ec'); acCloud(x, 19, -2, 8, '#f2b54a'); acCloud(x, 21, 14, 6, '#b8a0e0');
    x.strokeStyle = 'rgba(176,138,82,.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-30, 16); x.lineTo(-8, 19); x.moveTo(-30, 20); x.lineTo(-14, 22); x.stroke();
    for (const [a, b, r] of [[-24, -30, 4], [10, -34, 5], [30, -28, 3]]) acSpark(x, a, b, r, '#fff');
  },
  master(x) {
    const cols = ['#e0566a', '#f29a3a', '#f2d24a', '#6cc070', '#4a90d9', '#8a5ad6'];
    x.lineWidth = 4.2; cols.forEach((c, i) => { x.strokeStyle = c; x.beginPath(); x.arc(0, 30, 40 - i * 4.2, Math.PI, PI2); x.stroke(); });
    acCloud(x, -36, 28, 11, '#fff'); acCloud(x, 36, 28, 11, '#fff');
    acStar(x, 0, -6, 20, '#c98a12'); acStar(x, 0, -7, 17, '#ffd84a');
    x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(-5, -12, 4, 2.5, -0.6, 0, PI2); x.fill();
  },
  rich(x) {
    for (const [cx, n] of [[-20, 4], [2, 6], [22, 3]]) for (let i = 0; i < n; i++) acCoin(x, cx, 30 - i * 6, 12);
    acCoin(x, -28, -14, 9); acCoin(x, 26, -24, 8);
    for (const [a, b, r] of [[-6, -30, 5], [34, -4, 4], [-36, 6, 3]]) acSpark(x, a, b, r, '#fff');
  },
  balloon(x) {
    acCloud(x, -28, 24, 12, '#fff', 0.85); acCloud(x, 30, 10, 9, '#fff', 0.7);
    x.save(); x.beginPath(); x.moveTo(0, 12); x.bezierCurveTo(-26, -2, -24, -38, 0, -38); x.bezierCurveTo(24, -38, 26, -2, 0, 12); x.clip();
    const st = ['#e0566a', '#ffd84a', '#e0566a', '#ffd84a', '#e0566a'];
    st.forEach((c, i) => { x.fillStyle = c; x.fillRect(-26 + i * 10.4, -40, 10.4, 54); });
    x.fillStyle = 'rgba(255,255,255,.3)'; x.beginPath(); x.ellipse(-8, -24, 6, 10, 0.3, 0, PI2); x.fill();
    x.restore();
    x.strokeStyle = '#7a5a3a'; x.lineWidth = 1; x.beginPath(); x.moveTo(-6, 10); x.lineTo(-5, 20); x.moveTo(6, 10); x.lineTo(5, 20); x.stroke();
    x.fillStyle = '#a8703a'; x.fillRect(-7, 20, 14, 9); x.strokeStyle = '#7a4a1a'; x.strokeRect(-7, 20, 14, 9);
  },
  rush(x) {
    for (const [a, b, s] of [[-30, -26, 8], [30, -20, 7], [-32, 24, 7], [30, 26, 8]]) acCloud(x, a, b, s, '#fff', 0.8);
    x.fillStyle = '#7a4a1a'; x.fillRect(-18, -32, 36, 5); x.fillRect(-18, 27, 36, 5);
    acPoly(x, [[-14, -27], [14, -27], [2, 0], [14, 27], [-14, 27], [-2, 0]], 'rgba(255,255,255,.75)', '#7a4a1a');
    acPoly(x, [[-8, -14], [8, -14], [1.5, -2], [-1.5, -2]], '#f2c94c');
    acPoly(x, [[0, 13], [12, 26], [-12, 26]], '#f2c94c');
    x.strokeStyle = '#f2c94c'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, -1); x.lineTo(0, 13); x.stroke();
  },
  seasons(x) {
    const q = [['#f8cddc', -1, -1], ['#ffe28a', 1, -1], ['#f3b278', 1, 1], ['#d4e6f6', -1, 1]];
    q.forEach(([c], i) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 60, Math.PI + i * Math.PI / 2, Math.PI + (i + 1) * Math.PI / 2); x.fill(); });
    x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(-50, 0); x.lineTo(50, 0); x.moveTo(0, -50); x.lineTo(0, 50); x.stroke();
    for (let i = 0; i < 5; i++) { const a = i * PI2 / 5; x.fillStyle = '#e57a9a'; x.beginPath(); x.arc(-20 + Math.cos(a) * 5, -20 + Math.sin(a) * 5, 4, 0, PI2); x.fill(); }
    x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(-20, -20, 3, 0, PI2); x.fill();
    x.strokeStyle = '#e8a01a'; x.lineWidth = 2; for (let i = 0; i < 8; i++) { const a = i * PI2 / 8; x.beginPath(); x.moveTo(20 + Math.cos(a) * 10, -20 + Math.sin(a) * 10); x.lineTo(20 + Math.cos(a) * 14, -20 + Math.sin(a) * 14); x.stroke(); }
    x.fillStyle = '#f2b020'; x.beginPath(); x.arc(20, -20, 8, 0, PI2); x.fill();
    x.save(); x.translate(20, 20); x.rotate(-0.6); x.fillStyle = '#c8562a'; x.beginPath(); x.moveTo(0, -12); x.quadraticCurveTo(10, 0, 0, 12); x.quadraticCurveTo(-10, 0, 0, -12); x.fill();
    x.strokeStyle = '#8a3412'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, -10); x.lineTo(0, 14); x.stroke(); x.restore();
    x.strokeStyle = '#5a8ac0'; x.lineWidth = 1.8; x.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; x.beginPath(); x.moveTo(-20 + Math.cos(a) * 11, 20 + Math.sin(a) * 11); x.lineTo(-20 - Math.cos(a) * 11, 20 - Math.sin(a) * 11); x.stroke(); }
  },
  collect(x) {
    x.fillStyle = '#8fbf7a'; x.beginPath(); x.ellipse(0, 52, 70, 26, 0, 0, PI2); x.fill();
    x.fillStyle = '#5f9a5a'; x.beginPath(); x.arc(32, 14, 11, 0, PI2); x.fill(); x.fillStyle = '#7a4a2a'; x.fillRect(30.5, 22, 3, 10);
    acHouse(x, -24, 34, 18, 14, '#fbf1df', '#4a8fd0'); acHouse(x, 2, 34, 22, 18, '#fff7e6', '#d9694f'); acHouse(x, 24, 36, 14, 10, '#fbf1df', '#9a62d6');
    x.strokeStyle = 'rgba(90,60,40,.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-42, -16); x.quadraticCurveTo(0, 2, 42, -16); x.stroke();
    ['#e0566a', '#f2c94c', '#e0566a', '#f2c94c', '#e0566a'].forEach((c, i) => { const px = -28 + i * 14, py = -12 + Math.sin((i / 4) * Math.PI) * 7;
      x.fillStyle = c; x.beginPath(); x.ellipse(px, py + 3, 3.4, 4.4, 0, 0, PI2); x.fill(); });
    acSpark(x, -32, -30, 4); acSpark(x, 20, -32, 3);
  },
  legend(x) {
    for (let i = 0; i < 18; i++) { const a = (i * 37) % 90 - 45, b = (i * 53) % 50 - 44; x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(a, b, 1.3, 1.3); }
    const band = (c, y, amp) => { const gr = x.createLinearGradient(0, y - 18, 0, y + 14); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.beginPath(); x.moveTo(-60, y - 14); x.bezierCurveTo(-20, y - 14 - amp, 20, y - 14 + amp, 60, y - 18); x.lineTo(60, y + 12); x.bezierCurveTo(20, y + 12 + amp, -20, y + 12 - amp, -60, y + 10); x.fill(); };
    band('rgba(90,230,160,.7)', -6, 12); band('rgba(170,110,240,.55)', -20, -10);
    acPoly(x, [[-60, 50], [-28, 10], [-12, 26], [8, 2], [34, 30], [60, 16], [60, 50]], '#111430');
    acPoly(x, [[8, 2], [2, 9], [8, 7], [14, 10]], 'rgba(255,255,255,.8)');
    acStar(x, 22, -30, 9, '#ffe27a'); acSpark(x, 22, -30, 14, 'rgba(255,240,180,.55)');
  },
  boss(x) {
    x.save(); x.globalAlpha = 0.35; x.fillStyle = '#ff6a3a'; x.beginPath(); x.arc(0, -4, 34, 0, PI2); x.fill(); x.restore();
    acPoly(x, [[-22, -16], [-34, -40], [-12, -24]], '#e6dccb', '#6a5040'); acPoly(x, [[22, -16], [34, -40], [12, -24]], '#e6dccb', '#6a5040');
    acCloud(x, 0, -2, 28, '#2a2530'); acCloud(x, 0, -8, 18, '#3c3446', 0.8);
    acPoly(x, [[-16, -8], [-5, -4], [-14, -1]], '#ff4a2a'); acPoly(x, [[16, -8], [5, -4], [14, -1]], '#ff4a2a');
    x.fillStyle = '#1a0e12'; x.beginPath(); x.moveTo(-12, 8); x.lineTo(12, 8); x.lineTo(8, 16); x.lineTo(-8, 16); x.fill();
    x.fillStyle = '#f2ead8'; for (let i = 0; i < 4; i++) acPoly(x, [[-10 + i * 6, 8], [-6 + i * 6, 8], [-8 + i * 6, 12.5]], '#f2ead8');
    x.save(); x.translate(4, 18); x.rotate(-0.75);
    const bl = x.createLinearGradient(-3, 0, 3, 0); bl.addColorStop(0, '#f4f7fa'); bl.addColorStop(1, '#9aa6b4');
    acPoly(x, [[-3, -38], [0, -44], [3, -38], [3, 6], [-3, 6]], bl, '#5a6470', 1);
    x.fillStyle = '#c98a12'; x.fillRect(-10, 6, 20, 4); x.fillStyle = '#6a3a1a'; x.fillRect(-2.2, 10, 4.4, 12); x.fillStyle = '#c98a12'; x.beginPath(); x.arc(0, 24, 3, 0, PI2); x.fill();
    x.restore();
  },
  grand(x) {
    // a laurel round the bottom: two branches of leaves meeting under the crown
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 + s * (0.3 + i * 0.2), px = Math.cos(a) * 33, py = 2 + Math.sin(a) * 33;
      x.fillStyle = i % 2 ? '#6a9a3a' : '#8ac05a'; x.save(); x.translate(px, py); x.rotate(a + s * 0.5); x.beginPath(); x.ellipse(0, 0, 3, 7, 0, 0, PI2); x.fill(); x.restore();
    }
    const gr = x.createLinearGradient(0, -24, 0, 16); gr.addColorStop(0, '#fff0a0'); gr.addColorStop(1, '#d39a1c');
    acPoly(x, [[-26, -16], [-14, -2], [0, -26], [14, -2], [26, -16], [20, 14], [-20, 14]], gr, '#8a5a08', 1.6);
    x.fillStyle = '#c98a12'; x.fillRect(-21, 10, 42, 7); x.strokeStyle = '#8a5a08'; x.lineWidth = 1.2; x.strokeRect(-21, 10, 42, 7);
    for (const [a, b, c] of [[-26, -18, '#e0566a'], [0, -28, '#4a90d9'], [26, -18, '#6cc070']]) { x.fillStyle = c; x.beginPath(); x.arc(a, b, 3.6, 0, PI2); x.fill(); }
    for (const [a, c] of [[-12, '#e0566a'], [0, '#8a5ad6'], [12, '#4a90d9']]) { x.fillStyle = c; x.beginPath(); x.arc(a, 13.5, 2.4, 0, PI2); x.fill(); }
    acSpark(x, -30, -34, 4); acSpark(x, 32, -30, 5); acSpark(x, 6, 30, 3.5);
  },
};
function achArt(a, tier) {
  const W = 120, k = 2, c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = W * k; x.scale(k, k); x.translate(W / 2, W / 2);
  const [s1, s2] = ACH_SKY[a.id] || ['#fff', '#ddd'];
  // the rim: a thick metal ring for the tier won, thin parchment if nothing yet
  const [r1, r2] = ACH_RIM[tier];
  x.fillStyle = 'rgba(80,50,20,.18)'; x.beginPath(); x.arc(0, 3, 56, 0, PI2); x.fill();
  let rim = x.createLinearGradient(-50, -56, 50, 56); rim.addColorStop(0, r1); rim.addColorStop(1, r2);
  if (a.id === 'grand' && tier === 3 && x.createConicGradient) {
    rim = x.createConicGradient(0, 0, 0); ['#e0566a', '#f29a3a', '#f2d24a', '#6cc070', '#4a90d9', '#8a5ad6', '#e0566a'].forEach((cc, i) => rim.addColorStop(i / 6, cc));
  }
  x.fillStyle = rim; x.beginPath(); x.arc(0, 0, 55, 0, PI2); x.fill();
  if (tier) { // notches around a won medal
    x.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 24; i++) { const an = i * PI2 / 24; x.beginPath(); x.arc(Math.cos(an) * 51, Math.sin(an) * 51, 1.1, 0, PI2); x.fill(); }
  }
  x.save(); x.beginPath(); x.arc(0, 0, 46, 0, PI2); x.clip();
  const sky = x.createLinearGradient(0, -46, 0, 46); sky.addColorStop(0, s1); sky.addColorStop(1, s2);
  x.fillStyle = sky; x.fillRect(-60, -60, 120, 120);
  // watercolour blooms
  x.globalAlpha = 0.18; x.fillStyle = '#fff';
  for (const [bx, by, br] of [[-22, -24, 22], [26, 18, 18], [-10, 30, 14]]) { x.beginPath(); x.arc(bx, by, br, 0, PI2); x.fill(); }
  x.globalAlpha = 1;
  ACH_ART[a.id](x);
  const vg = x.createRadialGradient(0, 0, 30, 0, 0, 47); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,30,10,.28)');
  x.fillStyle = vg; x.fillRect(-60, -60, 120, 120);
  x.restore();
  x.lineWidth = 1.6; x.strokeStyle = tier ? 'rgba(90,60,20,.45)' : 'rgba(140,120,90,.45)'; x.beginPath(); x.arc(0, 0, 46, 0, PI2); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.ellipse(-26, -40, 14, 5, -0.6, 0, PI2); x.fill();
  return c.toDataURL();
}
const achC = {};
const achImg = (a, tier) => achC[a.id + tier] || (achC[a.id + tier] = achArt(a, tier));
function achHTML() {
  const titles = ACH.filter(a => titleOk(a.id)).sort((a, b) => RAR[a.id] - RAR[b.id]);
  const tl = `<div class="ttls"><h3>${t('achTitle')}</h3><div class="tchips">
    <button type="button" data-a="title" data-id=""${S.title ? '' : ' class="on"'}>${t('achNoTitle')}</button>
    ${titles.map(a => `<button type="button" data-a="title" data-id="${a.id}" data-r="${RAR[a.id]}"${S.title === a.id ? ' class="on"' : ''}><span>${t('an.' + a.id)}</span><small>${t('rar' + RAR[a.id])}</small></button>`).join('')}</div>
    <small>${t(titles.length ? 'achTitleRar' : 'achTitleHint')}</small></div>`;
  const rows = ACH.map(a => {
    const v = a.v(), r = reached(a), c = claimed(a), m = a.n.length, all = c >= m, ready = r > c;
    const tier = m === 1 ? (c ? 3 : 0) : c; // the medal's rim: bronze, silver, gold (a one-step goal goes straight to gold)
    const next = a.n[Math.min(c, m - 1)], pct = all ? 100 : Math.min(100, v / next * 100); // toward the next tier not yet claimed
    const medals = a.n.map((_, k) => `<i class="md t${m === 1 ? 3 : k + 1}${k < c ? ' on' : k < r ? ' ready' : ''}"></i>`).join('');
    const btn = ready ? `<button class="pri" data-a="ach" data-id="${a.id}">${t('achClaim')} ${price(achPay(a, c))}</button>`
      : all ? `<em class="adone">${t('achDone')}</em>` : '';
    return `<div class="acard${all ? ' done' : ready ? ' ready' : ''}${!c && !ready ? ' none' : ''}" data-k="${a.id}">
      <img src="${achImg(a, tier)}" alt=""><b>${t('an.' + a.id)}</b><span class="mds">${medals}</span>
      <small class="adesc">${t('ad.' + a.id, { n: fmt(next) })}</small>${achDecoHTML(a)}
      <div class="abar"><i style="width:${pct}%"></i></div><small class="anum">${fmt(Math.min(v, next))} / ${fmt(next)}</small>${btn}</div>`;
  }).join('');
  const done = ACH.reduce((s, a) => s + claimed(a), 0), total = ACH.reduce((s, a) => s + a.n.length, 0);
  return `${tl}<h3>${t('tab.ach')} <small>${done} / ${total}</small></h3><div class="achs">${rows}</div>`;
}

function renderPanel(animate = false) {
  panelDirty = false;
  if (!openTab || openTab === 'settings') return;
  const st = pane.scrollTop;
  pane.classList.toggle('quiet', !animate);
  pane.innerHTML = tab === 'today' ? todayHTML() : tab === 'dex' ? dexHTML() : tab === 'ach' ? achHTML() : shopHTML();
  pane.scrollTop = animate ? 0 : st; updCD();
}

pane.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
  const a = b.dataset.a, d = S.daily, i = +b.dataset.i;
  if (a === 'season') { askSeason(); return; }
  if (a === 'login' && S.login.claimed !== d.date) {
    const r = LOGIN[(S.login.streak - 1) % 7]; S.coins += r.c || 0; S.bottle += r.b || 0; S.login.claimed = d.date; toast(t('claimLogin'), rtxt(r)); sfx('claim');
  } else if (a === 'claim' && d.q[i].done && !d.q[i].got) {
    const q = d.q[i]; q.got = true; sfx('claim'); S.coins += QR[q.tier]; if (q.tier === 2) S.bottle++;
    retrigger($('#coinPill'), 'bump');
  } else if (a === 'reroll' && d.rr > 0) {
    const used = d.q.map(q => q.k), keys = Object.keys(QN).filter(k => !used.includes(k));
    d.q[i] = mkQuest(keys[Math.floor(rand() * keys.length)], Math.floor(rand() * 3), rand); d.rr--;
  } else if (a === 'chest' && !d.chest) {
    const r = rand();
    if (r < 0.5) { const c = 80 + Math.floor(rand() * 100); S.coins += c; d.chest = { c }; }
    else if (r < 0.8) { S.bottle += 2; d.chest = { b: 2 }; }
    else { S.gold = Date.now() + 90000; d.chest = { g: 1 }; }
    toast(t('chestOpen'), chestTxt(d.chest)); sfx('level');
  } else if (a === 'buy') {
    const u = UPG.find(x => x.id === b.dataset.id), lv = S.up[u.id], cost = upCost(u);
    if (lv < u.max && S.coins >= cost) {
      S.coins -= cost; S.up[u.id]++;
      toast(t('upgraded', { n: t('up.' + u.id), lv: S.up[u.id] }), t('upd.' + u.id)); sfx('buy');
      justUp = u.id; confettiSmall();
    }
  } else if (a === 'ach') {
    const x = ACH.find(q => q.id === b.dataset.id), c = claimed(x);
    if (x && reached(x) > c) {
      const pay = achPay(x, c); S.ach = S.ach || {}; S.ach[x.id] = c + 1;
      S.coins += pay; S.total += pay; sfx('level'); confettiSmall();
      const dz = achDeco(x), unlock = dz && dz.ach[1] === c + 1;
      toast(t('an.' + x.id) + ' · ' + t('achTier' + (x.n.length === 1 ? 3 : c + 1)), t('coinsN', { n: pay }) + (unlock ? ' · ' + t('decoUnlock', { d: t('dn.' + dz.id) }) : S.ach[x.id] >= x.n.length ? ' · ' + t('achTitleNew') : ''));
    }
  } else if (a === 'title') {
    S.title = b.dataset.id && titleOk(b.dataset.id) ? b.dataset.id : ''; sfx('open'); lastTop = '';
  } else if (a === 'deal' && !dealGot()) {
    const d = deal();
    if (S.coins >= d.cost) {
      S.coins -= d.cost; S.deal = dk(); sfx('buy'); confettiSmall();
      if (d.k === 'jar') { S.bottle += d.n; toast(t('dealDone'), t('bottleN', { n: d.n })); }
      else { S.up[d.u]++; justUp = d.u; toast(t('dealDone'), t('upgraded', { n: t('up.' + d.u), lv: S.up[d.u] })); }
    }
  } else if (a === 'deco') {
    const o = DECO.find(x => x.id === b.dataset.id);
    if (o && !decoOwn(o.id) && S.coins >= o.c) {
      S.coins -= o.c; S.deco = S.deco || {}; S.deco[o.id] = 1; justUp = 'deco.' + o.id;
      toast(t('decoGot'), t('dn.' + o.id)); sfx('buy'); confettiSmall();
    }
  } else if (a === 'decoT' && decoOwn(b.dataset.id)) {
    S.deco[b.dataset.id] = decoOn(b.dataset.id) ? 2 : 1; sfx('open');
  } else if (a === 'bottle' && S.coins >= BOTTLE_PRICE) {
    S.coins -= BOTTLE_PRICE; S.bottle++;
    toast(t('bought'), t('boughtD', { n: S.bottle })); sfx('buy');
  }
  retrigger($('#coinPill'), 'bump');
  mark(); renderPanel();
  justUp = null;
});

function updCD() {
  const el = $('#cd'); if (!el) return;
  const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n, s = Math.floor(m / 1000);
  el.textContent = t('reset', { t: pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) });
}

let lastTop = '', lastEnv = '', lastDusk = -1;
const badgePrev = {};
function setBadge(id, n, live) {
  const el = $('#' + id); if (!el) return;
  const prev = badgePrev[id] ?? 0;
  el.hidden = n <= 0;
  if (n !== prev) { el.textContent = n; if (n > prev) retrigger(el, 'pop'); badgePrev[id] = n; }
  el.classList.toggle('live', !!live && n > 0);
}
function badges() {
  const d = S.daily;
  if (!d) return;
  const got = d.q.filter(q => q.got).length;
  setBadge('bdg-today', (S.login.claimed !== d.date ? 1 : 0) + d.q.filter(q => q.done && !q.got).length + (got === 3 && !d.chest ? 1 : 0), true);
  setBadge('bdg-dex', ALLW.filter(w => S.found[w] && !S.dexSeen[w]).length);
  setBadge('bdg-ach', achReady(), true);
  setBadge('bdg-shop', UPG.filter(u => S.up[u.id] < u.max && S.coins >= upCost(u)).length + (!dealGot() && S.coins >= deal().cost ? 1 : 0));
  const bn = $('#bottleN');
  if (bn.textContent !== String(S.bottle)) { if (S.bottle > +bn.textContent) { retrigger(bn, 'pop'); retrigger($('#bottle'), 'shake'); } bn.textContent = S.bottle; }
}
function renderTop() {
  // purse counts up as coins land
  const target = Math.max(0, Math.round(S.coins - flyingAmt));
  if (shownCoins == null) shownCoins = target;
  if (shownCoins !== target) {
    const diff = target - shownCoins;
    shownCoins += Math.sign(diff) * Math.max(1, Math.round(Math.abs(diff) * 0.2));
    $('#coins').textContent = shownCoins;
  }
  badges();
  // the title flips to light ink once the sky gets dark (dusk, night, storms)
  const dusk = Math.round(clamp((night() + AI.storm * 0.5 + AI.cloudy * 0.15 - 0.35) / 0.35, 0, 1) * 20) / 20;
  if (dusk !== lastDusk) { lastDusk = dusk; document.documentElement.style.setProperty('--dusk', dusk); }
  const envKey =[season(), tod(), amb, lang()].join('|');
  if (envKey !== lastEnv) {
    const el = $('#envc'), first = !lastEnv;
    lastEnv = envKey; el.textContent = '';
    el.dataset.s = season();
    addSt('sea', 0); S.stat.sea |= 1 << SEASONS.indexOf(season()); // for the four-seasons achievement
    const b = document.createElement('b'); b.textContent = t('sea.' + season());
    el.append(b, ' · ' + t('tod.' + tod()) + ' · ' + t('amb.' + amb));
    // a little fast-forward mark: tapping the pill hurries the season along
    el.insertAdjacentHTML('beforeend', '<svg class="sgo" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6l7 6-7 6M12 6l7 6-7 6"/></svg>');
    const go = t('seaSkip', { s: t('sea.' + nextSeason()) });
    el.title = go; el.setAttribute('aria-label', el.textContent + ' · ' + go);
    if (!first) retrigger(el, 'bump');
  }
  const m = mod(), key = [S.lv, S.xp, m, goldOn(), lang(), S.title].join('|');
  if (key === lastTop) return; lastTop = key;
  $('#lvTxt').textContent = t('lvl', { n: S.lv });
  const tb = $('#tbadge'), tid = S.title && titleOk(S.title) ? S.title : '';
  tb.hidden = !tid; tb.querySelector('em').textContent = tid ? t('an.' + tid) : '';
  if (tid !== (tb.dataset.id || '')) { // a new title swoops in
    tb.dataset.id = tid; tb.dataset.r = tid ? RAR[tid] : '';
    tb.querySelector('.tico').innerHTML = RAR_ICON[RAR[tid]] || '';
    if (tid) retrigger(tb, 'tin');
  }
  $('#xpb').style.width = Math.min(100, S.xp / need(S.lv) * 100) + '%';
  $('#coins').textContent = shownCoins;
  const mc = $('#modc'); mc.textContent = '';
  if (m) { // the "Today's sky ·" label is left out on phones to save room
    const b = document.createElement('b'), lb = document.createElement('span'); b.textContent = t('mod.' + m); lb.className = 'mlab'; lb.textContent = t('modLabel') + ' · ';
    b.title = t('modLabel'); mc.append(lb, b); }
  if (goldOn()) mc.append(' · ' + t('chestGold'));
  if (openTab) $('#panelT').textContent = panelTitle();
}

/* ---------- loop ---------- */
let last = performance.now(), lastPanel = 0, paneDown = false, held = false;
pane.addEventListener('pointerdown', () => { paneDown = true; });
window.addEventListener('pointerup', () => { paneDown = false; });
// any window on screen stops the game: the panels (today, weather book, achievements, workshop, settings),
// cards and the sign-in dialog, as well as the discovery card, the guide and the game's own pop-ups
const modalEl = $('#modal');
const frozen = () => paused || held || modalHold || !!openTab || !modalEl.hidden || !!document.querySelector('.auth:not([hidden])'); // sign-in or account dialog
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (frozen()) { // freeze the world, but let the coin flights and sparkles finish
    if (S.gold > Date.now()) S.gold += dt * 1000; // the golden hour runs on the wall clock: hold it too (it is won with the today panel open)
    for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { p.vx *= 0.94; p.vy *= 0.94; } }
    parts = parts.filter(p => p.t < p.max);
  } else update(dt);
  draw();
  if (panelDirty && openTab && !paneDown && now - lastPanel > 400) { lastPanel = now; renderPanel(); }
  renderTop();
  requestAnimationFrame(frame);
}

function showModal(html, onClose) {
  const m = $('#modal'); m.innerHTML = html; m.hidden = false;
  const b = m.querySelector('button'); b.focus({ preventScroll: true });
  b.addEventListener('click', () => { m.hidden = true; onClose && onClose(); });
}

/* ---------- public API ---------- */
// A save can come from this device's storage or from the cloud, and either can be edited by hand.
// Build a fresh save and copy over only fields we know, each checked for type and range: anything
// else is dropped. Strings that reach the page (quest kinds, weather names, dates) must be one of
// the game's own values, so a doctored save can neither break the game nor inject markup.
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const int = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : d);
const day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
// pick known keys from an object; f returns the cleaned value, or undefined to drop it
function pick(o, keys, f) { const r = {}; if (isObj(o)) for (const k of keys) if (Object.hasOwn(o, k)) { const v = f(o[k]); if (v !== undefined) r[k] = v; } return r; }
const BIG = 1e12, flag = v => (v ? 1 : undefined);
function cleanQuest(q) {
  if (!isObj(q) || !Object.hasOwn(QN, q.k)) return null;
  const tier = int(q.tier, 0, 2, 0), n = int(q.n, 1, 1000, QN[q.k][tier]);
  const c = { k: q.k, tier, n, p: int(q.p, 0, n, 0), done: !!q.done, got: !!q.got };
  if (q.k === 'make') { if (!WEA.includes(q.w)) return null; c.w = q.w; }
  return c;
}
function cleanDaily(d) {
  if (!isObj(d) || !day(d.date) || !Array.isArray(d.q) || d.q.length !== 3) return null; // rollDay makes a fresh one
  const q = d.q.map(cleanQuest);
  if (q.some(x => !x)) return null;
  let chest = null;
  if (isObj(d.chest)) chest = d.chest.g ? { g: 1 } : d.chest.b ? { b: int(d.chest.b, 1, 99, 1) } : { c: int(d.chest.c, 0, 10000, 0) };
  return { date: d.date, mod: int(d.mod, 0, MODS.length - 1, 0), q, rr: int(d.rr, 0, 1, 0), chest };
}
function normalise(d) {
  const s = fresh();
  if (!isObj(d)) return s;
  s.coins = int(d.coins, 0, BIG, s.coins); s.xp = int(d.xp, 0, BIG, 0); s.lv = int(d.lv, 1, 999, 1);
  s.bottle = int(d.bottle, 0, 1e6, s.bottle); s.tut = int(d.tut, 0, 3, 0); s.guided = d.guided ? 1 : 0;
  s.gold = int(d.gold, 0, Date.now() + 864e5, 0); s.seen = int(d.seen, 0, Date.now() + 864e5, s.seen);
  s.bestCombo = int(d.bestCombo, 0, 1e6, 0); s.total = int(d.total, 0, BIG, 0);
  s.up = { ...s.up, ...pick(d.up, UPG.map(u => u.id), v => int(v, 0, 99, undefined)) };
  for (const u of UPG) s.up[u.id] = Math.min(s.up[u.id], u.max);
  s.found = pick(d.found, ALLW, flag); s.dexSeen = pick(d.dexSeen, ALLW, flag);
  s.made = pick(d.made, ALLW, v => int(v, 0, BIG, undefined));
  s.hint = pick(d.hint, ['gloom', 'balloon', 'rush', 'zip', ...BOSSES.map(b => 'b_' + b.id)], flag);
  if (Array.isArray(d.lots)) s.lots = s.lots.map((_, i) => int(d.lots[i], 0, BIG, 0));
  if (isObj(d.login)) s.login = { last: day(d.login.last), streak: int(d.login.streak, 0, 1e6, 0), claimed: day(d.login.claimed) };
  s.daily = cleanDaily(d.daily);
  if (d.seaOff !== undefined) s.seaOff = int(d.seaOff, -1e6, 1e6, 0);
  s.deal = day(d.deal); // the day today's deal was bought
  s.stat = pick(d.stat, ['gloom', 'storm', 'zip', 'balloon', 'rush', 'sea', 'boss'], v => int(v, 0, BIG, undefined)); if (s.stat.sea !== undefined) s.stat.sea &= 15;
  // each boss: times beaten and the fastest win in seconds
  s.boss = pick(d.boss, BOSSES.map(b => b.id), v => (isObj(v) ? { n: int(v.n, 0, BIG, 0), b: int(v.b, 0, 999, 0) } : undefined));
  s.ach = pick(d.ach, ACH.map(a => a.id), v => int(v, 0, 3, undefined));
  for (const a of ACH) if (s.ach[a.id] !== undefined) s.ach[a.id] = Math.min(s.ach[a.id], a.n.length);
  s.title = typeof d.title === 'string' && ACH.some(a => a.id === d.title) ? d.title : '';
  s.deco = pick(d.deco, DECO.map(o => o.id), v => int(v, 1, 2, undefined)); // 1 shown, 2 bought but put away
  if (isObj(d.wake) && int(d.wake.t, 0, WAKE_T, 0) > 0) s.wake = { c: int(d.wake.c, 0, 1e7, 0), n: int(d.wake.n, 0, WAKE_N, 0), t: int(d.wake.t, 0, WAKE_T, 0) };
  if (isObj(d.seaDay) && day(d.seaDay.d)) s.seaDay = { d: d.seaDay.d, n: int(d.seaDay.n, 0, 1000, 0) };
  return s;
}

export const Game = {
  start(saved) {
    S = normalise(saved);
    const ro = new ResizeObserver(resize); ro.observe(box); resize();
    document.fonts?.ready.then(measureHud);
    rollDay();
    const y0 = skyTop + 20;
    spawnBase('water', W * 0.22, y0 + 20); spawnBase('warm', W * 0.62, y0 + 50); spawnBase('water', W * 0.85, y0);
    for (const c of clouds) { c.vx *= 0.2; c.age = 5; }
    setInterval(() => { if (rollDay()) renderPanel(); updCD(); }, 1000);
    onLang(() => { paintBG(); lastTop = ''; renderPanel(); });
    window.claude?.hot?.snapshot?.(() => S);    requestAnimationFrame(frame);
  },
  state: () => S,
  adopt(d) { S = normalise(d); coinsFly = []; flyingAmt = 0; shownCoins = null; rollDay(); lastTop = ''; renderPanel(); },
  openPanel, closePanel,
  onChange(f) { changed = f; },
  // the beginner's guide freezes the sky while it talks
  hold(on) {
    held = on; dropPtrs(); trail = []; if (on) closePanel();
    if (on && S.tut === 2) { S.tut = 3; tipT = 0; mark(); } // they found the guide: the "tap here" hint has done its job
  },
  guided() { if (!S.guided) { S.guided = 1; mark(); } },
  needsGuide: () => !S.guided && !S.total,
  // hands-on coaching for the first merge and delivery
  needsCoach: () => S.tut < 3,
  startCoach() { coachOn = true; cFade = 0; },
  // screen regions the guide can spotlight, in page pixels
  areas() {
    const r = cv.getBoundingClientRect(), top = Math.min(...Array.from({ length: N }, (_, i) => reqY(i))) - 34 * sc;
    return {
      sky: { x: r.left + 8, y: r.top + skyTop - 24, w: W - 16, h: relY - skyTop + 10 },
      houses: { x: r.left + 8, y: r.top + top, w: W - 16, h: Math.min(H, baseY + 26 * sc) - top },
      play: { x: r.left + 8, y: r.top + skyTop - 24, w: W - 16, h: Math.min(H, baseY + 26 * sc) - skyTop + 16 },
    };
  },
  offlineIncome(sinceMs) {
    const min = (Date.now() - sinceMs) / 60000;
    if (!(min > 2)) return;
    const amt = Math.floor(awayMinutes(min) * income()); if (amt < 1) return;
    const h = Math.floor(Math.min(min, 480) / 60), m = Math.floor(Math.min(min, 480) % 60);
    const note = `<p class="awaynote">${t('awayNote')}</p>`;
    if (amt < 20) { // too little to split
      showModal(`<div class="card"><h2>${t('back')}</h2><p>${t('away', { t: t('dur', { h, m }) })}</p><span class="big">+${amt}</span>${note}<button class="pri wide" type="button">${t('collect')}</button></div>`,
        () => { S.coins += amt; S.total += amt; flyCoins(W / 2, H * 0.45, amt); mark(); });
      return;
    }
    // half now; the other half once three wishes are granted within three minutes, with coins ×1.5 meanwhile
    const now = Math.ceil(amt / 2), later = amt - now + (S.wake ? S.wake.c : 0); // a challenge left unfinished last time carries over
    S.wake = null; // so the old one cannot run out while this card is open
    showModal(`<div class="card wakec"><h2>${t('back')}</h2><p>${t('away', { t: t('dur', { h, m }) })}</p><span class="big">+${now}</span>
      <div class="wakebox"><b>${t('wakeMore', { n: WAKE_T / 60 })} <em>+${later}</em></b><small>${t('wakeTime', { s: WAKE_T / 60, m: WAKE_MUL })}</small></div>
      ${note}<button class="pri wide" type="button">${t('wakeGo')}</button></div>`,
      () => { S.coins += now; S.total += now; flyCoins(W / 2, H * 0.45, now); S.wake = { c: later, n: 0, t: WAKE_T }; mark(); });
  },
  toast,
};
