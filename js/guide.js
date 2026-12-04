// Beginner's guide: a step-by-step tour that spotlights each part of the screen.
import { t } from './i18n.js';
import { sfx } from './audio.js';

const $ = s => document.querySelector(s);
// area: a region of the play field from Game.areas(); el: a HUD element; demo: a small animation in the card
const STEPS = [
  { k: 'welcome', demo: 'hello' },
  { k: 'swipe', area: 'sky', demo: 'swipe' },
  { k: 'merge', area: 'sky', demo: 'merge' },
  { k: 'wish', area: 'houses', demo: 'wish' },
  { k: 'deliver', area: 'play', demo: 'drop' },
  { k: 'purse', el: '.pills' },
  { k: 'sky', el: '#envc' },
  { k: 'today', el: '[data-open=today]' },
  { k: 'dex', el: '[data-open=dex]' },
  { k: 'ach', el: '[data-open=ach]' },
  { k: 'shop', el: '[data-open=shop]' },
  { k: 'jar', el: '#bottle' },
  { k: 'mischief', demo: 'gloom' },
  { k: 'rush', demo: 'rush' },
  { k: 'help', el: '#guideBtn' },
];

const CLOUD = { water: ['#6aaee0', '#1d4f7c'], warm: ['#f2a477', '#8a3d1c'], rain: ['#8ea7c2', '#26384e'], gloom: ['#4a4458', '#fff2c8'] };
function cloud(type, cls = '') {
  const [fill, ink] = CLOUD[type], s = type === 'gloom' ? '' : t('g.' + type);
  const fs = s.length > 3 ? 12 : s.length > 1 ? 15 : 20;
  return `<svg class="gc ${cls}" viewBox="0 0 84 54" aria-hidden="true"><g fill="${fill}"><circle cx="24" cy="31" r="16"/><circle cx="42" cy="22" r="19"/><circle cx="60" cy="31" r="15"/><rect x="20" y="29" width="44" height="18" rx="9"/></g>`
    + (type === 'gloom' ? '<g fill="#fff2c8"><ellipse cx="34" cy="30" rx="3.5" ry="4"/><ellipse cx="50" cy="30" rx="3.5" ry="4"/></g><path d="M27 22l10 4M57 22l-10 4M36 41q6-5 12 0" stroke="#1f1a26" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
      : `<text x="42" y="37" text-anchor="middle" font-size="${fs}" fill="${ink}" font-family="var(--disp)">${s}</text>`) + '</svg>';
}
const HOUSE = '<svg class="gh" viewBox="0 0 60 50" aria-hidden="true"><path d="M8 24L30 6l22 18" fill="#d9694f" stroke="#6b4a3a" stroke-width="1.5" stroke-linejoin="round"/><rect x="13" y="23" width="34" height="25" fill="#f3e4cc" stroke="#6b4a3a" stroke-width="1.5"/><rect x="26" y="34" width="8" height="14" fill="#9a6a4a"/><rect x="17" y="28" width="7" height="6" fill="#a9cde6"/><rect x="36" y="28" width="7" height="6" fill="#a9cde6"/></svg>';
function demo(kind) {
  if (kind === 'hello') return `<div class="gdemo hello">${cloud('water', 'b1')}${HOUSE}${cloud('warm', 'b2')}</div>`;
  if (kind === 'swipe') return `<div class="gdemo swipe"><i class="trail"></i><i class="finger"></i>${cloud('water', 'push')}</div>`;
  if (kind === 'merge') return `<div class="gdemo merge">${cloud('water', 'l')}${cloud('warm', 'r')}${cloud('rain', 'res')}<b class="poof"></b></div>`;
  if (kind === 'wish') return `<div class="gdemo wish"><div class="bub"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" class="ring"/></svg><span>${t('g.rain')}</span></div>${HOUSE}</div>`;
  if (kind === 'drop') return `<div class="gdemo drop">${cloud('rain', 'fall')}<i class="drops"></i>${HOUSE}<b class="coin">+6</b></div>`;
  if (kind === 'gloom') return `<div class="gdemo gloom">${cloud('water', 'prey')}${cloud('gloom', 'eat')}</div>`;
  // cloud rush: clouds pour in from both sides, the wish ring races, and the coins come out doubled
  if (kind === 'rush') return `<div class="gdemo rush">${cloud('water', 'c1')}${cloud('warm', 'c2')}${cloud('water', 'c3')}${cloud('warm', 'c4')}<div class="bub"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" class="ring"/></svg><span>${t('g.rain')}</span></div><b class="mul">×1.5+</b></div>`;
  return '';
}

