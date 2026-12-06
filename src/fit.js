// Builds a FIT activity file (cycling / indoor cycling) from a recorded ride.
// ride = { start: ms, kcal, samples: [[t ms, power W, cadence rpm, speed km/h, hr bpm (0 = none), distance m]],
//          events: [[t ms, 'stopAll' | 'start']] }   (pause / resume)
import { Encoder, Profile } from '@garmin/fitsdk';

const M = Profile.MesgNum;
const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : undefined);
const max = (a) => (a.length ? Math.max(...a) : undefined);

export function buildFit(ride) {
  const { samples, events } = ride;
  const start = new Date(ride.start), end = new Date(samples[samples.length - 1][0]);
  const elapsed = (end - start) / 1000;
  // paused time = each stopAll up to the next start (or the end of the ride)
  let paused = 0;
  events.forEach(([t, type], i) => { if (type === 'stopAll') paused += Math.max(0, Math.min(events[i + 1]?.[0] ?? +end, +end) - t) / 1000; });
  const timer = Math.max(0, elapsed - paused);

  const pow = samples.map((s) => s[1]), cad = samples.map((s) => s[2]), hr = samples.map((s) => s[4]).filter(Boolean);
  const totals = {
    startTime: start, totalElapsedTime: elapsed, totalTimerTime: timer,
    totalDistance: samples[samples.length - 1][5], totalCalories: ride.kcal || undefined,
    avgPower: avg(pow), maxPower: max(pow), avgCadence: avg(cad), maxCadence: max(cad),
    avgHeartRate: avg(hr), maxHeartRate: max(hr),
  };

  const enc = new Encoder();
  enc.onMesg(M.FILE_ID, { type: 'activity', manufacturer: 'development', product: 500, timeCreated: start });
  enc.onMesg(M.EVENT, { timestamp: start, event: 'timer', eventType: 'start' });

  let e = 0;
  for (const [t, p, c, kmh, h, d] of samples) {
    while (e < events.length && events[e][0] <= t) {
      enc.onMesg(M.EVENT, { timestamp: new Date(events[e][0]), event: 'timer', eventType: events[e][1] });
      e++;
    }
    enc.onMesg(M.RECORD, {
      timestamp: new Date(t), power: p, cadence: c, speed: kmh / 3.6, distance: d,
      heartRate: h || undefined,
    });
  }

  enc.onMesg(M.EVENT, { timestamp: end, event: 'timer', eventType: 'stopAll' });
  enc.onMesg(M.LAP, { timestamp: end, messageIndex: 0, event: 'lap', eventType: 'stop', ...totals });
  enc.onMesg(M.SESSION, {
    timestamp: end, messageIndex: 0, event: 'session', eventType: 'stop', sport: 'cycling', subSport: 'indoorCycling',
    firstLapIndex: 0, numLaps: 1, ...totals,
  });
  enc.onMesg(M.ACTIVITY, { timestamp: end, numSessions: 1, type: 'manual', event: 'activity', eventType: 'stop', totalTimerTime: timer });
  return enc.close();
}
