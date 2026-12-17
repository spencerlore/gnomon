// Where the sun is, and what part of the day that makes it.
//
// The sums are the ones in NOAA's solar calculator (Meeus's low-accuracy method). Between the
// polar circles they put sunrise and sunset within a minute or so, which is far more than
// lighting a web page needs.

export type PhaseName = 'dawn' | 'day' | 'golden' | 'dusk' | 'night';

export interface SunPosition {
  altitude: number; // degrees above the horizon, negative below it
  azimuth: number;  // degrees clockwise from north
}

export interface SunTimes {
  dawn: Date | null;
  sunrise: Date | null;
  noon: Date;
  sunset: Date | null;
  dusk: Date | null;
  always: 'up' | 'down' | null; // set when the sun does not cross the horizon that day
}

const RAD = Math.PI / 180, DAY = 86400000, MIN = 60000;

export const HORIZON = -0.833; // refraction plus the sun's radius: its top edge is on the horizon
export const TWILIGHT = -6;    // civil twilight
export const LOW = 6;          // under this the light is still long and soft

const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);
const tan = (deg: number) => Math.tan(deg * RAD);
const mod = (a: number, n: number) => ((a % n) + n) % n;

// The sun's declination (degrees) and the equation of time (minutes) at an instant.
function solar(t: number) {
  const T = (t / DAY + 2440587.5 - 2451545) / 36525; // Julian centuries since J2000
  const L0 = mod(280.46646 + T * (36000.76983 + 0.0003032 * T), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * sin(omega);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * cos(omega);
  const decl = Math.asin(sin(eps) * sin(lambda)) / RAD;
  const y = tan(eps / 2) ** 2;
  const eot = 4 / RAD * (y * sin(2 * L0) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L0)
    - 0.5 * y * y * sin(4 * L0) - 1.25 * e * e * sin(2 * M));
  return { decl, eot };
}

// Altitude, azimuth and hour angle. The hour angle is negative before solar noon.
function look(t: number, lat: number, lon: number) {
  const { decl, eot } = solar(t);
  const hour = mod(mod(t, DAY) / MIN + eot + 4 * lon, 1440) / 4 - 180;
  const altitude = Math.asin(sin(lat) * sin(decl) + cos(lat) * cos(decl) * cos(hour)) / RAD;
  const azimuth = mod(Math.atan2(sin(hour), cos(hour) * sin(lat) - tan(decl) * cos(lat)) / RAD + 180, 360);
  return { altitude, azimuth, hour };
}

export function sunPosition(date: Date, lat: number, lon: number): SunPosition {
  const { altitude, azimuth } = look(date.getTime(), lat, lon);
  return { altitude, azimuth };
}

// Cosine of the hour angle at which the sun stands at altitude h. Outside -1..1 it never does.
const reach = (h: number, lat: number, decl: number) => (sin(h) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));

// The day is the local solar day the instant falls in, so asking at 11pm in Auckland
// answers for Auckland's date and not Greenwich's.
export function sunTimes(date: Date, lat: number, lon: number): SunTimes {
  const shift = lon * 4 * MIN;
  const mean = Math.floor((date.getTime() + shift) / DAY) * DAY - shift + DAY / 2; // mean solar noon
  const noon = mean - solar(mean).eot * MIN;

  const cross = (h: number, side: -1 | 1) => {
    let t = noon;
    // The declination drifts through the day, so guess from noon and then correct twice.
    for (let n = 0; n < 3; n++) {
      const { decl, eot } = solar(t);
      const c = reach(h, lat, decl);
      if (Math.abs(c) > 1) return null;
      t = mean - eot * MIN + side * Math.acos(c) / RAD * 4 * MIN;
    }
    return new Date(t);
  };

  const c = reach(HORIZON, lat, solar(noon).decl);
  return {
    dawn: cross(TWILIGHT, -1),
    sunrise: cross(HORIZON, -1),
    noon: new Date(noon),
    sunset: cross(HORIZON, 1),
    dusk: cross(TWILIGHT, 1),
    always: c < -1 ? 'up' : c > 1 ? 'down' : null
  };
}

// The fixed timetable, for when there is no location to ask the sun about.
export function phaseForHour(h: number): PhaseName {
  return h < 5 ? 'night' : h < 7.5 ? 'dawn' : h < 17 ? 'day' : h < 19 ? 'golden' : h < 20.5 ? 'dusk' : 'night';
}

// Without a place this falls back to the clock, read in the machine's own time zone.
export function phaseAt(date: Date, lat?: number, lon?: number): PhaseName {
  if (lat === undefined || lon === undefined) return phaseForHour(date.getHours() + date.getMinutes() / 60);
  const { altitude, hour } = look(date.getTime(), lat, lon);
  if (altitude < TWILIGHT) return 'night';
  if (hour < 0) return altitude < LOW ? 'dawn' : 'day';
  return altitude >= LOW ? 'day' : altitude >= HORIZON ? 'golden' : 'dusk';
}

// Brightness from 0 (end of twilight) to 1 (sun well up), eased at both ends.
export function light(altitude: number): number {
  const x = Math.min(1, Math.max(0, (altitude - TWILIGHT) / (LOW - TWILIGHT)));
  return x * x * (3 - 2 * x);
}
