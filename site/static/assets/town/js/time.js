// Living Town: the clock and the sun.
// The clock is the visitor's own, and the sun keeps the real sunrise and sunset where they are:
// the Worker tells the page roughly where that is (/api/where), and until it does it is Oslo's.
// The sun's path across the town is always the stylised one; only its timing is real.
// setPlace(null) switches to the old stylised day (sunrise 06:15, sunset 19:45), which
// screenshots use so a review link looks the same every day.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap24 = (h) => ((h % 24) + 24) % 24;
const RAD = Math.PI / 180;

export const OSLO = { lat: 59.91, lon: 10.75, tz: 'Europe/Oslo', city: 'Oslo' };
const browserTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Oslo'; } catch { return 'Europe/Oslo'; } };

let place = { ...OSLO, tz: browserTz() };
let today = null;   // the day being drawn: { key, utc0, rise, set, noon, peak }, see day()

/** Where the sun is drawn for: { lat, lon, tz, city }, or null for the stylised day. */
export function setPlace(p) {
  if (p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon)) {
    place = { lat: clamp(+p.lat, -89.9, 89.9), lon: +p.lon, tz: validTz(p.tz) ?? browserTz(), city: p.city || '' };
  } else place = null;
  today = null; _fmt = null;
}
export const getPlace = () => place;
function validTz(tz) { try { if (tz) { new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return tz; } } catch {} return null; }

// ------------------------------------------------------------------ the real sun
/** Sun elevation and compass azimuth (degrees, clockwise from north) at a UTC instant. */
export function solar(ms, lat, lon) {
  const d = ms / 864e5 - 10957.5;                       // days since J2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const ob = (23.439 - 3.6e-7 * d) * RAD;
  const ra = Math.atan2(Math.cos(ob) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(ob) * Math.sin(L));
  const H = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * RAD - ra;
  const φ = lat * RAD;
  const el = Math.asin(Math.sin(φ) * Math.sin(dec) + Math.cos(φ) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(φ) - Math.tan(dec) * Math.cos(φ)) + Math.PI;
  return { el: el / RAD, az: wrap24(az / RAD / 15) * 15 };
}

// UTC milliseconds at 00:00 local time today (offset taken at noon, so DST changes overnight are fine)
function localMidnight(tz, now = Date.now()) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const parts = (ms) => Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, +x.value || 0]));
  const p = parts(now), date = Date.UTC(p.year, p.month - 1, p.day);
  const q = parts(date + 12 * 36e5), off = Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute) - (date + 12 * 36e5);
  return { key: `${p.year}-${p.month}-${p.day}`, utc0: date - off };
}

/** Today's sun where the visitor is: sunrise, sunset and solar noon as local hours (null if it never rises or sets), and its peak elevation. */
export function day() {
  if (!place) return STYLED;
  if (today && Date.now() < today.checkAt) return today;   // the date is looked up at most once a minute
  let m;
  try { m = localMidnight(place.tz); } catch { m = { key: 'utc', utc0: Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) }; }
  if (today && today.key === m.key) { today.checkAt = Date.now() + 6e4; return today; }
  const el = (h) => solar(m.utc0 + h * 36e5, place.lat, place.lon).el + 0.833;   // standard sunrise: upper limb, refraction
  let rise = null, set = null, noon = 12, peak = -90;
  for (let h = 0; h < 24; h += 0.25) {
    const a = el(h), b = el(h + 0.25);
    if (a - 0.833 > peak) { peak = a - 0.833; noon = h; }
    if ((a < 0) !== (b < 0)) {
      let lo = h, hi = h + 0.25;
      for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if ((el(mid) < 0) === (a < 0)) lo = mid; else hi = mid; }
      if (a < 0 && rise == null) rise = lo; else if (a >= 0) set = lo;
    }
  }
  // the drawn sun keeps the stylised arc (see elevation), so its peak is the stylised one
  today = { key: m.key, utc0: m.utc0, rise, set, noon, peak: STYLED.peak, realPeak: peak, checkAt: Date.now() + 6e4 };
  return today;
}

