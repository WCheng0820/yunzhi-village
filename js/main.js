// Boot: language, local save, Firebase sign-in (Google or username) and cloud save.
import { applyStatic, LANGS, lang, setLang, t, onLang } from './i18n.js';
import { Game } from './game.js';
import { sound, sfx } from './audio.js';
import { showGuide } from './guide.js';
import { firebaseConfig } from './firebase-config.js';

const $ = s => document.querySelector(s);
const SAVE = 'yunzhi-save-v1', OWNER = 'yunzhi-owner', GUEST = 'yunzhi-guest';
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const USER_DOMAIN = '@players.yunzhi-village.game'; // usernames become synthetic e-mail addresses
const store = {
  get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* storage off */ } },
};

/* ---------- language ---------- */
applyStatic();
// two language pickers: one in Settings, one on the first sign-in screen; both stay in step
const langSels = [$('#langSel'), $('#authLang')];
for (const sel of langSels) {
  for (const l of LANGS) sel.add(new Option(l.name, l.id));
  sel.value = lang();
  sel.addEventListener('change', () => setLang(sel.value));
}
onLang(() => { for (const sel of langSels) sel.value = lang(); renderAcct(); setMode(mode); fsLabel(); });

/* ---------- sound ---------- */
const musicBtn = $('#musicBtn'), sfxBtn = $('#sfxBtn'), volR = $('#volR');
function soundUI() {
  musicBtn.setAttribute('aria-checked', String(sound.music));
  sfxBtn.setAttribute('aria-checked', String(sound.sfx));
  volR.value = Math.round(sound.vol * 100);
}
musicBtn.addEventListener('click', () => { sound.unlock(); sound.setMusic(!sound.music); soundUI(); });
sfxBtn.addEventListener('click', () => { sound.unlock(); sound.setSfx(!sound.sfx); soundUI(); if (sound.sfx) sfx('open'); });
volR.addEventListener('input', () => { sound.setVol(volR.value / 100); });
volR.addEventListener('change', () => sfx('coin'));
// audio may only start after the player touches the page
const wake = () => sound.unlock();
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, wake, { capture: true, passive: true });
soundUI();

/* ---------- full screen ---------- */
// a round button under the bottle; hidden where the browser can't go full screen (iPhone Safari)
const fsBtn = $('#fsBtn');
function fsLabel() {
  const on = !!document.fullscreenElement, l = t(on ? 'fsOff' : 'fsOn');
  fsBtn.classList.toggle('full', on); fsBtn.setAttribute('aria-label', l); fsBtn.title = l;
}
if (!document.documentElement.requestFullscreen) fsBtn.hidden = true;
fsBtn.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
});
document.addEventListener('fullscreenchange', fsLabel);
fsLabel();

/* ---------- local save ---------- */
let local = null;
try { local = JSON.parse(store.get(SAVE)); } catch (e) { local = null; }
const localSeen = local && local.seen;
Game.start(local);
let dirty = false, cloudDirty = false;
Game.onChange(() => { dirty = true; });
function saveLocal() { const s = Game.state(); s.seen = Date.now(); store.set(SAVE, JSON.stringify(s)); }
setInterval(() => { saveLocal(); if (dirty) { dirty = false; cloudDirty = true; } }, 3000);

/* ---------- beginner's guide ---------- */
function openGuide() {
  if (!$('#disc').hidden) return; // finish the discovery card first
  showGuide({ areas: () => Game.areas(), onOpen: () => Game.hold(true), onClose: () => { Game.hold(false); Game.guided(); } });
}
$('#guideBtn').addEventListener('click', openGuide);
$('#guideBtn2').addEventListener('click', openGuide);
// new players learn by doing: arrows on the sky walk them through the first merge and delivery
// once nothing else (sign-in, welcome-back card) is on screen. The ? button still opens the full tour.
const guideFrom = Date.now() + 1500; // give the sign-in check a moment to decide whether to show its dialog
const guideWait = setInterval(() => {
  if (!Game.needsCoach()) { clearInterval(guideWait); return; }
  if (Date.now() > guideFrom && $('#auth').hidden && $('#modal').hidden && $('#disc').hidden) { clearInterval(guideWait); setTimeout(Game.startCoach, 400); }
}, 500);

let offlineDone = false;
function offlineOnce(since) { if (offlineDone) return; offlineDone = true; if (since) Game.offlineIncome(since); }

/* ---------- account UI ---------- */
const configured = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('YOUR_');
let fb = null, user = null, acctState = 'local', saving = false;
const displayName = u => u.displayName || (u.email || '').replace(USER_DOMAIN, '') || 'Player';

function renderAcct() {
  const txt = $('#acctTxt'), btn = $('#acctBtn');
  if (user) {
    txt.textContent = t(acctState === 'syncing' ? 'acct.syncing' : acctState === 'err' ? 'acct.err' : 'acct.cloud', { name: displayName(user) });
    btn.textContent = t('acct.logout');
  } else { txt.textContent = t('acct.local'); btn.textContent = t('acct.login'); }
}
const setAcct = s => { acctState = s; renderAcct(); };
renderAcct();

const dlg = $('#auth');
function showAuth() { $('#cfgNote').hidden = configured; $('#gBtn').disabled = !configured; $('#uSubmit').disabled = !configured; dlg.hidden = false; $('#gBtn').focus(); }
function hideAuth() { dlg.hidden = true; $('#uErr').textContent = ''; }
dlg.addEventListener('keydown', e => { if (e.key === 'Escape') hideAuth(); });

