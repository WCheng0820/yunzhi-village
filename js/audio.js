// Sound: a gentle generative music box for the background and synthesized effects.
// Everything is made with the Web Audio API, so there are no audio files to load or license.
const KEY = 'yunzhi-audio';
const pref = { music: true, sfx: true, vol: 0.85 };
// phones and tablets have tiny speakers, so they get more lift after the compressor
const PHONE = window.matchMedia('(pointer: coarse)').matches;
try { Object.assign(pref, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* keep defaults */ }
if (pref.vol === 0.7) pref.vol = 0.85; // the old default was too quiet on phones
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch { /* private mode */ } };

let ctx = null, master, musicBus, calmBus, gloomBus, rushBus, bossBus, sfxBus, echo, noiseBuf, timer = null, unlocked = false;
const mtof = m => 440 * 2 ** ((m - 69) / 12);

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // master → compressor (evens out soft and loud) → make-up gain → limiter (no clipping) → speakers
  master = ctx.createGain(); master.gain.value = pref.vol;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
  const lift = ctx.createGain(); lift.gain.value = PHONE ? 2 : 0.6; // the compressor already adds its own make-up gain
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1;
  master.connect(comp); comp.connect(lift); lift.connect(limit); limit.connect(ctx.destination);
  // soft feedback echo: the "wet paper" wash behind every sound
  echo = ctx.createDelay(1); echo.delayTime.value = 0.34;
  const fb = ctx.createGain(); fb.gain.value = 0.38;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2000;
  const wet = ctx.createGain(); wet.gain.value = 0.32;
  echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = pref.music ? 0.9 : 0;
  musicBus.connect(master); musicBus.connect(echo);
  // the music box and the gloom theme each get their own fader so one can cut the other off
  calmBus = ctx.createGain(); calmBus.connect(musicBus);
  gloomBus = ctx.createGain(); gloomBus.gain.value = 0; gloomBus.connect(musicBus);
  rushBus = ctx.createGain(); rushBus.gain.value = 0; rushBus.connect(musicBus);
  bossBus = ctx.createGain(); bossBus.gain.value = 0; bossBus.connect(musicBus);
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
  tone(mtof(m) * 2, t0, 0.9, { type: 'triangle', gain: g * 0.3, bus }); // octave overtone: carries on small speakers
  tone(mtof(m) * 4, t0, 0.35, { gain: g * 0.12, bus });
}
const arp = (notes, t0, gap, g, dur = 0.6, type = 'sine') => notes.forEach((m, i) => tone(mtof(m), t0 + i * gap, dur, { gain: g, type }));

/* ---------- background music ---------- */
// one eight-bar loop per season, each with its own key, pace, lead instrument and a little seasonal colour.
const C = (root, pad, tones) => ({ root, pad, tones });
// marimba: a quick wooden knock with a bright partial
function marimba(m, t0, g, bus) {
  tone(mtof(m), t0, 0.55, { gain: g * 1.1, attack: 0.003, bus });
  tone(mtof(m) * 2, t0, 0.3, { type: 'triangle', gain: g * 0.3, attack: 0.003, bus });
  tone(mtof(m) * 4, t0, 0.1, { gain: g * 0.22, attack: 0.002, bus });
}
// nylon guitar: a warm, rounded pluck
function guitar(m, t0, g, bus) {
  tone(mtof(m), t0, 1.9, { type: 'triangle', gain: g * 0.95, attack: 0.004, lp: 1900, bus });
  tone(mtof(m) * 2, t0, 0.8, { gain: g * 0.22, attack: 0.004, bus });
}
// celesta: a soft bell that rings a long time
function celesta(m, t0, g, bus) {
  tone(mtof(m), t0, 2.8, { gain: g * 0.85, attack: 0.004, bus });
  tone(mtof(m) * 2, t0, 1.6, { type: 'triangle', gain: g * 0.25, attack: 0.004, bus });
  tone(mtof(m) * 3, t0, 0.9, { gain: g * 0.12, attack: 0.003, bus });
}
const THEMES = {
  // spring: C major music box at about 70 bpm, with birds now and then
  spring: { eighth: 0.43, busy: 1, voice: pluck, padA: 1.1,
    scale: [72, 74, 76, 79, 81, 84, 86, 88],
    chords: [C(36, [55, 60, 64], [60, 64, 67]), C(45, [57, 60, 64], [57, 60, 64]), C(41, [57, 60, 65], [60, 65, 69]), C(43, [55, 59, 62], [62, 67, 71]),
      C(36, [55, 60, 64], [60, 64, 67]), C(40, [55, 59, 64], [59, 64, 67]), C(41, [57, 60, 65], [60, 65, 69]), C(43, [55, 59, 62], [62, 67, 74])],
    extra(t0, beat) { // a bird: two quick chirps
      if (nightMood || beat !== 3 || Math.random() > 0.22) return;
      const f = 2400 + Math.random() * 900;
      for (const k of [0, 0.11]) tone(f, t0 + k, 0.08, { to: f * 1.35, glide: 0.07, gain: 0.012, attack: 0.005, bus: calmBus });
    } },
  // summer: D major marimba, quicker and busier, with a shaker and a soft drum
  summer: { eighth: 0.34, busy: 1.2, voice: marimba, padA: 0.6,
    scale: [74, 76, 78, 81, 83, 86, 88, 90],
    chords: [C(38, [57, 62, 66], [62, 66, 69]), C(35, [59, 62, 66], [59, 62, 66]), C(43, [59, 62, 67], [62, 67, 71]), C(45, [57, 61, 64], [61, 64, 69]),
      C(38, [57, 62, 66], [62, 66, 69]), C(42, [57, 61, 66], [61, 66, 69]), C(43, [59, 62, 67], [62, 67, 71]), C(45, [57, 61, 64], [64, 69, 73])],
    extra(t0, beat) {
      noise(t0, 0.05, { type: 'highpass', f0: 6500, gain: beat % 2 ? 0.016 : 0.008, attack: 0.003, bus: calmBus }); // shaker
      if (beat === 0 || beat === 5) tone(150, t0, 0.22, { to: 85, glide: 0.15, gain: 0.05, bus: calmBus }); // hand drum
    } },
  // autumn: A minor nylon guitar, a little slower, with gusts of wind through the leaves
  autumn: { eighth: 0.48, busy: 0.85, voice: guitar, padA: 1.4,
    scale: [69, 72, 74, 76, 79, 81, 84, 86],
    chords: [C(45, [55, 60, 64], [57, 60, 64]), C(41, [57, 60, 64], [60, 65, 69]), C(36, [55, 60, 64], [60, 64, 67]), C(43, [55, 59, 62], [59, 62, 67]),
      C(45, [55, 60, 64], [57, 60, 64]), C(38, [57, 62, 65], [62, 65, 69]), C(41, [57, 60, 64], [60, 65, 69]), C(40, [56, 59, 64], [59, 64, 68])],
    extra(t0, beat, b) { // a leaf-rustling gust every other bar
      if (beat === 0 && b % 2 === 1) noise(t0, 3, { type: 'bandpass', f0: 500, f1: 2200, mid: true, q: 0.7, gain: 0.018, attack: 1.2, bus: calmBus });
    } },
  // winter: F major celesta, slowest and sparsest, with sleigh-bell glints
  winter: { eighth: 0.55, busy: 0.7, voice: celesta, padA: 1.8,
    scale: [72, 74, 77, 79, 81, 84, 86, 89],
    chords: [C(41, [57, 60, 64], [60, 64, 69]), C(38, [57, 62, 65], [62, 65, 69]), C(46, [58, 62, 65], [62, 65, 70]), C(36, [55, 60, 65], [60, 65, 67]),
      C(41, [57, 60, 64], [60, 64, 69]), C(45, [57, 60, 64], [60, 64, 69]), C(46, [58, 62, 65], [62, 65, 70]), C(36, [55, 60, 64], [60, 64, 67])],
    extra(t0, beat) {
      if (beat % 2 || Math.random() > 0.18) return;
      for (const k of [0, 0.07, 0.14]) noise(t0 + k, 0.07, { type: 'highpass', f0: 8000, gain: 0.012, attack: 0.002, bus: calmBus });
    } },
};
let theme = THEMES.spring, wantSeason = 'spring';
let nextT = 0, step = 0, lastNote = 79, phrase = 0;

