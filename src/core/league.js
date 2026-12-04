// League pyramid: tiers, round-robin schedule, standings, promotion/relegation.
// Pure data + functions; no DOM. Fixture results are filled in as matches are played/simulated.
import { makeId } from './ids.js';

export const TIER_NAMES = ['Amateur', 'Semi-Pro', 'Pro', 'Elite', 'Champions', 'Legends'];

export function tierName(tierIndex, tierCount) {
  if (tierIndex === tierCount - 1) return `${TIER_NAMES[tierIndex] ?? 'League ' + (tierIndex + 1)} League`;
  return `${TIER_NAMES[tierIndex] ?? 'League ' + (tierIndex + 1)} League`;
}

// ---- schedule ----

// Round-robin fixture list for a list of team ids (circle method).
// Returns rounds: [ [ {home, away}, ... ], ... ]. Odd counts get a bye (skipped).
export function roundRobin(teamIds) {
  const ids = teamIds.slice();
  const n = ids.length;
  const rounds = [];
  if (n < 2) return rounds;
  const hasBye = n % 2 === 1;
  if (hasBye) ids.push(null); // bye marker
  const m = ids.length;
  const half = m / 2;
  let arr = ids.slice();
  for (let round = 0; round < m - 1; round++) {
    const pairings = [];
    for (let i = 0; i < half; i++) {
      let home = arr[i];
      let away = arr[m - 1 - i];
      if (home === null || away === null) continue; // bye
      // alternate home/away across rounds for fairness
      if (round % 2 === 1) [home, away] = [away, home];
      pairings.push({ home, away });
    }
    rounds.push(pairings);
    // rotate, keeping first element fixed
    arr = [arr[0], arr[m - 1], ...arr.slice(1, m - 1)];
  }
  return rounds;
}

// Build full fixture list for every tier for a season.
export function buildSchedule(league, season, rng) {
  const fixtures = [];
  for (const tier of league.tiers) {
    const ordered = rng ? rng.shuffle(tier.teamIds.slice()) : tier.teamIds.slice();
    const rounds = roundRobin(ordered);
    // Home-and-away: mirror the second half of the season.
    const totalRounds = rounds.length * 2;
    for (let r = 0; r < totalRounds; r++) {
      const base = rounds[r % rounds.length] || [];
      for (const p of base) {
        const swap = r >= rounds.length;
        const home = swap ? p.away : p.home;
        const away = swap ? p.home : p.away;
        fixtures.push({
          id: makeId('fx', rng ? rng.next : Math.random),
          season,
          tierId: tier.id,
          round: r + 1,
          homeId: home,
          awayId: away,
          played: false,
          homeScore: 0,
          awayScore: 0,
        });
      }
    }
  }
  return fixtures.sort((a, b) => a.round - b.round || a.tierId.localeCompare(b.tierId));
}

// ---- standings ----

export function emptyRow(teamId) {
  return { teamId, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0, points: 0 };
}

export function computeStandings(teamIds, fixtures) {
  const rows = new Map(teamIds.map((id) => [id, emptyRow(id)]));
  for (const fx of fixtures) {
    if (!fx.played) continue;
    const home = rows.get(fx.homeId);
    const away = rows.get(fx.awayId);
    if (!home || !away) continue;
    home.played++; away.played++;
    home.goalsFor += fx.homeScore; home.goalsAgainst += fx.awayScore;
    away.goalsFor += fx.awayScore; away.goalsAgainst += fx.homeScore;
    if (fx.homeScore > fx.awayScore) { home.won++; home.points += 3; away.lost++; }
    else if (fx.homeScore < fx.awayScore) { away.won++; away.points += 3; home.lost++; }
    else { home.drawn++; away.drawn++; home.points++; away.points++; }
  }
  const list = [...rows.values()];
  for (const r of list) r.goalDiff = r.goalsFor - r.goalsAgainst;
  list.sort((a, b) =>
    b.points - a.points ||
    b.goalDiff - a.goalDiff ||
    b.goalsFor - a.goalsFor ||
    a.teamId.localeCompare(b.teamId));
  return list;
}

// ---- league object ----

export function createLeague(opts = {}) {
  const tierCount = opts.tierCount ?? 3;
  const tiers = [];
  for (let i = 0; i < tierCount; i++) {
    tiers.push({ id: `tier_${i}`, name: tierName(i, tierCount), index: i, teamIds: [] });
  }
  return {
    season: opts.season ?? 1,
    tiers,
    promoteCount: opts.promoteCount ?? 2,
    relegateCount: opts.relegateCount ?? 2,
    fixtures: [],
    myTeamId: opts.myTeamId ?? null,
  };
}

