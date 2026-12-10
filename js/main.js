// Boot: language, local save, Firebase sign-in (Google or username) and cloud save.
import { applyStatic, LANGS, lang, setLang, t, onLang } from './i18n.js';
import { Game } from './game.js';
import { sound, sfx } from './audio.js';
import { showGuide } from './guide.js';
import { firebaseConfig } from './firebase-config.js';

const $ = s => document.querySelector(s);
const SAVE = 'yunzhi-save-v1', OWNER = 'yunzhi-owner', GUEST = 'yunzhi-guest', BYE = 'yunzhi-deleted';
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
onLang(() => { for (const sel of langSels) sel.value = lang(); renderAcct(); setMode(mode); fsLabel(); forgotLabel(); for (const b of eyes()) eye(b, b.getAttribute('aria-pressed') === 'true'); if (fb) fb.auth.languageCode = lang(); });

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
let leaving = false; // signing out or deleting the account: nothing more is saved, here or in the cloud
Game.onChange(() => { dirty = true; });
function saveLocal() {
  if (leaving) return; // the page saves once more as it unloads, which would bring back a village just cleared
  const s = Game.state(); s.seen = Date.now(); store.set(SAVE, JSON.stringify(s)); }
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
let fb = null, user = null, acctState = 'local';
let verifyUntil = 0, verifyTimer = 0; // resend-confirmation wait (renderAcct reads it from the start)
// a Google name can be long and an e-mail account's name is set a moment after it is made: never show or save the whole address
const displayName = u => String(u.displayName || (u.email || '').split('@')[0] || 'Player').slice(0, 32);

function renderAcct() {
  const txt = $('#acctTxt'), btn = $('#acctBtn');
  if (user) {
    txt.textContent = t(acctState === 'syncing' ? 'acct.syncing' : acctState === 'err' ? 'acct.err' : acctState === 'full' ? 'acct.full' : 'acct.cloud', { name: displayName(user) });
    btn.textContent = t('acct.logout');
  } else { txt.textContent = t('acct.local'); btn.textContent = t('acct.login'); }
  const pw = !!user && hasPassword(user);
  // a username account adds an e-mail; an e-mail account (or one that added one) can change it; Google manages its own
  $('#acctMore').hidden = !user; $('#pwBtn').hidden = !pw; $('#mailBtn').hidden = !pw;
  $('#mailBtn').textContent = t(user && isNameOnly(user) ? 'acct.mail' : 'acct.mail2');
  $('#delBtn').hidden = !user;
  const unv = unverified(user);
  $('#verifyNote').hidden = !unv; if (unv) $('#verifyT').textContent = t('verify.note', { e: user.email });
  verifyLabel();
}
// a username/e-mail account (not Google) has a password; a username one has no real e-mail to send a reset link to
const hasPassword = u => (u.providerData || []).some(p => p.providerId === 'password');
const isNameOnly = u => (u.email || '').endsWith(USER_DOMAIN);
// an e-mail account whose owner hasn't clicked the confirmation link yet (added and changed addresses are confirmed already)
const unverified = u => !!u && hasPassword(u) && !isNameOnly(u) && !u.emailVerified;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const setAcct = s => { acctState = s; renderAcct(); };
renderAcct();

const dlg = $('#auth');
function showAuth() { $('#cfgNote').hidden = configured; $('#gBtn').disabled = !configured; $('#uSubmit').disabled = !configured; dlg.hidden = false; $('#gBtn').focus(); }
function hideAuth() { dlg.hidden = true; $('#uErr').textContent = ''; $('#uMsg').textContent = ''; $('#uPass').value = ''; showPass(false); } // never leave a password sitting in the page