function bar(t0, ch) {
  const len = theme.eighth * 8;
  tone(mtof(ch.root), t0, len, { gain: 0.07, attack: 0.05, bus: calmBus, lp: 400 });
  // the same bass note two octaves up, so phone speakers that can't play deep notes still hear the bass line
  tone(mtof(ch.root + 24), t0, theme.eighth * 5, { type: 'triangle', gain: 0.03, attack: 0.03, bus: calmBus, lp: 900 });
  for (const m of ch.pad) for (const dt of [-6, 6])
    tone(mtof(m), t0, len + 0.4, { type: 'triangle', gain: 0.014, attack: theme.padA, detune: dt, bus: calmBus, lp: 1600 });
}
function melodyNote(t0, ch, beat) {
  const busy = (phrase % 4 === 3 ? 0.18 : 0.42) * (nightMood ? 0.6 : 1) * theme.busy; // every fourth phrase breathes; nights are sparser
  if (Math.random() > (beat % 4 === 0 ? busy + 0.3 : beat % 2 === 0 ? busy : busy * 0.5)) return;
  const oct = nightMood ? 0 : 12;
  const pool = Math.random() < 0.65 ? ch.tones.map(m => m + oct) : theme.scale.map(m => m + oct - 12);
  const near = pool.filter(m => Math.abs(m - lastNote) <= 5);
  const m = (near.length ? near : pool)[Math.floor(Math.random() * (near.length || pool.length))];
  lastNote = m;
  theme.voice(m, t0 + (Math.random() - 0.5) * 0.012, beat % 4 === 0 ? 0.055 : 0.04, calmBus);
}
// a new season comes in on a fresh bar with a short rising flourish in its own voice
function seasonIn(t0) {
  theme = THEMES[wantSeason];
  step = 0; phrase = 0;
  const ch = theme.chords[0];
  ch.tones.concat(ch.tones[0] + 12).forEach((m, i) => theme.voice(m + 12, t0 + i * 0.09, 0.035, calmBus));
}
// gloom theme: a driving battle cue in A minor at about 143 bpm.
// Kick on every beat, snare on 2 and 4, a galloping saw bass, brass-like stabs, and it builds the longer the gloom cloud stays:
// cycle 1 adds the lead and sixteenth hats, cycle 2 adds a shrieking tremolo on top.
const GLOOM_CH = [
  { root: 33, stab: [57, 60, 64], top: 76 },  // Am
  { root: 29, stab: [57, 60, 65], top: 77 },  // F  (the top rubs a half step against Am)
  { root: 38, stab: [57, 62, 65], top: 74 },  // Dm
  { root: 40, stab: [56, 59, 64, 65], top: 80 },  // E with G sharp and a sour F on top
];
const GLOOM_LEAD = [69, 71, 72, 74, 76, 77, 80, 81];  // A harmonic minor, an octave up
let G_STEP = 0.21; // one eighth note (quicker for the zippy gloom cloud)
let gloomMood = false, gstep = 0, gLast = 76;
const saw = (f, t0, dur, gain, lp, o = {}) => tone(f, t0, dur, { type: 'sawtooth', gain, lp, bus: gloomBus, ...o });
function gloomBar(t0, ch, b, cycle) {
  const len = G_STEP * 8;
  for (const m of ch.stab) for (const dt of [-12, 12]) saw(mtof(m), t0, 0.38, 0.018, 2400, { detune: dt, attack: 0.01 }); // brass stab
  if (b === 0) noise(t0, 1.4, { type: 'highpass', f0: 4500, gain: cycle ? 0.09 : 0.06, attack: 0.004, bus: gloomBus }); // crash
  if (b === 3) { // riser into the next cycle
    noise(t0, len, { type: 'bandpass', f0: 600, f1: 7000, q: 2, gain: 0.05, attack: len * 0.9, bus: gloomBus });
    saw(mtof(45), t0, len, 0.02, 1200, { to: mtof(57), glide: len, attack: len * 0.8 });
  }
  if (cycle >= 2) for (const m of [ch.top + 12, ch.top + 13]) saw(mtof(m), t0, len, 0.006, 3600, { attack: 0.3 }); // dissonant shimmer
}
function gloomStep(t0, ch, s, cycle) {
  // drums
  if (s % 2 === 0) { // kick on every beat
    tone(130, t0, 0.28, { to: 42, glide: 0.12, gain: 0.24, bus: gloomBus });
    tone(1800, t0, 0.02, { type: 'triangle', gain: 0.05, bus: gloomBus }); // beater click
  }
  if (s === 2 || s === 6) { // snare
    noise(t0, 0.18, { type: 'bandpass', f0: 1900, q: 0.8, gain: 0.16, attack: 0.002, bus: gloomBus });
    tone(210, t0, 0.1, { type: 'triangle', to: 150, glide: 0.08, gain: 0.08, bus: gloomBus });
  }
  const hats = cycle >= 1 ? [0, G_STEP / 2] : [0];
  for (const off of hats) noise(t0 + off, 0.04, { type: 'highpass', f0: 7500, gain: s % 2 ? 0.035 : 0.022, attack: 0.002, bus: gloomBus });
  // galloping bass: root, root, octave
  const bm = ch.root + (s % 4 === 3 ? 12 : 0);
  saw(mtof(bm), t0, G_STEP * 0.9, 0.07, 700, { attack: 0.005 });
  saw(mtof(bm + 12), t0, G_STEP * 0.9, 0.025, 1400, { attack: 0.005 }); // upper edge so phones hear it
  saw(mtof(bm), t0 + G_STEP / 2, G_STEP * 0.45, 0.045, 600, { attack: 0.005 });
  // tremolo on the top note, louder as it builds
  if (cycle >= 1) for (const off of [0, G_STEP / 2]) tone(mtof(ch.top + 12), t0 + off, 0.1, { type: 'triangle', gain: cycle >= 2 ? 0.03 : 0.018, bus: gloomBus });
  // lead: short urgent phrases that climb
  if (cycle >= 1 && (s === 0 || s === 3 || s === 5 || s === 6) && Math.random() < 0.8) {
    const near = GLOOM_LEAD.filter(m => Math.abs(m - gLast) <= 4 && m !== gLast);
    gLast = near[Math.floor(Math.random() * near.length)] || 76;
    saw(mtof(gLast), t0, s === 0 ? 0.5 : 0.25, 0.03, 3000, { attack: 0.01, detune: 6 });
    saw(mtof(gLast), t0, s === 0 ? 0.5 : 0.25, 0.02, 3000, { attack: 0.01, detune: -6 });
  }
}
// the moment it appears: a diminished slam, a boom and a falling siren
function gloomSting(t) {
  for (const m of [45, 48, 51, 54, 57]) for (const dt of [-15, 15]) saw(mtof(m + 12), t, 1.3, 0.02, 2600, { detune: dt, attack: 0.01 });
  tone(90, t, 1.2, { to: 30, glide: 1, gain: 0.3, bus: gloomBus });
  noise(t, 1.6, { type: 'highpass', f0: 3500, gain: 0.1, attack: 0.004, bus: gloomBus });
  saw(mtof(81), t + 0.05, 1.1, 0.02, 3000, { to: mtof(69), glide: 1, attack: 0.05 });
}
// cloud rush theme: a bright festival cue in D major at 150 bpm, I–V–vi–IV.
// Bouncy octave bass, four-on-the-floor kick with claps, a sparkling sixteenth arpeggio,
// and a fixed, catchy lead tune so players learn to recognise "it's rush time".
// It builds: cycle 1 adds the lead, cycle 2 adds a glockenspiel answer and warm pads.
const RUSH_CH = [
  { root: 38, tones: [62, 66, 69, 74] },  // D
  { root: 45, tones: [61, 64, 69, 73] },  // A
  { root: 47, tones: [62, 66, 71, 74] },  // Bm
  { root: 43, tones: [62, 67, 71, 74] },  // G
];
const RUSH_LEAD = [ // one bar per chord, eighth notes, 0 = rest
  [78, 0, 81, 0, 86, 85, 83, 81],
  [81, 0, 0, 76, 78, 0, 76, 73],
  [74, 0, 78, 0, 83, 81, 78, 0],
  [79, 81, 83, 0, 86, 0, 85, 0],
];
const R_STEP = 0.2; // one eighth note
let rushMood = false, rstep = 0;
const sq = (m, t0, dur, gain, lp, o = {}) => tone(mtof(m), t0, dur, { type: 'square', gain, lp, bus: rushBus, ...o });
function rushBar(t0, ch, b, cycle) {
  const len = R_STEP * 8;
  if (b === 0) noise(t0, 1.1, { type: 'highpass', f0: 5000, gain: cycle ? 0.05 : 0.035, attack: 0.004, bus: rushBus }); // splash
  if (cycle >= 2) for (const m of ch.tones.slice(0, 3)) for (const dt of [-8, 8])
    tone(mtof(m), t0, len + 0.2, { type: 'sawtooth', gain: 0.008, attack: 0.15, detune: dt, lp: 1800, bus: rushBus }); // warm pad
  if (b === 3) noise(t0 + len / 2, len / 2, { type: 'bandpass', f0: 800, f1: 6000, q: 1.5, gain: 0.03, attack: len / 2 * 0.9, bus: rushBus }); // lift into the next round
}
function rushStep(t0, ch, b, s, cycle) {
  // drums: kick on every beat, claps on 2 and 4, open hat on the off-beats, a shaker on sixteenths
  if (s % 2 === 0) { tone(120, t0, 0.22, { to: 48, glide: 0.1, gain: 0.17, bus: rushBus }); tone(2000, t0, 0.015, { type: 'triangle', gain: 0.03, bus: rushBus }); }
  if (s === 2 || s === 6) for (const off of [0, 0.012, 0.024]) noise(t0 + off, 0.12, { type: 'bandpass', f0: 1500, q: 1, gain: 0.08, attack: 0.002, bus: rushBus });
  if (s % 2) noise(t0, 0.09, { type: 'highpass', f0: 7000, gain: 0.03, attack: 0.002, bus: rushBus });
  for (const off of [0, R_STEP / 2]) noise(t0 + off, 0.03, { type: 'highpass', f0: 9000, gain: off ? 0.012 : 0.007, attack: 0.001, bus: rushBus });
  // bouncy octave bass
  const bm = ch.root + (s % 2 ? 12 : 0);
  tone(mtof(bm), t0, R_STEP * 0.85, { type: 'sawtooth', gain: 0.06, lp: 750, attack: 0.004, bus: rushBus });
  tone(mtof(bm + 12), t0, R_STEP * 0.6, { type: 'triangle', gain: 0.025, lp: 1500, attack: 0.004, bus: rushBus }); // so phones hear it
  // sparkling arpeggio up and down the chord on sixteenths
  const arpN = [0, 1, 2, 3, 2, 1, 2, 3];
  for (const [k, off] of [[0, 0], [1, R_STEP / 2]]) {
    const m = ch.tones[arpN[(s * 2 + k) % 8]] + 12;
    tone(mtof(m), t0 + off, 0.12, { type: 'triangle', gain: 0.022, attack: 0.003, bus: rushBus });
  }
  // the lead tune, two detuned squares for a bright chiptune-ish brass
  const n = RUSH_LEAD[b][s];
  if (cycle >= 1 && n) {
    const long = !RUSH_LEAD[b][(s + 1) % 8];
    for (const dt of [-7, 7]) sq(n, t0, long ? R_STEP * 1.8 : R_STEP * 0.9, 0.016, 2600, { attack: 0.008, detune: dt });
    tone(mtof(n + 12), t0, 0.15, { gain: 0.012, attack: 0.003, bus: rushBus }); // a little shine on top
  }
  // the glockenspiel answers the lead an octave up, on the off-beats
  if (cycle >= 2 && s % 2 && !n) { const m = ch.tones[(s + b) % 4] + 24;
    tone(mtof(m), t0, 0.6, { gain: 0.022, attack: 0.002, bus: rushBus }); tone(mtof(m) * 3, t0, 0.2, { gain: 0.006, attack: 0.002, bus: rushBus }); }
}
// boss battle theme: a war-drum march in D minor (E minor for the frost giant) at 150 bpm, i–VI–VII–V.
// Taiko-like drums, a driving string ostinato, a dark choir-like pad and a heroic brass call from the second round on.
// Each boss adds its own colour (crackling fire, tinkling ice), and the last seconds speed it up.
const BOSS_CH = [
  { root: 38, pad: [62, 65, 69] },  // Dm
  { root: 34, pad: [62, 65, 70] },  // Bb
  { root: 36, pad: [60, 64, 67] },  // C
  { root: 33, pad: [61, 64, 69] },  // A
];
const BOSS_CALL = [ // the brass call, one bar per chord, eighth notes, 0 = rest
  [74, 0, 0, 74, 77, 0, 76, 74],
  [77, 0, 0, 0, 74, 72, 70, 0],
  [72, 0, 0, 76, 79, 0, 77, 76],
  [76, 0, 73, 0, 69, 0, 0, 0],
];
const BOSS_KEY = { scorch: 0, frost: 2, thunder: 1, sand: -2, night: -4, chaos: 3 };
let B_STEP = 0.2, bossMood = false, bstep = 0, bKey = 0, bId = '';
function bossBar(t0, ch, b) {
  const len = B_STEP * 8, k = bKey;
  for (const m of ch.pad) for (const dt of [-10, 10]) tone(mtof(m + k), t0, len + 0.15, { type: 'sawtooth', gain: 0.009, attack: 0.25, detune: dt, lp: 1300, bus: bossBus });
  tone(mtof(ch.root + k), t0, len, { type: 'triangle', gain: 0.06, attack: 0.05, lp: 300, bus: bossBus }); // low drone
  if (b === 0) noise(t0, 1.6, { type: 'highpass', f0: 4000, gain: 0.07, attack: 0.004, bus: bossBus }); // crash
  if (b === 3) noise(t0, len, { type: 'bandpass', f0: 500, f1: 6000, q: 2, gain: 0.04, attack: len * 0.9, bus: bossBus }); // riser
}
function bossStep(t0, ch, b, s, cycle) {
  const k = bKey;
  if (s === 0 || s === 3 || s === 4) { // the big drum
    tone(95, t0, 0.5, { to: 45, glide: 0.25, gain: 0.3, bus: bossBus });
    noise(t0, 0.08, { type: 'lowpass', f0: 900, gain: 0.12, attack: 0.002, bus: bossBus });
  }
  if (s === 6 || s === 7) tone(175, t0, 0.25, { to: 110, glide: 0.15, gain: 0.14, bus: bossBus }); // tom pickup
  if (s === 2 || s === 6) noise(t0, 0.15, { type: 'bandpass', f0: 2200, q: 0.9, gain: 0.1, attack: 0.002, bus: bossBus }); // rim
  noise(t0, 0.03, { type: 'highpass', f0: 8000, gain: s % 2 ? 0.02 : 0.03, attack: 0.001, bus: bossBus });
  for (const [j, off] of [[0, 0], [1, B_STEP / 2]]) { // driving strings on sixteenths
    const m = ch.root + 24 + k + [0, 0, 7, 0, 0, 0, 7, 12][(s * 2 + j) % 8];
    tone(mtof(m), t0 + off, B_STEP * 0.42, { type: 'sawtooth', gain: 0.022, lp: 1600, attack: 0.004, bus: bossBus });
  }
  tone(mtof(ch.root + k), t0, B_STEP * 0.9, { type: 'sawtooth', gain: 0.05, lp: 500, attack: 0.005, bus: bossBus }); // bass
  tone(mtof(ch.root + k + 12), t0, B_STEP * 0.6, { type: 'triangle', gain: 0.02, lp: 1200, attack: 0.005, bus: bossBus }); // so phones hear it
  const n = BOSS_CALL[b][s];
  if (cycle >= 1 && n) { // the brass call
    const d = BOSS_CALL[b][(s + 1) % 8] ? B_STEP * 0.9 : B_STEP * 1.8;
    for (const dt of [-8, 8]) tone(mtof(n + k), t0, d, { type: 'sawtooth', gain: 0.02, lp: 2200, attack: 0.03, detune: dt, bus: bossBus });
    tone(mtof(n + k - 12), t0, d, { type: 'square', gain: 0.008, lp: 1200, attack: 0.03, bus: bossBus });
  }
  if (bId === 'scorch' && s % 4 === 1) for (let i = 0; i < 3; i++) noise(t0 + i * 0.03, 0.05, { type: 'highpass', f0: 3000 + Math.random() * 3000, gain: 0.03, attack: 0.001, bus: bossBus }); // crackle
  if ((bId === 'thunder' || bId === 'chaos') && s === 5) noise(t0, 0.25, { type: 'highpass', f0: 2500, f1: 8000, gain: 0.04, attack: 0.002, bus: bossBus }); // a zap
  if (bId === 'sand' && s % 2) noise(t0 + B_STEP / 2, 0.06, { type: 'bandpass', f0: 5000, q: 2, gain: 0.04, attack: 0.01, bus: bossBus }); // shaker
  if ((bId === 'night' || bId === 'chaos') && s === 0 && b % 2 === 0) { tone(mtof(ch.root + 24 + k), t0, 2.4, { gain: 0.03, attack: 0.003, bus: bossBus }); tone(mtof(ch.root + 24 + k) * 2.76, t0, 1, { gain: 0.01, attack: 0.003, bus: bossBus }); } // a dark bell
  if (bId === 'frost' && s % 4 === 3) { const m = ch.pad[(b + s) % 3] + 24 + k; tone(mtof(m), t0, 1, { gain: 0.016, attack: 0.002, bus: bossBus }); tone(mtof(m) * 2.76, t0, 0.4, { gain: 0.006, attack: 0.002, bus: bossBus }); }
}
// the arrival: a deep boom and a war horn
function bossSting(t) {
  tone(80, t, 1.6, { to: 28, glide: 1.3, gain: 0.36, bus: bossBus });
  noise(t, 2.2, { type: 'lowpass', f0: 320, f1: 60, gain: 0.22, attack: 0.02, bus: bossBus });
  for (const [m, d] of [[50, 0.2], [57, 0.9], [62, 1.3]]) for (const dt of [-9, 9])
    tone(mtof(m + bKey), t + d, 1.4, { type: 'sawtooth', gain: 0.022, lp: 1100, attack: 0.12, detune: dt, bus: bossBus });
}
function schedule() {
  while (nextT < ctx.currentTime + 0.4) {
    if (bossMood) {
      const bar = Math.floor(bstep / 8), b = bar % BOSS_CH.length, s = bstep % 8, cycle = Math.min(2, Math.floor(bar / 4));
      if (s === 0) bossBar(nextT, BOSS_CH[b], b);
      bossStep(nextT, BOSS_CH[b], b, s, cycle);
      nextT += B_STEP; bstep++;
      continue;
    }
    if (gloomMood) {
      const bar = Math.floor(gstep / 8), b = bar % GLOOM_CH.length, s = gstep % 8, cycle = Math.min(2, Math.floor(bar / 4));
      if (s === 0) gloomBar(nextT, GLOOM_CH[b], b, cycle);
      gloomStep(nextT, GLOOM_CH[b], s, cycle);
      nextT += G_STEP; gstep++;
      continue;
    }
    if (rushMood) {
      const bar = Math.floor(rstep / 8), b = bar % RUSH_CH.length, s = rstep % 8, cycle = Math.min(2, Math.floor(bar / 4));
      if (s === 0) rushBar(nextT, RUSH_CH[b], b, cycle);
      rushStep(nextT, RUSH_CH[b], b, s, cycle);
      nextT += R_STEP; rstep++;
      continue;
    }
    if (step % 8 === 0 && theme !== THEMES[wantSeason]) seasonIn(nextT); // switch on the next bar line
    const b = Math.floor(step / 8) % theme.chords.length, beat = step % 8, ch = theme.chords[b];
    if (beat === 0) { bar(nextT, ch); if (b === 0) phrase++; }
    melodyNote(nextT, ch, beat);
    theme.extra(nextT, beat, b);
    nextT += theme.eighth; step++;
  }
}
function startMusic() {
  if (timer || !ctx || !pref.music) return;
  theme = THEMES[wantSeason]; // no flourish on the very first bar
  nextT = ctx.currentTime + 0.15; step = 0;
  timer = setInterval(schedule, 90); schedule();
}
function stopMusic() { clearInterval(timer); timer = null; }

