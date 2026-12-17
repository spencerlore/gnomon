import { test } from 'node:test';
import assert from 'node:assert/strict';
import { light, phaseAt, phaseForHour, sunPosition, sunTimes } from '../src/solar-position.ts';
import type { PhaseName } from '../src/solar-position.ts';

const MIN = 60000;
const utc = (s: string) => new Date(s + 'Z');
const near = (got: Date | null, want: string, minutes: number) => {
  assert.ok(got, `expected a time near ${want}`);
  const off = Math.abs(got.getTime() - utc(want).getTime()) / MIN;
  assert.ok(off <= minutes, `${got.toISOString()} is ${off.toFixed(1)} min from ${want}`);
};

const GREENWICH = [51.48, 0] as const, ATHENS = [37.98, 23.73] as const, TROMSO = [69.65, 18.96] as const;

test('Greenwich on the June solstice', () => {
  const t = sunTimes(utc('2026-06-21T12:00:00'), ...GREENWICH);
  near(t.sunrise, '2026-06-21T03:43:00', 2);
  near(t.sunset, '2026-06-21T20:21:00', 2);
  near(t.noon, '2026-06-21T12:02:00', 1);
  assert.equal(t.always, null);
});

test('Athens on the June solstice', () => {
  const t = sunTimes(utc('2026-06-21T10:00:00'), ...ATHENS);
  near(t.sunrise, '2026-06-21T03:02:00', 3);
  near(t.sunset, '2026-06-21T17:51:00', 3);
});

test('the equinox day at the equator is twelve hours and a bit', () => {
  const t = sunTimes(utc('2026-03-20T12:00:00'), 0, 0);
  const hours = (t.sunset!.getTime() - t.sunrise!.getTime()) / 3600000;
  assert.ok(hours > 12.05 && hours < 12.15, `${hours}`);
  assert.ok(Math.abs(sunPosition(t.sunrise!, 0, 0).azimuth - 90) < 1);
  assert.ok(Math.abs(sunPosition(t.sunset!, 0, 0).azimuth - 270) < 1);
});

test('solar noon wanders around twelve by the equation of time', () => {
  near(sunTimes(utc('2026-11-03T12:00:00'), 0, 0).noon, '2026-11-03T11:43:35', 1);
  near(sunTimes(utc('2026-02-11T12:00:00'), 0, 0).noon, '2026-02-11T12:14:15', 1);
  for (let d = 0; d < 365; d += 7) {
    const noon = sunTimes(new Date(Date.UTC(2026, 0, 1 + d, 12)), 0, 0).noon;
    assert.ok(Math.abs(noon.getUTCHours() * 60 + noon.getUTCMinutes() - 720) <= 17);
  }
});

test('the sun is highest and due south at noon', () => {
  const t = sunTimes(utc('2026-06-21T10:00:00'), ...ATHENS);
  const p = sunPosition(t.noon, ...ATHENS);
  assert.ok(Math.abs(p.altitude - (90 - (37.98 - 23.44))) < 0.05, `${p.altitude}`);
  assert.ok(Math.abs(p.azimuth - 180) < 0.5, `${p.azimuth}`);
  for (const m of [-30, 30]) {
    assert.ok(sunPosition(new Date(t.noon.getTime() + m * MIN), ...ATHENS).altitude < p.altitude);
  }
});

test('rise and set are where the sun crosses the horizon', () => {
  for (const [lat, lon] of [ATHENS, GREENWICH, [-33.87, 151.21], [64.15, -21.94]] as const) {
    for (const day of ['2026-01-15', '2026-04-10', '2026-08-30', '2026-12-16']) {
      const t = sunTimes(utc(day + 'T12:00:00'), lat, lon);
      for (const [when, alt] of [[t.dawn, -6], [t.sunrise, -0.833], [t.sunset, -0.833], [t.dusk, -6]] as const) {
        assert.ok(when, `${day} at ${lat}`);
        assert.ok(Math.abs(sunPosition(when, lat, lon).altitude - alt) < 0.01);
      }
      assert.ok(t.dawn! < t.sunrise! && t.sunrise! < t.noon && t.noon < t.sunset! && t.sunset! < t.dusk!);
    }
  }
});

