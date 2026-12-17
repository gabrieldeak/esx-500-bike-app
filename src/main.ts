// ESX 500 Programs — shared app code.
// Uses @capacitor-community/bluetooth-le: native Bluetooth inside the iPad/Android app,
// Web Bluetooth in Chrome / Bluefy.
import { BleClient } from '@capacitor-community/bluetooth-le';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { buildFit, type Ride, type RideEvent, type Sample } from './fit.ts';

// Every id used here is in www/index.html, so lookups never come back empty.
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const $btn = (id: string) => $(id) as HTMLButtonElement;
const $field = (id: string) => $(id) as HTMLInputElement | HTMLSelectElement;
const setText = (id: string, v: string | number) => { $(id).textContent = String(v); };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const isAbort = (e: unknown) => (e as { name?: string } | null)?.name === 'AbortError';

// ---- Programs: 16 segments, relative intensity 1..8 (copied from the console icons) ----
const P = {
  P1: [4,4,6,4,4,6,4,4,6,4,4,6,4,4,6,4],  P2: [2,3,4,6,2,3,4,6,2,3,4,6,2,3,4,6],
  P3: [7,4,3,2,7,4,3,2,7,4,3,2,7,4,3,2],  P4: [1,2,3,4,5,6,7,8,8,7,6,5,4,3,2,1],
  P5: [1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8],  P6: [1,2,3,5,7,5,3,2,1,2,3,5,7,5,3,1],
  P7: [2,3,4,5,6,7,7,7,7,7,7,6,5,4,3,2],  P8: [8,3,2,2,8,3,2,2,8,3,2,2,8,3,2,2],
  P9: [1,1,2,2,3,4,5,6,6,7,7,8,8,8,7,6],  P10:[2,3,5,7,7,6,5,6,7,8,7,6,5,4,3,2],
  P11:[4,6,4,6,4,6,4,6,4,6,4,6,4,6,4,6],  P12:[1,8,1,1,8,1,1,8,1,1,8,1,1,8,1,1],
};
type Program = keyof typeof P;
const isProgram = (p: unknown): p is Program => typeof p === 'string' && p in P;
const NSEG = 16;
const COOL = 60;   // seconds of cool-down at Easiest after the last segment (run.seg === NSEG), as e-Health does

// ---- Bike protocol (Sportstech EW-BK, as the official e-Health app speaks it; see docs/protocol.md) ----
const SVC = '0000fff0-0000-1000-8000-00805f9b34fb';
const RX  = '0000fff1-0000-1000-8000-00805f9b34fb';
const TX  = '0000fff2-0000-1000-8000-00805f9b34fb';
const frame = (b: number[]) => { const a = Uint8Array.from(b); a[a.length-1] = b.slice(0,-1).reduce((x,y)=>x+y,0) & 255; return a; };
const hx = (a: Uint8Array) => Array.from(a, (b) => b.toString(16).padStart(2,'0')).join(' ');
const clampLvl = (n: unknown) => Math.max(1, Math.min(32, Math.round(Number(n) || 0)));   // e-Health's range

/** A ride in progress. Saved to localStorage as-is, so it survives a reload. */
interface Rec { start: number; samples: Sample[]; events: RideEvent[]; d: number; kcal0: number | null; kcal: number }
interface Run { prog: Program; seg: number; segS: number; segLeft: number; paused: boolean; why: 'user' | 'bike' | null; n: number; rec: Rec }
interface SavedRun extends Run { savedAt: number }
/** The last finished ride, kept until it is saved as FIT. */
interface LastRide extends Ride { prog?: Program; name: string; saved: boolean }
/** Latest bike readings, for recording. */
interface Reading { at: number; p: number; c: number; s: number; h: number; kcal: number }
/** Finished-ride view, shown until the next Start or a setup change. */
interface Done { prog: Program; ridden: string; kept: boolean; kind: 'done' | 'stopped'; msg: string; seg: number }

let deviceId: string | null = null, busy = false, level = 1;
let sentLvl = -1, sentAt = 0, bikeLvl = -1;   // last level sent, when, and what the bike reports
let bikeRun = -1, startAt = 0;                 // the bike's state byte (1 = running, 2 = stopped), when start was last sent
let poll: number | undefined, timer: number | undefined, wake: WakeLockSentinel | null = null;
let sel: Program = 'P4', run: Run | null = null;
let cur: Reading | null = null;
let pending = readJson<SavedRun>('esx500.run');            // an unfinished ride from before a reload
if (pending && !isProgram(pending.prog)) pending = null;   // unreadable or from an unknown version

// ---- Saved settings (per device, optional) ----
const store = {
  get(k: string, d: string) { try { return localStorage.getItem('esx500.' + k) ?? d; } catch { return d; } },
  set(k: string, v: string | number) { try { localStorage.setItem('esx500.' + k, String(v)); } catch {} },
};
const savedProg = store.get('prog', 'P4');
sel = isProgram(savedProg) ? savedProg : 'P4';
// Easiest / Hardest are remembered per program; a program never set up starts from the last values used on any.
type Lv = 'lo' | 'hi';
const lvGet = (k: Lv) => store.get(`${k}.${sel}`, store.get(k, k === 'lo' ? '1' : '10'));
function lvSet(k: Lv, v: string | number) { store.set(`${k}.${sel}`, v); store.set(k, v); }
function loadLevels() { $field('lo').value = lvGet('lo'); $field('hi').value = lvGet('hi'); setText('setmsg', ''); }
const DUR_MIN = 5, DUR_MAX = 180;    // workout length in whole minutes, typed or from the quick buttons
const durOk = (v: string) => /^\d+$/.test(v) && +v >= DUR_MIN && +v <= DUR_MAX;
$field('dur').value = durOk(store.get('dur', '20')) ? store.get('dur', '20') : '20';
// Length and level boxes: digits only, and the tap that focuses a box selects its value so typing replaces it.
// (Text fields, not number fields: iPad Safari can't select inside a number field.) Registered before the boxes' own input handlers.
// The on-screen keyboard covers the bottom of the screen without resizing the page (iPad, and Chrome on Android):
// the program panel is fitted to the visible area above it (--vvt/--vvh) and the box being typed in is scrolled into view.
const vv = window.visualViewport;
const keyboardUp = () => !!vv && vv.height < innerHeight - 80;
function showFocused() {
  const f = document.activeElement;
  if (!(f instanceof HTMLInputElement) || !vv || !keyboardUp()) return;
  f.scrollIntoView({ block: 'nearest' });                     // inside the panel, which already fits above the keyboard
  const r = f.getBoundingClientRect(), bottom = vv.offsetTop + vv.height - 16;
  if (r.bottom > bottom) scrollBy(0, r.bottom - bottom);      // on the page: lift it clear of the keyboard
}
function fitPanel() {
  if (!vv) return;
  const r = document.documentElement.style;
  r.setProperty('--vvt', vv.offsetTop + 'px'); r.setProperty('--vvh', vv.height + 'px');
  r.setProperty('--kb', keyboardUp() ? innerHeight - vv.height + 'px' : '0px');   // room under the page to lift a low box above the keyboard
}
vv?.addEventListener('resize', () => { fitPanel(); showFocused(); });
vv?.addEventListener('scroll', fitPanel);
for (const f of ['dur', 'lo', 'hi', 'tl'].map((id) => $field(id) as HTMLInputElement)) {
  let fresh = false;
  f.addEventListener('focus', () => { fresh = true; f.select(); showFocused(); });   // keyboard already up: moving between boxes
  f.addEventListener('mouseup', (e) => { if (fresh) { e.preventDefault(); f.select(); } fresh = false; });   // else this tap would drop a caret
  f.addEventListener('input', () => { const d = f.value.replace(/\D/g, ''); if (d !== f.value) f.value = d; });
}
loadLevels();