// ------------------------------------------------------------------ the stylised day
export const SUNRISE = 6.25;   // 06:15
export const SUNSET = 19.75;   // 19:45
const DAY = SUNSET - SUNRISE;
const STYLED = { key: 'styled', rise: SUNRISE, set: SUNSET, noon: (SUNRISE + SUNSET) / 2, peak: 48 };
function styledElevation(h) {
  const x = (h - SUNRISE) / DAY;
  if (x >= 0 && x <= 1) return Math.sin(Math.PI * x) * 48;
  const nx = wrap24(h - SUNSET) / (24 - DAY);
  return -Math.sin(Math.PI * nx) * 32;
}
function styledAzimuth(h) {
  const x = wrap24(h - SUNRISE) / 24 * (24 / DAY); // 0 at sunrise, 1 at sunset, >1 at night
  return 2.35 - Math.min(x, 1.6) * 3.05;
}

// ------------------------------------------------------------------ what the town uses
// The sun always takes the stylised path (up behind the hill, down into the sea at the same
// spot); only its timing is real. Today's sunrise and sunset where the visitor is are mapped
// onto 06:15 and 19:45, the day and the night each stretched or squeezed to fit.
// With midnight sun or polar night there is no sunrise to time it by: the plain stylised day.
export function styledHour(h) {
  h = wrap24(h);
  const { rise, set } = day();
  if (!place || rise == null || set == null) return h;
  const len = wrap24(set - rise) || 24;
  const t = wrap24(h - rise);
  return t <= len ? SUNRISE + (t / len) * DAY : SUNSET + ((t - len) / (24 - len)) * (24 - DAY);
}

/** Sun elevation in degrees at an hour of the day (0..24). */
export function elevation(h) {
  return styledElevation(wrap24(styledHour(h)));
}

/** Sun azimuth (radians, direction = [sin, cos] in x/z). Rises behind the hill on the right, sets over the sea on the left. */
export function azimuth(h) {
  return styledAzimuth(wrap24(styledHour(h)));
}

/** Unit vector toward the sun. */
export function sunDir(h, out = [0, 0, 0]) {
  const e = elevation(h) * Math.PI / 180, a = azimuth(h);
  out[0] = Math.sin(a) * Math.cos(e); out[1] = Math.sin(e); out[2] = Math.cos(a) * Math.cos(e);
  return out;
}

/** How dark it is for lights: 0 in daylight, 1 at night. */
export function nightAmount(h) { return smooth(5, -7, elevation(h)); }

export function phase(h) {
  const e = elevation(h), D = day(), h24 = wrap24(h), pm = h24 > D.noon;
  // the sun is well up: name the day by the clock, the evening by the sky (a low winter sun still has a midday)
  if (e > Math.min(9, D.peak * 0.6)) return h24 < 11.5 ? 'Morning' : h24 < 14.5 ? 'Midday' : 'Afternoon';
  if (e > 1.5) return pm ? 'Golden hour' : 'Early morning';
  if (e > -2.5) return pm ? 'Sunset' : 'Sunrise';
  if (e > -9) return 'Blue hour';
  return 'Night';
}

/** The current wall-clock time where the visitor is, as fractional hours. */
let _fmt = null;
export function localHour(date = new Date()) {
  try {
    _fmt = _fmt || new Intl.DateTimeFormat('en-GB', { timeZone: place?.tz ?? 'Europe/Oslo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    const p = Object.fromEntries(_fmt.formatToParts(date).map((x) => [x.type, x.value]));
    return (+p.hour % 24) + (+p.minute) / 60 + (+p.second) / 3600 + date.getMilliseconds() / 3.6e6;
  } catch {
    return date.getHours() + date.getMinutes() / 60;
  }
}

export function fmtHour(h) {
  h = wrap24(h);
  const m = Math.floor(h * 60 + 1e-6);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