// an eye button shows what was typed; it goes back to dots whenever the form is sent or put away
function eye(b, on) {
  const inp = $('#' + b.getAttribute('aria-controls')); inp.type = on ? 'text' : 'password';
  b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', t(on ? 'auth.hide' : 'auth.show')); b.title = t(on ? 'auth.hide' : 'auth.show');
}
const eyes = () => document.querySelectorAll('button.eye[aria-controls]');
const showPass = on => eye($('#uEye'), on);
for (const b of eyes()) { b.addEventListener('click', () => { const inp = $('#' + b.getAttribute('aria-controls')); eye(b, inp.type === 'password'); inp.focus(); }); eye(b, false); }
// common passwords that are guessed first: refused when making a new account
const WEAK = new Set(['12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', '88888888', '66666666', '12341234', '11223344',
  'password', 'password1', 'passw0rd', 'qwertyui', 'qwerty123', 'abcd1234', 'abc12345', 'a1234567', 'iloveyou', 'asdfghjk', 'zxcvbnm1', '1q2w3e4r', 'qwer1234', 'aa123456']);
const weakPass = (p, name) => WEAK.has(p.toLowerCase()) || /^(.)\1+$/.test(p) || p.toLowerCase().includes(name.toLowerCase());
dlg.addEventListener('keydown', e => { if (e.key === 'Escape') hideAuth(); });

let quitting = false;
async function signOutNow(again) {
  if (quitting) return; quitting = true;
  const btns = [$('#acctBtn'), $('#swBtn')]; for (const b of btns) b.disabled = true;
  const done = () => { quitting = false; leaving = false; for (const b of btns) b.disabled = false; };
  if (!(await pushCloud(true))) { done(); askQuit(again); return; } // the cloud doesn't have the latest save
  leaving = true;
  try { await fb.signOut(fb.auth); } catch (e) { done(); Game.toast(t('pw.fail')); return; }
  store.set(SAVE, null); store.set(OWNER, null); store.set(GUEST, again ? null : '1'); // not a guest: the sign-in screen shows after the reload
  location.reload();
}
// The latest progress isn't in the cloud (quota used up, offline...). Staying is the safe choice; leaving anyway
// clears this device's village like any sign-out, so what wasn't synced is lost.
const quitDlg = $('#quitDlg');
let quitAgain = false;
function askQuit(again) {
  quitAgain = again;
  $('#quitD').textContent = t('quit.sub') + ' ' + (lastSync ? t('quit.last', { t: new Date(lastSync).toLocaleString(lang()) }) : t('quit.never'));
  $('#quitGo').textContent = t(again ? 'quit.goSw' : 'quit.go');
  quitDlg.hidden = false; $('#quitStay').focus();
}
const closeQuit = () => { quitDlg.hidden = true; };
$('#quitStay').addEventListener('click', closeQuit);
quitDlg.addEventListener('keydown', e => { if (e.key === 'Escape') closeQuit(); });
quitDlg.addEventListener('pointerdown', e => { if (e.target === quitDlg) closeQuit(); });
$('#quitGo').addEventListener('click', async () => {
  if (!user || !fb) return closeQuit();
  $('#quitGo').disabled = true; leaving = true;
  try { await fb.signOut(fb.auth); } catch (e) { leaving = false; $('#quitGo').disabled = false; closeQuit(); Game.toast(t('pw.fail')); return; }
  store.set(SAVE, null); store.set(OWNER, null); store.set(GUEST, quitAgain ? null : '1');
  location.reload();
});
$('#acctBtn').addEventListener('click', () => { if (!user) showAuth(); else signOutNow(false); });
$('#swBtn').addEventListener('click', () => { if (user) signOutNow(true); });
$('#guest').addEventListener('click', () => { store.set(GUEST, '1'); hideAuth(); offlineOnce(localSeen); });

let mode = 'in';
function setMode(m) {
  mode = m;
  for (const b of document.querySelectorAll('.seg button')) b.classList.toggle('on', b.dataset.m === m);
  $('#uSubmit').textContent = t(m === 'in' ? 'auth.in' : 'auth.up');
  $('#uPass').autocomplete = m === 'in' ? 'current-password' : 'new-password';
  $('#uPass').placeholder = t(m === 'in' ? 'auth.passPhIn' : 'auth.passPh');
}
for (const b of document.querySelectorAll('.seg button')) b.addEventListener('click', () => setMode(b.dataset.m));
setMode('in');