function log(s: string) {
  const l = $('log');
  l.textContent = (new Date().toLocaleTimeString() + '  ' + s + '\n' + l.textContent).slice(0, 8000);
}

async function send(bytes: number[], quiet = false) {
  if (!deviceId) return;
  const f = frame(bytes);
  try {
    await BleClient.write(deviceId, SVC, TX, new DataView(f.buffer));
    if (!quiet) log('>> ' + hx(f));
  } catch (e) { log('write failed: ' + errMsg(e)); }
}
// As e-Health does (iPad capture 2026-12-17): a status request (mode 00) every second, start (01) once, then
// the set-level command (04) once per change. The bike gives power, speed and brake control only once it reports
// running (byte 18 = 1), so start is re-sent every 3 s until it does; the level is re-sent if not taken after 2 s.
function pollFrame() {
  const now = Date.now();
  if (bikeRun !== 1) {
    if (bikeRun < 0 || now - startAt < 3000) return [0xf2,0xc3,0x07,0,0,0,0,0,0,0,0];   // wait for the bike's first reply
    startAt = now; sentLvl = -1; log('start');
    return [0xf2,0xc3,0x07,0x01,0,0,0,0,0,0,0];
  }
  if (level !== sentLvl || (bikeLvl !== level && now - sentAt > 2000)) {
    sentLvl = level; sentAt = now; log('set level ' + level);
    return [0xf2,0xc3,0x07,0x04,clampLvl(level),0,0,0,0,0,0];
  }
  return [0xf2,0xc3,0x07,0,0,0,0,0,0,0,0];
}

// ---- Can this browser use Bluetooth? ----
// Web Bluetooth is missing in Firefox and iOS Safari, off by default in Brave, and blocked when the phone's
// Bluetooth or Location is off or the browser lacks Android's "Nearby devices" permission. Say which, in words.
const webNav = navigator as Navigator & { bluetooth?: { getAvailability?(): Promise<boolean> } };
const isBrave = 'brave' in navigator;
const BRAVE_TIP = 'Brave has Bluetooth turned off. Open brave://flags, enable "Web Bluetooth API" and relaunch, then allow Brave "Nearby devices" in Android settings. Or use Chrome.';
async function btProblem(): Promise<string> {
  if (Capacitor.isNativePlatform()) return '';
  if (!webNav.bluetooth) return isBrave ? BRAVE_TIP
    : 'This browser can\'t use Bluetooth. Use Chrome on Android, Bluefy on iPad, or the iPad app.';
  // getAvailability can say no when scanning works, so this only explains a failure; it never blocks the chooser
  const on = await (webNav.bluetooth.getAvailability?.() ?? Promise.resolve(true)).catch(() => true);
  if (on) return '';
  return isBrave ? BRAVE_TIP
    : 'This browser reports Bluetooth as off. Turn on Bluetooth (and Location on Android), and allow the browser "Nearby devices" in Android settings.';
}
let nativeInit: Promise<void> | null = null;
async function bleInit() {
  const problem = await btProblem();
  if (problem) log('bluetooth check: ' + problem);
  // on the web the plugin's initialize is only the getAvailability check above, so it's skipped there.
  // Once only: on iOS each initialize replaces the plugin's Bluetooth manager, which drops the bike.
  if (Capacitor.isNativePlatform()) {
    nativeInit ??= BleClient.initialize({ androidNeverForLocation: true }).catch((e) => { nativeInit = null; throw e; });
    await nativeInit;
  }
  return problem;
}
const narrow = () => matchMedia('(max-width:500px)').matches;
const bikeMsg = (t: string) => setText('bikemsg', t);

function setConn(on: boolean, text: string) {
  const c = $('conn'); c.classList.toggle('on', on); c.lastElementChild!.textContent = text;
  controls();
}

// Live readouts go blank when bike data stops, so frozen numbers never pass for live ones.
let stale = true;
const tile = (id: string) => $(id).parentElement as HTMLElement;
function clearReadouts() {
  for (const id of ['cad', 'pow', 'spd']) setText(id, '–');
  if (Date.now() - strapAt >= 3000) { setText('hr', '–'); hrSrc(''); }
  tile('tlev').classList.remove('warn'); setText('blevnote', '');
  stale = true;
}
let misSince = 0;
function onPacket(dv: DataView) {
  const v = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
  if (v.length !== 20) { log('<< ' + hx(v)); return; }
  stale = false; bikeLvl = v[15];
  if (v[18] !== bikeRun) { bikeRun = v[18]; log('bike state ' + bikeRun); }
  setText('spd', (((v[12] << 8) | v[13]) / 10).toFixed(1));
  setText('pow', (v[9] << 8) | v[10]);
  const h = hrNow(v[11]);
  setText('hr', h || '–');
  hrSrc(Date.now() - strapAt < 3000 ? ' · strap' : v[11] ? ' · grips' : '');
  setText('cad', v[17]);
  cur = { at: Date.now(), p: (v[9] << 8) | v[10], c: v[17], s: ((v[12] << 8) | v[13]) / 10, h, kcal: (v[7] << 8) | v[8] };
  // The bike's own level shows only when it hasn't followed the target for 5 s (during a ride or a level test)
  const off = (run ? !run.paused : tested) && v[15] !== level;
  if (!off) misSince = 0; else if (!misSince) misSince = Date.now();
  const warn = off && Date.now() - misSince > 5000;
  tile('tlev').classList.toggle('warn', warn);
  setText('blevnote', warn ? 'Bike at ' + v[15] : '');
}

