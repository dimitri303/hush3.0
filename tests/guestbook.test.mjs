import { memoryStorage } from './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { canSignToday, loadEntries, saveEntry } from '../src/ui/guestbook.js';

const ENTRIES_KEY = 'hush_guestbook_entries';
const entry = { id: 'x', name: 'Ana', city: 'Leeds', country: 'UK', message: 'hello', createdAt: new Date().toISOString() };

test('old or malformed stored data is ignored', () => {
  globalThis.localStorage = memoryStorage();
  for (const bad of ['{"not":"an array"}', '"text"', '[1, null, {"name": 3}]', 'not json']) {
    localStorage.setItem(ENTRIES_KEY, bad);
    const got = loadEntries();
    assert.ok(Array.isArray(got), `array for ${bad}`);
    assert.equal(got.length, 0, `no entries for ${bad}`);
  }
  localStorage.setItem(ENTRIES_KEY, JSON.stringify([entry, { name: 'no date', message: 'x' }]));
  assert.deepEqual(loadEntries().map((e) => e.name), ['Ana']);
});

test('saving reports failure when storage is blocked', () => {
  globalThis.localStorage = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
    removeItem() {},
  };
  assert.deepEqual(loadEntries(), []);
  assert.equal(saveEntry(entry), false);
  assert.equal(canSignToday(), true);
});

test('saving works and is read back', () => {
  globalThis.localStorage = memoryStorage();
  assert.equal(saveEntry(entry), true);
  assert.equal(loadEntries()[0].name, 'Ana');
  assert.equal(canSignToday(), false);
});
