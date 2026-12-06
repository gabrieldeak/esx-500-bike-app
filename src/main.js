// ESX 500 Programs — shared app code.
// Uses @capacitor-community/bluetooth-le: native Bluetooth inside the iPad/Android app,
// Web Bluetooth in Chrome / Bluefy.
import { BleClient } from '@capacitor-community/bluetooth-le';
import { Capacitor } from '@capacitor/core';
import { buildFit } from './fit.js';

const $ = (id) => document.getElementById(id);

// ---- Programs: 16 segments, relative intensity 1..8 (copied from the console icons) ----
const P = {
  P1: [4,4,6,4,4,6,4,4,6,4,4,6,4,4,6,4],  P2: [2,3,4,6,2,3,4,6,2,3,4,6,2,3,4,6],
  P3: [7,4,3,2,7,4,3,2,7,4,3,2,7,4,3,2],  P4: [1,2,3,4,5,6,7,8,8,7,6,5,4,3,2,1],
  P5: [1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8],  P6: [1,2,3,5,7,5,3,2,1,2,3,5,7,5,3,1],
  P7: [2,3,4,5,6,7,7,7,7,7,7,6,5,4,3,2],  P8: [8,3,2,2,8,3,2,2,8,3,2,2,8,3,2,2],
  P9: [1,1,2,2,3,4,5,6,6,7,7,8,8,8,7,6],  P10:[2,3,5,7,7,6,5,6,7,8,7,6,5,4,3,2],
  P11:[4,6,4,6,4,6,4,6,4,6,4,6,4,6,4,6],  P12:[1,8,1,1,8,1,1,8,1,1,8,1,1,8,1,1],
};
const NSEG = 16;

// ---- Bike protocol (Sportstech EW-BK, as used by qdomyos-zwift) ----
const SVC = '0000fff0-0000-1000-8000-00805f9b34fb';
const RX  = '0000fff1-0000-1000-8000-00805f9b34fb';
const TX  = '0000fff2-0000-1000-8000-00805f9b34fb';
const INIT = [
  [0xf2,0xc0,0x00,0],
  [0xf2,0xc1,0x05,0x01,0xff,0xff,0xff,0xff,0],
  [0xf2,0xc4,0x0d,0,0,0,0,0,0,0,0,0,0,0xff,0xff,0xff,0],
  [0xf2,0xc3,0x07,0x01,0,0,0,0,0xff,0xff,0],
];
const frame = (b) => { const a = Uint8Array.from(b); a[a.length-1] = b.slice(0,-1).reduce((x,y)=>x+y,0) & 255; return a; };
const hx = (a) => Array.from(a, (b) => b.toString(16).padStart(2,'0')).join(' ');
const clampLvl = (n) => Math.max(0, Math.min(23, Math.round(+n || 0)));

let deviceId = null, busy = false, poll = null, level = 0, mode = 1;
let sel = 'P4', run = null, timer = null, wake = null;
let cur = null;   // latest bike readings, for recording

// ---- Saved settings (per device, optional) ----
const store = {
  get(k, d) { try { const v = localStorage.getItem('esx500.' + k); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('esx500.' + k, v); } catch {} },
};
sel = P[store.get('prog', 'P4')] ? store.get('prog', 'P4') : 'P4';
$('dur').value = store.get('dur', '20');
$('lo').value = store.get('lo', '1');
$('hi').value = store.get('hi', '10');

function log(s) {
  const l = $('log');
  l.textContent = (new Date().toLocaleTimeString() + '  ' + s + '\n' + l.textContent).slice(0, 8000);
}

async function send(bytes, quiet) {
  if (!deviceId) return;
  const f = frame(bytes);
  try {
    await BleClient.write(deviceId, SVC, TX, new DataView(f.buffer));
    if (!quiet) log('>> ' + hx(f));
  } catch (e) { log('write failed: ' + (e.message || e)); }
}
const pollFrame = () => [0xf2,0xc3,0x07,mode,clampLvl(level),0,0,0,0xff,0xff,0];