// The bike: bikeWanted = the owner wants it connected; a drop while wanted pauses the ride and reconnects.
let bikeDev: { id: string; name: string } | null = null, bikeWanted = false, bikeRetrying = false, lostAt = 0;
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
function bikeDown() { clearInterval(poll); poll = undefined; deviceId = null; clearReadouts(); }
async function bikeStart() {
  if (!bikeDev) throw new Error('no bike chosen');
  // A first connection on Android can take ~10 s; the plugin's own default is 10 s, so allow more, never less.
  await BleClient.connect(bikeDev.id, onBikeLost, { timeout: 15000 });
  try {
    deviceId = bikeDev.id;
    await BleClient.startNotifications(deviceId, SVC, RX, onPacket);
    await send([0xf2,0xc1,0x00,0]);   // device info (the bike answers d1)
    sentLvl = -1; bikeLvl = -1; bikeRun = -1; startAt = 0;   // (re)connected: start and send the level afresh
    if (!run) level = 1;
    clearInterval(poll);
    poll = window.setInterval(async () => {
      if (busy || !deviceId) return;
      busy = true; await send(pollFrame(), true); busy = false;
    }, 1000);
  } catch (e) { bikeDown(); throw e; }
  bikeMsg(''); screenHint('');
  setConn(true, 'Bike connected'); log('connected to ' + bikeDev.name);
}
async function onBikeLost() {
  bikeDown();
  if (!bikeWanted) { setConn(false, 'Disconnected'); return; }
  if (run && !run.paused) setPaused(true, 'bike');
  setConn(false, 'Reconnecting…');
  log('bike disconnected, reconnecting');
  if (bikeRetrying) return;
  bikeRetrying = true; lostAt = Date.now();
  while (bikeWanted && !deviceId) {
    status();
    if (run && Date.now() - lostAt > 30000) screenHint('Ride saved. Pedal to wake the console, or Stop.');
    try {
      await bikeStart(); log('bike reconnected');
      if (run?.paused && run.why === 'bike') setPaused(false);
    } catch { await sleep(3000); }
  }
  bikeRetrying = false; lostAt = 0; status();
}
async function disconnectBike() {
  if (run && !run.paused) setPaused(true, 'user');
  bikeWanted = false;
  try { if (bikeDev) await BleClient.disconnect(bikeDev.id); } catch {}
  bikeDown(); setConn(false, 'Disconnected');
}
async function connect() {
  if (bikeWanted) {
    if (run) armed($btn('connect'), narrow() ? 'Disconnect?' : 'Confirm disconnect', disconnectBike);   // mid-ride: two taps
    else disconnectBike();
    return;
  }
  let problem = '';
  try {
    problem = await bleInit();
    const dev = await BleClient.requestDevice({ namePrefix: 'EW-BK', optionalServices: [SVC] });
    bikeDev = { id: dev.deviceId, name: dev.name || 'bike' }; bikeWanted = true;
    setConn(false, 'Connecting…');
    await bikeStart();
  } catch (e) {
    bikeWanted = false; bikeDown();
    const msg = errMsg(e);
    setConn(false, 'Not connected');
    // Say what actually went wrong: the reason is what makes a failure fixable.
    // an empty chooser closed by hand is a "cancel" too: if Bluetooth looked blocked, say how to unblock it
    bikeMsg(problem || (/cancel/i.test(msg) ? ''
      : /not available|unsupported|globally disabled|not supported/i.test(msg)
        ? 'Bluetooth isn\'t available here. Use Chrome on Android, Bluefy on iPad, or the iPad app.'
        : /timeout/i.test(msg)
          ? 'The bike didn\'t answer in time (connection timeout). Keep pedalling so the console stays awake, close the e-Health app, then try again.'
          : `Couldn't connect to the bike (${msg}). Close the e-Health app, wake the console by pedalling, then try again.`));
    log('connect failed: ' + msg);
  }
}

// ---- Heart rate strap (standard Heart Rate service, e.g. Garmin HRM 200) ----
const HRS = '0000180d-0000-1000-8000-00805f9b34fb';
const HRM = '00002a37-0000-1000-8000-00805f9b34fb';
const HR_TIP = 'Garmin HRM 200: press its button twice so its light blinks 3 times (not 2), then try again. Otherwise: wet the pads, close other fitness apps and turn off Bluetooth on other devices that used it.';
let hrDev: string | null = null, hrUp = false, hrWanted = false, strapHr = 0, strapAt = 0;
// Short label while a source is shown, so "Heart rate · strap" doesn't wrap and push the number down.
function hrSrc(src: string) { setText('hrsrc', src); setText('hrlbl', src ? 'HR' : 'Heart rate'); }
// Strap value while it is fresh, otherwise the bike's hand-grip value.
const hrNow = (bikeHr: number) => (Date.now() - strapAt < 3000 ? strapHr : bikeHr);

