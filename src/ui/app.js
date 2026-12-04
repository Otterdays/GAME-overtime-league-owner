// App controller: holds current save, routes screens, applies match results,
// advances rounds/seasons, persists. Storage injected.
import { defaultStorage, listSaves, loadSave, persist } from '../core/save.js';
import { advanceRound } from '../core/sim.js';
import { endSeason, currentRound, totalRounds, seasonComplete, myNextFixture, myTier, standingsForTier, recordResult } from '../core/league.js';
import { makeRng } from '../core/rng.js';

export function createApp(root, storage = defaultStorage()) {
  const app = {
    root, storage,
    save: null,
    route: 'saves',
    params: {},
    lastMatch: null,

    go(route, params = {}) { app.route = route; app.params = params; app.render(); },
    setSave(save) { app.save = save; },
    persist() { if (app.save) persist(app.storage, app.save); },

    myTeam() { return app.save.teams[app.save.myTeamId]; },
    team(id) { return app.save.teams[id]; },
    matchSize() { return app.save.matchSize ?? 6; },

    listSaves() { return listSaves(app.storage); },
    load(id) { const s = loadSave(app.storage, id); if (s) { app.save = s; app.go('dashboard'); } },

    // ---- league helpers ----
    league() { return app.save.league; },
    myTier() { return myTier(app.save.league); },
    myNextFixture() { return myNextFixture(app.save.league); },
    currentRound() { return currentRound(app.save.league); },
    totalRounds() { return totalRounds(app.save.league); },
    seasonComplete() { return seasonComplete(app.save.league); },
    myStanding() {
      const tier = app.myTier(); if (!tier) return null;
      const rows = standingsForTier(app.save.league, tier.id);
      const i = rows.findIndex((r) => r.teamId === app.save.myTeamId);
      return i >= 0 ? { ...rows[i], position: i + 1, of: rows.length, tier } : null;
    },

    // ---- match result application ----
    completeMatch(fixtureId, homeScore, awayScore) {
      const league = app.save.league;
      const fx = league.fixtures.find((f) => f.id === fixtureId);
      if (!fx) return;
      recordResult(league, fixtureId, homeScore, awayScore);
      app.lastMatch = { fixtureId, homeScore, awayScore, homeId: fx.homeId, awayId: fx.awayId, round: fx.round, season: fx.season };
      applyPendingResults(app.save);
      app.persist();
    },

    advanceRound() {
      const before = app.currentRound();
      advanceRound(app.save.league, app.save.teams, app.matchSize());
      applyPendingResults(app.save);
      app.persist();
      return { before, after: app.currentRound() };
    },

    // simulate the user's fixture as well as everything else in the round
    simulateRound() {
      const round = app.currentRound();
      advanceRound(app.save.league, app.save.teams, app.matchSize());
      applyPendingResults(app.save);
      app.persist();
      return round;
    },

    endSeason() {
      const league = app.save.league;
      const rng = makeRng(app.save.seed + ':season' + league.season);
      const { summary, moves } = endSeason(league, rng);
      for (const id in app.save.teams) { const t = app.save.teams[id]; t.record.seasons = (t.record.seasons ?? 0) + 1; }
      const myTeam = app.myTeam();
      const myTierNow = app.myTier();
      // permanent career record for promotions/relegations
      for (const m of moves.promoted) { const t = app.save.teams[m.teamId]; if (t) t.record.promotions = (t.record.promotions ?? 0) + 1; }
      for (const m of moves.relegated) { const t = app.save.teams[m.teamId]; if (t) t.record.relegations = (t.record.relegations ?? 0) + 1; }
      app.save.history.push({ season: summary.season, myTier: myTierNow?.name ?? null, moves, at: Date.now() });
      app.persist();
      return { summary, moves };
    },

    render: () => render(app),
  };

  return app;
}

// Apply any played-but-not-yet-applied fixture results to persistent team records.
function applyPendingResults(save) {
  for (const fx of save.league.fixtures) {
    if (!fx.played || fx._recordApplied) continue;
    fx._recordApplied = true;
    const home = save.teams[fx.homeId], away = save.teams[fx.awayId];
    if (home) addRecord(home, fx.homeScore, fx.awayScore);
    if (away) addRecord(away, fx.awayScore, fx.homeScore);
  }
}

function addRecord(team, gf, ga) {
  const r = team.record ?? (team.record = { seasons: 0, wins: 0, losses: 0, draws: 0, goalsFor: 0, goalsAgainst: 0, titles: 0, promotions: 0, relegations: 0 });
  r.goalsFor += gf; r.goalsAgainst += ga;
  if (gf > ga) r.wins++; else if (gf < ga) r.losses++; else r.draws++;
  team.morale = clamp((team.morale ?? 70) + (gf > ga ? 3 : gf < ga ? -3 : 0), 0, 100);
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

let render = () => {};
export function setRenderer(fn) { render = fn; }
