// Player ("member" / driver). Stats are 0..99. `rating` is derived.
import { makeId } from './ids.js';
import { generatePlayerName } from './names.js';

export const PLAYER_STATS = [
  'pace', 'acceleration', 'handling', 'boostControl',
  'defending', 'shooting', 'passing', 'consistency', 'agility',
];

// Weighting for overall rating.
const RATING_WEIGHTS = {
  pace: 1.0, acceleration: 1.0, handling: 1.1, boostControl: 0.9,
  defending: 0.9, shooting: 1.2, passing: 0.8, consistency: 0.9, agility: 1.0,
};

export function clampStat(v) { return Math.max(1, Math.min(99, Math.round(v))); }

export function computeRating(stats) {
  let total = 0, weight = 0;
  for (const key of PLAYER_STATS) {
    total += (stats[key] ?? 50) * (RATING_WEIGHTS[key] ?? 1);
    weight += RATING_WEIGHTS[key] ?? 1;
  }
  return Math.round(total / weight);
}

export function createPlayer(rng, opts = {}) {
  const base = opts.quality ?? rng.range(45, 78); // center of the bell
  const stats = {};
  for (const key of PLAYER_STATS) {
    stats[key] = clampStat(base + rng.range(-11, 11) + (opts.statBias?.[key] ?? 0));
  }
  const player = {
    id: opts.id ?? makeId('pl', rng.next),
    name: opts.name ?? generatePlayerName(rng),
    number: opts.number ?? rng.int(1, 99),
    nationality: opts.nationality ?? 'INT',
    role: opts.role ?? 'driver', // 'driver' | 'captain' — hooks for AI members later
    stats,
    rating: 0,
    traits: opts.traits ?? pickTraits(rng),
    salary: opts.salary ?? 0,
    contractSeasons: opts.contractSeasons ?? rng.int(1, 3),
  };
  player.rating = computeRating(stats);
  player.salary = opts.salary ?? Math.round(2000 + player.rating * player.rating * 1.4);
  return player;
}

function pickTraits(rng) {
  const pool = ['Clutch', 'Playmaker', 'Rocket', 'Wall', 'Sniper', 'Scrapper', 'Calm', 'Hotshot', 'Anchor', 'Boost Hound'];
  return rng.sample(pool, rng.int(0, 2));
}

// Build a full roster of `size` members.
export function createRoster(rng, size, opts = {}) {
  const roster = [];
  const usedNumbers = new Set();
  for (let i = 0; i < size; i++) {
    let number;
    do { number = rng.int(1, 99); } while (usedNumbers.has(number));
    usedNumbers.add(number);
    roster.push(createPlayer(rng, { ...opts, number, quality: opts.quality }));
  }
  // mark a captain
  if (roster.length) {
    const captain = roster.reduce((a, b) => (b.rating > a.rating ? b : a));
    captain.role = 'captain';
  }
  return roster;
}

export function rosterRating(members) {
  if (!members.length) return 50;
  return Math.round(members.reduce((a, p) => a + p.rating, 0) / members.length);
}

// Average a specific stat across a lineup (defaults to whole roster).
export function avgStat(members, key) {
  if (!members.length) return 50;
  return members.reduce((a, p) => a + (p.stats[key] ?? 50), 0) / members.length;
}
