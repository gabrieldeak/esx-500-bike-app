// ESX 500 Programs — shared app code.
// Uses @capacitor-community/bluetooth-le: native Bluetooth inside the iPad/Android app,
// Web Bluetooth in Chrome / Bluefy.
import { BleClient } from '@capacitor-community/bluetooth-le';
import { Capacitor } from '@capacitor/core';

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
  $('tset').disabled = !on;
  $('start').disabled = !on || !!run;
}

function onPacket(dv) {
  const v = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
  if (v.length !== 20) { log('<< ' + hx(v)); return; }
  $('spd').textContent = (((v[12] << 8) | v[13]) / 10).toFixed(1);
  $('pow').textContent = (v[9] << 8) | v[10];
  $('hr').textContent = v[11] || '–';
  $('blev').textContent = v[15];
  $('cad').textContent = v[17];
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
  clearInterval(timer); run = null;
  level = range()[0]; $('tlev').textContent = level;
  $('seginfo').textContent = msg; $('tleft').textContent = '--:--';
  $('start').disabled = !deviceId;
  for (const id of ['pause', 'skip', 'stop']) $(id).disabled = true;
  $('pause').textContent = 'Pause';
  keepAwake(false); draw();
}
$('start').onclick = () => {
  run = { seg: 0, segLeft: segSecs(), paused: false };
  apply(); $('tleft').textContent = mmss(NSEG * segSecs());
  $('start').disabled = true;
  for (const id of ['pause', 'skip', 'stop']) $(id).disabled = false;
  clearInterval(timer); timer = setInterval(tick, 1000);
  keepAwake(true); draw();
};
$('pause').onclick = () => { if (!run) return; run.paused = !run.paused; $('pause').textContent = run.paused ? 'Resume' : 'Pause'; };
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

// Offline support for the web version (not needed inside the native app)
if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
draw();
