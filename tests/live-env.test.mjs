import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getSunTimes, liveWeatherStatus, londonMinutes, startLiveWeather, weatherFromCode } from '../src/scene/live-env.js';

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;

test('London clock follows BST and GMT', () => {
  assert.equal(hhmm(londonMinutes(new Date('2026-07-15T12:00:00Z'))), '13:00'); // BST
  assert.equal(hhmm(londonMinutes(new Date('2026-12-18T12:00:00Z'))), '12:00'); // GMT
  assert.equal(hhmm(londonMinutes(new Date('2026-10-25T00:30:00Z'))), '01:30'); // still BST
  assert.equal(hhmm(londonMinutes(new Date('2026-10-25T01:30:00Z'))), '01:30'); // now GMT
});

test('sun times are the same all day, including the first hour after midnight in BST', () => {
  // The cache is keyed by London date, so ask about a different date each time.
  const autumnEarly = getSunTimes(new Date('2026-10-24T23:30:00Z')); // 00:30 BST, 25 Oct
  assert.ok(Math.abs(autumnEarly.set - (16 * 60 + 48)) <= 3, `autumn sunset ${hhmm(autumnEarly.set)}`);
  const summerEarly = getSunTimes(new Date('2026-07-14T23:30:00Z')); // 00:30 BST, 15 Jul
  assert.ok(Math.abs(summerEarly.set - (21 * 60 + 12)) <= 3, `summer sunset ${hhmm(summerEarly.set)}`);
  const winter = getSunTimes(new Date('2026-12-18T00:05:00Z'));
  assert.ok(Math.abs(winter.set - (15 * 60 + 52)) <= 3, `winter sunset ${hhmm(winter.set)}`);
});

test('weather codes map to the room weather', () => {
  assert.deepEqual(weatherFromCode(0), { rain: false, snow: false, thunderstorm: false });
  assert.equal(weatherFromCode(63).rain, true);
  assert.equal(weatherFromCode(73).snow, true);
  assert.equal(weatherFromCode(95).thunderstorm, true);
});

test('an older weather response cannot overwrite a newer one', async () => {
  const state = { weatherLive: true, weather: { rain: false, snow: false, thunderstorm: false } };
  const pending = [];
  const fetchImpl = (_url, { signal } = {}) => new Promise((resolve, reject) => {
    pending.push({ resolve, signal });
    signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  });
  const reply = (code) => ({ ok: true, json: async () => ({ current: { weather_code: code } }) });
  const lw = startLiveWeather({ state, fetchImpl }); // first request (A) starts here
  const second = lw.poll();                          // second request (B) supersedes A
  pending[1].resolve(reply(0));                      // B: clear
  await second;
  pending[0].resolve(reply(63));                     // A arrives late: rain
  await new Promise((r) => setTimeout(r, 10));
  lw.stop();
  assert.equal(state.weather.rain, false);
  assert.equal(state.liveWeatherCode, 0);
});

test('LIVE weather says when it last updated, and when it is out of date', () => {
  const at = Date.parse('2026-12-18T20:45:00Z');
  assert.equal(liveWeatherStatus({ weatherLive: false, liveWeatherAt: at }, at).text, '');
  assert.deepEqual(liveWeatherStatus({ weatherLive: true }, at), { text: 'checking the weather', stale: false });
  assert.deepEqual(liveWeatherStatus({ weatherLive: true, liveWeatherFailed: true }, at), { text: 'weather unavailable', stale: true });
  assert.deepEqual(liveWeatherStatus({ weatherLive: true, liveWeatherAt: at }, at + 10 * 60e3), { text: 'updated 20:45', stale: false });
  assert.deepEqual(liveWeatherStatus({ weatherLive: true, liveWeatherAt: at }, at + 60 * 60e3), { text: 'not updated since 20:45', stale: true });
});

test('a failed refresh is recorded, so the status can say so', async () => {
  const state = { weatherLive: true, weather: { rain: true, snow: false, thunderstorm: false } };
  let calls = 0;
  const lw = startLiveWeather({ state, onStatus: () => { calls++; }, fetchImpl: async () => { throw new Error('offline'); } });
  await new Promise((r) => setTimeout(r, 10));
  lw.stop();
  assert.equal(state.liveWeatherFailed, true);
  assert.equal(state.weather.rain, true); // keeps what was showing...
  assert.ok(calls >= 1);                  // ...but reports it
});
