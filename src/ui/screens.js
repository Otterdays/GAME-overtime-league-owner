// Hub screens. Each returns nothing; renders into app.root. Event wiring inline.
import { h, clear, crest, fmtMoney } from './dom.js';
import { createSave, deleteSave } from '../core/save.js';
import { randomSeed } from '../core/rng.js';
import { randomizeMyTeam } from '../core/world.js';
import { teamRating } from '../core/team.js';
import { rosterRating } from '../core/player.js';
import { standingsForTier } from '../core/league.js';
import { createStadiumScene } from '../scene/stadium3d.js';

// ---------- shared chrome ----------
export function renderShell(app, title, ...bodyNodes) {
  clear(app.root);
  const nav = h('div', { class: 'nav' },
    navBtn(app, 'dashboard', 'HQ'),
    navBtn(app, 'league', 'League'),
    navBtn(app, 'team', 'Team'),
    h('button', { on: { click: () => { app.setSave(null); app.go('saves'); } } }, 'Saves'),
  );
  const header = h('header', { class: 'topbar' },
    h('div', { class: 'brand', html: 'OVERTIME<small>LEAGUE OWNER</small>' }),
    app.save ? nav : null,
  );
  app.root.append(header, h('main', {}, ...bodyNodes));
}

function navBtn(app, route, label) {
  return h('button', { class: app.route === route ? 'active' : '', on: { click: () => app.go(route) } }, label);
}

// ---------- saves / accounts ----------
let draft = { name: '', teamName: '', seed: '' };