function onHr(dv: DataView) {
  strapHr = dv.getUint8(0) & 1 ? dv.getUint16(1, true) : dv.getUint8(1);   // flags bit 0: 16-bit value
  strapAt = Date.now();
  setText('hr', strapHr || '–');
  hrSrc(' · strap');
}
function showHr(text: string, problem = false) {
  const b = $('hrconnect'), verb = hrWanted ? 'Disconnect' : 'Connect';
  b.innerHTML = verb + ' HR<span class="wide"> strap</span>';
  b.setAttribute('aria-label', verb + ' HR strap');
  const st = $('hrstat'); st.classList.toggle('on', hrUp);
  st.lastElementChild!.textContent = hrUp ? 'Strap connected' : hrWanted ? 'Strap connecting…' : 'No HR strap';
  setText('hrmsg', text);     // the working state shows in the Heart rate tile
  $('hrmsg').classList.toggle('alert', problem);
}
async function hrStart() {
  if (!hrDev) throw new Error('no strap chosen');
  await BleClient.connect(hrDev, onHrLost, { timeout: 15000 });
  await BleClient.startNotifications(hrDev, HRS, HRM, onHr);
  hrUp = true;
}
async function onHrLost() {
  hrUp = false; strapAt = 0; hrSrc('');
  if (!hrWanted) return;
  showHr('Heart rate strap lost. Reconnecting… (using the bike\'s hand grips meanwhile)', true);
  log('HR strap disconnected, reconnecting');
  while (hrWanted && !hrUp) {
    try { await hrStart(); showHr(''); log('HR strap reconnected'); }
    catch { await sleep(3000); }
  }
}
async function disconnectHr() {
  hrWanted = false;
  try { if (hrDev) await BleClient.disconnect(hrDev); } catch {}
  hrUp = false; strapAt = 0; hrSrc(''); showHr('');
}
$btn('hrconnect').onclick = async () => {
  if (hrWanted) {
    if (run) armed($('hrconnect'), narrow() ? 'Disconnect?' : 'Confirm disconnect', disconnectHr);   // mid-ride: two taps
    else disconnectHr();
    return;
  }
  let problem = '';
  try {
    problem = await bleInit();
    const dev = await BleClient.requestDevice({ services: [HRS] });
    hrDev = dev.deviceId; hrWanted = true;
    showHr('Connecting to the strap…');
    await hrStart();
    showHr('');
  } catch (e) {
    hrWanted = false; hrUp = false;
    if (hrDev) { try { await BleClient.disconnect(hrDev); } catch {} }
    const msg = errMsg(e);
    const tip = problem || (/cancel/i.test(msg) ? '' : `Couldn't connect to the strap (${msg}). ` + HR_TIP);
    showHr(tip, !!tip);
    log('HR strap failed: ' + msg);
  }
};

// ---- Levels and graph ----
function range(): [number, number] {
  const lo = clampLvl(lvGet('lo')), hi = Math.max(lo, clampLvl(lvGet('hi')));   // committed values, not half-typed ones
  return [lo, hi];
}
const lvlFor = (v: number) => { const [lo, hi] = range(); return Math.round(lo + ((v - 1) / 7) * (hi - lo)); };
// the ride on screen: in progress, or the unfinished one waiting to resume (its length is fixed)
const onScreen = () => run ?? (done ? null : pending);
const segSecs = () => onScreen()?.segS ?? (+$field('dur').value * 60) / NSEG;
// Time to the end of the ride, cool-down included.
const timeLeft = (r: Run) => r.seg >= NSEG ? r.segLeft : (NSEG - 1 - r.seg) * r.segS + r.segLeft + COOL;
const mmss = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function mini(arr: number[]) {
  return '<svg viewBox="0 0 64 34" preserveAspectRatio="none" aria-hidden="true">' +
    arr.map((v, i) => `<rect x="${i*4+.5}" y="${34-v*4}" width="3" height="${v*4}" fill="currentColor"/>`).join('') + '</svg>';
}
$('grid').innerHTML = (Object.keys(P) as Program[]).map((k) =>
  `<button class="prog" data-p="${k}" aria-pressed="${k === sel}"><b>${k}</b>${mini(P[k])}</button>`).join('');
const progKeys = () => Array.from($('grid').children as HTMLCollectionOf<HTMLButtonElement>);
const progOf = (b: HTMLElement) => b.dataset.p as Program;

let done: Done | null = null;
const svg = $('prof');
let gLeft = 0, gCw = 1, gProg: Program = sel;     // graph geometry and program, for tap-to-peek
function draw() {
  const W = svg.clientWidth, H = svg.clientHeight;
  const [lo, hi] = range();
  const view = onScreen();
  const prog = done ? done.prog : view ? view.prog : sel;
  const levels = P[prog].map(lvlFor);
  // text equivalents of the graph, for screen readers
  svg.setAttribute('aria-label', `${prog}, ${Math.round(segSecs() * NSEG / 60)} minutes, levels by segment: ${levels.join(', ')}`);
  for (const b of progKeys()) b.setAttribute('aria-label', `${progOf(b)}: levels ${P[progOf(b)].map(lvlFor).join(', ')}`);
  setText('pname', prog);
  setText('pmeta', `${Math.round(segSecs() * NSEG / 60)} min · levels ${lo}–${hi}`);
  if (!W || !H) return;
  const scale = Math.max(12, hi);              // fixed floor so narrowing the range visibly squashes the shape
  const left = 26, top = 18, ch = H - top - 4, cw = (W - left) / NSEG, rh = ch / scale;
  let out = '';
  // grid lines every 4 levels, labelled on the left
  for (let l = 0; l <= scale; l += 4) {
    const y = top + ch - l * rh;
    out += `<line x1="${left}" x2="${W}" y1="${y}" y2="${y}" stroke="#2a2f34" stroke-width="1"/>` +
           `<text x="${left - 6}" y="${y + 4}" fill="#98a1a9" font-size="11" text-anchor="end">${l}</text>`;
  }
  const now = !run || run.paused ? '#98a1a9' : '#e1251b';
  levels.forEach((lv, i) => {
    const isCur = !!view && i === view.seg, spent = (!!view && i < view.seg) || (!!done && i < done.seg);
    const fill = isCur ? now : spent ? '#5d646b' : '#f2f4f5';
    const x = left + i * cw;
    for (let r = 0; r < lv; r++) {
      const y = top + ch - (r + 1) * rh;
      out += `<rect x="${x + cw*.12}" y="${y + Math.min(rh*.12, 1.5)}" width="${cw*.76}" height="${Math.max(1, rh - Math.min(rh*.24, 3))}" rx="1.5" fill="${fill}"/>`;
    }
    if (cw >= 16) out += `<text x="${x + cw/2}" y="${top + ch - lv*rh - 5}" fill="${isCur ? now : '#98a1a9'}" font-size="11" text-anchor="middle">${lv}</text>`;
  });
  if (view) {
    const x = left + Math.min(NSEG, view.seg + 1 - view.segLeft / view.segS) * cw;   // cool-down: at the right edge
    out += `<line x1="${x}" x2="${x}" y1="${top}" y2="${top + ch}" stroke="${now}" stroke-width="2"/>`;
  }
  svg.innerHTML = out;
  gLeft = left; gCw = cw; gProg = prog;
}
const ro = new ResizeObserver(() => draw()); ro.observe(svg);

