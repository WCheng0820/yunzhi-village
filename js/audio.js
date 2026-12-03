// Sound: a gentle generative music box for the background and synthesized effects.
// Everything is made with the Web Audio API, so there are no audio files to load or license.
const KEY = 'yunzhi-audio';
const pref = { music: true, sfx: true, vol: 0.7 };
try { Object.assign(pref, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* keep defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch { /* private mode */ } };

let ctx = null, master, musicBus, sfxBus, echo, noiseBuf, timer = null, unlocked = false;
const mtof = m => 440 * 2 ** ((m - 69) / 12);

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = pref.vol; master.connect(ctx.destination);
  // soft feedback echo: the "wet paper" wash behind every sound
  echo = ctx.createDelay(1); echo.delayTime.value = 0.34;
  const fb = ctx.createGain(); fb.gain.value = 0.38;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2000;
  const wet = ctx.createGain(); wet.gain.value = 0.32;
  echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = pref.music ? 0.9 : 0;
  musicBus.connect(master); musicBus.connect(echo);
  sfxBus = ctx.createGain(); sfxBus.gain.value = pref.sfx ? 1 : 0;
  const sfxWet = ctx.createGain(); sfxWet.gain.value = 0.35;
  sfxBus.connect(master); sfxBus.connect(sfxWet); sfxWet.connect(echo);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // looping weather beds: rain hiss and a wind that breathes
  const bed = (type, f, q) => {
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), gn = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; gn.gain.value = 0;
    src.connect(fl); fl.connect(gn); gn.connect(sfxBus); src.start();
    return { gn, fl };
  };
  rainBed = bed('bandpass', 2400, 0.6);
  windBed = bed('bandpass', 420, 0.9);
  const lfo = ctx.createOscillator(), lg = ctx.createGain();
  lfo.frequency.value = 0.13; lg.gain.value = 220; lfo.connect(lg); lg.connect(windBed.fl.frequency); lfo.start();
  return ctx;
}
let rainBed = null, windBed = null, nightMood = false;

/* ---------- building blocks ---------- */
function tone(f, t0, dur, o = {}) {
  const osc = ctx.createOscillator(), env = ctx.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(f, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + (o.glide || dur));
  if (o.detune) osc.detune.value = o.detune;
  const g = o.gain ?? 0.1, a = o.attack ?? 0.006;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(g, t0 + a);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let out = env;
  if (o.lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; env.connect(f2); out = f2; }
  osc.connect(env); out.connect(o.bus || sfxBus);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function noise(t0, dur, o = {}) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), env = ctx.createGain();
  src.buffer = noiseBuf; src.loop = true;
  f.type = o.type || 'bandpass'; f.Q.value = o.q ?? 1.2;
  f.frequency.setValueAtTime(o.f0 || 800, t0);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + (o.mid ? dur / 2 : dur));
  if (o.mid) f.frequency.exponentialRampToValueAtTime(o.f0 || 800, t0 + dur);
  const g = o.gain ?? 0.1, a = o.attack ?? 0.01;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(g, t0 + a);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(env); env.connect(o.bus || sfxBus);
  src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.05);
}
// music-box pluck: a sine with a faint bell overtone
function pluck(m, t0, g = 0.06, bus) {
  tone(mtof(m), t0, 1.4, { gain: g, bus });
  tone(mtof(m) * 4, t0, 0.35, { gain: g * 0.12, bus });
}
const arp = (notes, t0, gap, g, dur = 0.6, type = 'sine') => notes.forEach((m, i) => tone(mtof(m), t0 + i * gap, dur, { gain: g, type }));

/* ---------- background music ---------- */
// eight-bar loop, C major pentatonic, about 70 bpm in eighth notes
const CHORDS = [
  { root: 36, pad: [55, 60, 64], tones: [60, 64, 67] },  // C
  { root: 45, pad: [57, 60, 64], tones: [57, 60, 64] },  // Am
  { root: 41, pad: [57, 60, 65], tones: [60, 65, 69] },  // F
  { root: 43, pad: [55, 59, 62], tones: [62, 67, 71] },  // G
  { root: 36, pad: [55, 60, 64], tones: [60, 64, 67] },  // C
  { root: 40, pad: [55, 59, 64], tones: [59, 64, 67] },  // Em
  { root: 41, pad: [57, 60, 65], tones: [60, 65, 69] },  // F
  { root: 43, pad: [55, 59, 62], tones: [62, 67, 74] },  // G
];
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88];
const EIGHTH = 0.43;
let nextT = 0, step = 0, lastNote = 79, phrase = 0;