function authError(e) {
  const c = (e && e.code) || '';
  const map = { 'auth/email-already-in-use': 'auth.e.taken', 'auth/invalid-credential': 'auth.e.wrong', 'auth/wrong-password': 'auth.e.wrong',
    'auth/user-not-found': 'auth.e.wrong', 'auth/invalid-login-credentials': 'auth.e.wrong', 'auth/weak-password': 'auth.e.pass', 'auth/password-does-not-meet-requirements': 'auth.e.pass', 'auth/too-many-requests': 'auth.e.many',
    'auth/network-request-failed': 'auth.e.net', 'auth/unauthorized-domain': 'auth.e.domain', 'auth/popup-closed-by-user': 'auth.e.popup',
    'auth/cancelled-popup-request': 'auth.e.popup', 'auth/invalid-email': 'auth.e.email' };
  $('#uMsg').textContent = '';
  $('#uErr').textContent = map[c] ? t(map[c]) : t('auth.e.other', { c: c || String(e) });
}

// forgot password: Firebase e-mails a reset link. A username account has no real e-mail, unless one was added.
// The reply is the same whether or not the address has an account, so it can't be used to find out who plays.
$('#forgot').addEventListener('click', async () => {
  if (!fb) return;
  const v = $('#uName').value.trim();
  $('#uErr').textContent = ''; $('#uMsg').textContent = '';
  if (!v) { $('#uErr').textContent = t('auth.resetNeed'); $('#uName').focus(); return; }
  if (!v.includes('@')) { $('#uErr').textContent = t('auth.resetName'); $('#uName').focus(); return; }
  if (!EMAIL.test(v)) { $('#uErr').textContent = t('auth.e.email'); $('#uName').focus(); return; }
  $('#forgot').disabled = true;
  try { await fb.sendPasswordResetEmail(fb.auth, v); sentReset(v); }
  catch (e) { if (e.code === 'auth/user-not-found') sentReset(v); else authError(e); }
  finally { forgotLabel(); }
});
// one reset e-mail a minute, so a few impatient taps don't fill the inbox
let forgotUntil = 0, forgotTimer = 0;
function sentReset(v) {
  $('#uMsg').textContent = t('auth.resetSent', { e: v });
  forgotUntil = Date.now() + 60000; clearInterval(forgotTimer); forgotTimer = setInterval(forgotLabel, 1000);
}
function forgotLabel() {
  const s = Math.ceil((forgotUntil - Date.now()) / 1000), b = $('#forgot');
  if (s > 0) { b.disabled = true; b.textContent = t('auth.forgotWait', { s }); return; }
  clearInterval(forgotTimer); b.disabled = false; b.textContent = t('auth.forgot');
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
  const raw = $('#uName').value.trim(), pass = $('#uPass').value, byMail = raw.includes('@');
  if (byMail ? !EMAIL.test(raw) : !/^[A-Za-z0-9_]{3,16}$/.test(raw)) { $('#uErr').textContent = t(byMail ? 'auth.e.email' : 'auth.e.name'); $('#uName').focus(); return; }
  // an e-mail account shows the part before the @ as its name (letters, digits and _ only)
  const name = byMail ? raw.split('@')[0].replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) || 'Player' : raw;
  // new accounts need 8 or more characters and nothing easily guessed; older accounts made with 6 still sign in
  if (!pass || (mode === 'up' && pass.length < 8)) { $('#uErr').textContent = t('auth.e.pass'); $('#uPass').focus(); return; }
  if (mode === 'up' && weakPass(pass, name)) { $('#uErr').textContent = t('auth.e.weak'); $('#uPass').focus(); return; }
  showPass(false);
  const email = byMail ? raw : name.toLowerCase() + USER_DOMAIN;
  $('#uSubmit').disabled = true; $('#uErr').textContent = ''; $('#uMsg').textContent = '';
  try {
    if (mode === 'up') {
      const cred = await fb.createUserWithEmailAndPassword(fb.auth, email, pass);
      await fb.updateProfile(cred.user, { displayName: name });
      if (byMail) sendVerify(cred.user); // the player can play now; the address is confirmed when they click the link
      renderAcct();
    } else await fb.signInWithEmailAndPassword(fb.auth, email, pass);
  } catch (err) { authError(err); }
  finally { $('#uSubmit').disabled = false; }
});