let peekI = -1;
function peekAt(i: number) {
  if (run || i < 0 || i >= NSEG) return;
  peekI = i;
  const s = segSecs();
  setText('peek', `Segment ${i + 1}: level ${lvlFor(P[gProg][i])}, ${mmss(i * s)}–${mmss((i + 1) * s)}`);
}
svg.addEventListener('click', (e) => {
  const r = svg.getBoundingClientRect();
  peekAt(Math.floor((e.clientX - r.left - gLeft) / gCw));
});
svg.addEventListener('keydown', (e) => {     // arrow keys step through the segments
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (d) { e.preventDefault(); peekAt(Math.max(0, Math.min(NSEG - 1, peekI + d))); }
});
// Hints on the console screen (in the peek line) don't move the ride keys.
function screenHint(t: string) {
  const p = $('peek'); p.classList.toggle('hint', !!t);
  p.textContent = t || (run ? '' : 'Tap a bar to see its level and time.');
}

// ---- Workout ----
let big = false;   // full-screen ride view: opens on Start/Resume, closes when the ride ends
function setBig(on: boolean) {
  big = on;
  // In a browser also take the device's real full screen (hides Android's bars); needs a tap, so it may be refused.
  // The iPad app hides its status bar itself.
  if (Capacitor.isNativePlatform()) return;
  if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {});
  else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && big) { big = false; controls(); } });   // back gesture / Esc
