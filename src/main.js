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
  $('connect').textContent = bikeWanted ? 'Disconnect' : 'Connect bike';
  $('connect').classList.toggle('sec', bikeWanted);   // once connected, Disconnect must not be the loudest button
  $('tset').disabled = !on;
  controls(); showResume();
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

// The bike: bikeWanted = the owner wants it connected; a drop while wanted pauses the ride and reconnects.
let bikeDev = null, bikeWanted = false, bikeRetrying = false;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
function bikeDown() { clearInterval(poll); poll = null; deviceId = null; }
async function bikeStart() {
  await BleClient.connect(bikeDev.id, onBikeLost, { timeout: 8000 });
  try {
    deviceId = bikeDev.id;
    await BleClient.startNotifications(deviceId, SVC, RX, onPacket);
    mode = 1;
    for (const b of INIT) { await send(b); await sleep(300); }
    mode = 4;
    if (!run) level = 0;
    clearInterval(poll);
    poll = setInterval(async () => {
      if (busy || !deviceId) return;
      busy = true; await send(pollFrame(), true); busy = false;
    }, 250);
  } catch (e) { bikeDown(); throw e; }
  setConn(true, 'Connected to ' + bikeDev.name);
}
async function onBikeLost() {
  bikeDown();
  if (!bikeWanted) { setConn(false, 'Disconnected'); return; }
  if (run && !run.paused) setPaused(true, 'bike');
  setConn(false, 'Bike connection lost · reconnecting…');
  log('bike disconnected, reconnecting');
  if (bikeRetrying) return;
  bikeRetrying = true;
  while (bikeWanted && !deviceId) {
    try {
      await bikeStart(); log('bike reconnected');
      if (run?.paused && run.why === 'bike') setPaused(false);
    } catch { await sleep(3000); }
  }
  bikeRetrying = false;
}
async function connect() {
  if (bikeWanted) {
    if (run && !confirm('Disconnect the bike? The ride will pause.')) return;
    if (run && !run.paused) setPaused(true, 'user');
    bikeWanted = false;
    try { await BleClient.disconnect(bikeDev.id); } catch {}
    bikeDown(); setConn(false, 'Disconnected'); return;
  }
  try {
    await BleClient.initialize({ androidNeverForLocation: true });
    const dev = await BleClient.requestDevice({ namePrefix: 'EW-BK', optionalServices: [SVC] });
    bikeDev = { id: dev.deviceId, name: dev.name || 'bike' }; bikeWanted = true;
    setConn(false, 'Connecting…');
    await bikeStart();
  } catch (e) {
    bikeWanted = false; bikeDown();
    const msg = String(e.message || e);
    setConn(false, /cancel/i.test(msg) ? 'Not connected'
      : /not available|unsupported|globally disabled|not supported/i.test(msg)
        ? 'Bluetooth isn\'t available here. Use Chrome on Android, Bluefy on iPad, or the iPad app.'
        : 'Bike not found. Close the e-Health app, wake the console by pedalling, then try again.');
    log('connect failed: ' + msg);
  }
}

// ---- Heart rate strap (standard Heart Rate service, e.g. Garmin HRM 200) ----
const HRS = '0000180d-0000-1000-8000-00805f9b34fb';
const HRM = '00002a37-0000-1000-8000-00805f9b34fb';
const HR_TIP = 'Strap not found. Wet the pads, close other fitness apps and turn off Bluetooth on other devices that used it.';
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
    const msg = String(e.message || e);
    showHr(/cancel/i.test(msg) ? '' : HR_TIP);
    log('HR strap failed: ' + msg);
  }
};