/* ---------- confirming an e-mail account's address ---------- */
// Until then anyone could have typed someone else's address, and a reset e-mail may not reach the player.
// Play is never blocked: Settings shows a note with a resend button (one a minute).
async function sendVerify(u) {
  try {
    await fb.sendEmailVerification(u);
    Game.toast(t('verify.sentT'), t('verify.sent', { e: u.email }));
    verifyUntil = Date.now() + 60000; clearInterval(verifyTimer); verifyTimer = setInterval(verifyLabel, 1000);
  } catch (e) { Game.toast(t(e.code === 'auth/too-many-requests' ? 'auth.e.many' : e.code === 'auth/network-request-failed' ? 'auth.e.net' : 'pw.fail')); }
  verifyLabel();
}
function verifyLabel() {
  const s = Math.ceil((verifyUntil - Date.now()) / 1000), b = $('#verifyBtn');
  if (s > 0) { b.disabled = true; b.textContent = t('auth.forgotWait', { s }); return; }
  clearInterval(verifyTimer); b.disabled = false; b.textContent = t('verify.send');
}
$('#verifyBtn').addEventListener('click', () => { if (user && fb) { $('#verifyBtn').disabled = true; sendVerify(user); } });
// The link is clicked in the mail app, so look again when the player comes back or opens Settings.
let checking = false;
async function checkVerified() {
  if (!fb || !unverified(user) || checking) return;
  checking = true;
  try { await fb.reload(user); if (user && user.emailVerified) { renderAcct(); Game.toast(t('verify.done')); } }
  catch (e) { /* offline: try again next time */ }
  finally { checking = false; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVerified(); });
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-open="settings"]')) checkVerified(); });

