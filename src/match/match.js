// Glue: build a MatchSim from two persistent teams + lineups.
import { MatchSim } from './engine.js';
import { getLineup } from '../core/team.js';
import { makeRng } from '../core/rng.js';

export function createMatch(opts = {}) {
  const matchSize = opts.matchSize ?? 6;
  const homeTeam = opts.homeTeam;
  const awayTeam = opts.awayTeam;
  const humanSide = opts.humanSide ?? 'blue'; // user owns home -> blue
  const homeLineup = opts.homeLineup ?? getLineup(homeTeam, matchSize);
  const awayLineup = opts.awayLineup ?? getLineup(awayTeam, matchSize);

  // figure out which player the human controls (defaults to top-rated on user side)
  let humanPlayerId = opts.humanPlayerId ?? null;
  if (humanSide && !humanPlayerId) {
    const sideLineup = humanSide === 'blue' ? homeLineup : awayLineup;
    humanPlayerId = sideLineup[0]?.id ?? null;
  }

  const rng = makeRng(opts.seed ?? `${homeTeam?.id}:${awayTeam?.id}:${Date.now()}`);

  const sim = new MatchSim({
    homeLineup, awayLineup, matchSize,
    homeTeam, awayTeam,
    homeTeamName: homeTeam?.name ?? 'Home',
    awayTeamName: awayTeam?.name ?? 'Away',
    homeColor: homeTeam?.colors?.primary ?? '#31c8ed',
    awayColor: awayTeam?.colors?.primary ?? '#f27b37',
    humanSide, humanPlayerId,
    duration: opts.duration ?? 300,
    rng: rng.next,
  });
  return sim;
}

// result mapped back to home/away from blue/orange (home is always blue here)
export function matchResultFor(sim, homeIsBlue = true) {
  const r = sim.result();
  return homeIsBlue
    ? { homeScore: r.blue, awayScore: r.orange }
    : { homeScore: r.orange, awayScore: r.blue };
}