function setConn(on, text) {
  const c = $('conn'); c.textContent = '';
  const d = document.createElement('span'); d.className = 'dot' + (on ? ' on' : ''); c.append(d, text);
  $('connect').textContent = on ? 'Disconnect' : 'Connect bike';
  $('connect').classList.toggle('sec', on);   // once connected, Disconnect must not be the loudest button
  $('tset').disabled = !on;
  $('start').disabled = !on || !!run;
}

function onPacket(dv) {
  const v = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
  if (v.length !== 20) { log('<< ' + hx(v)); return; }
  $('spd').textContent = (((v[12] << 8) | v[13]) / 10).toFixed(1);
  $('pow').textContent = (v[9] << 8) | v[10];
  const h = hrNow(v[11]);
  $('hr').textContent = h || '–';
  $('blev').textContent = v[15];
  $('cad').textContent = v[17];
  cur = { at: Date.now(), p: (v[9] << 8) | v[10], c: v[17], s: ((v[12] << 8) | v[13]) / 10, h, kcal: (v[7] << 8) | v[8] };
}

function onDisconnected() {
  clearInterval(poll); poll = null; deviceId = null;
  setConn(false, 'Disconnected');
  log('bike disconnected');
}

async function connect() {
  if (deviceId) { try { await BleClient.disconnect(deviceId); } catch {} onDisconnected(); return; }
  try {
    await BleClient.initialize({ androidNeverForLocation: true });
    const dev = await BleClient.requestDevice({ namePrefix: 'EW-BK', optionalServices: [SVC] });
    setConn(false, 'Connecting…');
    await BleClient.connect(dev.deviceId, onDisconnected);
    deviceId = dev.deviceId;
    await BleClient.startNotifications(deviceId, SVC, RX, onPacket);
    mode = 1;
    for (const b of INIT) { await send(b); await new Promise((r) => setTimeout(r, 300)); }
    mode = 4; level = run ? level : 0;
    poll = setInterval(async () => {
      if (busy || !deviceId) return;
      busy = true; await send(pollFrame(), true); busy = false;
    }, 250);
    setConn(true, 'Connected to ' + (dev.name || 'bike'));
  } catch (e) {
    deviceId = null;
    const msg = String(e.message || e);
    setConn(false, /not available|unsupported|globally disabled|not supported/i.test(msg)
      ? 'Bluetooth isn\'t available here — use Chrome on Android, Bluefy on iPad, or the iPad app'
      : 'Not connected: ' + msg);
  }
}

// ---- Heart rate strap (standard Heart Rate service, e.g. Garmin HRM 200) ----
const HRS = '0000180d-0000-1000-8000-00805f9b34fb';
const HRM = '00002a37-0000-1000-8000-00805f9b34fb';
const HR_TIP = 'Strap not found? Wet the two pads and wear it snug so it wakes up. Close other fitness apps, ' +
  'turn off Bluetooth on other phones or tablets that used it, and don\'t pair it in the system Bluetooth settings.';
let hrDev = null, hrUp = false, hrWanted = false, strapHr = 0, strapAt = 0;
// Strap value while it is fresh, otherwise the bike's hand-grip value.
const hrNow = (bikeHr) => (Date.now() - strapAt < 3000 ? strapHr : bikeHr);