function bar(t0, ch) {
  tone(mtof(ch.root), t0, EIGHTH * 8, { gain: 0.07, attack: 0.05, bus: musicBus, lp: 400 });
  for (const m of ch.pad) for (const dt of [-6, 6])
    tone(mtof(m), t0, EIGHTH * 8 + 0.4, { type: 'triangle', gain: 0.012, attack: 1.1, detune: dt, bus: musicBus, lp: 1100 });
}
function melodyNote(t0, ch, beat) {
  const busy = (phrase % 4 === 3 ? 0.18 : 0.42) * (nightMood ? 0.6 : 1); // every fourth phrase breathes; nights are sparser
  if (Math.random() > (beat % 4 === 0 ? busy + 0.3 : beat % 2 === 0 ? busy : busy * 0.5)) return;
  const oct = nightMood ? 0 : 12;
  const pool = Math.random() < 0.65 ? ch.tones.map(m => m + oct) : PENTA.map(m => m + oct - 12);
  const near = pool.filter(m => Math.abs(m - lastNote) <= 5);
  const m = (near.length ? near : pool)[Math.floor(Math.random() * (near.length || pool.length))];
  lastNote = m;
  pluck(m, t0 + (Math.random() - 0.5) * 0.012, beat % 4 === 0 ? 0.055 : 0.04, musicBus);
}
function schedule() {
  while (nextT < ctx.currentTime + 0.4) {
    const b = Math.floor(step / 8) % CHORDS.length, beat = step % 8, ch = CHORDS[b];
    if (beat === 0) { bar(nextT, ch); if (b === 0) phrase++; }
    melodyNote(nextT, ch, beat);
    nextT += EIGHTH; step++;
  }
}
function startMusic() {
  if (timer || !ctx || !pref.music) return;
  nextT = ctx.currentTime + 0.15; step = 0;
  timer = setInterval(schedule, 90); schedule();
}
function stopMusic() { clearInterval(timer); timer = null; }

