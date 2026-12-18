// Radio fallback, per station: a station that refuses CORS is retried once on a
// plain element, even after an earlier station played fine through Web Audio.
const created = [];
class FakeAudio {
  constructor() { this.volume = 1; this.crossOrigin = null; this._src = null; this.l = {}; this.preload = ''; created.push(this); }
  set src(v) { this._src = v; } get src() { return this._src || ''; }
  getAttribute(n) { return n === 'src' ? this._src : null; }
  removeAttribute(n) { if (n === 'src') this._src = null; }
  addEventListener(t, f) { (this.l[t] ||= []).push(f); }
  emit(t) { (this.l[t] || []).forEach((f) => f({ type: t })); }
  load() {} pause() {} play() { return Promise.resolve(); }
}
globalThis.Audio = FakeAudio;
const { memoryStorage } = await import('./setup.mjs');
globalThis.localStorage = memoryStorage();

const test = (await import('node:test')).default;
const assert = (await import('node:assert/strict')).default;
const engine = await import('../src/audio/engine.js');
const { radioStations } = await import('../src/scene/config.js');

const state = (station) => ({ musicOn: true, musicSource: 'radio', radioStation: station, weather: {}, winOpen: false });
const live = () => created.filter((a) => a.getAttribute('src'));

test('a CORS-refusing station is retried plain after a good station', () => {
  const notes = [];
  engine.setRadioStatusHandler((s, st) => notes.push([s, st?.name]));
  engine.syncAudioToState(state(0));
  const cors = live()[0];
  assert.equal(cors.crossOrigin, 'anonymous');
  cors.emit('playing');                          // station 0 plays fine

  engine.syncAudioToState(state(1));             // switch station
  assert.equal(live().length, 1);
  assert.equal(live()[0], cors);
  cors.emit('error');                            // station 1 refuses CORS
  const plain = live()[0];
  assert.ok(plain && plain !== cors, 'retried on a fresh element');
  assert.equal(plain.crossOrigin, null);
  assert.equal(plain.src, radioStations[1].url);
  assert.equal(notes.length, 0);

  plain.emit('error');                           // the plain retry fails too
  assert.equal(live().length, 0, 'nothing left playing');
  assert.deepEqual(notes, [['unavailable', radioStations[1].name]]);

  engine.syncAudioToState(state(2));             // next station gets the CORS path again
  assert.equal(live()[0], cors);
  assert.equal(live()[0].src, radioStations[2].url);
});

test('the plain element follows Master and Music, including mute', () => {
  engine.syncAudioToState(state(2));
  live()[0].emit('error');                       // force the plain path
  const plain = live()[0];
  engine.setVolume('master', 0);
  assert.equal(plain.volume, 0);
  engine.setVolume('master', 1);
  assert.ok(plain.volume > 0);
  engine.setVolume('music', 0);
  assert.equal(plain.volume, 0);
});