$btn('max').onclick = () => { setBig(!big); controls(); };
const stepKeys = Array.from(document.querySelectorAll<HTMLButtonElement>('.step'));   // − / + keys of length and levels
function controls() {
  const s = $btn('start'), k = $btn('skip'), st = $('stage'), last = !!run && run.seg >= NSEG;
  const unsaved = !run && !!done?.kept && !loadRide()?.saved;   // finished ride not yet on Garmin: saving is the "go"
  if (!s.dataset.armed) s.textContent = !run ? 'Start' : run.paused ? 'Resume' : 'Pause';
  s.classList.toggle('sec', (!!run && !run.paused) || unsaved || (!run && !!pending));
  s.disabled = !deviceId && !(run && !run.paused);           // can always pause, needs the bike to go
  k.disabled = $btn('stop').disabled = !run;
  if (!k.dataset.armed) {
    k.innerHTML = last ? 'Finish' : 'Next<span class="wide"> segment</span>';
    k.setAttribute('aria-label', last ? 'Finish ride' : 'Next segment');
  }
  if (!$('stop').dataset.armed) { setText('stop', 'Stop'); $('stop').setAttribute('aria-label', 'Stop ride'); }
  const c = $('connect');
  if (!c.dataset.armed) c.textContent = bikeWanted ? 'Disconnect bike' : 'Connect bike';
  c.classList.toggle('sec', bikeWanted);                     // once connected, Disconnect must not be the loudest button
  st.classList.toggle('running', !!run);
  st.classList.toggle('paused', !!run?.paused);
  st.classList.toggle('done', !run && !!done);
  st.classList.toggle('unsaved', unsaved);
  document.body.classList.toggle('riding', !!run);
  st.classList.toggle('max', big); document.body.classList.toggle('max', big);
  $('max').setAttribute('aria-pressed', String(big));
  $field('dur').disabled = !!run;
  for (const b of stepKeys) {                                 // greyed at the ends of the range
    const f = $field(b.dataset.for!) as HTMLInputElement, v = +f.value;
    b.disabled = f.disabled || (+b.dataset.d! < 0 ? v <= +f.min : v >= +f.max);
  }
  for (const b of progKeys()) b.disabled = !!run;
  $btn('tset').disabled = !deviceId || !!run;                // a test level would override the program mid-ride
  if (deviceId && cur && Date.now() - cur.at > 3000 && !stale) clearReadouts();
  const rec = !!run && !run.paused && !!deviceId && !stale;
  $('recstat').innerHTML = !run || run.paused ? '' : rec ? ' · <span class="recdot">●</span> Rec' : ' · no bike data';
  if (!run) {
    const p = !done && pending;
    setText('tlabel', done ? 'Ridden' : p ? 'Left' : 'Length');
    setText('tleft', done ? done.ridden : p ? mmss(timeLeft(p)) : mmss(segSecs() * NSEG + COOL));
    if (!s.dataset.armed) setText('seginfo', done ? done.msg : p ? 'Unfinished ride' : deviceId ? 'Ready' : 'Connect the bike to start');
    setText('tlev', tested ? level : lvlFor(P[p ? p.prog : done ? done.prog : sel][0]));   // the first level, before Start
    tile('tlev').classList.toggle('pre', !tested);
    const last = loadRide();
    setText('nextinfo', armNote || (done ? (done.kept && last ? rideTotals(last) : 'Under a minute · not kept') : p ? 'Resume it above, or keep it' : ''));
    $('nextinfo').classList.remove('soon');
  } else { tile('tlev').classList.remove('pre'); setText('tlabel', 'Time left'); }
  showRide();
}
// One accidental tap must not end anything: the first tap arms the key for 3 s, the second acts.
let armNote = '';   // what a two-tap key is about to do, shown in the cue line under the big time
function armed(btn: HTMLElement, label: string, act: () => void, note?: string) {
  if (btn.dataset.armed) { disarm(btn); act(); return; }
  btn.dataset.restore = btn.getAttribute('aria-label') || '';
  btn.textContent = label; btn.setAttribute('aria-label', label + ', tap again within 3 seconds');
  btn.classList.add('armed');
  if (note) { armNote = note; setText('nextinfo', note); $('nextinfo').classList.remove('soon'); }
  btn.dataset.armed = String(window.setTimeout(() => { disarm(btn); controls(); status(); }, 3000));
}
function disarm(btn: HTMLElement) {
  clearTimeout(Number(btn.dataset.armed)); delete btn.dataset.armed; btn.classList.remove('armed'); armNote = '';
  if (btn.dataset.restore) btn.setAttribute('aria-label', btn.dataset.restore); else btn.removeAttribute('aria-label');
}
function status() {
  if (!run) return;
  const n = $('nextinfo');
  let seg = `Seg ${run.seg + 1}/${NSEG}`, next = '', soon = false;
  if (run.paused && run.why === 'bike') {
    seg = 'Bike lost';
    next = 'Reconnecting' + (lostAt ? ' ' + mmss((Date.now() - lostAt) / 1000) : '…');
  } else if (run.paused) { seg = 'Paused'; next = 'Paused · tap Resume'; }
  else if (run.seg >= NSEG) { seg = 'Cool-down'; next = `Ride ends in ${mmss(run.segLeft)}`; }
  else if (run.seg === NSEG - 1) { next = `Cool-down L${range()[0]} in ${mmss(run.segLeft)}`; soon = run.segLeft <= 10; }
  else {
    const nl = lvlFor(P[run.prog][run.seg + 1]);
    if (nl !== level) { next = `Next L${nl} in ${mmss(run.segLeft)}`; soon = run.segLeft <= 10; }
  }
  if ($('seginfo').textContent !== seg) setText('seginfo', seg);
  if (armNote) return;
  n.textContent = next; n.classList.toggle('soon', soon);
}
let chgTimer: number | undefined;
function apply() {
  if (!run) return;
  const prev = level;
  level = run.seg >= NSEG ? range()[0] : lvlFor(P[run.prog][run.seg]);
  setText('tlev', level);
  if (prev !== level) {                       // flag the resistance change on the Level tile for 3 s
    const t = tile('tlev'); t.classList.add('chg');
    clearTimeout(chgTimer); chgTimer = window.setTimeout(() => t.classList.remove('chg'), 3000);
    if (prev >= 0 && !run.paused) navigator.vibrate?.(200);
  }
  misSince = 0;
  log((run.seg >= NSEG ? 'cool-down' : 'segment ' + (run.seg + 1)) + ' → level ' + level);
  status();
}
function tick() {
  if (!run || run.paused) return;
  record(run.rec);
  run.segLeft -= 1;
  if (run.segLeft <= 0) {
    run.seg++;
    if (run.seg > NSEG) { finish('done'); return; }
    run.segLeft += run.seg === NSEG ? COOL : run.segS; apply(); saveRun();   // carry the fraction: 16 segments rarely divide the length into whole seconds
  }
  if (++run.n % 15 === 0) saveRun();
  setText('tleft', mmss(timeLeft(run)));
  status(); controls(); draw();
}
// Straight to the next segment, also while paused (the ticking clock is stopped then).
function skipSegment() {
  if (!run) return;
  if (run.seg >= NSEG) { finish('done'); return; }
  run.seg++; run.segLeft = run.seg === NSEG ? COOL : run.segS;
  apply(); saveRun();
  setText('tleft', mmss(timeLeft(run)));
  controls(); draw();
}
// A ride under a minute isn't kept: say so before the confirming tap.
const short = () => run && run.rec.samples.length < 60 ? 'Under a minute: this ride won\'t be kept.' : undefined;
function setPaused(p: boolean, why: Run['why'] = null) {
  if (!run || run.paused === p) return;
  run.paused = p; run.why = p ? why : null;
  run.rec.events.push([Date.now(), p ? 'stopAll' : 'start']);
  saveRun(); status(); controls(); draw();
}
async function keepAwake(on: boolean) {
  try {
    if (on && 'wakeLock' in navigator) wake = await navigator.wakeLock.request('screen');
    else if (!on && wake) { await wake.release(); wake = null; }
  } catch {}
}
function pickProgram(p: Program) {
  sel = p; store.set('prog', sel); done = null; loadLevels();
  for (const x of progKeys()) x.setAttribute('aria-pressed', String(progOf(x) === sel));
  peekI = -1; screenHint('');
  controls(); draw();
}
function go(r: Run) {                         // start or resume a run
  done = null; tested = false; screenHint(''); run = r; sel = r.prog; loadLevels();
  setText('dist', (r.rec.d / 1000).toFixed(2));   // 0.00 for a new ride, the total so far on resume
  for (const x of progKeys()) x.setAttribute('aria-pressed', String(progOf(x) === sel));
  level = -1; apply();
  setText('tleft', mmss(timeLeft(r)));
  clearInterval(timer); timer = window.setInterval(tick, 1000);
  setBig(true); saveRun(); keepAwake(true); controls(); draw();
}
function finish(kind: Done['kind']) {
  if (!run) return;
  const { rec, prog, seg } = run, kept = saveRide(rec, prog), ridden = mmss(rec.samples.length);
  clearInterval(timer); run = null; saveRun();
  const msg = kind === 'done' ? `${prog} complete` : 'Stopped';
  done = { prog, ridden, kept, kind, msg, seg: kind === 'done' ? NSEG : seg };
  level = range()[0]; setText('tlev', level);
  setText('seginfo', msg);
  for (const id of ['skip', 'stop', 'connect', 'hrconnect']) { const b = $(id); if (b.dataset.armed) disarm(b); }
  screenHint('');
  setBig(false); keepAwake(false); controls(); draw();
}
function startNew() {
  const segS = (+$field('dur').value * 60) / NSEG;
  go({ prog: sel, seg: 0, segS, segLeft: segS, paused: false, why: null, n: 0, rec: newRec() });
}
$btn('start').onclick = () => {
  if (run) { setPaused(!run.paused, 'user'); return; }
  const last = loadRide(), lose: string[] = [];
  if (pending) lose.push('the unfinished ride will be discarded');
  if (last && !last.saved) lose.push('the unsaved last ride will be replaced');
  if (!lose.length || $('start').dataset.armed) {
    if ($('start').dataset.armed) disarm($('start'));
    if (pending) { pending = null; saveRun(); showResume(); }
    startNew(); return;
  }
  const why = lose.join(' and ');
  armed($('start'), narrow() ? 'Start?' : 'Confirm start', () => {}, why[0].toUpperCase() + why.slice(1) + '.');
};
$btn('skip').onclick = () => {
  if (!run) return;
  const sh = narrow();
  if (run.seg >= NSEG) armed($('skip'), sh ? 'Finish?' : 'Confirm finish', () => finish('done'), short());
  else armed($('skip'), sh ? 'Skip?' : 'Confirm next', skipSegment);
};
$btn('stop').onclick = () => { if (run) armed($('stop'), narrow() ? 'Stop?' : 'Confirm stop', () => finish('stopped'), short()); };
$btn('connect').onclick = connect;
let tested = false;   // a "Test a level" value is on the bike, not the program's first level
$field('tl').addEventListener('change', () => { $field('tl').value = String(clampLvl($field('tl').value)); controls(); });
$btn('tset').onclick = () => { if (run) return; tested = true; level = clampLvl($field('tl').value); misSince = 0; controls(); log('level → ' + level); };