/* ---------- account dialog: change password, add an e-mail, delete the account ---------- */
// All ask for the current password first (a Google account signs in to Google again): Firebase wants a fresh sign-in.
const ad = $('#acctDlg');
let adKind = '';
function openAcct(kind) {
  if (!user || !fb) return;
  adKind = kind;
  const del = kind === 'del', nm = kind === 'name', g = del && !hasPassword(user); // a Google account has no password to type
  const swap = kind === 'mail' && !isNameOnly(user); // already has an e-mail: change it
  $('#adT').textContent = t({ pw: 'pw.title', del: 'del.title', name: 'name.title', mail: swap ? 'mail.title2' : 'mail.title' }[kind]);
  $('#adSub').textContent = kind === 'pw' ? '' : t({ del: 'del.sub', name: 'name.sub', mail: swap ? 'mail.sub2' : 'mail.sub' }[kind]); $('#adSub').hidden = kind === 'pw';
  $('#adMail').hidden = kind !== 'mail'; $('#adNewW').hidden = kind !== 'pw'; $('#adDelW').hidden = !del; $('#adNameW').hidden = !nm;
  $('#adCurW').hidden = g || nm; // a new name needs no password
  $('#adSure').checked = false;
  $('#adGo').textContent = t(kind === 'pw' ? 'pw.save' : del ? (g ? 'del.goG' : 'del.go') : nm ? 'name.save' : 'mail.send');
  $('#adGo').classList.toggle('danger', del); $('#adGo').disabled = false; $('#adGo').hidden = false;
  for (const id of ['adEmail', 'adCur', 'adNew', 'adNew2']) $('#' + id).value = '';
  $('#adName').value = nm ? displayName(user) : '';
  $('#adErr').textContent = ''; $('#adMsg').textContent = '';
  for (const b of ad.querySelectorAll('.eye')) eye(b, false);
  ad.hidden = false; $(kind === 'mail' ? '#adEmail' : nm ? '#adName' : g ? '#adSure' : '#adCur').focus();
  if (nm) $('#adName').select();
}
function closeAcct() { ad.hidden = true; for (const id of ['adCur', 'adNew', 'adNew2']) $('#' + id).value = ''; for (const b of ad.querySelectorAll('.eye')) eye(b, false); }
$('#pwBtn').addEventListener('click', () => openAcct('pw'));
$('#nameBtn').addEventListener('click', () => openAcct('name'));
$('#mailBtn').addEventListener('click', () => openAcct('mail'));
$('#delBtn').addEventListener('click', () => openAcct('del'));
$('#adX').addEventListener('click', closeAcct);
ad.addEventListener('keydown', e => { if (e.key === 'Escape') closeAcct(); });
ad.addEventListener('pointerdown', e => { if (e.target === ad) closeAcct(); });
const adErr = k => { $('#adMsg').textContent = ''; $('#adErr').textContent = t(k); };
$('#adForm').addEventListener('input', () => { $('#adErr').textContent = ''; }); // an old complaint goes once the player starts fixing it
const reauthErr = e => { const c = (e && e.code) || '';
  return ['auth/invalid-credential', 'auth/wrong-password', 'auth/invalid-login-credentials'].includes(c) ? 'pw.wrong' : c === 'auth/user-mismatch' ? 'del.other'
    : c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request' ? 'auth.e.popup' : c === 'auth/popup-blocked' ? 'del.popup'
    : c === 'auth/too-many-requests' ? 'auth.e.many' : c === 'auth/network-request-failed' ? 'auth.e.net' : 'pw.fail'; };
// gives up on a cloud call that hasn't answered in this long
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'timeout' })), ms))]);

