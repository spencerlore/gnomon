#!/usr/bin/env node
// solar-position <lat> <lon> [date]    The day's sun times for a place, and the phase right now.
import { light, phaseAt, sunPosition, sunTimes } from './solar-position.ts';

const [la, lo, when] = process.argv.slice(2);
const lat = Number(la), lon = Number(lo);
if (la === undefined || lo === undefined || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) {
  console.error('usage: solar-position <lat> <lon> [date]\n  solar-position 37.98 23.73\n  solar-position 37.98 23.73 2026-06-21\n  solar-position 37.98 23.73 2026-06-21T18:30:00Z');
  process.exit(1);
}

// A bare date means that day at this place, so aim for its midday and not Greenwich's midnight.
const bare = when !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(when);
const date = when === undefined ? new Date() : new Date(bare ? Date.parse(when) + 43200000 - lon * 240000 : when);
if (Number.isNaN(date.getTime())) {
  console.error(`solar-position: cannot read "${when}" as a date`);
  process.exit(1);
}

const two = (n: number) => String(n).padStart(2, '0');
const local = (d: Date | null) => d ? `${two(d.getHours())}:${two(d.getMinutes())}` : '--:--';
const utc = (d: Date | null) => d ? `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : '--:--';

const t = sunTimes(date, lat, lon);
const day = new Date(t.noon.getTime() + lon * 240000).toISOString().slice(0, 10);
console.log(`${lat}, ${lon} on ${day}\n`);
console.log('          here   UTC');
for (const k of ['dawn', 'sunrise', 'noon', 'sunset', 'dusk'] as const) {
  console.log(`${k.padEnd(9)} ${local(t[k])}  ${utc(t[k])}`);
}
if (t.always) console.log(`\nThe sun stays ${t.always} all day.`);

if (!bare) {
  const p = sunPosition(date, lat, lon);
  console.log(`\n${when === undefined ? 'now' : 'then'}: ${phaseAt(date, lat, lon)}, sun at ${p.altitude.toFixed(1)} deg, bearing ${p.azimuth.toFixed(0)}, light ${light(p.altitude).toFixed(2)}`);
}
console.log('\n"here" is this machine\'s clock, not the place\'s.');