/* ---------- effects ---------- */
/* ---------- legendary weathers: a sting each, and a bed of sound while the sky is changed ---------- */
// a bell: a sine with two inharmonic partials, ringing long
function bell(m, t0, g, dur = 3, bus) {
  tone(mtof(m), t0, dur, { gain: g, attack: 0.004, bus });
  tone(mtof(m) * 2.76, t0, dur * 0.5, { gain: g * 0.32, attack: 0.003, bus });
  tone(mtof(m) * 5.4, t0, dur * 0.22, { gain: g * 0.14, attack: 0.002, bus });
}
// a glass ping: very bright and short
function ping(m, t0, g, bus) {
  tone(mtof(m), t0, 0.32, { gain: g, attack: 0.002, bus });
  tone(mtof(m) * 3.01, t0, 0.14, { gain: g * 0.45, attack: 0.001, bus });
}
// a note that bends up into pitch (the mirage's wavering scale)
const bend = (m, t0, dur, g, bus) => { const f = mtof(m); tone(f * 0.97, t0, dur, { type: 'triangle', to: f, glide: 0.14, gain: g, attack: 0.02, bus });
  tone(f, t0 + 0.02, dur, { gain: g * 0.5, detune: 9, attack: 0.03, bus }); };
const HIJAZ = [62, 63, 66, 67, 69, 70, 72, 74, 75, 78, 79, 81]; // D phrygian dominant: a desert colour
const LEG_STING = {
  // mirage: a wavering desert scale over a low drone, and a warm gust
  mirage: {
    full(t) { HIJAZ.slice(0, 9).forEach((m, i) => bend(m + 12, t + i * 0.09, 0.8, 0.055));
      tone(mtof(38), t, 3.2, { gain: 0.09, attack: 0.3, to: mtof(38) * 1.01, glide: 3 }); tone(mtof(50), t + 0.2, 3, { type: 'triangle', gain: 0.03, attack: 0.5, lp: 700 });
      for (const m of [74, 78, 81]) bend(m + 12, t + 0.95, 2.2, 0.03);
      noise(t, 2.6, { f0: 300, f1: 900, mid: true, q: 0.7, gain: 0.07, attack: 0.8 }); },
    short(t) { [74, 75, 78, 81, 86].forEach((m, i) => bend(m + 12, t + 0.1 + i * 0.06, 0.6, 0.04)); },
  },
  // galaxy: slow, airy bells ringing out into space over a deep pad
  galaxy: {
    full(t) { [84, 91, 88, 96, 93, 100].forEach((m, i) => bell(m, t + i * 0.22, 0.05, 3.2));
      for (const m of [48, 55, 64]) tone(mtof(m), t, 4, { gain: 0.035, attack: 1, bus: sfxBus });
      tone(2400, t + 1.2, 0.9, { to: 700, glide: 0.8, gain: 0.02 }); noise(t + 1.2, 0.9, { f0: 6000, f1: 1500, type: 'highpass', gain: 0.02 }); },
    short(t) { [91, 96, 100].forEach((m, i) => bell(m, t + 0.1 + i * 0.14, 0.04, 2)); },
  },
  // diamond dust: a cascade of glassy pings climbing and glittering
  diamond: {
    full(t) { const P = [96, 98, 100, 103, 105, 108, 110, 112];
      for (let i = 0; i < 16; i++) ping(P[i % 8] + (i >= 8 ? 2 : 0), t + i * 0.045 + Math.random() * 0.01, 0.045);
      for (let i = 0; i < 10; i++) ping(P[Math.floor(Math.random() * 8)], t + 0.8 + i * 0.11 + Math.random() * 0.05, 0.022);
      for (const m of [84, 88, 91, 95]) tone(mtof(m), t + 0.7, 2.4, { gain: 0.018, attack: 0.2 });
      noise(t + 0.6, 2, { f0: 9000, type: 'highpass', gain: 0.03, attack: 0.3 }); },
    short(t) { [100, 103, 105, 108, 112].forEach((m, i) => ping(m, t + 0.1 + i * 0.05, 0.035)); },
  },
  // silk dusk: a harp glissando sweeping up and floating down, over a soft string swell
  neon: {
    full(t) { const G = [60, 64, 67, 71, 74, 76, 79, 83, 86, 88, 91, 95];
      G.forEach((m, i) => tone(mtof(m), t + i * 0.035, 1.4, { type: 'triangle', gain: 0.05, attack: 0.004 }));
      G.slice(4).reverse().forEach((m, i) => tone(mtof(m), t + 0.6 + i * 0.07, 1.6, { type: 'triangle', gain: 0.03, attack: 0.004 }));
      for (const [m, d] of [[53, -8], [57, 6], [60, -5], [64, 8]]) tone(mtof(m), t + 0.2, 3.2, { type: 'sawtooth', gain: 0.022, attack: 1, lp: 1300, detune: d }); },
    short(t) { [72, 76, 79, 83, 86, 91].forEach((m, i) => tone(mtof(m), t + 0.1 + i * 0.04, 1, { type: 'triangle', gain: 0.04 })); },
  },
  // sky brocade: a deep bell, then chords stacking higher and higher, a bright run and a cymbal swell
  brocade: {
    full(t) { bell(48, t, 0.12, 4); bell(60, t, 0.05, 3.5);
      [[60, 64, 67], [65, 69, 72], [67, 71, 74], [72, 76, 79, 84]].forEach((ch, i) =>
        ch.forEach(m => tone(mtof(m), t + 0.35 + i * 0.42, i === 3 ? 3 : 0.9, { type: 'triangle', gain: i === 3 ? 0.04 : 0.032, attack: 0.02 })));
      [84, 88, 91, 96, 100, 103, 108].forEach((m, i) => tone(mtof(m), t + 1.6 + i * 0.05, 1.2, { gain: 0.035 }));
      noise(t + 0.3, 2.2, { f0: 7000, type: 'highpass', gain: 0.04, attack: 1.4 }); },
    short(t) { bell(60, t + 0.05, 0.05, 2); [72, 76, 79, 84, 88].forEach((m, i) => tone(mtof(m), t + 0.15 + i * 0.05, 1, { type: 'triangle', gain: 0.04 })); },
  },
};
// what plays underneath while each legendary sky lasts (all on one fader per sky, so a newer one can fade the old one out)
const LEG_BED = {
  mirage(t, D, bus) { // a warm, breathing wind, and now and then a far-off chime in the desert scale
    noise(t, D, { f0: 380, f1: 700, mid: true, q: 0.8, gain: 0.07, attack: 2, bus });
    tone(mtof(38), t, D, { gain: 0.035, attack: 2.5, bus });
    for (let s = 1.2; s < D - 1.5; s += 2.2 + Math.random() * 1.2) { const m = HIJAZ[3 + Math.floor(Math.random() * 8)] + 12; bend(m, t + s, 1.6, 0.04, bus); bend(m + 3, t + s + 0.18, 1.4, 0.03, bus); }
  },
  galaxy(t, D, bus) { // a hushed choir pad, bells far away, and the whistle of falling stars
    for (const [m, d] of [[60, -6], [67, 5], [72, -4], [76, 7]]) tone(mtof(m), t, D, { gain: 0.026, attack: 2.5, detune: d, bus });
    for (let s = 0.8; s < D - 1.5; s += 1.1 + Math.random() * 0.9) {
      if (Math.random() < 0.55) { const f = 1800 + Math.random() * 1200; tone(f, t + s, 0.6, { to: f * 0.35, glide: 0.55, gain: 0.035, bus }); noise(t + s, 0.6, { f0: 7000, f1: 1500, type: 'highpass', gain: 0.025, bus }); }
      else bell([84, 88, 91, 96][Math.floor(Math.random() * 4)], t + s, 0.038, 2.4, bus);
    }
  },
  diamond(t, D, bus) { // ice crystals tinkling against each other in a frosty hush
    noise(t, D, { f0: 8000, type: 'highpass', gain: 0.02, attack: 2, bus });
    const P = [96, 98, 100, 103, 105, 108, 110];
    for (let s = 0.5; s < D - 1; s += 0.14 + Math.random() * 0.4) ping(P[Math.floor(Math.random() * P.length)] + (Math.random() < 0.3 ? 12 : 0), t + s, 0.025 + Math.random() * 0.03, bus);
  },
  neon(t, D, bus) { // warm strings swelling chord to chord like the ribbons rising and falling, with a harp now and then
    const CH = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
    for (let i = 0, s = 0; s < D - 1; i++, s += 3) {
      for (const m of CH[i % 4]) for (const d of [-7, 7]) tone(mtof(m), t + s, 3.4, { type: 'sawtooth', gain: 0.016, attack: 1.2, lp: 1100, detune: d, bus });
      [72, 76, 79, 84].forEach((m, j) => tone(mtof(m + (i % 2 ? 2 : 0)), t + s + 1.4 + j * 0.06, 1.2, { type: 'triangle', gain: 0.03, bus }));
    }
  },
  brocade(t, D, bus) { // the loom: wooden clacks while the brocade is woven, a closing chord, then a festive glow of bells
    for (let s = 0.3, k = 0; s < 3.3; s += 0.27, k++) { marimba(k % 4 === 3 ? 55 : 48, t + s, 0.07, bus); noise(t + s, 0.05, { f0: 2500, q: 2, gain: 0.05, attack: 0.002, bus }); }
    for (const m of [48, 55, 60, 64, 67, 72, 76]) tone(mtof(m), t + 3.4, 4, { type: 'triangle', gain: 0.03, attack: 0.03, bus });
    bell(84, t + 3.4, 0.04, 3, bus); bell(91, t + 3.55, 0.03, 3, bus);
    for (const [m, d] of [[60, -5], [64, 6], [67, -4]]) tone(mtof(m), t + 3.6, D - 3.6, { gain: 0.024, attack: 2, detune: d, bus });
    for (let s = 5; s < D - 1.5; s += 1.4 + Math.random() * 1.2) celesta([79, 84, 86, 88, 91][Math.floor(Math.random() * 5)], t + s, 0.05, bus);
  },
};
let legBedBus = null, legDuck = 0;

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
  // a legendary weather: each of the five has its own sting (o.w); short is the quick version for every
  // later merge of one already found. The long one plays on its discovery card and when it lands on a house.
  legend(o = {}) { const t = ctx.currentTime, L = LEG_STING[o.w] || LEG_STING.galaxy; (o.short ? L.short : L.full)(t); },
  disc() { const t = ctx.currentTime;
    arp([79, 84, 86, 88, 91, 96, 100], t, 0.055, 0.05, 0.8);
    tone(mtof(91), t + 0.42, 1.8, { type: 'triangle', gain: 0.04, attack: 0.05 }); },
  // cloud rush: a rising swoosh into a bright fanfare; and a gentle settle when it ends
  rush() { const t = ctx.currentTime;
    noise(t, 0.7, { f0: 500, f1: 5000, q: 1.4, gain: 0.07, attack: 0.55 });
    arp([72, 76, 79, 84, 88], t + 0.55, 0.07, 0.07, 0.6, 'triangle');
    for (const m of [84, 88, 91, 96]) tone(mtof(m), t + 0.9, 1.4, { type: 'triangle', gain: 0.035, attack: 0.02 });
    tone(mtof(48), t + 0.55, 0.5, { to: mtof(36), glide: 0.4, gain: 0.12 }); },
  rushEnd() { const t = ctx.currentTime; arp([88, 84, 79, 76], t, 0.09, 0.06, 0.7, 'triangle'); },
  turb() { const t = ctx.currentTime;
    noise(t, 4, { f0: 250, f1: 1600, mid: true, q: 1.5, gain: 0.11, attack: 1.2 });
    tone(mtof(43), t, 3.8, { type: 'triangle', gain: 0.03, attack: 1, lp: 300 }); },
  gloom() { const t = ctx.currentTime;
    for (const f of [55, 58.3]) tone(f, t, 1.6, { type: 'sawtooth', gain: 0.05, attack: 0.3, lp: 320 });
    tone(mtof(63), t + 0.3, 0.5, { type: 'triangle', gain: 0.05, lp: 1200 }); tone(mtof(60), t + 0.6, 0.8, { type: 'triangle', gain: 0.05, lp: 1200 }); },
  // the zippy gloom cloud: a whoosh past and a cheeky giggle; and a whoosh away when it escapes
  zip() { const t = ctx.currentTime;
    noise(t, 0.6, { f0: 400, f1: 4000, mid: true, q: 1.6, gain: 0.1, attack: 0.15 });
    for (let i = 0; i < 4; i++) tone(mtof(76 + (i % 2) * 3), t + 0.45 + i * 0.08, 0.09, { type: 'triangle', gain: 0.05, to: mtof(74 + (i % 2) * 3), glide: 0.07 });
    for (const f of [55, 58.3]) tone(f * 2, t + 0.1, 0.9, { type: 'sawtooth', gain: 0.03, attack: 0.1, lp: 500 }); },
  zipGone() { const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) tone(mtof(81 - i * 2), t + i * 0.09, 0.1, { type: 'triangle', gain: 0.05 });
    noise(t + 0.2, 0.7, { f0: 3000, f1: 300, q: 1.4, gain: 0.09, attack: 0.05 }); },
  eat() { const t = ctx.currentTime; tone(340, t, 0.3, { to: 70, glide: 0.25, gain: 0.16 }); tone(90, t + 0.05, 0.3, { type: 'sawtooth', gain: 0.03, lp: 250 }); },
  // a tap on the gloom cloud: a soft punch into cloud, a grumpy "hmph", and a note that climbs a step with every tap
  gloomHit(o) { const t = ctx.currentTime, h = (o && o.hp) || 0, mx = (o && o.max) || 3, p = 1 - h / mx, j = 1 + (Math.random() - 0.5) * 0.08;
    tone((150 + p * 110) * j, t, 0.22, { to: 55, glide: 0.16, gain: 0.22 });                      // punch
    noise(t, 0.2, { f0: 1400, f1: 280, q: 0.9, gain: 0.13, attack: 0.003 });                     // poof of cloud
    noise(t, 0.035, { type: 'highpass', f0: 5000, gain: 0.05, attack: 0.001 });                   // crisp edge for small speakers
    const v = mtof(46 + p * 8) * j;                                                               // the cloud grumbles, higher as it weakens
    for (const dt of [-14, 14]) tone(v, t + 0.03, 0.2, { type: 'sawtooth', to: v * 0.7, glide: 0.18, gain: 0.035, attack: 0.02, lp: 1100, detune: dt });
    const steps = [67, 69, 71, 72, 74, 76, 79], n = steps[Math.min(steps.length - 1, Math.round(p * (steps.length - 1)))];
    tone(mtof(n + 12), t + 0.05, 0.3, { type: 'triangle', gain: 0.055, attack: 0.004 });            // climbing note
    tone(mtof(n + 24), t + 0.05, 0.12, { gain: 0.02, attack: 0.003 }); },
  // a storm gust rips a piece off it
  gloomTear() { const t = ctx.currentTime;
    noise(t, 0.4, { f0: 500, f1: 3500, q: 3, gain: 0.12, attack: 0.02 });
    tone(220, t, 0.25, { type: 'sawtooth', to: 80, glide: 0.22, gain: 0.04, lp: 1000 });
    tone(mtof(55), t + 0.05, 0.25, { type: 'sawtooth', to: mtof(48), glide: 0.2, gain: 0.03, attack: 0.02, lp: 900 }); },
  // the last tap: a big poof, the cloud whizzes off, and a sparkle of coins
  gloomGone() { const t = ctx.currentTime;
    tone(130, t, 0.45, { to: 38, glide: 0.35, gain: 0.26 });
    noise(t, 0.6, { f0: 300, f1: 5000, q: 0.8, gain: 0.12, attack: 0.004 });
    tone(380, t + 0.08, 0.5, { to: 1700, glide: 0.45, gain: 0.04, type: 'triangle' });
    arp([79, 83, 86, 91, 95], t + 0.12, 0.06, 0.07, 0.8, 'triangle'); },
  balloon() { const t = ctx.currentTime; noise(t, 0.08, { f0: 2000, type: 'highpass', gain: 0.18, attack: 0.002 }); arp([88, 91, 96], t + 0.06, 0.07, 0.06, 0.6); },
  buy() { const t = ctx.currentTime; noise(t, 0.1, { f0: 5000, type: 'highpass', gain: 0.06, attack: 0.002 }); arp([91, 96], t + 0.04, 0.09, 0.07, 0.6, 'triangle'); },
  claim() { const t = ctx.currentTime; arp([84, 88, 91, 96], t, 0.06, 0.06, 0.6, 'triangle'); },
  jar() { const t = ctx.currentTime; arp([72, 76, 79, 83, 86, 88, 91], t, 0.04, 0.045, 0.9); noise(t, 0.6, { f0: 5000, type: 'highpass', gain: 0.025 }); },
  open() { const t = ctx.currentTime; tone(880, t, 0.07, { gain: 0.04 }); tone(1320, t + 0.03, 0.08, { gain: 0.025 }); },
  // weather bosses: the warning, its attacks, the strikes that land on it, and how it ends
  bossCome() { const t = ctx.currentTime;
    noise(t, 1.2, { f0: 200, f1: 2000, q: 1.2, gain: 0.12, attack: 0.9 });
    tone(mtof(38), t + 0.9, 1.2, { type: 'sawtooth', gain: 0.05, lp: 700, attack: 0.05 }); tone(mtof(45), t + 0.9, 1.2, { type: 'sawtooth', gain: 0.04, lp: 700, attack: 0.05 }); },
  bossAtk(o = {}) { const t = ctx.currentTime;
    if (o.k === 'fire') { noise(t, 0.6, { f0: 300, f1: 2500, q: 0.8, gain: 0.14, attack: 0.05 }); tone(200, t, 0.5, { type: 'sawtooth', to: 90, glide: 0.4, gain: 0.04, lp: 900 }); }
    else if (o.k === 'bolt') { noise(t, 0.15, { type: 'highpass', f0: 3000, gain: 0.12, attack: 0.002 }); tone(1200, t, 0.2, { type: 'sawtooth', to: 200, glide: 0.18, gain: 0.04, lp: 3000 }); }
    else if (o.k === 'dust') { noise(t, 0.7, { f0: 600, f1: 3000, q: 0.7, gain: 0.12, attack: 0.1 }); }
    else if (o.k === 'dark') { for (const f of [55, 58.3]) tone(f, t, 0.9, { type: 'sawtooth', gain: 0.05, attack: 0.2, lp: 400 }); }
    else if (o.k === 'ice') { noise(t, 0.5, { type: 'highpass', f0: 4000, f1: 9000, gain: 0.08, attack: 0.05 }); arp([96, 91, 98, 93], t, 0.05, 0.03, 0.4); }
    else { tone(mtof(57), t, 0.5, { type: 'sawtooth', to: mtof(69), glide: 0.4, gain: 0.04, lp: 1600, attack: 0.02 }); noise(t, 0.5, { f0: 1500, f1: 4000, q: 2, gain: 0.05, attack: 0.3 }); } },
  shield() { const t = ctx.currentTime; tone(mtof(81), t, 0.8, { gain: 0.05, attack: 0.003 }); tone(mtof(81) * 2.76, t, 0.4, { gain: 0.02, attack: 0.003 }); tone(mtof(69), t, 0.6, { type: 'triangle', gain: 0.05 }); },
  shieldBreak() { const t = ctx.currentTime; noise(t, 0.35, { type: 'highpass', f0: 3000, gain: 0.14, attack: 0.002 }); arp([93, 89, 86, 81], t + 0.02, 0.04, 0.04, 0.3, 'triangle'); },
  dry() { const t = ctx.currentTime; noise(t, 0.9, { type: 'highpass', f0: 2500, f1: 6000, gain: 0.12, attack: 0.02 }); tone(500, t, 0.3, { to: 200, glide: 0.25, gain: 0.03, type: 'triangle' }); },
  freeze() { const t = ctx.currentTime; noise(t, 0.25, { type: 'highpass', f0: 6000, gain: 0.1, attack: 0.002 }); arp([100, 96, 103, 98, 105], t + 0.03, 0.03, 0.025, 0.5); tone(mtof(45), t, 0.4, { type: 'triangle', gain: 0.05, lp: 500 }); },
  thaw() { const t = ctx.currentTime; arp([91, 88, 86], t, 0.05, 0.025, 0.3, 'triangle'); },
  sandstorm() { const t = ctx.currentTime; noise(t, 2.2, { f0: 900, f1: 2600, mid: true, q: 0.6, gain: 0.13, attack: 0.3 }); noise(t, 1.5, { type: 'highpass', f0: 6000, gain: 0.04, attack: 0.2 }); },
  darken() { const t = ctx.currentTime; tone(110, t, 2.2, { to: 40, glide: 1.8, gain: 0.12, attack: 0.1 });
    for (const m of [60, 63, 66]) tone(mtof(m), t + 0.1, 1.8, { type: 'triangle', gain: 0.03, attack: 0.3 }); },
  bossHit() { const t = ctx.currentTime;
    tone(110, t, 0.4, { to: 40, glide: 0.3, gain: 0.3 }); noise(t, 0.4, { f0: 2000, f1: 300, q: 0.8, gain: 0.15, attack: 0.002 });
    noise(t, 0.04, { type: 'highpass', f0: 6000, gain: 0.07, attack: 0.001 });
    for (const dt of [-15, 15]) tone(mtof(43), t + 0.04, 0.35, { type: 'sawtooth', to: mtof(36), glide: 0.3, gain: 0.04, lp: 900, detune: dt }); },
  bossWin() { const t = ctx.currentTime;
    tone(100, t, 0.8, { to: 30, glide: 0.6, gain: 0.32 }); noise(t, 1.2, { f0: 300, f1: 6000, q: 0.7, gain: 0.14, attack: 0.004 });
    arp([62, 66, 69, 74, 78, 81, 86], t + 0.35, 0.07, 0.05, 0.9, 'triangle');
    for (const m of [74, 78, 81, 86]) tone(mtof(m), t + 0.9, 2.2, { type: 'sawtooth', gain: 0.012, lp: 2400, attack: 0.05 });
    for (const m of [74, 78, 81, 86]) tone(mtof(m + 12), t + 0.9, 2.2, { type: 'triangle', gain: 0.03, attack: 0.03 }); },
  bossFlee() { const t = ctx.currentTime; // a mocking laugh going away
    for (let i = 0; i < 5; i++) for (const dt of [-12, 12]) tone(mtof(58 - i), t + i * 0.13, 0.12, { type: 'sawtooth', to: mtof(55 - i), glide: 0.1, gain: 0.035, lp: 1400, detune: dt });
    noise(t + 0.6, 0.9, { f0: 2000, f1: 300, q: 1.2, gain: 0.07, attack: 0.1 }); },
  thunder() { const t = ctx.currentTime;
    noise(t, 2.8, { type: 'lowpass', f0: 260, f1: 60, q: 0.7, gain: 0.32, attack: 0.04 });
    noise(t + 0.25, 2.2, { type: 'lowpass', f0: 160, f1: 50, q: 0.7, gain: 0.22, attack: 0.3 });
    tone(48, t, 2.4, { gain: 0.08, attack: 0.1 }); },
};