// Delete the account: its cloud save first (the rules let only its owner do that), then the account itself,
// then this device's copy. Nothing can bring it back.
async function deleteAcct() {
  const g = !hasPassword(user), cur = $('#adCur').value;
  if (!$('#adSure').checked) { adErr('del.needSure'); $('#adSure').focus(); return; }
  if (!g && !cur) { adErr('pw.needCur'); $('#adCur').focus(); return; }
  for (const b of ad.querySelectorAll('.eye')) eye(b, false);
  $('#adGo').disabled = true; $('#adErr').textContent = ''; $('#adMsg').textContent = '';
  try {
    if (g) await fb.reauthenticateWithPopup(user, new fb.GoogleAuthProvider());
    else await fb.reauthenticateWithCredential(user, fb.EmailAuthProvider.credential(user.email, cur));
  } catch (err) {
    $('#adGo').disabled = false; adErr(reauthErr(err));
    if (!g) { $('#adCur').value = ''; $('#adCur').focus(); } return;
  }
  leaving = true; // stop saving: a late save would bring the cloud copy back
  try {
    if (inFlight) await settle(inFlight);
    await within(fb.deleteDoc(fb.doc(fb.db, 'saves', user.uid)), CLOUD_WAIT);
    await within(fb.deleteUser(user), CLOUD_WAIT);
  } catch (err) {
    console.warn('delete account failed', err);
    leaving = false; $('#adGo').disabled = false;
    adErr(err.code === 'auth/network-request-failed' ? 'auth.e.net' : err.code === 'auth/requires-recent-login' ? 'pw.fail' : 'del.cloud'); return;
  }
  store.set(SAVE, null); store.set(OWNER, null); store.set(GUEST, null); store.set(BYE, '1');
  location.reload();
}
// The name shown in the game and on the save. Signing in still uses the username or e-mail.
async function rename() {
  const v = $('#adName').value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, '').trim().replace(/\s+/g, ' ');
  if (!v || [...v].length > 16) { adErr('name.e'); $('#adName').focus(); return; }
  if (v === displayName(user)) { adErr('name.same'); $('#adName').focus(); return; }
  $('#adGo').disabled = true; $('#adErr').textContent = '';
  try { await within(fb.updateProfile(user, { displayName: v }), CLOUD_WAIT); }
  catch (err) { adErr(err.code === 'auth/network-request-failed' || err.code === 'timeout' ? 'auth.e.net' : 'pw.fail'); return; }
  finally { $('#adGo').disabled = false; }
  closeAcct(); renderAcct(); Game.toast(t('name.done'));
  pushCloud(); // the save carries the name too
}
$('#adForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!user || !fb) return;
  if (adKind === 'del') { await deleteAcct(); return; }
  if (adKind === 'name') { await rename(); return; }
  const cur = $('#adCur').value, nw = $('#adNew').value, nw2 = $('#adNew2').value, mail = $('#adEmail').value.trim();
  if (adKind === 'mail' && !EMAIL.test(mail)) { adErr('auth.e.email'); $('#adEmail').focus(); return; }
  if (adKind === 'mail' && mail.toLowerCase() === (user.email || '').toLowerCase()) { adErr('mail.same'); $('#adEmail').focus(); return; }
  if (!cur) { adErr('pw.needCur'); $('#adCur').focus(); return; }
  if (adKind === 'pw') {
    if (nw.length < 8) { adErr('auth.e.pass'); $('#adNew').focus(); return; }
    if (weakPass(nw, displayName(user))) { adErr('auth.e.weak'); $('#adNew').focus(); return; }
    if (nw === cur) { adErr('pw.same'); $('#adNew').focus(); return; }
    if (nw2 !== nw) { adErr(nw2 ? 'pw.mismatch' : 'pw.needAgain'); $('#adNew2').value = ''; $('#adNew2').focus(); return; } // typed twice, so a typo can't lock the player out
  }
  for (const b of ad.querySelectorAll('.eye')) eye(b, false);
  $('#adGo').disabled = true; $('#adErr').textContent = ''; $('#adMsg').textContent = '';
  try {
    await fb.reauthenticateWithCredential(user, fb.EmailAuthProvider.credential(user.email, cur));
  } catch (err) {
    $('#adGo').disabled = false; adErr(reauthErr(err));
    $('#adCur').value = ''; $('#adCur').focus(); return;
  }
  try {
    if (adKind === 'pw') {
      await fb.updatePassword(user, nw);
      closeAcct(); Game.toast(t('pw.done'));
    } else {
      // the address only changes once its owner clicks the link in the e-mail
      await fb.verifyBeforeUpdateEmail(user, mail);
      $('#adCur').value = ''; $('#adMsg').textContent = t('mail.sent', { e: mail }); $('#adGo').hidden = true;
    }
  } catch (err) {
    adErr(err.code === 'auth/email-already-in-use' ? 'mail.inUse' : err.code === 'auth/invalid-email' || err.code === 'auth/invalid-new-email' ? 'auth.e.email'
      : err.code === 'auth/weak-password' || err.code === 'auth/password-does-not-meet-requirements' ? 'auth.e.pass' : err.code === 'auth/network-request-failed' ? 'auth.e.net' : 'pw.fail');
  } finally { $('#adGo').disabled = false; }
});
/* ---------- notices ---------- */
// One strip near the bottom of the screen. Cloud trouble comes first; otherwise an announcement.
// Announcements live in notice.json on the game's own site, not in Firebase, so they still show
// when the Firebase quota is used up. A closed one stays closed until its id changes.
const NOTICE_SEEN = 'yunzhi-notice';
const notices = {};
function showNotice(k, title, text) { notices[k] = { title, text }; drawNotice(); }
function hideNotice(k) { delete notices[k]; drawNotice(); }
function drawNotice() {
  const n = notices.cloud || notices.news, el = $('#notice');
  el.hidden = !n;
  if (n) { $('#noticeT').textContent = n.title; $('#noticeD').textContent = n.text; }
}
$('#noticeX').addEventListener('click', () => {
  if (notices.cloud) delete notices.cloud;
  else if (notices.news) { store.set(NOTICE_SEEN, notices.news.id); delete notices.news; }
  drawNotice();
});
const pickLang = o => (o && typeof o === 'object' ? o[lang()] ?? o[lang().split('-')[0]] ?? o.en ?? Object.values(o)[0] : o);
let news = null;
function showNews() {
  const n = news, ok = n && n.show && typeof n.id === 'string' && store.get(NOTICE_SEEN) !== n.id && !(n.until && Date.now() > Date.parse(n.until));
  if (!ok) { hideNotice('news'); return; }
  const text = String(pickLang(n.text) || '').slice(0, 400);
  if (!text) { hideNotice('news'); return; }
  notices.news = { id: n.id, title: String(pickLang(n.title) || t('newsT')).slice(0, 60), text }; drawNotice();
}
async function loadNews() {
  try { const r = await fetch('notice.json?t=' + Date.now(), { cache: 'no-store' }); news = r.ok ? await r.json() : null; } catch (e) { news = null; }
  showNews();
}
loadNews(); setInterval(loadNews, 10 * 60 * 1000);
onLang(() => { showNews(); if (cloudTrouble) { const k = cloudTrouble; cloudTrouble = ''; trouble(k); } });