function onHr(dv) {
  strapHr = dv.getUint8(0) & 1 ? dv.getUint16(1, true) : dv.getUint8(1);   // flags bit 0: 16-bit value
  strapAt = Date.now();
  $('hr').textContent = strapHr || '–';
}
function showHr(text) {
  const b = $('hrconnect'), verb = hrWanted ? 'Disconnect' : 'Connect';
  b.innerHTML = verb + ' HR<span class="wide"> strap</span>';
  b.setAttribute('aria-label', verb + ' HR strap');
  $('hrmsg').textContent = text;
}
async function hrStart() {
  await BleClient.connect(hrDev, onHrLost, { timeout: 8000 });
  await BleClient.startNotifications(hrDev, HRS, HRM, onHr);
  hrUp = true;
}
async function onHrLost() {
  hrUp = false; strapAt = 0;
  if (!hrWanted) return;
  showHr('Heart rate strap lost. Reconnecting… (using the bike\'s hand grips meanwhile)');
  log('HR strap disconnected, reconnecting');
  while (hrWanted && !hrUp) {
    try { await hrStart(); showHr('Heart rate strap reconnected.'); log('HR strap reconnected'); }
    catch { await new Promise((ok) => setTimeout(ok, 3000)); }
  }
}
$('hrconnect').onclick = async () => {
  if (hrWanted) {
    hrWanted = false;
    try { await BleClient.disconnect(hrDev); } catch {}
    hrUp = false; strapAt = 0; showHr(''); return;
  }
  try {
    await BleClient.initialize({ androidNeverForLocation: true });
    const dev = await BleClient.requestDevice({ services: [HRS] });
    hrDev = dev.deviceId; hrWanted = true;
    showHr('Connecting to the strap…');
    await hrStart();
    showHr('Heart rate from ' + (dev.name || 'strap') + '.');
  } catch (e) {
    hrWanted = false; hrUp = false;
    if (hrDev) { try { await BleClient.disconnect(hrDev); } catch {} }
    showHr(HR_TIP + (/cancel/i.test(String(e.message || e)) ? '' : ' (' + (e.message || e) + ')'));
  }
};

// ---- Levels and graph ----
function range() {
  const lo = clampLvl($('lo').value), hi = Math.max(lo, clampLvl($('hi').value));
  return [lo, hi];
}
const lvlFor = (v) => { const [lo, hi] = range(); return Math.round(lo + ((v - 1) / 7) * (hi - lo)); };
const segSecs = () => (+$('dur').value * 60) / NSEG;
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function mini(arr) {
  return '<svg viewBox="0 0 64 34" preserveAspectRatio="none" aria-hidden="true">' +
    arr.map((v, i) => `<rect x="${i*4+.5}" y="${34-v*4}" width="3" height="${v*4}" fill="currentColor"/>`).join('') + '</svg>';
}
$('grid').innerHTML = Object.keys(P).map((k) =>
  `<button class="prog" data-p="${k}" aria-pressed="${k === sel}"><b>${k}</b>${mini(P[k])}</button>`).join('');

const svg = $('prof');
function draw() {
  const W = svg.clientWidth, H = svg.clientHeight;
  if (!W || !H) return;
  const [, hi] = range();
  const scale = Math.max(12, hi);              // fixed floor so narrowing the range visibly squashes the shape
  const left = 26, top = 18, ch = H - top - 4, cw = (W - left) / NSEG, rh = ch / scale;
  const levels = P[sel].map(lvlFor);
  let out = '';
  // grid lines every 4 levels, labelled on the left
  for (let l = 0; l <= scale; l += 4) {
    const y = top + ch - l * rh;
    out += `<line x1="${left}" x2="${W}" y1="${y}" y2="${y}" stroke="#2a2f34" stroke-width="1"/>` +
           `<text x="${left - 6}" y="${y + 4}" fill="#6d757c" font-size="11" text-anchor="end">${l}</text>`;
  }
  levels.forEach((lv, i) => {
    const cur = run && i === run.seg, done = run && i < run.seg;
    const fill = cur ? '#e1251b' : done ? '#5d646b' : '#f2f4f5';
    const x = left + i * cw;
    for (let r = 0; r < lv; r++) {
      const y = top + ch - (r + 1) * rh;
      out += `<rect x="${x + cw*.12}" y="${y + Math.min(rh*.12, 1.5)}" width="${cw*.76}" height="${Math.max(1, rh - Math.min(rh*.24, 3))}" rx="1.5" fill="${fill}"/>`;
    }
    if (cw >= 16) out += `<text x="${x + cw/2}" y="${top + ch - lv*rh - 5}" fill="${cur ? '#e1251b' : '#98a1a9'}" font-size="11" text-anchor="middle">${lv}</text>`;
  });
  if (run) {
    const x = left + (run.seg + 1 - run.segLeft / segSecs()) * cw;
    out += `<line x1="${x}" x2="${x}" y1="${top}" y2="${top + ch}" stroke="#e1251b" stroke-width="2"/>`;
  }
  svg.innerHTML = out;
  svg.dataset.left = left; svg.dataset.cw = cw;
  $('pname').textContent = sel;
}
const ro = new ResizeObserver(draw); ro.observe(svg);

