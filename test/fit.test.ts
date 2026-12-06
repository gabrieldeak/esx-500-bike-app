import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Decoder, Stream } from '@garmin/fitsdk';
import { buildFit, type Ride, type Sample } from '../src/fit.ts';

test('buildFit writes a valid indoor cycling activity that decodes back', () => {
  const t0 = Date.UTC(2026, 11, 6, 18, 0, 0);
  const samples: Sample[] = [];
  let d = 0;
  for (let i = 1; i <= 120; i++) {
    if (i > 60 && i <= 90) continue; // 30 s pause
    d += 30 / 3.6;
    samples.push([t0 + i * 1000, 150, 80, 30, i % 2 ? 120 : 0, d]);
  }
  const ride: Ride = { start: t0, kcal: 25, samples, events: [[t0 + 60500, 'stopAll'], [t0 + 90500, 'start']] };

  const dec = new Decoder(Stream.fromByteArray(buildFit(ride)));
  assert.ok(dec.isFIT() && dec.checkIntegrity(), 'header and CRC are valid');
  const { messages, errors } = dec.read();
  const m = messages as Required<typeof messages>;
  assert.deepEqual(errors, []);

  assert.equal(m.recordMesgs.length, 90);
  assert.equal(m.recordMesgs[0].power, 150);
  assert.ok(Math.abs(m.recordMesgs[0].speed! - 30 / 3.6) < 0.01);
  assert.equal(m.recordMesgs[0].heartRate, 120);
  assert.equal(m.recordMesgs[1].heartRate, undefined, 'hr 0 is left out');

  const s = m.sessionMesgs[0];
  assert.equal(s.sport, 'cycling');
  assert.equal(s.subSport, 'indoorCycling');
  assert.equal(s.totalElapsedTime, 120);
  assert.equal(s.totalTimerTime, 90);
  assert.equal(s.totalCalories, 25);
  assert.equal(s.avgPower, 150);
  assert.ok(Math.abs(s.totalDistance! - 750) < 0.1);

  assert.deepEqual(m.eventMesgs.map((e) => e.eventType), ['start', 'stopAll', 'start', 'stopAll']);
  assert.equal(m.activityMesgs.length, 1);
});
