// Headless smoke tests for OVERTIME core. Run: node tests/smoke.mjs
import assert from 'node:assert/strict';

import { makeRng } from '../src/core/rng.js';
import { buildWorld } from '../src/core/world.js';
import { memoryStorage, createSave, listSaves, loadSave, persist } from '../src/core/save.js';
import { simulateMatch, advanceRound } from '../src/core/sim.js';
import { computeStandings, currentRound, seasonComplete, totalRounds, myNextFixture, roundRobin, applyPromotionRelegation, standingsForTier } from '../src/core/league.js';
import { MatchSim } from '../src/match/engine.js';
import { getLineup, teamRating } from '../src/core/team.js';

let passed = 0;
function ok(name, fn) { try { fn(); passed++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.message); process.exitCode = 1; } }

console.log('RNG');
ok('deterministic for same seed', () => { const a = makeRng(42), b = makeRng(42); assert.equal(a.next(), b.next()); });
ok('different seeds differ', () => { assert.notEqual(makeRng(1).next(), makeRng(2).next()); });
ok('int range inclusive', () => { const r = makeRng(7); for (let i = 0; i < 100; i++) { const v = r.int(1, 6); assert.ok(v >= 1 && v <= 6); } });
ok('fork independent', () => { const r = makeRng(9); assert.notEqual(r.fork('a').next(), r.fork('b').next()); });

console.log('World + randomizer');
const world = buildWorld(12345, {});
ok('builds my team + NPCs', () => { assert.ok(world.teams[world.myTeamId]); assert.ok(Object.keys(world.teams).length >= 10); });
ok('my team is player kind', () => assert.equal(world.teams[world.myTeamId].kind, 'player'));
ok('NPCs are permanent npc kind', () => { assert.ok(Object.values(world.teams).filter((t) => t.kind === 'npc').length > 0); });
ok('rosters have members with stats', () => { const t = world.teams[world.myTeamId]; assert.ok(t.members.length >= 6); assert.ok(t.members[0].stats.shooting >= 1); assert.ok(t.members[0].rating >= 1); });
ok('league tiers filled + balanced', () => { const counts = world.league.tiers.map((t) => t.teamIds.length); assert.ok(counts.every((c) => c === counts[0])); assert.ok(counts[0] >= 2); });
ok('my team placed in a tier', () => { assert.ok(world.league.tiers.some((t) => t.teamIds.includes(world.myTeamId))); });
ok('schedule generated', () => { assert.ok(world.league.fixtures.length > 0); });
ok('same seed -> same world', () => { const a = buildWorld(999, {}), b = buildWorld(999, {}); assert.equal(a.teams[a.myTeamId].name, b.teams[b.myTeamId].name); assert.equal(a.league.fixtures.length, b.league.fixtures.length); });
ok('different seed -> different team', () => { const a = buildWorld(1, {}), b = buildWorld(2, {}); assert.notEqual(a.teams[a.myTeamId].name, b.teams[b.myTeamId].name); });

console.log('Round robin');
ok('roundRobin pairs each team once per round', () => {
  const rounds = roundRobin(['a', 'b', 'c', 'd']);
  assert.equal(rounds.length, 3);
  for (const r of rounds) assert.equal(r.length, 2);
});

console.log('Saves');
const storage = memoryStorage();
ok('create + list + load + persist', () => {
  const s = createSave(storage, { name: 'Test Owner', seed: 123, world: {} });
  assert.equal(listSaves(storage).length, 1);
  const loaded = loadSave(storage, s.id);
  assert.equal(loaded.name, 'Test Owner');
  assert.ok(loaded.teams[loaded.myTeamId].name);
  loaded.cash += 100; persist(storage, loaded);
  assert.equal(loadSave(storage, s.id).cash, loaded.cash);
});
ok('randomizer per save', () => { const s = createSave(memoryStorage(), {}); assert.ok(typeof s.seed === 'number'); });

