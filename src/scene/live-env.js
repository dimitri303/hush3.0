// v3.1: the room follows the real London day and weather.
//
// AUTO time mode uses the London clock, and the day/sunset/night blend is
// stretched so that the scene's daylight and sunset glow line up with the
// real sunrise and sunset for today. LIVE weather polls Open-Meteo (free,
// no key, no personal data sent) and mirrors rain, snow or a storm on the window.

export const HUSH_LOCATION = { name: 'London', lat: 51.5072, lon: -0.1276, timeZone: 'Europe/London' };

// ── Time ─────────────────────────────────────────────────────────────────────

const _fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: HUSH_LOCATION.timeZone, hour12: false,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function londonParts(date) {
  const p = {};
  for (const { type, value } of _fmt.formatToParts(date)) p[type] = value;
  return p;
}

// Minutes since local midnight in London (0..1440). Called every frame with no
// argument, so the Intl lookup is done at most once a second.
let _lmSec = -1, _lmVal = 0;
export function londonMinutes(date) {
  if (!date) {
    const sec = Math.floor(Date.now() / 1000);
    if (sec !== _lmSec) { _lmSec = sec; _lmVal = londonMinutes(new Date(sec * 1000)); }
    return _lmVal;
  }
  const p = londonParts(date);
  return (+p.hour % 24) * 60 + (+p.minute) + (+p.second) / 60;
}

// Sunrise, solar noon and sunset for the given day (NOAA-style approximation,
// accurate to a minute or two), as London local minutes.
function sunTimes(date) {
  const rad = Math.PI / 180;
  const { lat, lon } = HUSH_LOCATION;
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = Math.round(jd - 2451545.0 - 0.0008);
  const jStar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * lambda * rad);
  const sinDec = Math.sin(lambda * rad) * Math.sin(23.4397 * rad);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosW = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * sinDec) / (Math.cos(lat * rad) * cosDec);
  const w = Math.acos(Math.max(-1, Math.min(1, cosW))) / rad;
  const toLocal = (j) => londonMinutes(new Date((j - 2440587.5) * 86400000));
  return { rise: toLocal(jTransit - w / 360), noon: toLocal(jTransit), set: toLocal(jTransit + w / 360) };
}

let _sunKey = '';
let _sun = null;
export function getSunTimes(date = new Date()) {
  const p = londonParts(date);
  const key = `${p.year}-${p.month}-${p.day}`;
  // Work from midday UTC on the London date, so a lookup in the first hour after
  // London midnight during BST (still the previous day in UTC) can't pick up the
  // previous day's sun. That mattered most on the autumn clock change, when it
  // left the sunset an hour late for the whole day.
  if (key !== _sunKey) { _sunKey = key; _sun = sunTimes(new Date(Date.UTC(+p.year, +p.month - 1, +p.day, 12))); }
  return _sun;
}

// The scene's light curve was tuned with daylight peaking at 13:00 and the
// sunset glow at 18:24. Map real London time onto that curve so the peaks land
// on today's real solar noon and sunset (sunrise maps to the curve's 07:36).
const SCENE_RISE = 7.6, SCENE_NOON = 13.0, SCENE_SET = 18.4;
export function sceneHourFor(minutes, sun = getSunTimes()) {
  const h = minutes / 60;
  const r = sun.rise / 60, n = sun.noon / 60, s = sun.set / 60;
  if (!(r < n && n < s)) return h;
  const seg = (x, x0, x1, y0, y1) => y0 + (x - x0) / (x1 - x0) * (y1 - y0);
  if (h < r) return seg(h, 0, r, 0, SCENE_RISE);
  if (h < n) return seg(h, r, n, SCENE_RISE, SCENE_NOON);
  if (h < s) return seg(h, n, s, SCENE_NOON, SCENE_SET);
  return seg(h, s, 24, SCENE_SET, 24);
}

// ── Weather ──────────────────────────────────────────────────────────────────

const WEATHER_URL = `https://api.open-meteo.com/v1/forecast?latitude=${HUSH_LOCATION.lat}&longitude=${HUSH_LOCATION.lon}&current=weather_code`;
const POLL_MS = 15 * 60 * 1000;

// WMO weather codes → the room's weather flags
export function weatherFromCode(code) {
  const w = { rain: false, snow: false, thunderstorm: false };
  if (code >= 95) w.thunderstorm = true;
  else if ((code >= 71 && code <= 77) || code === 85 || code === 86) w.snow = true;
  else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) w.rain = true;
  return w;
}

// v3.1: a short status for the LIVE weather, so a failed refresh can't
// silently leave old weather on the window. Times are London times.
export const LIVE_STALE_MS = 40 * 60 * 1000; // 15-minute polls, so two misses and a bit
export function liveWeatherStatus(state, now = Date.now()) {
  if (!state.weatherLive) return { text: '', stale: false };
  const at = state.liveWeatherAt;
  if (!at) return { text: state.liveWeatherFailed ? 'weather unavailable' : 'checking the weather', stale: !!state.liveWeatherFailed };
  const m = londonMinutes(new Date(at));
  const hhmm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
  const stale = now - at > LIVE_STALE_MS;
  return { text: stale ? `not updated since ${hhmm}` : `updated ${hhmm}`, stale };
}

export function startLiveWeather({ state, onChange, onStatus, fetchImpl = (...a) => fetch(...a) }) {
  let timer = null;
  // Only the newest request may change the weather: a slow, older response
  // must not overwrite a newer one, so each poll aborts the one before it.
  let seq = 0;
  let inflight = null;
  async function poll() {
    if (!state.weatherLive || document.hidden) return;
    const id = ++seq;
    inflight?.abort();
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    inflight = ctrl;
    try {
      const res = await fetchImpl(WEATHER_URL, { cache: 'no-store', signal: ctrl?.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (id !== seq) return; // superseded while we waited
      const code = data?.current?.weather_code;
      if (typeof code !== 'number' || !state.weatherLive) return;
      const next = weatherFromCode(code);
      const changed = Object.keys(next).some((k) => state.weather[k] !== next[k]);
      Object.assign(state.weather, next);
      state.liveWeatherCode = code;
      state.liveWeatherAt = Date.now();
      state.liveWeatherFailed = false;
      if (changed) onChange?.(next);
      onStatus?.();
    } catch (err) {
      if (err?.name === 'AbortError' || id !== seq) return; // replaced by a newer poll
      // Offline or blocked: keep whatever weather is showing, and say so
      console.warn('[hush] live weather unavailable:', err.message || err);
      state.liveWeatherFailed = true;
      onStatus?.();
    } finally {
      if (inflight === ctrl && id === seq) inflight = null;
    }
  }
  function restart() {
    clearInterval(timer);
    timer = setInterval(poll, POLL_MS);
    poll();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  restart();
  return { refresh: restart, poll, stop: () => { clearInterval(timer); inflight?.abort(); } };
}