/* ---------- cloud save ---------- */
// When the cloud can't take a save (the free plan's daily quota is used up, the network is down, Firebase is
// having trouble) the village keeps saving on this device and the player is told so, once. Firestore keeps
// a write it couldn't send and retries it by itself, so only one is ever in flight: later changes wait for it.
const CLOUD_WAIT = 20000; // a save that hasn't gone through in this long counts as stuck
let inFlight = null, cloudTrouble = '', lastSync = 0;
function trouble(kind) {
  if (cloudTrouble === kind) return;
  cloudTrouble = kind; setAcct(kind === 'full' ? 'full' : 'err');
  showNotice('cloud', t('cloudT'), t(kind === 'full' ? 'cloudFullD' : kind === 'offline' ? 'cloudOffD' : 'cloudErrD'));
}
function recovered() {
  if (acctState !== 'cloud') setAcct('cloud');
  if (!cloudTrouble) return;
  cloudTrouble = ''; hideNotice('cloud'); Game.toast(t('cloudBack'));
}
const why = e => (e && e.code === 'resource-exhausted' ? 'full' : !navigator.onLine ? 'offline' : 'err');
// resolves true once the cloud has this save, false if it is not there yet (it may still arrive later)
function pushCloud(now = false) {
  if (!user || !fb || !ready || leaving) return Promise.resolve(false);
  if (inFlight) { cloudDirty = true; return now ? settle(inFlight) : Promise.resolve(false); }
  const s = Game.state(); s.seen = Date.now();
  cloudDirty = false; // this write carries every change so far
  const w = fb.setDoc(fb.doc(fb.db, 'saves', user.uid), { state: JSON.stringify(s), name: displayName(user), updatedAt: fb.serverTimestamp() });
  inFlight = w;
  w.then(() => { inFlight = null; lastSync = Date.now(); recovered(); if (cloudDirty) { cloudDirty = false; pushCloud(); } },
    e => { inFlight = null; console.warn('cloud save failed', e); trouble(why(e)); cloudDirty = true; });
  return settle(w);
}
function settle(w) {
  let timer;
  const late = new Promise(r => { timer = setTimeout(() => { trouble(why()); r(false); }, CLOUD_WAIT); });
  return Promise.race([w.then(() => true, () => false), late]).finally(() => clearTimeout(timer));
}