test('Tromso: midnight sun and polar night', () => {
  const june = sunTimes(utc('2026-06-21T12:00:00'), ...TROMSO);
  assert.equal(june.always, 'up');
  assert.equal(june.sunrise, null);
  assert.equal(june.sunset, null);

  const december = sunTimes(utc('2026-12-21T12:00:00'), ...TROMSO);
  assert.equal(december.always, 'down');
  assert.equal(december.sunrise, null);
  assert.equal(december.sunset, null);
  // The sun gets within about three degrees of the horizon, so there is still a twilight.
  assert.ok(december.dawn && december.dusk);
  assert.equal(phaseAt(december.noon, ...TROMSO), 'dusk');
  assert.equal(phaseAt(utc('2026-12-21T00:00:00'), ...TROMSO), 'night');
});

test('the day belongs to the place, not to Greenwich', () => {
  // 23:00 on 21 June in Auckland is still 11:00 UTC that day; 01:00 the next morning is not.
  const late = sunTimes(utc('2026-06-21T11:00:00'), -36.85, 174.76);
  const early = sunTimes(utc('2026-06-21T13:00:00'), -36.85, 174.76);
  assert.ok(early.noon.getTime() - late.noon.getTime() > 23 * 3600000);
});

test('phases come in order through a day', () => {
  const order: PhaseName[] = ['night', 'dawn', 'day', 'golden', 'dusk', 'night'];
  for (const day of ['2026-01-10', '2026-03-20', '2026-06-21', '2026-10-05']) {
    const noon = sunTimes(utc(day + 'T10:00:00'), ...ATHENS).noon.getTime();
    const seen: PhaseName[] = [];
    for (let m = -720; m < 720; m++) {
      const p = phaseAt(new Date(noon + m * MIN), ...ATHENS);
      if (seen.at(-1) !== p) seen.push(p);
    }
    assert.deepEqual(seen, order, day);
  }
});

test('phases change at the times sunTimes gives', () => {
  const t = sunTimes(utc('2026-09-01T10:00:00'), ...ATHENS);
  const at = (d: Date | null, m: number) => phaseAt(new Date(d!.getTime() + m * MIN), ...ATHENS);
  assert.deepEqual([at(t.dawn, -1), at(t.dawn, 1)], ['night', 'dawn']);
  assert.deepEqual([at(t.sunrise, -1), at(t.sunrise, 1)], ['dawn', 'dawn']);
  assert.deepEqual([at(t.sunset, -1), at(t.sunset, 1)], ['golden', 'dusk']);
  assert.deepEqual([at(t.dusk, -1), at(t.dusk, 1)], ['dusk', 'night']);
});

test('with no place the clock decides', () => {
  assert.deepEqual([0, 4.9, 5, 7.4, 7.5, 12, 16.9, 17, 18.9, 19, 20.4, 20.5, 23.9].map(phaseForHour),
    ['night', 'night', 'dawn', 'dawn', 'day', 'day', 'day', 'golden', 'golden', 'dusk', 'dusk', 'night', 'night']);
  assert.equal(phaseAt(new Date(2026, 5, 21, 12, 0)), 'day');
  assert.equal(phaseAt(new Date(2026, 5, 21, 3, 30)), 'night');
  assert.equal(phaseAt(new Date(2026, 5, 21, 18, 59)), 'golden');
});

test('light runs from 0 to 1 and never goes backwards', () => {
  assert.equal(light(-30), 0);
  assert.equal(light(-6), 0);
  assert.equal(light(0), 0.5);
  assert.equal(light(6), 1);
  assert.equal(light(60), 1);
  for (let a = -6; a < 6; a += 0.25) assert.ok(light(a + 0.25) > light(a));
});
