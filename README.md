# gnomon

Tells you where the sun is for a time and a place, and what part of the day that makes it:
dawn, day, golden, dusk or night. The library is one TypeScript file with no dependencies.

My site lights itself by the visitor's clock, with a fixed timetable: dawn from 5, day from
half past 7, and so on. That is wrong for most of the year and most of the world. gnomon is
the version that asks the sun. The site still runs on the timetable; this is the library
that does it properly, and it keeps the timetable for when there is no location to go on.

## Use it

Not on npm. Clone it, then:

```
npm install
npm run build
npm test
```

```ts
import { sunTimes, sunPosition, phaseAt, light } from 'gnomon';

const greenwich = [51.48, 0] as const;
const midday = new Date('2026-06-21T12:00:00Z');

sunTimes(midday, ...greenwich);
// { dawn, sunrise: 03:42 UTC, noon, sunset: 20:20 UTC, dusk, always: null }

sunPosition(midday, ...greenwich);
// { altitude: 61.96, azimuth: 179.11 }

phaseAt(new Date('2026-06-21T20:00:00Z'), ...greenwich);  // 'golden'
phaseAt(new Date());                                      // no place given: goes by the clock
light(-2);                                                // 0.26
```

Latitude is north-positive and longitude east-positive, both in degrees. Everything that
comes back as a time is a plain `Date`.

There is a small command too. After a build, `npm link` puts it on your path:

```
> gnomon 37.98 23.73 2026-06-21T17:30:00Z
37.98, 23.73 on 2026-06-21

          here   UTC
dawn      05:31  02:31
sunrise   06:02  03:02
noon      13:26  10:26
sunset    20:51  17:51
dusk      21:22  18:22

then: golden, sun at 2.8 deg, bearing 298, light 0.82
```

That was run on a machine set to Athens time. The "here" column is always the clock of the
machine you run it on, not of the place you asked about. Leave the date off for today, or
give a bare date like `2026-06-21` for just the table.

## What comes back

`sunTimes` gives `dawn`, `sunrise`, `noon`, `sunset` and `dusk`. Dawn and dusk are civil
twilight, when the sun is 6 degrees under the horizon. Any of them except noon can be
`null`: near the poles the sun can go weeks without crossing the horizon, and in a northern
summer the twilight can last all night. `always` is `'up'` or `'down'` on a day with no
sunrise or sunset, otherwise `null`.

The day it answers for is the solar day at that longitude, not the UTC date. Ask at 11pm in
Auckland and you get Auckland's day.

`phaseAt` goes by how high the sun is and whether it is on the way up or down:

| Phase  | Sun                                    |
| ------ | -------------------------------------- |
| night  | lower than -6 degrees                  |
| dawn   | rising, from -6 up to 6 degrees        |
| day    | higher than 6 degrees                  |
| golden | setting, from 6 degrees down to sunset |
| dusk   | setting, from sunset down to -6        |

Sunset here means -0.833 degrees, the same line `sunTimes` uses, so the two agree to the
minute. "Rising" is before solar noon and "setting" is after it.

`light` turns an altitude into a brightness from 0 to 1 for tinting things: 0 at -6 degrees
and below, 1 from 6 degrees up, eased in between.

`phaseForHour` is the site's timetable on its own, taking an hour from 0 to 24.

## How it works

The sums are the ones behind NOAA's solar calculator, which come from Jean Meeus's
Astronomical Algorithms. From the date it works out the sun's declination and the equation
of time (how far sundial time is from clock time that day). Those two numbers and your
latitude and longitude give the sun's height and bearing at any instant.

For sunrise and sunset it runs that backwards: find the hour angle at which the sun sits at
-0.833 degrees, which allows for the air bending the light and for the sun being a disc and
not a point. The declination moves a little during the day, so it guesses from noon and
corrects twice.

The tests check it against sunrise and sunset times for Greenwich and Athens, the midnight sun and
polar night in Tromso, and a few things that have to be true anywhere, like the sun being
due south at noon.

## Limits

- Good to about a minute for sunrise and sunset between the polar circles. Close to the
  circles, where the sun only grazes the horizon, a small error in angle is a big one in time.
- It assumes a flat horizon at sea level. Hills, tall buildings and weather are on you.
- No time zones. It works in instants; turning those into the local time of some other
  place is a job for `Intl.DateTimeFormat`.
- Only the sun. No moon, no stars.
- The tests run on the TypeScript directly, which needs Node 22.18 or newer.