// Until the account's cloud village has been read (and, if need be, the player has chosen which village to
// keep) nothing is saved to the cloud, so this device can't overwrite a newer village by accident.
let ready = false, pulling = false;
const played = s => (s.total || 0) > 0 || (s.lv || 1) > 1;
async function pullCloud(u) {
  if (pulling) return; pulling = true; ready = false;
  setAcct('syncing');
  const owner = store.get(OWNER);
  try {
    const snap = await fb.getDoc(fb.doc(fb.db, 'saves', u.uid));
    if (u !== user) return; // signed out meanwhile
    if (snap.exists()) {
      const cs = JSON.parse(snap.data().state);
      // keep this device's save if it already belongs to this account and is newer
      if (owner === u.uid && localSeen && localSeen > (cs.seen || 0)) offlineOnce(localSeen);
      // a guest's village and the account's village: the player picks one, the other is replaced
      else if (!owner && played(Game.state()) && (await pickVillage(Game.state(), cs)) === 'local') offlineOnce(localSeen); // saved to the cloud just below
      else { Game.adopt(cs); offlineOnce(cs.seen); Game.toast(t('loaded')); }
    } else {
      if (owner && owner !== u.uid) Game.adopt(null); // another account's progress stays with that account
      offlineOnce(localSeen);
    }
    store.set(OWNER, u.uid); ready = true;
    await pushCloud();
  } catch (e) { console.warn('cloud load failed', e); trouble(why(e)); offlineOnce(localSeen); }
  finally { pulling = false; }
}
function pickVillage(mine, cs) {
  const box = $('#pickDlg'), info = s => t('pick.info', { lv: s.lv || 1, coins: s.coins ?? 0 });
  $('#pickLocalI').textContent = info(mine); $('#pickCloudI').textContent = info(cs);
  box.hidden = false; $('#pickCloud').focus();
  return new Promise(res => {
    const go = k => { box.hidden = true; res(k); };
    $('#pickLocal').onclick = () => go('local'); $('#pickCloud').onclick = () => go('cloud');
  });
}

setInterval(() => {
  if (user && !ready && !pulling) pullCloud(user); // the first read failed: try again
  else if (user && cloudDirty && !inFlight) { cloudDirty = false; pushCloud(); }
}, 30000);
addEventListener('online', () => { if (user && !ready && !pulling) pullCloud(user); else if (user && cloudTrouble) pushCloud(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { saveLocal(); pushCloud(); } });
// while the player is in another tab, the cloud on the tab dozes off and the title calls them back
const favicon = $('#favicon');
document.addEventListener('visibilitychange', () => {
  const away = document.visibilityState === 'hidden';
  favicon.href = away ? 'icons/favicon-sleep.svg' : 'icons/favicon.svg';
  document.title = t(away ? 'tabAway' : 'title');
});

async function initFirebase() {
  const [app, auth, fs] = await Promise.all([
    import(/* @vite-ignore */ SDK + 'firebase-app.js'), import(/* @vite-ignore */ SDK + 'firebase-auth.js'),
    import(/* @vite-ignore */ SDK + 'firebase-firestore.js')]);
  const a = app.initializeApp(firebaseConfig);
  fb = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
  fb.auth.languageCode = lang();
  fb.getRedirectResult(fb.auth).catch(authError);
  fb.onAuthStateChanged(fb.auth, authChanged);
}
function authChanged(u) {
  const was = user;
  user = u; ready = false;
  if (u) { store.set(GUEST, null); hideAuth(); pullCloud(u); }
  // signed out without asking: the password was changed elsewhere or an e-mail was added
  else if (was && !leaving) { renderAcct(); showAuth(); $('#uMsg').textContent = t('auth.kicked'); }
  else {
    renderAcct();
    if (store.get(GUEST) !== '1') showAuth(); else offlineOnce(localSeen);
    if (store.get(BYE)) { store.set(BYE, null); showAuth(); $('#uMsg').textContent = t('auth.bye'); } // the account was just deleted
  }
}

if (configured) initFirebase().catch(e => { console.warn('Firebase failed to load', e); offlineOnce(localSeen); });
else { offlineOnce(localSeen); if (store.get(GUEST) !== '1') showAuth(); }