$('#acctBtn').addEventListener('click', async () => {
  if (!user) { showAuth(); return; }
  await pushCloud();
  await fb.signOut(fb.auth);
  store.set(SAVE, null); store.set(OWNER, null); store.set(GUEST, '1');
  location.reload();
});
$('#guest').addEventListener('click', () => { store.set(GUEST, '1'); hideAuth(); offlineOnce(localSeen); });

let mode = 'in';
function setMode(m) {
  mode = m;
  for (const b of document.querySelectorAll('.seg button')) b.classList.toggle('on', b.dataset.m === m);
  $('#uSubmit').textContent = t(m === 'in' ? 'auth.in' : 'auth.up');
  $('#uPass').autocomplete = m === 'in' ? 'current-password' : 'new-password';
}
for (const b of document.querySelectorAll('.seg button')) b.addEventListener('click', () => setMode(b.dataset.m));
setMode('in');

function authError(e) {
  const c = (e && e.code) || '';
  const map = { 'auth/email-already-in-use': 'auth.e.taken', 'auth/invalid-credential': 'auth.e.wrong', 'auth/wrong-password': 'auth.e.wrong',
    'auth/user-not-found': 'auth.e.wrong', 'auth/invalid-login-credentials': 'auth.e.wrong', 'auth/weak-password': 'auth.e.pass',
    'auth/network-request-failed': 'auth.e.net', 'auth/unauthorized-domain': 'auth.e.domain', 'auth/popup-closed-by-user': 'auth.e.popup',
    'auth/cancelled-popup-request': 'auth.e.popup' };
  $('#uErr').textContent = map[c] ? t(map[c]) : t('auth.e.other', { c: c || String(e) });
}

$('#gBtn').addEventListener('click', async () => {
  if (!fb) return;
  $('#uErr').textContent = '';
  const provider = new fb.GoogleAuthProvider();
  try { await fb.signInWithPopup(fb.auth, provider); }
  catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      try { await fb.signInWithRedirect(fb.auth, provider); } catch (e2) { authError(e2); }
    } else authError(e);
  }
});

$('#uForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!fb) return;
  const name = $('#uName').value.trim(), pass = $('#uPass').value;
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) { $('#uErr').textContent = t('auth.e.name'); $('#uName').focus(); return; }
  if (pass.length < 6) { $('#uErr').textContent = t('auth.e.pass'); $('#uPass').focus(); return; }
  const email = name.toLowerCase() + USER_DOMAIN;
  $('#uSubmit').disabled = true; $('#uErr').textContent = '';
  try {
    if (mode === 'up') {
      const cred = await fb.createUserWithEmailAndPassword(fb.auth, email, pass);
      await fb.updateProfile(cred.user, { displayName: name });
      renderAcct();
    } else await fb.signInWithEmailAndPassword(fb.auth, email, pass);
  } catch (err) { authError(err); }
  finally { $('#uSubmit').disabled = false; }
});

/* ---------- cloud save ---------- */
async function pushCloud() {
  if (!user || !fb) return;
  if (saving) { cloudDirty = true; return; }
  saving = true;
  try {
    const s = Game.state(); s.seen = Date.now();
    await fb.setDoc(fb.doc(fb.db, 'saves', user.uid), { state: JSON.stringify(s), name: displayName(user), updatedAt: fb.serverTimestamp() });
    if (acctState !== 'cloud') setAcct('cloud');
  } catch (e) { console.warn('cloud save failed', e); setAcct('err'); cloudDirty = true; }
  finally { saving = false; }
}

async function pullCloud(u) {
  setAcct('syncing');
  const owner = store.get(OWNER);
  try {
    const snap = await fb.getDoc(fb.doc(fb.db, 'saves', u.uid));
    if (snap.exists()) {
      const cs = JSON.parse(snap.data().state);
      // keep this device's save only if it already belongs to this account and is newer
      if (owner === u.uid && localSeen && localSeen > (cs.seen || 0)) offlineOnce(localSeen);
      else { Game.adopt(cs); offlineOnce(cs.seen); Game.toast(t('loaded')); }
    } else {
      if (owner && owner !== u.uid) Game.adopt(null); // another account's progress stays with that account
      offlineOnce(localSeen);
    }
    store.set(OWNER, u.uid);
    await pushCloud();
  } catch (e) { console.warn('cloud load failed', e); setAcct('err'); offlineOnce(localSeen); }
}

setInterval(() => { if (user && cloudDirty) { cloudDirty = false; pushCloud(); } }, 15000);
setInterval(() => { if (user) pushCloud(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { saveLocal(); pushCloud(); } });

async function initFirebase() {
  const [app, auth, fs] = await Promise.all([
    import(/* @vite-ignore */ SDK + 'firebase-app.js'), import(/* @vite-ignore */ SDK + 'firebase-auth.js'),
    import(/* @vite-ignore */ SDK + 'firebase-firestore.js')]);
  const a = app.initializeApp(firebaseConfig);
  fb = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
  fb.auth.languageCode = lang();
  fb.getRedirectResult(fb.auth).catch(authError);
  fb.onAuthStateChanged(fb.auth, u => {
    user = u;
    if (u) { hideAuth(); pullCloud(u); }
    else { renderAcct(); if (store.get(GUEST) !== '1') showAuth(); else offlineOnce(localSeen); }
  });
}

if (configured) initFirebase().catch(e => { console.warn('Firebase failed to load', e); offlineOnce(localSeen); });
else { offlineOnce(localSeen); if (store.get(GUEST) !== '1') showAuth(); }
