// Short unique ids. `prefix` keeps ids readable in saves ("tm_", "pl_", "fx_").
let counter = 0;

export function makeId(prefix = 'id', rng = Math.random) {
  counter = (counter + 1) % 0xffff;
  const rand = Math.floor(rng() * 0xffffff).toString(36).padStart(4, '0');
  const time = Date.now().toString(36).slice(-5);
  return `${prefix}_${time}${rand}${counter.toString(36).padStart(3, '0')}`;
}

// Deterministic id generator bound to a seed stream (stable across reloads).
export function idFactory(prefix, rng) {
  let n = 0;
  return () => `${prefix}_${(n++).toString(36).padStart(4, '0')}_${Math.floor(rng.next() * 0xffff).toString(36).padStart(3, '0')}`;
}