/* ---------- public ---------- */
// glide a fader to a new level from wherever it is now
function ramp(bus, v, dur) { const t = ctx.currentTime, g = bus.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + dur); }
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
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.25);
    if (on) startMusic(); else setTimeout(() => { if (!pref.music) stopMusic(); }, 900);
  },
  setSfx(on) { pref.sfx = on; save(); if (ctx) sfxBus.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05); },
  // a gloom cloud on screen swaps the music box for its own tense theme
  setGloom(on, o = {}) {
    if (on === gloomMood) return;
    gloomMood = on;
    if (on) G_STEP = o.fast ? 0.17 : 0.21; // about 176 bpm instead of 143 for the zippy one
    if (!ctx) return;
    const t = ctx.currentTime;
    if (on) {
      gstep = 0;
      ramp(calmBus, 0, 0.06);  // cut the music box (or the rush tune) dead, including notes still ringing
      ramp(rushBus, 0, 0.06);
      ramp(gloomBus, 1, 0.01);
      if (pref.music && unlocked) { gloomSting(t + 0.03); nextT = Math.max(nextT, t + 1.1); } // let the slam ring before the beat kicks in
    } else {
      ramp(gloomBus, 0, 0.5);   // the battle fades away
      if (rushMood) { rstep = Math.ceil(rstep / 8) * 8; ramp(rushBus, 1, 0.6); } // still rushing: back to the rush tune
      else { step = Math.ceil(step / 8) * 8; ramp(calmBus, 1, 1.4); } // and the music box eases back on a fresh bar
      // a bright A major chord: the sky clears
      if (pref.music && unlocked) for (const m of [57, 61, 64, 69]) tone(mtof(m + 12), t + 0.05, 2.2, { type: 'triangle', gain: 0.03, attack: 0.04, bus: musicBus });
    }
  },
  // a legendary weather changes the sky for D seconds: its own bed of sound plays meanwhile, and the music box steps back
  legBed(w, D) {
    if (!ctx || ctx.state !== 'running' || !pref.sfx || !LEG_BED[w]) return;
    const t = ctx.currentTime;
    if (legBedBus) { const old = legBedBus; ramp(old, 0, 0.8); setTimeout(() => old.disconnect(), 1500); } // an earlier sky fades out
    const bus = legBedBus = ctx.createGain();
    bus.gain.setValueAtTime(0, t); bus.gain.linearRampToValueAtTime(1, t + 1.2);
    bus.gain.setValueAtTime(1, t + D - 2.2); bus.gain.linearRampToValueAtTime(0, t + D);
    bus.connect(sfxBus);
    try { LEG_BED[w](t + 0.8, D - 0.8, bus); } catch { /* never let a sound break the game */ }
    if (!gloomMood && !rushMood && !bossMood) {
      ramp(calmBus, 0.35, 1.2); clearTimeout(legDuck);
      legDuck = setTimeout(() => { if (!gloomMood && !rushMood && !bossMood) ramp(calmBus, 1, 2); }, (D - 1.8) * 1000);
    }
  },
  // a weather boss swaps everything for its battle theme; o.id picks the key and colour
  setBoss(on, o = {}) {
    if (on === bossMood) return;
    bossMood = on;
    if (on) { bId = o.id || ''; bKey = BOSS_KEY[bId] || 0; B_STEP = 0.2; }
    if (!ctx) return;
    const t = ctx.currentTime;
    if (on) {
      bstep = 0;
      ramp(calmBus, 0, 0.3); ramp(gloomBus, 0, 0.1); ramp(rushBus, 0, 0.1);
      ramp(bossBus, 1, 0.01);
      if (pref.music && unlocked) { bossSting(t + 0.03); nextT = Math.max(nextT, t + 2.2); } // let the boom ring before the drums start
    } else {
      ramp(bossBus, 0, 0.8);
      if (gloomMood) ramp(gloomBus, 1, 0.6);
      else if (rushMood) { rstep = Math.ceil(rstep / 8) * 8; ramp(rushBus, 1, 0.6); }
      else { step = Math.ceil(step / 8) * 8; ramp(calmBus, 1, 1.6); }
    }
  },
  // the last seconds of a boss fight: the drums speed up
  bossHurry(on) { B_STEP = on ? 0.16 : 0.2; },
  // a cloud rush swaps the music box for its own upbeat festival tune (a gloom cloud still wins while it's about)
  setRush(on) {
    if (on === rushMood) return;
    rushMood = on;
    if (!ctx || gloomMood || bossMood) return; // the gloom theme hands back to whichever is right when it ends
    const t = ctx.currentTime;
    if (on) {
      rstep = 0;
      ramp(calmBus, 0, 0.4);
      ramp(rushBus, 1, 0.01);
      if (pref.music && unlocked) nextT = Math.max(nextT, t + 1.0); // the rush fanfare plays first, then the beat drops in
    } else {
      step = Math.ceil(step / 8) * 8;
      ramp(rushBus, 0, 0.9);
      ramp(calmBus, 1, 1.6);
    }
  },
  // weather beds and night music follow the sky
  setEnv({ rain = 0, wind = 0, night = false, season }) {
    nightMood = night;
    if (THEMES[season]) wantSeason = season; // each season has its own background music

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
