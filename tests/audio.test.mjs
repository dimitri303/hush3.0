import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { radioElementLevel } from '../src/audio/engine.js';

test('radio without CORS follows Master and Music, and mutes at 0%', () => {
  assert.equal(radioElementLevel({ master: 0, music: 1 }), 0);
  assert.equal(radioElementLevel({ master: 1, music: 0 }), 0);
  assert.equal(radioElementLevel({ master: 0, music: 0 }), 0);
  const full = radioElementLevel({ master: 1, music: 1 });
  assert.ok(full > 0.5 && full <= 1);
  assert.ok(Math.abs(radioElementLevel({ master: 0.5, music: 1 }) - full / 2) < 1e-9);
  assert.ok(radioElementLevel({ master: 1.5, music: 1.5 }) <= 1);
});