// ---- Levels and graph ----
function range() {
  const lo = clampLvl($('lo').value), hi = Math.max(lo, clampLvl($('hi').value));
  return [lo, hi];
}
const lvlFor = (v) => { const [lo, hi] = range(); return Math.round(lo + ((v - 1) / 7) * (hi - lo)); };
const segSecs = () => run ? run.segS : (+$('dur').value * 60) / NSEG;   // length is fixed once a ride starts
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
    const now = run?.paused ? '#98a1a9' : '#e1251b';
    const fill = cur ? now : done ? '#5d646b' : '#f2f4f5';
    const x = left + i * cw;
    for (let r = 0; r < lv; r++) {
      const y = top + ch - (r + 1) * rh;
      out += `<rect x="${x + cw*.12}" y="${y + Math.min(rh*.12, 1.5)}" width="${cw*.76}" height="${Math.max(1, rh - Math.min(rh*.24, 3))}" rx="1.5" fill="${fill}"/>`;
    }
    if (cw >= 16) out += `<text x="${x + cw/2}" y="${top + ch - lv*rh - 5}" fill="${cur ? now : '#98a1a9'}" font-size="11" text-anchor="middle">${lv}</text>`;
  });
  if (run) {
    const x = left + (run.seg + 1 - run.segLeft / segSecs()) * cw;
    out += `<line x1="${x}" x2="${x}" y1="${top}" y2="${top + ch}" stroke="${run.paused ? '#98a1a9' : '#e1251b'}" stroke-width="2"/>`;
  }
  svg.innerHTML = out;
  svg.dataset.left = left; svg.dataset.cw = cw;
  $('pname').textContent = sel;
  const [lo, hi2] = range();
  $('pmeta').textContent = `${Math.round(segSecs() * NSEG / 60)} min · levels ${lo}–${hi2}`;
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
// run = { prog, seg, segLeft, segS, paused, why: 'user' | 'bike', n, rec }
function controls() {
  const s = $('start'), k = $('skip'), st = $('stage');
  s.textContent = !run ? 'Start' : run.paused ? 'Resume' : 'Pause';
  s.classList.toggle('sec', !!run && !run.paused);           // Pause is secondary; Start and Resume are "go"
  s.disabled = !deviceId && !(run && !run.paused);           // can always pause, needs the bike to go
  k.disabled = $('stop').disabled = !run;
  if (!k.dataset.armed) k.innerHTML = run && run.seg === NSEG - 1 ? 'Finish' : 'Next<span class="wide"> segment</span>';
  k.setAttribute('aria-label', run && run.seg === NSEG - 1 ? 'Finish ride' : 'Next segment');
  if (!$('stop').dataset.armed) $('stop').textContent = 'Stop';
  st.classList.toggle('running', !!run);
  st.classList.toggle('paused', !!run?.paused);
  $('dur').disabled = !!run;
  for (const b of $('grid').children) b.disabled = !!run;
  const rec = !!run && !run.paused && !!deviceId && !!cur && Date.now() - cur.at < 3000;
  $('recstat').innerHTML = !run || run.paused ? '' : rec ? ' · <span class="recdot">●</span> Rec' : ' · no bike data';
  if (!run) $('tleft').textContent = mmss(segSecs() * NSEG);
  showRide();
}
// One accidental tap must not end a ride: the first tap arms the key for 3 s, the second acts.
function armed(btn, label, act) {
  if (btn.dataset.armed) { clearTimeout(+btn.dataset.armed); delete btn.dataset.armed; btn.classList.remove('armed'); act(); return; }
  btn.textContent = label; btn.classList.add('armed');
  btn.dataset.armed = setTimeout(() => { delete btn.dataset.armed; btn.classList.remove('armed'); controls(); }, 3000);
}
function status() {
  if (!run) return;
  let t;
  if (run.paused) t = run.why === 'bike' ? 'Bike lost · reconnecting…' : 'Paused';
  else if (run.seg === NSEG - 1) t = `Seg ${NSEG}/${NSEG} · last`;
  else {
    const next = lvlFor(P[run.prog][run.seg + 1]);
    t = `Seg ${run.seg + 1}/${NSEG}` + (next !== level ? ` · next L${next} in ${mmss(run.segLeft)}` : '');
  }
  $('seginfo').textContent = t;
}
function apply() {
  const prev = level;
  level = lvlFor(P[run.prog][run.seg]);
  $('tlev').textContent = level;
  if (prev !== level) {                       // flag the resistance change on the Target tile for 3 s
    const t = $('tlev').parentElement; t.classList.add('chg');
    clearTimeout(apply.t); apply.t = setTimeout(() => t.classList.remove('chg'), 3000);
  }
  log('segment ' + (run.seg + 1) + ' → level ' + level);
  status();
}
function tick() {
  if (!run || run.paused) return;
  record();
  run.segLeft -= 1;
  if (run.segLeft <= 0) {
    run.seg++;
    if (run.seg >= NSEG) { finish('done'); return; }
    run.segLeft = run.segS; apply(); saveRun();
  }
  if (++run.n % 15 === 0) saveRun();
  $('tleft').textContent = mmss((NSEG - 1 - run.seg) * run.segS + run.segLeft);
  status(); controls(); draw();
}
function setPaused(p, why) {
  if (!run || run.paused === p) return;
  run.paused = p; run.why = p ? why : null;
  run.rec.events.push([Date.now(), p ? 'stopAll' : 'start']);
  saveRun(); status(); controls(); draw();
}
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) wake = await navigator.wakeLock.request('screen');
    else if (!on && wake) { await wake.release(); wake = null; }
  } catch {}
}
function go(r) {                              // start or resume a run
  run = r; sel = r.prog;
  for (const x of $('grid').children) x.setAttribute('aria-pressed', x.dataset.p === sel);
  level = -1; apply();
  $('tleft').textContent = mmss((NSEG - 1 - run.seg) * run.segS + run.segLeft);
  clearInterval(timer); timer = setInterval(tick, 1000);
  saveRun(); keepAwake(true); controls(); draw();
}
function finish(kind) {
  const rec = run.rec, kept = saveRide(rec), ridden = mmss(rec.samples.length);
  clearInterval(timer); run = null; saveRun();
  level = range()[0]; $('tlev').textContent = level;
  $('seginfo').textContent = kind === 'done' ? `${sel} finished · ${ridden} ridden`
    : kept ? `Stopped · ${ridden} ridden` : 'Stopped · under a minute, not saved';
  for (const id of ['skip', 'stop']) { const b = $(id); clearTimeout(+b.dataset.armed); delete b.dataset.armed; b.classList.remove('armed'); }
  keepAwake(false); controls(); draw();
  if (kept) $('ride').scrollIntoView({ block: 'nearest' });
}
$('start').onclick = () => {
  if (run) { setPaused(!run.paused, 'user'); return; }
  if (pending && !confirm('Start a new ride? The unfinished ride will be discarded.')) return;
  if (pending) { pending = null; showResume(); }
  const last = loadRide();
  if (last && !last.saved && !confirm('Start a new ride? The last ride hasn\'t been saved as a FIT file and will be replaced.')) return;
  go({ prog: sel, seg: 0, segS: (+$('dur').value * 60) / NSEG, segLeft: (+$('dur').value * 60) / NSEG, paused: false, why: null, n: 0, rec: newRec() });
};
$('skip').onclick = () => {
  if (!run) return;
  if (run.seg === NSEG - 1) armed($('skip'), 'Confirm finish', () => finish('done'));
  else { run.segLeft = 0.001; tick(); }
};
$('stop').onclick = () => { if (run) armed($('stop'), 'Confirm stop', () => finish('stopped')); };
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
    else controls();
    draw();
  });
}
document.addEventListener('visibilitychange', () => {
  if (!run) return;
  if (document.visibilityState === 'visible') keepAwake(true); else saveRun();
});
addEventListener('pagehide', () => saveRun());