$('grid').onclick = (e) => {
  const b = (e.target as Element).closest<HTMLElement>('.prog');
  if (!b || run) return;
  pickProgram(progOf(b));
  if (pc.classList.contains('modal')) pc.close();
};
// The program name on the screen opens the program card as a panel. During a ride the programs are locked
// but Easiest/Hardest stay open, so the level can be eased or raised without leaving full screen.
const pc = $('progcard') as HTMLDialogElement;
$btn('pick').onclick = () => {
  pc.removeAttribute('open');      // not close(): its late close event would undo the panel
  pc.classList.add('modal'); pc.showModal();
  (run ? stepKeys.find((b) => b.dataset.for === 'lo') : progKeys().find((b) => progOf(b) === sel))?.focus();   // not the field: it would pop up the keyboard mid-ride
};
pc.addEventListener('close', () => {
  if (!pc.classList.contains('modal')) return;
  pc.classList.remove('modal');
  pc.setAttribute('open', '');      // back inline; show() would move focus and scroll the page
  $btn('pick').focus({ preventScroll: true });
});
$btn('pickdone').onclick = () => pc.close();
pc.addEventListener('click', (e) => {      // a tap on the dimmed backdrop closes it
  const r = pc.getBoundingClientRect();
  if (e.target === pc && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) pc.close();
});
// Level range: preview while typing before a ride; validated and applied on commit (never mid-keystroke during a ride)
function commitLevels() {
  const loF = $field('lo'), hiF = $field('hi');
  const lo = clampLvl(loF.value); let hi = clampLvl(hiF.value), note = '';
  if (String(lo) !== loF.value || String(hi) !== hiF.value) note = 'Levels go from 1 to 32.';
  if (hi < lo) { hi = lo; note = 'Hardest raised to match Easiest.'; }
  loF.value = String(lo); hiF.value = String(hi); setText('setmsg', note);
  lvSet('lo', lo); lvSet('hi', hi);
  done = null;
  if (run) apply(); else controls();
  draw();
}
for (const id of ['lo', 'hi'] as const) {
  const f = $field(id);
  f.addEventListener('input', () => { if (!run && f.value !== '') { lvSet(id, f.value); done = null; controls(); draw(); } });
  f.addEventListener('change', commitLevels);
}
// Length: preview while typing a valid value; checked and corrected on commit; quick buttons set it at once
function durChanged() { store.set('dur', $field('dur').value); done = null; controls(); draw(); }
$field('dur').addEventListener('input', () => { if (!run && durOk($field('dur').value)) durChanged(); });
$field('dur').addEventListener('change', () => {
  const f = $field('dur'), n = Math.min(DUR_MAX, Math.max(DUR_MIN, Math.round(+f.value) || +store.get('dur', '20')));
  setText('setmsg', String(n) !== f.value ? `Length is ${DUR_MIN} to ${DUR_MAX} minutes.` : '');
  f.value = String(n); durChanged();
});
// − / + keys: step to the next multiple of the step (37 → 40), then commit through the field's own checks
for (const b of stepKeys) b.onclick = () => {
  const f = $field(b.dataset.for!), d = +b.dataset.d!, a = Math.abs(d), v = +f.value || 0;
  if (f.disabled) return;
  f.value = String(d > 0 ? Math.floor(v / a) * a + a : Math.ceil(v / a) * a - a);
  f.dispatchEvent(new Event('change'));
};
document.addEventListener('visibilitychange', () => {
  if (!run) return;
  if (document.visibilityState === 'visible') keepAwake(true); else saveRun();
});
addEventListener('pagehide', () => saveRun());
// Keyboard / Bluetooth remote: Space = start/pause/resume, N = next, Esc = stop (each still needs its confirm tap), F = full screen
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA|BUTTON|SUMMARY)$/.test((e.target as Element).tagName)) return;
  const b = e.key === ' ' ? $btn('start') : e.key === 'n' || e.key === 'N' ? $btn('skip') : e.key === 'Escape' ? $btn('stop') : e.key === 'f' || e.key === 'F' ? $btn('max') : null;
  if (b && !b.disabled) { e.preventDefault(); b.click(); }
});

// ---- Ride recording ----
const lastOf = <T>(a: T[]) => a[a.length - 1];
const newRec = (): Rec => ({ start: Date.now(), samples: [], events: [], d: 0, kcal0: null, kcal: 0 });

function record(r: Rec) {
  const now = Date.now(), last = lastOf(r.samples);
  // Seconds without a fresh packet (Bluetooth dropped) are left out, not filled with zeros.
  if (!deviceId || !cur || now - cur.at > 3000 || (last && now - last[0] < 900)) return;
  r.d += cur.s / 3.6;                      // the bike sends no distance: add up speed each second
  if (r.kcal0 == null) r.kcal0 = cur.kcal;
  r.kcal = Math.max(0, cur.kcal - r.kcal0);
  r.samples.push([now, cur.p, cur.c, cur.s, cur.h, Math.round(r.d * 10) / 10]);
  setText('dist', (r.d / 1000).toFixed(2));
}

