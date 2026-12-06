// Builds a FIT activity file (cycling / indoor cycling) from a recorded ride.
import { Encoder, Profile } from '@garmin/fitsdk';
import type { Mesg, ActivityMesg, EventMesg, FileIdMesg, LapMesg, RecordMesg, SessionMesg } from '@garmin/fitsdk';

/** One second of riding: [time ms, power W, cadence rpm, speed km/h, heart rate bpm (0 = none), distance m]. */
export type Sample = [t: number, power: number, cadence: number, kmh: number, hr: number, dist: number];
/** Pause ('stopAll') and resume ('start') marks. */
export type RideEvent = [t: number, type: 'stopAll' | 'start'];
export interface Ride { start: number; kcal: number; samples: Sample[]; events: RideEvent[] }

const M = Profile.MesgNum;
const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : undefined);
const max = (a: number[]) => (a.length ? Math.max(...a) : undefined);

export function buildFit(ride: Ride): Uint8Array {
  const { samples, events } = ride;
  const start = new Date(ride.start), end = new Date(samples[samples.length - 1][0]);
  const elapsed = (+end - +start) / 1000;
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
  } satisfies LapMesg & SessionMesg;

  const enc = new Encoder();
  // put<RecordMesg>(…) checks each message against its own type, not the loose base Mesg
  const put = <T extends Mesg>(n: number, m: T) => enc.onMesg(n, m);
  put<FileIdMesg>(M.FILE_ID, { type: 'activity', manufacturer: 'development', product: 500, timeCreated: start });
  put<EventMesg>(M.EVENT, { timestamp: start, event: 'timer', eventType: 'start' });

  let e = 0;
  for (const [t, p, c, kmh, h, d] of samples) {
    while (e < events.length && events[e][0] <= t) {
      put<EventMesg>(M.EVENT, { timestamp: new Date(events[e][0]), event: 'timer', eventType: events[e][1] });
      e++;
    }
    put<RecordMesg>(M.RECORD, {
      timestamp: new Date(t), power: p, cadence: c, speed: kmh / 3.6, distance: d,
      heartRate: h || undefined,
    });
  }

  put<EventMesg>(M.EVENT, { timestamp: end, event: 'timer', eventType: 'stopAll' });
  put<LapMesg>(M.LAP, { timestamp: end, messageIndex: 0, event: 'lap', eventType: 'stop', ...totals });
  put<SessionMesg>(M.SESSION, {
    timestamp: end, messageIndex: 0, event: 'session', eventType: 'stop', sport: 'cycling', subSport: 'indoorCycling',
    firstLapIndex: 0, numLaps: 1, ...totals,
  });
  put<ActivityMesg>(M.ACTIVITY, { timestamp: end, numSessions: 1, type: 'manual', event: 'activity', eventType: 'stop', totalTimerTime: timer });
  return enc.close();
}