svg.addEventListener('click', (e) => {
  const r = svg.getBoundingClientRect();
  const i = Math.floor((e.clientX - r.left - +svg.dataset.left) / +svg.dataset.cw);
  if (i < 0 || i >= NSEG) return;
  const s = segSecs();
  $('peek').textContent = `Segment ${i + 1}: level ${lvlFor(P[sel][i])}, ${mmss(i * s)}–${mmss((i + 1) * s)}`;
});

// ---- Workout ----
function apply() {
  level = lvlFor(P[sel][run.seg]);
  $('tlev').textContent = level;
  $('seginfo').textContent = 'Segment ' + (run.seg + 1) + ' / ' + NSEG;
  log('segment ' + (run.seg + 1) + ' → level ' + level);
}
function tick() {
  if (!run || run.paused) return;
  record();
  run.segLeft -= 1;
  if (run.segLeft <= 0) {
    run.seg++;
    if (run.seg >= NSEG) { finish('Done — nice work'); return; }
    run.segLeft = segSecs(); apply();
  }
  $('tleft').textContent = mmss((NSEG - 1 - run.seg) * segSecs() + run.segLeft);
  draw();
}
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) wake = await navigator.wakeLock.request('screen');
    else if (!on && wake) { await wake.release(); wake = null; }
  } catch {}
}
function finish(msg) {
  if (run) saveRide(run.rec);
  clearInterval(timer); run = null;
  level = range()[0]; $('tlev').textContent = level;
  $('seginfo').textContent = msg; $('tleft').textContent = '--:--';
  $('start').disabled = !deviceId;
  for (const id of ['pause', 'skip', 'stop']) $(id).disabled = true;
  $('pause').textContent = 'Pause';
  keepAwake(false); draw();
}
$('start').onclick = () => {
  const last = loadRide();
  if (last && !last.uploaded && !last.saved && !confirm('Last ride not uploaded. Discard it?')) return;
  run = { seg: 0, segLeft: segSecs(), paused: false, rec: newRec() };
  apply(); $('tleft').textContent = mmss(NSEG * segSecs());
  $('start').disabled = true;
  for (const id of ['pause', 'skip', 'stop']) $(id).disabled = false;
  clearInterval(timer); timer = setInterval(tick, 1000);
  keepAwake(true); draw();
};
$('pause').onclick = () => {
  if (!run) return; run.paused = !run.paused;
  run.rec.events.push([Date.now(), run.paused ? 'stopAll' : 'start']);
  $('pause').textContent = run.paused ? 'Resume' : 'Pause';
};
$('skip').onclick = () => { if (run) { run.segLeft = 0.001; tick(); } };
$('stop').onclick = () => finish('Stopped');
$('connect').onclick = connect;
$('tset').onclick = () => { level = clampLvl($('tl').value); $('tlev').textContent = level; log('level → ' + level); };

$('grid').onclick = (e) => {
  const b = e.target.closest('.prog');
  if (!b || run) return;
  sel = b.dataset.p; store.set('prog', sel);
  for (const x of $('grid').children) x.setAttribute('aria-pressed', x.dataset.p === sel);
  $('peek').textContent = 'Tap a bar to see its level and time.';
  draw();
};
for (const id of ['lo', 'hi', 'dur']) {
  $(id).addEventListener('input', () => {
    store.set(id, $(id).value);
    if (run) apply();
    draw();
  });
}
document.addEventListener('visibilitychange', () => { if (run && document.visibilityState === 'visible') keepAwake(true); });

