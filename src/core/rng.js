// Deterministic seeded RNG (mulberry32). One RNG per stream; derive substreams
// by salting the seed with a string so e.g. "teams", "match:42" are independent.

export function hashString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Create an RNG object with helpers. `seed` may be a number or string.
export function makeRng(seed) {
  const numeric = typeof seed === 'string' ? hashString(seed) : (seed >>> 0);
  const next = mulberry32(numeric);
  const rng = {
    next,
    // float in [min, max)
    range(min, max) { return min + next() * (max - min); },
    // integer in [min, max] inclusive
    int(min, max) { return Math.floor(min + next() * (max - min + 1)); },
    chance(p) { return next() < p; },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    // pick n distinct items
    sample(arr, n) { return shuffle(arr.slice(), next).slice(0, n); },
    shuffle(arr) { return shuffle(arr.slice(), next); },
    // weighted pick: items -> weight fn
    weighted(arr, weightFn) {
      const weights = arr.map(weightFn);
      const total = weights.reduce((a, b) => a + b, 0);
      let r = next() * total;
      for (let i = 0; i < arr.length; i++) { r -= weights[i]; if (r <= 0) return arr[i]; }
      return arr[arr.length - 1];
    },
    // derive an independent child stream
    fork(salt) { return makeRng(hashString(String(numeric) + ':' + salt)); },
  };
  return rng;
}

export function shuffle(arr, next = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// A non-deterministic seed for creating brand-new saves.
export function randomSeed() {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}