let root = null, hole = null, card = null, i = 0, opts = {}, prevFocus = null;
function rectOf(s) {
  if (s.area) return opts.areas()[s.area];
  const el = s.el && $(s.el);
  if (!el || !el.offsetParent) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}
function place() {
  const s = STEPS[i], r = rectOf(s), vw = innerWidth, vh = innerHeight, pad = s.area ? 4 : 8;
  if (r) {
    Object.assign(hole.style, { left: r.x - pad + 'px', top: r.y - pad + 'px', width: r.w + pad * 2 + 'px', height: r.h + pad * 2 + 'px',
      borderRadius: s.area ? '22px' : s.el === '.pills' || s.el === '#envc' ? '22px' : '50%' });
    hole.classList.add('on');
  } else {
    Object.assign(hole.style, { left: vw / 2 + 'px', top: vh / 2 + 'px', width: '0px', height: '0px' });
    hole.classList.remove('on');
  }
  // card: centred when there is nothing to point at, otherwise beside the spotlight
  const cw = card.offsetWidth, ch = card.offsetHeight, m = 12;
  let x = (vw - cw) / 2, y = (vh - ch) / 2;
  if (r && s.area === 'sky') y = vh - ch - m;                 // sky lit up: card sits over the houses
  else if (r && s.area === 'houses') y = r.y - pad - m - ch;  // houses lit up: card floats above them
  else if (r && !s.area) {                                    // a button or pill: card next to it
    const below = r.y + r.h + pad + m, above = r.y - pad - m - ch;
    y = below + ch <= vh - m ? below : above >= m ? above : vh - ch - m;
    x = r.x + r.w / 2 - cw / 2;
  }
  card.style.left = Math.round(Math.min(Math.max(m, x), vw - cw - m)) + 'px';
  card.style.top = Math.round(Math.min(Math.max(m, y), vh - ch - m)) + 'px';
}
function render(dir = 1) {
  const s = STEPS[i], last = i === STEPS.length - 1;
  card.innerHTML = `<button type="button" class="x gx" data-g="close" aria-label="${t('gu.close')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <div class="gk">${t('gu.kick', { a: i + 1, b: STEPS.length })}</div>
    <h2 id="guT">${t('gt.' + s.k)}</h2>
    ${s.demo ? demo(s.demo) : ''}
    <p>${t('gd.' + s.k)}</p>
    <div class="gdots" aria-hidden="true">${STEPS.map((_, j) => `<i class="${j === i ? 'on' : j < i ? 'past' : ''}"></i>`).join('')}</div>
    <div class="gbtn">
      ${last ? '' : `<button type="button" class="link" data-g="skip">${t('gu.skip')}</button>`}
      <span></span>
      ${i > 0 ? `<button type="button" data-g="prev">${t('gu.prev')}</button>` : ''}
      <button type="button" class="pri" data-g="${last ? 'done' : 'next'}">${t(last ? 'gu.done' : 'gu.next')}</button>
    </div>`;
  card.classList.remove('in', 'back'); void card.offsetWidth; card.classList.add('in'); if (dir < 0) card.classList.add('back');
  place();
  card.querySelector(`[data-g=${last ? 'done' : 'next'}]`).focus({ preventScroll: true });
}
function go(d) { const n = i + d; if (n < 0 || n >= STEPS.length) return; i = n; sfx('open'); render(d); }
function close() {
  if (!root) return;
  root.classList.add('closing');
  const r = root; root = null;
  setTimeout(() => r.remove(), 260);
  removeEventListener('resize', place); removeEventListener('keydown', onKey, true);
  opts.onClose && opts.onClose();
  prevFocus && prevFocus.focus && prevFocus.focus({ preventScroll: true });
}
function onKey(e) {
  if (!root) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  else if (e.key === 'Tab') { // keep focus inside the card
    const f = [...card.querySelectorAll('button')]; if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
}

export function showGuide(o) {
  if (root) return;
  opts = o || {}; i = 0; prevFocus = document.activeElement;
  root = document.createElement('div'); root.className = 'guide';
  root.innerHTML = '<div class="ghole"></div><div class="gcard" role="dialog" aria-modal="true" aria-labelledby="guT"></div>';
  document.body.append(root);
  hole = root.querySelector('.ghole'); card = root.querySelector('.gcard');
  card.addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if (!b) return;
    const a = b.dataset.g;
    if (a === 'next') go(1); else if (a === 'prev') go(-1); else close();
  });
  addEventListener('resize', place); addEventListener('keydown', onKey, true);
  opts.onOpen && opts.onOpen();
  // first placement jumps straight into position; later steps glide
  card.style.transition = hole.style.transition = 'none';
  render();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (card) card.style.transition = hole.style.transition = ''; }));
}
export const guideOpen = () => !!root;