export function tierOf(league, teamId) {
  return league.tiers.find((t) => t.teamIds.includes(teamId)) || null;
}

export function myTier(league) { return tierOf(league, league.myTeamId); }

// ---- season lifecycle ----

export function startSeason(league, rng) {
  league.fixtures = buildSchedule(league, league.season, rng);
  return league;
}

export function totalRounds(league) {
  const tier0 = league.tiers[0];
  if (!tier0) return 0;
  const mine = league.fixtures.filter((f) => f.tierId === tier0.id && f.season === league.season);
  return mine.reduce((max, f) => Math.max(max, f.round), 0);
}

export function currentRound(league) {
  // the lowest round with unplayed fixtures; totalRounds+1 if season complete
  const seasonFx = league.fixtures.filter((f) => f.season === league.season);
  let min = Infinity;
  for (const f of seasonFx) if (!f.played && f.round < min) min = f.round;
  if (min === Infinity) return totalRounds(league) + 1;
  return min;
}

export function seasonComplete(league) {
  const seasonFx = league.fixtures.filter((f) => f.season === league.season);
  return seasonFx.length > 0 && seasonFx.every((f) => f.played);
}

// fixtures for a tier in a round
export function fixturesForRound(league, tierId, round) {
  return league.fixtures.filter((f) => f.season === league.season && f.tierId === tierId && f.round === round);
}

export function myNextFixture(league) {
  const mine = league.fixtures
    .filter((f) => f.season === league.season && !f.played && (f.homeId === league.myTeamId || f.awayId === league.myTeamId))
    .sort((a, b) => a.round - b.round);
  return mine[0] || null;
}

export function recordResult(league, fixtureId, homeScore, awayScore) {
  const fx = league.fixtures.find((f) => f.id === fixtureId);
  if (!fx) throw new Error('fixture not found: ' + fixtureId);
  fx.played = true; fx.homeScore = homeScore; fx.awayScore = awayScore;
  return fx;
}

export function standingsForTier(league, tierId) {
  const tier = league.tiers.find((t) => t.id === tierId);
  if (!tier) return [];
  const fx = league.fixtures.filter((f) => f.season === league.season && f.tierId === tierId);
  return computeStandings(tier.teamIds, fx);
}

// Promote top `promoteCount`, relegate bottom `relegateCount`, per tier. Returns moves.
export function applyPromotionRelegation(league) {
  const standings = league.tiers.map((t) => ({ tier: t, rows: standingsForTier(league, t.id) }));
  const moves = { promoted: [], relegated: [] };
  const k = Math.max(0, Math.min(league.promoteCount, league.relegateCount));
  // tier index 0 = bottom, highest = top. promote -> i+1, relegate -> i-1.
  // collect movers first, then mutate, to avoid ordering issues
  for (let i = 0; i < standings.length; i++) {
    const { rows } = standings[i];
    if (rows.length < 2 * k + 1) continue; // too few teams to swap safely
    if (i < standings.length - 1) {
      for (const r of rows.slice(0, k)) moves.promoted.push({ teamId: r.teamId, from: standings[i].tier.id, to: standings[i + 1].tier.id });
    }
    if (i > 0) {
      for (const r of rows.slice(rows.length - k)) moves.relegated.push({ teamId: r.teamId, from: standings[i].tier.id, to: standings[i - 1].tier.id });
    }
  }
  // rebuild membership
  const removeFrom = (tierId, teamId) => {
    const t = league.tiers.find((x) => x.id === tierId);
    t.teamIds = t.teamIds.filter((id) => id !== teamId);
  };
  const addTo = (tierId, teamId) => {
    const t = league.tiers.find((x) => x.id === tierId);
    if (!t.teamIds.includes(teamId)) t.teamIds.push(teamId);
  };
  for (const m of moves.promoted) { removeFrom(m.from, m.teamId); addTo(m.to, m.teamId); }
  for (const m of moves.relegated) { removeFrom(m.from, m.teamId); addTo(m.to, m.teamId); }
  return moves;
}

// Close the season: capture a summary, apply moves, advance season number, reschedule.
export function endSeason(league, rng) {
  const summary = {
    season: league.season,
    standings: league.tiers.map((t) => ({ tierId: t.id, name: t.name, rows: standingsForTier(league, t.id) })),
    myTeamId: league.myTeamId,
  };
  const moves = applyPromotionRelegation(league);
  league.season += 1;
  startSeason(league, rng);
  return { summary, moves };
}