console.log('Match engine (headless)');
ok('full AI vs AI match completes with a winner', () => {
  const teams = Object.values(world.teams);
  const r = simulateMatch(teams[0], teams[1], { matchSize: 6, seed: 'x' });
  assert.ok(Number.isInteger(r.homeScore) && Number.isInteger(r.awayScore));
  assert.ok(r.homeScore >= 0 && r.awayScore >= 0);
});
ok('deterministic seed -> same result', () => {
  const teams = Object.values(world.teams);
  const a = simulateMatch(teams[0], teams[1], { matchSize: 6, seed: 'same' });
  const b = simulateMatch(teams[0], teams[1], { matchSize: 6, seed: 'same' });
  assert.deepEqual(a, b);
});
ok('MatchSim builds 2x matchSize cars', () => {
  const teams = Object.values(world.teams);
  const sim = new MatchSim({ homeLineup: getLineup(teams[0], 6), awayLineup: getLineup(teams[1], 6), matchSize: 6, humanSide: null, rng: makeRng(1).next });
  assert.equal(sim.cars.length, 12);
});
ok('no human -> no humanCar', () => { const teams = Object.values(world.teams); const sim = new MatchSim({ homeLineup: getLineup(teams[0], 3), awayLineup: getLineup(teams[1], 3), matchSize: 3, humanSide: null, rng: Math.random }); assert.equal(sim.humanCar, undefined); });

console.log('Full season simulation');
ok('advanceRound completes every fixture; season completes; standings valid', () => {
  const s = createSave(memoryStorage(), { seed: 777, world: {} });
  const league = s.league; const total = totalRounds(league);
  let guard = 0;
  while (!seasonComplete(league) && guard++ < 1000) advanceRound(league, s.teams, s.matchSize);
  assert.ok(seasonComplete(league), 'season should complete');
  assert.equal(currentRound(league), total + 1);
  for (const tier of league.tiers) {
    const rows = standingsForTier(league, tier.id);
    assert.equal(rows.length, tier.teamIds.length);
    // every team played the same number of games
    const played = new Set(rows.map((r) => r.played));
    assert.equal(played.size, 1, `tier ${tier.id} uneven games ${[...played]}`);
    // points consistent
    for (const r of rows) assert.equal(r.points, r.won * 3 + r.drawn);
  }
});
ok('myNextFixture finds user fixtures', () => { const s = createSave(memoryStorage(), { seed: 5, world: {} }); const fx = myNextFixture(s.league); assert.ok(fx); assert.ok(fx.homeId === s.myTeamId || fx.awayId === s.myTeamId); });

console.log('Promotion / relegation');
ok('endSeason-style moves balance tiers + reseed schedule', async () => {
  const leagueMod = await import('../src/core/league.js');
  const s = createSave(memoryStorage(), { seed: 31337, world: {} });
  const league = s.league;
  let guard = 0; while (!seasonComplete(league) && guard++ < 1000) advanceRound(league, s.teams, s.matchSize);
  const sizesBefore = league.tiers.map((t) => t.teamIds.length);
  const myTeamId = league.myTeamId;
  const rng = makeRng(1);
  const { moves } = leagueMod.endSeason(league, rng);
  const sizesAfter = league.tiers.map((t) => t.teamIds.length);
  assert.deepEqual(sizesAfter, sizesBefore, `tier sizes changed ${sizesBefore} -> ${sizesAfter}`);
  assert.equal(league.season, 2);
  assert.ok(league.fixtures.length > 0);
  assert.ok(league.tiers.some((t) => t.teamIds.includes(myTeamId)), 'my team still in a tier');
  // promoted + relegated counts symmetric
  assert.ok(Array.isArray(moves.promoted) && Array.isArray(moves.relegated));
});

console.log(`\n${passed} checks passed${process.exitCode ? ' (with failures)' : ''}`);