// localStorage is outside the app's control: anything unreadable counts as nothing saved.
function readJson<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}
let lastRide: LastRide | null | undefined;
function loadRide() {
  if (lastRide === undefined) lastRide = readJson<LastRide>('esx500.ride');
  return lastRide;
}
function putRide(r: LastRide) {
  lastRide = r;
  try { localStorage.setItem('esx500.ride', JSON.stringify(r)); } catch (e) { log('could not store the ride: ' + errMsg(e)); }
  showRide();
}
function saveRide(rec: Rec, prog: Program) {
  if (rec.samples.length < 60) { log('ride under 60 s, not kept'); return false; }
  putRide({ start: rec.start, prog, kcal: rec.kcal, samples: rec.samples, events: rec.events,
    name: `ESX 500 · ${prog} · ${Math.round(rec.samples.length / 60)} min`, saved: false });
  rideMsg('');
  if (Capacitor.isNativePlatform()) void autoSave(loadRide()!);
  return true;
}
// The app's own Documents folder shows in Files as On My iPad › ESX 500 (UIFileSharingEnabled in setup-ios.sh).
const fitName = (r: LastRide) => 'esx500-' + new Date(r.start).toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.fit';
async function writeFit(r: LastRide) {
  let b64 = ''; for (const b of buildFit(r)) b64 += String.fromCharCode(b);
  return (await Filesystem.writeFile({ path: fitName(r), data: btoa(b64), directory: Directory.Documents })).uri;
}
async function autoSave(r: LastRide) {
  try { await writeFit(r); r.saved = true; putRide(r); controls(); log('ride saved to Files: ' + fitName(r)); }
  catch (e) { log('auto-save failed: ' + errMsg(e)); }   // the ride stays unsaved and Save / share still works
}
const rideMsg = (t: string) => setText('ridemsg', t);
function rideTotals(r: LastRide) {
  const n = r.samples.length, w = Math.round(r.samples.reduce((a, s) => a + s[1], 0) / n);
  const hr = r.samples.filter((s) => s[4]), ahr = hr.length ? Math.round(hr.reduce((a, s) => a + s[4], 0) / hr.length) : 0;
  return [(lastOf(r.samples)[5] / 1000).toFixed(2) + ' km', 'avg ' + w + ' W', ahr ? 'avg ' + ahr + ' bpm' : '', r.kcal ? r.kcal + ' kcal' : '']
    .filter(Boolean).join(' · ');
}
function showRide() {
  const r = loadRide();
  $('ride').hidden = !r || !!run;             // the last ride stays out of the way during a new one
  if (!r || run) return;
  const named = r.name.match(/P\d+/)?.[0];
  const prog = r.prog ?? (isProgram(named) ? named : sel);
  setText('ridename', r.name);
  setText('ridesum', [
    new Date(r.start).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    mmss(r.samples.length) + ' moving', rideTotals(r),
  ].join(' · '));
  $('ridesaved').innerHTML = (r.saved ? (Capacitor.isNativePlatform() ? 'FIT saved ✓ in Files › On My iPad › ESX 500. ' : 'FIT saved ✓ ') : 'Kept on this device, not on Garmin yet. Save the FIT file, then ') +
    '<a href="https://connect.garmin.com/modern/import-data" target="_blank" rel="noopener">import it on Garmin Connect</a> ' +
    '(it syncs to Strava if linked) or <a href="https://www.strava.com/upload/select" target="_blank" rel="noopener">upload it to Strava</a>.';
  setText('savefit', r.saved ? 'Share again' : 'Save / share FIT');
  $('savefit').classList.toggle('sec', r.saved);
  setText('again', `Ride ${prog} again`);
  $('again').dataset.p = prog;
}

async function saveFit() {
  const r = loadRide(); if (!r) return;
  const name = fitName(r);
  try {
    if (Capacitor.isNativePlatform()) {
      // the app's WebView can't download files, so write it (again, in case it was deleted) and open the share sheet
      const uri = await writeFit(r);
      try { await Share.share({ title: r.name, files: [uri] }); }
      catch (e) { if (/cancel/i.test(errMsg(e))) return; throw e; }   // cancelled: the ride stays unsaved
      r.saved = true; putRide(r); rideMsg(''); controls();
      return;
    }
    const file = new File([buildFit(r) as BlobPart], name, { type: 'application/octet-stream' });
    let shared = false;
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: r.name }); shared = true; }
      catch (e) { if (isAbort(e)) throw e; }   // other share errors: fall back to a download
    }
    if (!shared) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    r.saved = true; putRide(r); rideMsg('');
  } catch (e) {
    if (isAbort(e)) return;
    log('save failed: ' + errMsg(e));
    rideMsg('Couldn\'t save the file. Check the device has free storage, then try again.');
  }
  controls();
}
$btn('savefit').onclick = saveFit;
$btn('psave').onclick = saveFit;
$btn('again').onclick = () => {
  if (run) return;
  pickProgram(progOf($('again')));
  scrollTo({ top: 0 });
};

// ---- Unfinished ride: saved every 15 s so a reload, crash or closed tab doesn't lose it ----
function saveRun() {
  try {
    if (run) localStorage.setItem('esx500.run', JSON.stringify({ ...run, savedAt: Date.now() } satisfies SavedRun));
    else localStorage.removeItem('esx500.run');
  } catch (e) { log('could not store the ride in progress: ' + errMsg(e)); }
}
function showResume() {
  $('resume').hidden = !pending;
  if (!pending) return;
  setText('resumesum', `${pending.prog}, ${pending.seg >= NSEG ? 'cool-down' : `segment ${pending.seg + 1} of ${NSEG}`}, ${mmss(timeLeft(pending))} left, ` +
    `${mmss(pending.rec.samples.length)} recorded.`);
  $btn('resumego').disabled = !deviceId;
  if (!$('resumego').dataset.armed && !$('resumesave').dataset.armed && !$('resumedrop').dataset.armed)
    setText('resumehint', deviceId ? '' : 'Connect the bike to resume.');
}
// Resuming or ending the unfinished ride will replace an unsaved last ride: say so and ask for a second tap.
function guardLast(btn: HTMLElement, label: string, act: () => void) {
  const last = loadRide();
  if (last && !last.saved && !btn.dataset.armed) {
    setText('resumehint', 'Your last ride isn\'t saved as a FIT file yet and will be replaced.');
    armed(btn, label, act); return;
  }
  if (btn.dataset.armed) disarm(btn);
  act();
}
$btn('resumego').onclick = () => guardLast($('resumego'), 'Confirm resume', () => {
  const r = pending; if (!r) return;
  pending = null; showResume();
  // the time the app was closed counts as a pause in the file
  if (!r.paused) r.rec.events.push([r.savedAt, 'stopAll']);
  r.rec.events.push([Date.now(), 'start']);
  r.paused = false; r.why = null;
  const { savedAt, ...runOnly } = r;
  go(runOnly);
});
$btn('resumesave').onclick = () => guardLast($('resumesave'), 'Confirm end', () => {
  const r = pending; if (!r) return;
  const kept = saveRide(r.rec, r.prog);
  done = { prog: r.prog, ridden: mmss(r.rec.samples.length), kept, kind: 'stopped', msg: 'Stopped', seg: r.seg };
  pending = null; saveRun(); showResume();
  controls(); draw();
});
$btn('resumedrop').onclick = () => armed($('resumedrop'), 'Confirm discard', () => {
  pending = null; saveRun(); showResume(); controls(); draw();
});
showResume();
controls();

// Offline support for the web version (not needed inside the native app)
if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
draw();