// ---- Ride recording and activity sync ----
const NATIVE = Capacitor.isNativePlatform();
const lastOf = (a) => a[a.length - 1];
const newRec = () => ({ start: Date.now(), prog: sel, samples: [], events: [], d: 0, kcal0: null, kcal: 0 });

function record() {
  const r = run.rec, now = Date.now(), last = lastOf(r.samples);
  // Seconds without a fresh packet (Bluetooth dropped) are left out, not filled with zeros.
  if (!deviceId || !cur || now - cur.at > 3000 || (last && now - last[0] < 900)) return;
  r.d += cur.s / 3.6;                      // the bike sends no distance: add up speed each second
  if (r.kcal0 == null) r.kcal0 = cur.kcal;
  r.kcal = Math.max(0, cur.kcal - r.kcal0);
  r.samples.push([now, cur.p, cur.c, cur.s, cur.h, Math.round(r.d * 10) / 10]);
}

let lastRide;
function loadRide() {
  if (lastRide === undefined) { try { lastRide = JSON.parse(localStorage.getItem('esx500.ride')); } catch { lastRide = null; } }
  return lastRide;
}
function putRide(r) {
  lastRide = r;
  try { localStorage.setItem('esx500.ride', JSON.stringify(r)); } catch (e) { log('could not store the ride: ' + (e.message || e)); }
  showRide();
}
function saveRide(rec) {
  if (rec.samples.length < 60) { log('ride under 60 s, not kept'); return; }
  putRide({ start: rec.start, kcal: rec.kcal, samples: rec.samples, events: rec.events,
    name: `ESX 500 · ${rec.prog} · ${Math.round(rec.samples.length / 60)} min`, uploaded: false, saved: false });
  rideMsg('');
}
const rideMsg = (t) => { $('ridemsg').textContent = t; };
function showRide() {
  const r = loadRide();
  $('ride').hidden = !r;
  if (!r) return;
  $('ridesum').textContent = `${r.name} · ${(lastOf(r.samples)[5] / 1000).toFixed(2)} km · ${new Date(r.start).toLocaleString()}`;
  $('upload').hidden = NATIVE;
  $('upload').disabled = !!r.uploaded;
  if (r.uploaded) {
    const m = $('ridemsg'); m.textContent = 'Uploaded to Strava ✓ ';
    if (r.activityId) {
      const a = document.createElement('a');
      a.href = 'https://www.strava.com/activities/' + r.activityId; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'View it';
      m.append(a);
    }
  }
}

$('savefit').onclick = async () => {
  const r = loadRide(); if (!r) return;
  const name = 'esx500-' + new Date(r.start).toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.fit';
  try {
    const file = new File([buildFit(r)], name, { type: 'application/octet-stream' });
    let shared = false;
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: r.name }); shared = true; }
      catch (e) { if (e.name === 'AbortError') throw e; }   // other share errors: fall back to a download
    }
    if (!shared) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    r.saved = true; putRide(r);
    if (!r.uploaded) rideMsg('FIT file saved. For Garmin, import it at connect.garmin.com → Import Data.');
  } catch (e) { if (e.name !== 'AbortError') rideMsg('Could not save the file: ' + (e.message || e)); }
};

