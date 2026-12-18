// Minimal browser stand-ins so the small, DOM-light modules load under Node.
export function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    clear: () => m.clear(),
  };
}
globalThis.localStorage ??= memoryStorage();
globalThis.document ??= { hidden: false, addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] };
globalThis.Audio ??= class { constructor() { this.volume = 1; } addEventListener() {} play() { return Promise.resolve(); } pause() {} load() {} removeAttribute() {} };
