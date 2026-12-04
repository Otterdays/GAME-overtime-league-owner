// Playable match screen. Full-screen canvas + HUD; drives MatchSim in rAF loop;
// on finish records the result, advances the round, shows a result card.
import { h } from './dom.js';
import { createMatch } from '../match/match.js';
import { render } from '../match/render.js';
import { InputController } from '../match/input.js';
import { W, H } from '../match/constants.js';
import { teamChip } from './screens.js';

export function matchScreen(app) {
  const fixtureId = app.params.fixtureId;
  const league = app.save.league;
  const fx = league.fixtures.find((f) => f.id === fixtureId);
  if (!fx) { app.go('dashboard'); return; }

  const home = app.team(fx.homeId), away = app.team(fx.awayId);
  const myId = app.save.myTeamId;
  const iAmHome = fx.homeId === myId;
  const humanSide = iAmHome ? 'blue' : 'orange';
  const myTeam = app.team(myId);

  const sim = createMatch({
    homeTeam: home, awayTeam: away, matchSize: app.matchSize(),
    humanSide, seed: `${fx.id}:${fx.season}:${fx.round}`,
  });

  // ---- DOM ----
  const canvas = h('canvas', { width: W, height: H });
  const ctx = canvas.getContext('2d');
  const scoreEl = h('div', { class: 'score' }, '0 – 0');
  const clockEl = h('div', { class: 'micro' }, '5:00');
  const boostNum = h('div', { style: { fontFamily: 'DM Mono,monospace', fontWeight: '900', fontSize: '18px' } }, '100');
  const boostFill = h('i', { style: { width: '100%' } });
  const toastEl = h('div', { class: 'toast' }, 'KICKOFF!');
  const overlay = h('div', { class: 'overlay' });
  const pauseBtn = h('button', { class: 'btn', on: { click: togglePause } }, 'Ⅱ');

  const hud = h('div', { class: 'match-hud' },
    h('div', {}, teamChip(home), h('div', { class: 'micro' }, home.name)),
    h('div', { style: { textAlign: 'center' } }, scoreEl, clockEl),
    h('div', {}, teamChip(away), h('div', { class: 'micro', style: { textAlign: 'right' } }, away.name)),
    h('div', { class: 'boostbox' }, h('div', { class: 'micro' }, 'BOOST'), boostNum, h('div', { class: 'boosttrack' }, boostFill)),
    pauseBtn,
    h('button', { class: 'btn danger', on: { click: () => quit() } }, 'Quit'),
  );

  const stage = h('div', { class: 'match-stage' }, canvas, toastEl, overlay);
  const root = h('div', { id: 'matchRoot' }, hud, stage,
    h('div', { class: 'controls-hint', style: { padding: '8px 16px', textAlign: 'center' } },
      h('span', { class: 'key' }, 'W'), ' accel ', h('span', { class: 'key' }, 'A'), h('span', { class: 'key' }, 'D'), ' steer ',
      h('span', { class: 'key' }, 'S'), ' reverse ', h('span', { class: 'key' }, 'SPACE'), ' boost ', h('span', { class: 'key' }, 'SHIFT'), ' drift ',
      h('span', { class: 'key' }, 'P'), ' pause'));

  // ---- input ----
  const input = new InputController(window);
  input.attachTouch(canvas, window);
  window.addEventListener('keydown', onKey);

  // ---- kickoff overlay ----
  showOverlay(h('div', { class: 'card' },
    h('div', { class: 'eyebrow' }, iAmHome ? 'Home' : 'Away'),
    h('h1', { html: `${esc(home.name)}<br><em>vs</em> ${esc(away.name)}` }),
    h('p', {}, `Round ${fx.round} · ${myTeam.name} · you control ${humanSide === 'blue' ? 'Blue' : 'Orange'}`),
    h('button', { class: 'btn primary', on: { click: begin } }, 'Start match →'),
    h('div', { class: 'controls-hint' }, 'WASD drive · SPACE boost · SHIFT drift · P pause'),
  ));

  let started = false, running = false, paused = false, last = 0, raf = 0, toastTimer = 0, done = false;

  function begin() {
    started = true; running = true; hideOverlay();
    last = performance.now();
    sim.drainEvents();
    raf = requestAnimationFrame(loop);
  }

  function togglePause() {
    if (!started || done) return;
    paused = !paused; sim.setPaused(paused);
    pauseBtn.textContent = paused ? '▶' : 'Ⅱ';
    if (paused) showPauseOverlay(); else hideOverlay();
  }

  function onKey(e) { if (e.code === 'KeyP' || e.code === 'Escape') togglePause(); }

  function loop(now) {
    let dt = Math.min((now - last) / 1000 || 0, 0.035); last = now;
    if (started && !done) {
      sim.setHumanControls(input.controls());
      if (!paused) sim.update(dt);
      handleEvents();
      syncHud();
    }
    render(ctx, sim);
    if (!done) raf = requestAnimationFrame(loop);
  }

  function handleEvents() {
    for (const ev of sim.drainEvents()) {
      if (ev.type === 'goal') { toast(`${ev.teamName} SCORES!`, 2); }
      else if (ev.type === 'kickoff') { if (started) toast('KICKOFF!', 1.5); }
      else if (ev.type === 'niceShot') { toast('NICE SHOT!', 0.65); }
      else if (ev.type === 'end') { finishMatch(); }
    }
    if (toastTimer > 0) { toastTimer -= 1 / 60; if (toastTimer <= 0) toastEl.classList.remove('show'); }
  }

  function syncHud() {
    const humanScore = sim.score.blue, awayScore = sim.score.orange;
    scoreEl.textContent = `${humanScore} – ${awayScore}`;
    const t = sim.time; const secs = Math.ceil(t); clockEl.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    const boost = Math.round(sim.boost);
    boostNum.textContent = String(boost); boostFill.style.width = boost + '%';
  }

  function toast(msg, dur) { toastEl.textContent = msg; toastEl.classList.add('show'); toastTimer = dur; }

  function showOverlay(node) { overlay.replaceChildren(node); overlay.style.display = 'grid'; }
  function hideOverlay() { overlay.style.display = 'none'; }
  function showPauseOverlay() {
    showOverlay(h('div', { class: 'card' }, h('h1', { html: 'PAUSED' }),
      h('div', { class: 'btn-row', style: { justifyContent: 'center' } },
        h('button', { class: 'btn primary', on: { click: togglePause } }, 'Resume'),
        h('button', { class: 'btn', on: { click: () => quit() } }, 'Quit'))));
  }

  function finishMatch() {
    if (done) return; done = true; running = false;
    cancelAnimationFrame(raf);
    const homeScore = sim.score.blue, awayScore = sim.score.orange;
    // record + advance league
    app.completeMatch(fixtureId, homeScore, awayScore);
    app.advanceRound();
    const myScore = iAmHome ? homeScore : awayScore, oppScore = iAmHome ? awayScore : homeScore;
    const outcome = myScore > oppScore ? 'WIN' : myScore < oppScore ? 'LOSS' : 'DRAW';
    render(ctx, sim);
    showOverlay(h('div', { class: 'card' },
      h('div', { class: 'eyebrow' }, `Round ${fx.round} · ${outcome}`),
      h('h1', { html: `${myScore} – ${oppScore}` }),
      h('div', { class: 'result-line', style: { margin: '10px 0' } }, teamChip(myTeam), h('span', { class: 'muted' }, 'vs'), teamChip(iAmHome ? away : home)),
      h('p', {}, outcome === 'WIN' ? 'Full time. The faithful are happy.' : outcome === 'LOSS' ? 'Full time. Back to the drawing board.' : 'Honours even.'),
      h('div', { class: 'btn-row', style: { justifyContent: 'center' } },
        h('button', { class: 'btn primary', on: { click: () => quit() } }, 'Back to HQ →')),
    ));
  }

  function quit() { cleanup(); app.go('dashboard'); }
  function cleanup() { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); input.destroy(); }

  // mount
  clear2(app.root); app.root.append(root);
}

function clear2(el) { while (el.firstChild) el.removeChild(el.firstChild); }
function esc(s) { return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