// Strava (web app only): the owner's own API app, OAuth back to this page, then POST /api/v3/uploads.
const SV = 'https://www.strava.com';
const here = location.origin + location.pathname;
const stravaTok = () => { try { return JSON.parse(localStorage.getItem('esx500.strava')); } catch { return null; } };
function setTok(t) {
  try { t ? localStorage.setItem('esx500.strava', JSON.stringify(t)) : localStorage.removeItem('esx500.strava'); } catch {}
  showStrava();
}
async function svFetch(url, opt) {
  const res = await fetch(SV + url, opt);
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j.message || 'Strava answered ' + res.status) + (j.errors?.length ? ': ' + j.errors.map((x) => x.field + ' ' + x.code).join(', ') : ''));
  return j;
}
async function tokenCall(params) {
  const j = await svFetch('/oauth/token', { method: 'POST',
    body: new URLSearchParams({ client_id: store.get('sid', ''), client_secret: store.get('ssec', ''), ...params }) });
  setTok({ access: j.access_token, refresh: j.refresh_token, exp: j.expires_at, who: j.athlete?.firstname || stravaTok()?.who || '' });
}
async function accessToken() {
  const t = stravaTok();
  if (!t) throw new Error('connect Strava first, in the Strava section below');
  if (t.exp - 60 < Date.now() / 1000) await tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh });
  return stravaTok().access;
}
function showStrava() {
  const t = stravaTok();
  $('sstat').textContent = t ? '· connected' + (t.who ? ' as ' + t.who : '') : '· not connected';
  $('sconnect').textContent = t ? 'Disconnect' : 'Connect Strava';
  $('sid').disabled = $('ssec').disabled = !!t;
}

$('upload').onclick = async () => {
  const r = loadRide(); if (!r || r.uploaded) return;
  $('upload').disabled = true;
  try {
    rideMsg('Uploading…');
    const tok = await accessToken(), auth = { Authorization: 'Bearer ' + tok };
    const fd = new FormData();
    fd.append('file', new Blob([buildFit(r)]), 'ride.fit');
    fd.append('data_type', 'fit'); fd.append('name', r.name); fd.append('trainer', '1');
    fd.append('external_id', 'esx500-' + r.start);
    let u = await svFetch('/api/v3/uploads', { method: 'POST', headers: auth, body: fd });
    for (let i = 0; !u.activity_id && !u.error && i < 60; i++) {
      rideMsg('Strava is processing the ride…');
      await new Promise((ok) => setTimeout(ok, 2000));
      u = await svFetch('/api/v3/uploads/' + u.id, { headers: auth });
    }
    const dup = /duplicate/i.test(u.error || '');
    if (u.error && !dup) throw new Error(u.error.replace(/<[^>]*>/g, ''));
    if (!u.activity_id && !dup) throw new Error('Strava is still processing it. Try again in a minute.');
    r.uploaded = true;
    r.activityId = u.activity_id || (u.error.match(/activities\/(\d+)/) || [])[1] || null;
    putRide(r);
  } catch (e) {
    rideMsg('Upload failed: ' + (e.message || e));
    $('upload').disabled = false;
  }
};

$('sid').value = store.get('sid', ''); $('ssec').value = store.get('ssec', '');
for (const id of ['sid', 'ssec']) $(id).addEventListener('input', () => store.set(id, $(id).value.trim()));
$('sdom').textContent = location.hostname || 'this site';
$('sconnect').onclick = () => {
  // Disconnect only forgets the tokens here; full revoke is at strava.com/settings/apps
  if (stravaTok()) { setTok(null); return; }
  if (!store.get('sid', '') || !store.get('ssec', '')) { $('smsg').textContent = 'Enter the Client ID and Client secret first.'; return; }
  location.href = SV + '/oauth/authorize?' + new URLSearchParams({
    client_id: store.get('sid', ''), response_type: 'code', redirect_uri: here, approval_prompt: 'auto', scope: 'activity:write' });
};
if (NATIVE) $('strava').hidden = true;
else {
  const q = new URLSearchParams(location.search);
  if (q.has('code') || q.has('error')) {
    history.replaceState(null, '', here);
    $('strava').open = true;
    if (q.get('error')) $('smsg').textContent = 'Strava sign-in was cancelled.';
    else if (!(q.get('scope') || '').includes('activity:write')) $('smsg').textContent = 'Allow "Upload your activities" on the Strava page, then connect again.';
    else tokenCall({ grant_type: 'authorization_code', code: q.get('code') })
      .then(() => { $('smsg').textContent = 'Strava connected.'; })
      .catch((e) => { $('smsg').textContent = 'Strava sign-in failed: ' + e.message; });
  }
  showStrava();
}
showRide();

// Offline support for the web version (not needed inside the native app)
if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
draw();