// ---- Ride recording and activity sync ----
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
  if (rec.samples.length < 60) { log('ride under 60 s, not kept'); return false; }
  putRide({ start: rec.start, kcal: rec.kcal, samples: rec.samples, events: rec.events,
    name: `ESX 500 · ${rec.prog} · ${Math.round(rec.samples.length / 60)} min`, saved: false });
  rideMsg('');
  return true;
}
const rideMsg = (t) => { $('ridemsg').textContent = t; };
function showRide() {
  const r = loadRide();
  $('ride').hidden = !r || !!run;             // the last ride stays out of the way during a new one
  if (!r || run) return;
  const n = r.samples.length, avg = (i) => Math.round(r.samples.reduce((a, s) => a + s[i], 0) / n);
  const hr = r.samples.filter((s) => s[4]), ahr = hr.length ? Math.round(hr.reduce((a, s) => a + s[4], 0) / hr.length) : 0;
  $('ridename').textContent = r.name;
  $('ridesum').textContent = [
    new Date(r.start).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    mmss(n) + ' moving', (lastOf(r.samples)[5] / 1000).toFixed(2) + ' km', 'avg ' + avg(1) + ' W',
    ahr ? 'avg ' + ahr + ' bpm' : '', r.kcal ? r.kcal + ' kcal' : '',
  ].filter(Boolean).join(' · ');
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
    rideMsg('FIT file saved. Import it at connect.garmin.com (it syncs to Strava if linked), or upload it at strava.com/upload/select.');
  } catch (e) { if (e.name !== 'AbortError') rideMsg('Could not save the file: ' + (e.message || e)); }
};

// ---- Unfinished ride: saved every 15 s so a reload, crash or closed tab doesn't lose it ----
function saveRun() {
  try {
    if (run) localStorage.setItem('esx500.run', JSON.stringify({ ...run, savedAt: Date.now() }));
    else localStorage.removeItem('esx500.run');
  } catch (e) { log('could not store the ride in progress: ' + (e.message || e)); }
}
let pending = null;
try { pending = JSON.parse(localStorage.getItem('esx500.run')); } catch {}
function showResume() {
  $('resume').hidden = !pending;
  if (!pending) return;
  const left = (NSEG - 1 - pending.seg) * pending.segS + pending.segLeft;
  $('resumesum').textContent = `${pending.prog}, segment ${pending.seg + 1} of ${NSEG}, ${mmss(left)} left, ` +
    `${mmss(pending.rec.samples.length)} recorded.`;
  $('resumego').disabled = !deviceId;
  $('resumehint').textContent = deviceId ? '' : 'Connect the bike to resume.';
}
$('resumego').onclick = () => {
  const r = pending; pending = null; showResume();
  // the time the app was closed counts as a pause in the file
  if (!r.paused) r.rec.events.push([r.savedAt, 'stopAll']);
  r.rec.events.push([Date.now(), 'start']);
  r.paused = false; r.why = null;
  go(r);
};
$('resumesave').onclick = () => {
  const kept = saveRide(pending.rec);
  pending = null; saveRun(); showResume();
  rideMsg(kept ? '' : 'Under a minute was recorded, so nothing was kept.');
  if (!kept) $('seginfo').textContent = 'Unfinished ride under a minute, not saved';
};
$('resumedrop').onclick = () => {
  if (!confirm('Discard the unfinished ride? Its recording will be lost.')) return;
  pending = null; saveRun(); showResume();
};
showResume();
showRide();
controls();

// Offline support for the web version (not needed inside the native app)
if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
draw();