export function savesScreen(app) {
  clear(app.root);
  const slots = app.listSaves();

  // 3D stadium background scene (fixed, behind the menu; stops itself when removed)
  const scene = createStadiumScene();

  const seedInput = h('input', { type: 'text', placeholder: 'leave blank for random', value: draft.seed });
  const teamInput = h('input', { type: 'text', placeholder: 'leave blank to randomize', value: draft.teamName });
  const nameInput = h('input', { type: 'text', placeholder: 'Owner name', value: draft.name });
  const preview = h('div', { class: 'notice', style: { marginTop: '12px' } });

  const refreshPreview = () => {
    const seed = seedInput.value.trim() || 'preview';
    const t = randomizeMyTeam(seed, { name: teamInput.value.trim() || undefined });
    preview.innerHTML = `Randomizer preview → <b>${escape(t.name)}</b> <span class="muted">(${t.tag})</span> ` +
      `<span class="swatch" style="background:${t.colors.primary}"></span><span class="swatch" style="background:${t.colors.secondary}"></span> ` +
      `<span class="muted">rating ${rosterRating(t.members)}</span>`;
  };

  const create = () => {
    const seed = seedInput.value.trim() ? seedString(seedInput.value.trim()) : randomSeed();
    const save = createSave(app.storage, {
      name: nameInput.value.trim() || undefined,
      seed,
      world: teamInput.value.trim() ? { myTeamName: teamInput.value.trim() } : {},
    });
    app.setSave(save); app.go('dashboard');
  };

  const reroll = () => { seedInput.value = String(randomSeed()); refreshPreview(); };

  const list = h('section', { class: 'panel menu-card' }, h('h2', {}, 'Your saves'),
    slots.length ? h('div', {}, ...slots.map((s) => h('div', { class: 'grid cols-2', style: { alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--line)' } },
      h('div', {}, h('strong', {}, s.name), h('div', { class: 'micro' }, `Season ${s.season} · ${s.id}`)),
      h('div', { class: 'btn-row', style: { margin: 0, justifyContent: 'flex-end' } },
        h('button', { class: 'btn primary', on: { click: () => app.load(s.id) } }, 'Load'),
        h('button', { class: 'btn danger', on: { click: () => { deleteSave(app.storage, s.id); savesScreen(app); } } }, 'Delete'),
      ))))
      : h('p', { class: 'muted' }, 'No saves yet. Create your first franchise below.'),
  );

  const createPanel = h('section', { class: 'panel menu-card' },
    h('div', { class: 'eyebrow' }, 'New account · randomized team'),
    h('h2', {}, 'Start a new league'),
    h('label', { class: 'field' }, h('span', {}, 'Owner name'), nameInput),
    h('label', { class: 'field' }, h('span', {}, 'Team name (optional)'), teamInput),
    h('label', { class: 'field' }, h('span', {}, 'Randomizer seed'), seedInput),
    h('div', { class: 'btn-row', style: { marginTop: '0' } },
      h('button', { class: 'btn', on: { click: reroll } }, 'Randomize'),
    ),
    preview,
    h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', on: { click: create } }, 'Create franchise')),
  );

  app.root.append(
    scene.el,
    h('header', { class: 'topbar menu-topbar' }, h('div', { class: 'brand', html: 'OVERTIME<small>LEAGUE OWNER</small>' })),
    h('main', { class: 'menu' }, list, createPanel),
  );

  scene.start();

  // wire live preview
  seedInput.addEventListener('input', refreshPreview);
  teamInput.addEventListener('input', refreshPreview);
  nameInput.addEventListener('input', () => { draft.name = nameInput.value; });
  seedInput.addEventListener('input', () => { draft.seed = seedInput.value; });
  teamInput.addEventListener('input', () => { draft.teamName = teamInput.value; });
  refreshPreview();
}

function seedString(s) {
  // numeric seeds pass through; string seeds get hashed by makeRng downstream
  const n = Number(s);
  return Number.isFinite(n) ? n >>> 0 : s;
}

// ---------- dashboard / HQ ----------
export function dashboardScreen(app) {
  const save = app.save; const me = app.myTeam(); const tier = app.myTier(); const standing = app.myStanding();
  const next = app.myNextFixture(); const league = app.save.league;
  const round = app.currentRound(); const total = app.totalRounds();
  const complete = app.seasonComplete();

  const opponent = next ? app.team(next.homeId === me.id ? next.awayId : next.homeId) : null;
  const iAmHome = next ? next.homeId === me.id : false;

  const fixtureCard = next
    ? h('div', { class: 'panel' },
        h('div', { class: 'eyebrow' }, `Next · Round ${next.round} of ${total}`),
        h('h2', {}, 'Your match'),
        h('div', { class: 'result-line' },
          teamChip(me), h('span', { class: 'muted' }, iAmHome ? 'vs' : '@'), teamChip(opponent)),
        h('div', { class: 'muted', style: { marginTop: '6px' } }, `${iAmHome ? 'Home' : 'Away'} · ${tier?.name ?? ''}`),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn primary', on: { click: () => app.go('match', { fixtureId: next.id }) } }, '▶ Play match'),
          h('button', { class: 'btn', on: { click: () => { app.simulateRound(); app.go('dashboard'); } } }, 'Simulate round'),
        ))
    : complete
      ? h('div', { class: 'panel' },
          h('div', { class: 'eyebrow' }, `Season ${league.season} complete`),
          h('h2', {}, 'The season is over'),
          standing ? h('p', { class: 'muted' }, `You finished ${ordinal(standing.position)} of ${standing.of} in ${tier?.name}.`) : null,
          h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', on: { click: () => { app.endSeason(); app.go('dashboard'); } } }, 'Start next season →')))
      : h('div', { class: 'panel' }, h('h2', {}, 'No fixture'), h('p', { class: 'muted' }, 'Nothing scheduled.'));

  const cards = h('div', { class: 'grid cols-3' },
    statCard('Season', String(league.season)),
    statCard('League', tier?.name ?? '—'),
    statCard('Position', standing ? `${ordinal(standing.position)} / ${standing.of}` : '—'),
    statCard('Points', standing ? String(standing.points) : '0'),
    statCard('Record', standing ? `${standing.won}W ${standing.drawn}D ${standing.lost}L` : '0W 0D 0L'),
    statCard('Goal diff', standing ? String(standing.goalDiff) : '0'),
    statCard('Round', total ? `${Math.min(round, total)} / ${total}` : '—'),
    statCard('Team rating', String(teamRating(me))),
    statCard('Cash', fmtMoney(save.cash)),
  );

  const recent = recentResults(app, me.id, 5);

  renderShell(app, 'HQ',
    h('div', { class: 'panel' },
      h('div', { class: 'topbar', style: { margin: '0 0 12px' } },
        h('div', {}, h('div', { class: 'eyebrow' }, 'You own'), teamChip(me, true)),
        h('div', { class: 'muted', style: { textAlign: 'right' } }, `Home field · ${me.city ?? '—'}`)),
      h('div', { class: 'micro' }, `${me.members.length} members · rating ${teamRating(me)}`)),
    cards, fixtureCard,
    h('div', { class: 'panel' }, h('h2', {}, 'Recent results'), recent.length ? tableResults(app, recent) : h('p', { class: 'muted' }, 'No matches played yet.')),
  );
}

function statCard(label, value) {
  return h('div', { class: 'panel', style: { margin: '0', padding: '14px' } },
    h('div', { class: 'micro' }, label), h('div', { style: { fontSize: '22px', fontWeight: '900', marginTop: '4px' } }, value));
}

// ---------- league ----------
export function leagueScreen(app) {
  const league = app.save.league;
  const activeTierId = app.params.tierId ?? app.myTier()?.id ?? league.tiers[0].id;
  const tier = league.tiers.find((t) => t.id === activeTierId) ?? league.tiers[0];
  const rows = standingsForTier(league, tier.id);

  const tabs = h('div', { class: 'tabs' }, ...league.tiers.map((t) =>
    h('button', { class: t.id === tier.id ? 'active' : '', on: { click: () => app.go('league', { tierId: t.id }) } }, t.name)));

  const standingsTable = h('table', {},
    h('thead', {}, h('tr', {}, ...['#', 'Team', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts'].map((c, i) => h('th', { class: i >= 2 ? 'num' : '' }, c)))),
    h('tbody', {}, ...rows.map((r, i) => {
      const team = app.team(r.teamId);
      const me = r.teamId === app.save.myTeamId;
      const promo = i < league.promoteCount && tier.index < league.tiers.length - 1;
      const rel = i >= rows.length - league.relegateCount && tier.index > 0;
      return h('tr', { class: me ? 'me' : '' },
        h('td', { class: 'rank' }, String(i + 1)),
        h('td', {}, teamChip(team), promo ? h('span', { class: 'pos-good', title: 'Promotion' }, ' ▲') : null, rel ? h('span', { class: 'pos-bad', title: 'Relegation' }, ' ▼') : null),
        h('td', { class: 'num' }, String(r.played)),
        h('td', { class: 'num' }, String(r.won)),
        h('td', { class: 'num' }, String(r.drawn)),
        h('td', { class: 'num' }, String(r.lost)),
        h('td', { class: 'num' }, String(r.goalsFor)),
        h('td', { class: 'num' }, String(r.goalsAgainst)),
        h('td', { class: 'num' }, String(r.goalDiff)),
        h('td', { class: 'num', style: { fontWeight: '900' } }, String(r.points)),
      );
    })),
  );

  const round = app.currentRound();
  const fixtures = league.fixtures
    .filter((f) => f.tierId === tier.id && f.season === league.season)
    .sort((a, b) => a.round - b.round);

  const schedule = h('table', {},
    h('thead', {}, h('tr', {}, ...['Round', 'Home', '', 'Away', 'Result'].map((c) => h('th', {}, c)))),
    h('tbody', {}, ...fixtures.map((fx) => {
      const home = app.team(fx.homeId), away = app.team(fx.awayId);
      const meInvolved = fx.homeId === app.save.myTeamId || fx.awayId === app.save.myTeamId;
      return h('tr', { class: meInvolved ? 'me' : '', style: fx.round === round ? { fontWeight: '800' } : {} },
        h('td', { class: 'rank' }, String(fx.round)),
        h('td', {}, home?.name ?? '?'),
        h('td', { class: 'muted' }, 'vs'),
        h('td', {}, away?.name ?? '?'),
        h('td', { class: 'num' }, fx.played ? `${fx.homeScore} – ${fx.awayScore}` : h('span', { class: 'muted' }, '—')),
      );
    })),
  );

  renderShell(app, 'League',
    h('div', { class: 'panel' },
      h('div', { class: 'eyebrow' }, `Season ${league.season} · round ${Math.min(round, app.totalRounds())} / ${app.totalRounds()}`),
      h('h2', {}, tier.name),
      tabs,
      h('div', { style: { overflowX: 'auto' } }, standingsTable),
      h('p', { class: 'micro', style: { marginTop: '10px' } }, `Top ${league.promoteCount} promoted ▲ · bottom ${league.relegateCount} relegated ▼`)),
    h('div', { class: 'panel' }, h('h2', {}, 'Schedule'), h('div', { style: { overflowX: 'auto', maxHeight: '420px', overflowY: 'auto' } }, schedule)),
  );
}

// ---------- team ----------
export function teamScreen(app) {
  const teamId = app.params.teamId ?? app.save.myTeamId;
  const team = app.team(teamId); const me = team.id === app.save.myTeamId;
  const sorted = team.members.slice().sort((a, b) => b.rating - a.rating);

  const roster = h('table', {},
    h('thead', {}, h('tr', {}, ...['#', 'Member', 'Role', 'Rating', 'PAC', 'ACC', 'HAN', 'BST', 'DEF', 'SHT', 'PAS', 'CON', 'AGI', 'Traits'].map((c) => h('th', {}, c)))),
    h('tbody', {}, ...sorted.map((p) => h('tr', {},
      h('td', { class: 'num' }, String(p.number)),
      h('td', {}, p.name),
      h('td', { class: 'muted' }, p.role),
      h('td', { class: 'rating' }, String(p.rating)),
      ...['pace', 'acceleration', 'handling', 'boostControl', 'defending', 'shooting', 'passing', 'consistency', 'agility'].map((k) => h('td', { class: 'num' }, String(p.stats[k]))),
      h('td', { class: 'muted' }, p.traits?.join(', ') || '—'),
    ))),
  );

  renderShell(app, 'Team',
    h('div', { class: 'panel' },
      h('div', { class: 'topbar', style: { margin: '0 0 12px' } },
        h('div', {}, h('div', { class: 'eyebrow' }, me ? 'Your franchise' : 'NPC franchise'), teamChip(team, true)),
        h('div', { class: 'muted' }, `Rating ${teamRating(team)} · founded S${team.foundedSeason} · rep ${Math.round(team.reputation)}`)),
      h('div', { class: 'grid cols-3' },
        rec('Seasons', team.record.seasons), rec('Wins', team.record.wins), rec('Losses', team.record.losses),
        rec('Draws', team.record.draws), rec('Goals for', team.record.goalsFor), rec('Goals against', team.record.goalsAgainst),
        rec('Titles', team.record.titles), rec('Promotions', team.record.promotions ?? 0), rec('Relegations', team.record.relegations ?? 0)),
      me ? null : h('div', { class: 'btn-row' }, h('button', { class: 'btn', on: { click: () => app.go('team', { teamId: app.save.myTeamId }) } }, '← My team')),
    ),
    h('div', { class: 'panel' }, h('h2', {}, `Members (${team.members.length})`), h('div', { style: { overflowX: 'auto' } }, roster)),
    h('div', { class: 'panel' }, h('h2', {}, 'League'), teamList(app, team)),
  );
}

function rec(label, value) { return h('div', { class: 'panel', style: { margin: '0', padding: '12px' } }, h('div', { class: 'micro' }, label), h('div', { style: { fontSize: '20px', fontWeight: '900', marginTop: '4px' } }, String(value))); }

function teamList(app, current) {
  const league = app.save.league;
  const tier = app.myTier();
  const ids = tier ? tier.teamIds : Object.keys(app.save.teams);
  return h('div', { class: 'grid cols-2' }, ...ids.map((id) => {
    const t = app.team(id);
    return h('button', { class: 'btn ghost', style: { textAlign: 'left', border: '1px solid var(--line)', borderRadius: '10px', padding: '10px' }, on: { click: () => app.go('team', { teamId: id }) } },
      teamChip(t), h('div', { class: 'micro' }, `rating ${teamRating(t)}`));
  }));
}

// ---------- helpers ----------
export function teamChip(team, big = false) {
  if (!team) return h('span', { class: 'muted' }, '?');
  const chip = h('span', { class: 'team-chip' }, crest(team, big ? 38 : 26), h('span', {}, team.name));
  if (big) chip.append(h('span', { class: 'tag' }, team.tag));
  return chip;
}

function recentResults(app, myId, n) {
  return app.save.league.fixtures
    .filter((f) => f.played && (f.homeId === myId || f.awayId === myId))
    .sort((a, b) => b.round - a.round)
    .slice(0, n);
}

function tableResults(app, fxs) {
  return h('table', {}, h('tbody', {}, ...fxs.map((fx) => {
    const home = app.team(fx.homeId), away = app.team(fx.awayId);
    const myId = app.save.myTeamId;
    const myScore = fx.homeId === myId ? fx.homeScore : fx.awayScore;
    const oppScore = fx.homeId === myId ? fx.awayScore : fx.homeScore;
    const cls = myScore > oppScore ? 'pos-good' : myScore < oppScore ? 'pos-bad' : 'muted';
    return h('tr', {},
      h('td', { class: 'rank' }, 'R' + fx.round),
      h('td', {}, home?.name ?? '?'), h('td', { class: 'num ' + cls }, `${fx.homeScore} – ${fx.awayScore}`), h('td', {}, away?.name ?? '?'));
  })));
}

function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function escape(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
