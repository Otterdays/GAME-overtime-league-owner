// Headless match simulation for off-screen fixtures. Uses the SAME pure engine as
// the playable match, run with AI on both sides and a deterministic seed, no rendering.
import { MatchSim } from '../match/engine.js';
import { getLineup } from './team.js';
import { makeRng } from './rng.js';
import { currentRound, recordResult } from './league.js';

export function simulateMatch(homeTeam, awayTeam, opts = {}) {
  const matchSize = opts.matchSize ?? 6;
  const duration = opts.duration ?? 300;
  const rng = makeRng(opts.seed ?? `${homeTeam.id}:${awayTeam.id}:${opts.season ?? 0}:${opts.round ?? 0}`);
  const sim = new MatchSim({
    homeLineup: getLineup(homeTeam, matchSize),
    awayLineup: getLineup(awayTeam, matchSize),
    homeTeam, awayTeam,
    matchSize, duration,
    humanSide: null, // fully AI vs AI
    rng: rng.next,
    homeColor: homeTeam.colors?.primary ?? '#31c8ed',
    awayColor: awayTeam.colors?.primary ?? '#f27b37',
  });
  const dt = 1 / 30;
  const steps = Math.ceil(duration / dt) + 120; // run past the clock; sim stops itself at 0
  for (let i = 0; i < steps && !sim.finished; i++) sim.update(dt);
  // home is always 'blue' in this engine
  return { homeScore: sim.score.blue, awayScore: sim.score.orange };
}

// Simulate every unplayed fixture in a round across all tiers EXCEPT fixtures we
// handle manually. Returns list of {fixtureId, homeScore, awayScore}.
export function simulateRound(league, teams, round, matchSize, opts = {}) {
  const results = [];
  for (const fx of league.fixtures) {
    if (fx.season !== league.season || fx.round !== round || fx.played) continue;
    if (opts.skipFixtureId === fx.id) continue;
    const home = teams[fx.homeId];
    const away = teams[fx.awayId];
    if (!home || !away) continue;
    const r = simulateMatch(home, away, { matchSize, season: fx.season, round: fx.round, seed: `${fx.id}`, ...opts });
    results.push({ fixtureId: fx.id, homeScore: r.homeScore, awayScore: r.awayScore });
  }
  return results;
}

// Advance the current round: simulate every still-unplayed fixture in it (across
// all tiers), record results, and return the round number. Call this AFTER any
// user-played fixture in the round has been recorded with recordResult().
export function advanceRound(league, teams, matchSize, opts = {}) {
  const round = currentRound(league);
  const results = simulateRound(league, teams, round, matchSize, opts);
  for (const r of results) recordResult(league, r.fixtureId, r.homeScore, r.awayScore);
  return round;
}