/* ---------- effects ---------- */
let lastCoin = 0, windAcc = 0, lastWind = 0;
const FX = {
  merge(o) { const t = ctx.currentTime, up = Math.min(6, (o && o.tier) || 0);
    noise(t, 0.25, { f0: 600, f1: 2400, gain: 0.05 }); arp([76 + up, 83 + up, 88 + up], t + 0.02, 0.06, 0.08, 0.9); },
  drop() { const t = ctx.currentTime; tone(520, t, 0.22, { to: 150, glide: 0.18, gain: 0.14 }); noise(t + 0.05, 0.3, { f0: 3000, type: 'highpass', gain: 0.025 }); },
  deliver(o) { const t = ctx.currentTime, k = [0, 2, 4, 7, 9, 12][Math.min(5, ((o && o.combo) || 1) - 1)];
    arp([84 + k, 88 + k, 91 + k], t, 0.07, 0.08, 0.7, 'triangle'); tone(mtof(96 + k), t + 0.22, 1, { gain: 0.04 }); },
  coin() { const now = performance.now(); if (now - lastCoin < 55) return; lastCoin = now;
    const t = ctx.currentTime, f = 1900 + Math.random() * 400; tone(f, t, 0.12, { type: 'triangle', gain: 0.035 }); tone(f * 1.5, t + 0.03, 0.12, { gain: 0.02 }); },
  wrong() { const t = ctx.currentTime; tone(mtof(64), t, 0.25, { type: 'triangle', gain: 0.08, lp: 900 }); tone(mtof(60), t + 0.14, 0.35, { type: 'triangle', gain: 0.08, lp: 900 }); },
  late() { const t = ctx.currentTime; tone(mtof(67), t, 0.4, { gain: 0.06 }); tone(mtof(62), t + 0.2, 0.6, { gain: 0.06 }); },
  wind(o) { windAcc += (o && o.d) || 0; const now = performance.now();
    if (now - lastWind < 140 || windAcc < 40) return;
    const g = Math.min(0.09, windAcc / 2500); windAcc = 0; lastWind = now;
    noise(ctx.currentTime, 0.5, { f0: 350, f1: 1300, mid: true, q: 0.8, gain: g, attack: 0.08 }); },
  level() { const t = ctx.currentTime;
    arp([72, 76, 79, 84], t, 0.11, 0.08, 0.5, 'triangle');
    for (const m of [84, 88, 91]) tone(mtof(m), t + 0.46, 1.6, { type: 'triangle', gain: 0.045, attack: 0.02 });
    noise(t + 0.46, 1.2, { f0: 6000, type: 'highpass', gain: 0.02 }); },
  disc() { const t = ctx.currentTime;
    arp([79, 84, 86, 88, 91, 96, 100], t, 0.055, 0.05, 0.8);
    tone(mtof(91), t + 0.42, 1.8, { type: 'triangle', gain: 0.04, attack: 0.05 }); },
  turb() { const t = ctx.currentTime;
    noise(t, 4, { f0: 250, f1: 1600, mid: true, q: 1.5, gain: 0.11, attack: 1.2 });
    tone(mtof(43), t, 3.8, { type: 'triangle', gain: 0.03, attack: 1, lp: 300 }); },
  gloom() { const t = ctx.currentTime;
    for (const f of [55, 58.3]) tone(f, t, 1.6, { type: 'sawtooth', gain: 0.05, attack: 0.3, lp: 320 });
    tone(mtof(63), t + 0.3, 0.5, { type: 'triangle', gain: 0.05, lp: 1200 }); tone(mtof(60), t + 0.6, 0.8, { type: 'triangle', gain: 0.05, lp: 1200 }); },
  eat() { const t = ctx.currentTime; tone(340, t, 0.3, { to: 70, glide: 0.25, gain: 0.16 }); tone(90, t + 0.05, 0.3, { type: 'sawtooth', gain: 0.03, lp: 250 }); },
  gloomHit(o) { const t = ctx.currentTime, h = (o && o.hp) || 0;
    tone(140 + (3 - h) * 30, t, 0.18, { to: 60, gain: 0.18 }); noise(t, 0.12, { f0: 500, gain: 0.08 }); },
  gloomGone() { const t = ctx.currentTime; noise(t, 0.5, { f0: 400, f1: 4000, gain: 0.06 }); arp([79, 83, 86, 91, 95], t + 0.1, 0.06, 0.06, 0.8, 'triangle'); },
  balloon() { const t = ctx.currentTime; noise(t, 0.08, { f0: 2000, type: 'highpass', gain: 0.18, attack: 0.002 }); arp([88, 91, 96], t + 0.06, 0.07, 0.06, 0.6); },
  buy() { const t = ctx.currentTime; noise(t, 0.1, { f0: 5000, type: 'highpass', gain: 0.06, attack: 0.002 }); arp([91, 96], t + 0.04, 0.09, 0.07, 0.6, 'triangle'); },
  claim() { const t = ctx.currentTime; arp([84, 88, 91, 96], t, 0.06, 0.06, 0.6, 'triangle'); },
  jar() { const t = ctx.currentTime; arp([72, 76, 79, 83, 86, 88, 91], t, 0.04, 0.045, 0.9); noise(t, 0.6, { f0: 5000, type: 'highpass', gain: 0.025 }); },
  open() { const t = ctx.currentTime; tone(880, t, 0.07, { gain: 0.04 }); tone(1320, t + 0.03, 0.08, { gain: 0.025 }); },
  thunder() { const t = ctx.currentTime;
    noise(t, 2.8, { type: 'lowpass', f0: 260, f1: 60, q: 0.7, gain: 0.32, attack: 0.04 });
    noise(t + 0.25, 2.2, { type: 'lowpass', f0: 160, f1: 50, q: 0.7, gain: 0.22, attack: 0.3 });
    tone(48, t, 2.4, { gain: 0.08, attack: 0.1 }); },
};

/* ---------- public ---------- */
export function sfx(name, o) {
  if (!pref.sfx || !ctx || ctx.state !== 'running' || !FX[name]) return;
  try { FX[name](o); } catch { /* never let a sound break the game */ }
}

export const sound = {
  // browsers only allow audio after the player touches the page
  unlock() {
    if (!init()) return;
    if (ctx.state !== 'running') ctx.resume();
    if (!unlocked) { unlocked = true; startMusic(); }
  },
  get music() { return pref.music; },
  get sfx() { return pref.sfx; },
  get vol() { return pref.vol; },
  setMusic(on) {
    pref.music = on; save();
    if (!ctx) return;
    musicBus.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.25);
    if (on) startMusic(); else setTimeout(() => { if (!pref.music) stopMusic(); }, 900);
  },
  setSfx(on) { pref.sfx = on; save(); if (ctx) sfxBus.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05); },
  // weather beds and night music follow the sky
  setEnv({ rain = 0, wind = 0, night = false }) {
    nightMood = night;
    if (!ctx || !rainBed) return;
    rainBed.gn.gain.setTargetAtTime(rain * 0.07, ctx.currentTime, 0.8);
    windBed.gn.gain.setTargetAtTime(wind * 0.06, ctx.currentTime, 0.8);
  },
  setVol(v) { pref.vol = v; save(); if (ctx) master.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
};

// go quiet while the tab is hidden
document.addEventListener('visibilitychange', () => {
  if (!ctx || !unlocked) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});
