// OVERTIME match engine — pure physics, no DOM, seeded RNG. Ported 1:1 from the
// original single-file OVERTIME/Turbo Ball update loop. Usable in the browser
// (rendered) AND headless in Node (off-screen league simulation).
import { W, H, FIELD, BALL_RADIUS, CAR_RADIUS, HUMAN_RADIUS, PHYS, DEFAULT_DURATION, clamp } from './constants.js';

const { x: FX, y: FY, w: FW, h: FH, goalH } = FIELD;
const HALF_H = H / 2;

// Map a 0..99 stat to a multiplier around 1 (0.85..1.15). Baseline 50 -> ~1.07;
// a league-average player keeps close to original feel. Neutral = 1 when no stats.
function statMul(stats, key, neutral = 50) {
  if (!stats || stats[key] == null) return 1;
  return clamp(0.85 + (stats[key] / 99) * 0.30, 0.8, 1.2);
}

export class MatchSim {
  constructor(opts = {}) {
    this.rng = opts.rng || Math.random;
    this.matchSize = opts.matchSize ?? 6;
    this.duration = opts.duration ?? DEFAULT_DURATION;
    this.humanSide = opts.humanSide === undefined ? 'blue' : opts.humanSide; // 'blue' | 'orange' | null
    this.humanPlayerId = opts.humanPlayerId ?? null;

    this.field = FIELD;
    this.W = W; this.H = H;

    this.ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: BALL_RADIUS, spin: 0 };

    this.cars = [];
    const blueLineup = opts.homeLineup ?? opts.blueLineup ?? [];
    const orangeLineup = opts.awayLineup ?? opts.orangeLineup ?? [];
    this._buildSide('blue', blueLineup, opts.homeColor ?? '#31c8ed', opts.homeTeamName ?? 'Blue', this.matchSize);
    this._buildSide('orange', orangeLineup, opts.awayColor ?? '#f27b37', opts.awayTeamName ?? 'Orange', this.matchSize);

    // ensure a human-controlled car exists if requested
    if (this.humanSide) {
      const side = this.cars.filter((c) => c.team === this.humanSide);
      let human = side.find((c) => c.playerId === this.humanPlayerId) || side[0];
      // mark the player-controlled car
      if (human) { human.role = 'human'; human.r = HUMAN_RADIUS; this.humanCar = human; }
    }

    this.particles = [];
    this.score = { blue: 0, orange: 0 };
    this.time = this.duration;
    this.kickTimer = 0;
    this.flash = 0;
    this.finished = false;
    this.winner = null; // 'blue' | 'orange' | 'draw'
    this.paused = false;
    this.humanControls = { throttle: 0, steer: 0, boost: false, drift: false };
    this.events = [];
    this.kickoff();
  }

  _buildSide(team, lineup, color, teamName, matchSize) {
    const homeX = team === 'blue' ? FX + FW * 0.20 : FX + FW * 0.80;
    const dir = team === 'blue' ? 1 : -1;
    const count = Math.max(1, matchSize);
    for (let i = 0; i < count; i++) {
      const player = lineup[i] ?? null;
      const homeY = FY + FH * (0.20 + ((i * 0.19) % 0.65));
      const stats = player?.stats ?? null;
      const role = player?.role ?? 'driver';
      const car = {
        x: homeX, y: homeY, vx: 0, vy: 0, angle: team === 'blue' ? 0 : Math.PI,
        team, role: 'ai', i, r: CAR_RADIUS,
        speed: 0, cool: this.rng() * 1,
        homeX, homeY, targetX: homeX, targetY: homeY,
        boost: PHYS.boostMax, trail: 0, hit: 0,
        color, teamName,
        playerId: player?.id ?? null,
        name: player?.name ?? `${teamName} ${i}`,
        number: player?.number ?? i,
        // stat-derived physics multipliers (neutral 1)
        speedMul: statMul(stats, 'pace') * statMul(stats, 'boostControl'),
        accMul: statMul(stats, 'acceleration'),
        turnMul: statMul(stats, 'handling') * statMul(stats, 'agility'),
        _dir: dir,
      };
      this.cars.push(car);
    }
  }

  // ---- public controls ----
  setHumanControls(c) { Object.assign(this.humanControls, c); }
  setPaused(p) { this.paused = !!p; }

  // ---- events ----
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drainEvents() { const e = this.events; this.events = []; return e; }

  // ---- kickoff / goal ----
  kickoff() {
    const ball = this.ball;
    ball.x = W / 2; ball.y = H / 2; ball.vx = ball.vy = 0;
    const n = this.cars.filter((c) => c.team === 'blue').length || this.matchSize;
    this.cars.forEach((c) => {
      const side = c.team === 'blue' ? 1 : -1;
      const baseX = c.role === 'human' ? 0.20 : 0.20 + ((c.i % 3) * 0.11);
      c.x = FX + FW * baseX;
      if (c.team === 'orange') c.x = FX + FW * (0.8 - ((c.i % 3) * 0.11));
      c.y = H / 2 + (c.i === 0 ? 100 : (c.i % 2 ? 1 : -1) * Math.ceil(c.i / 2) * 52);
      c.vx = c.vy = 0;
      c.angle = c.team === 'blue' ? 0 : Math.PI;
      c.hit = 0;
    });
    this.kickTimer = PHYS.kickoffTime;
    this.emit('kickoff');
  }

  goal(team) {
    if (team === 'blue') this.score.blue++; else this.score.orange++;
    this.flash = 1;
    const scoredName = team === 'blue' ? (this.cars.find((c) => c.team === 'blue')?.teamName ?? 'Blue') : (this.cars.find((c) => c.team === 'orange')?.teamName ?? 'Orange');
    this.emit('goal', { team, score: { ...this.score }, teamName: scoredName });
    const ball = this.ball;
    for (let n = 0; n < 60; n++) {
      const a = this.rng() * Math.PI * 2;
      const s = 100 + this.rng() * 320;
      this.particles.push({
        x: ball.x, y: ball.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.6 + this.rng() * 0.8, color: team === 'blue' ? '#63e4ff' : '#ff9b59', r: 3 + this.rng() * 5,
      });
    }
    this.kickTimer = PHYS.goalPause;
    ball.vx = ball.vy = 0; ball.x = W / 2; ball.y = H / 2;
    this.cars.forEach((c) => { c.vx *= 0.2; c.vy *= 0.2; });
  }

  // ---- AI ----
  aiTarget(c) {
    const attack = c.team === 'blue' ? 1 : -1;
    const own = c.team === 'blue' ? FX : FX + FW;
    const ball = this.ball;
    const allies = this.cars.filter((o) => o.team === c.team && o !== c)
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    const rank = allies.filter((a) => Math.hypot(a.x - ball.x, a.y - ball.y) < Math.hypot(c.x - ball.x, c.y - ball.y)).length;
    const defend = (c.i === 1 || c.i === 2);
    let x, y;
    if (defend && rank > 0) { x = own + attack * FW * 0.085; y = H / 2 + (c.i === 1 ? -115 : 115); }
    else if (rank < 2) { x = ball.x - attack * (ball.r + c.r + 18); y = ball.y + clamp((c.i % 2 ? 1 : -1) * rank * 45, -120, 120); }
    else { x = own + attack * FW * (0.20 + (c.i % 3) * 0.08); y = H / 2 + (c.i % 2 ? 1 : -1) * (100 + (c.i % 3) * 60); }
    if ((ball.x < FX + FW * 0.15 && c.team === 'blue') || (ball.x > FX + FW * 0.85 && c.team === 'orange')) { x = ball.x - attack * 60; y = ball.y + (c.i % 2 ? 1 : -1) * 55; }
    c.targetX = x; c.targetY = y;
    return Math.atan2(y - c.y, x - c.x);
  }

  wallCar(c) {
    const L = FX + c.r, R = FX + FW - c.r, T = FY + c.r, B = FY + FH - c.r;
    const goalNear = Math.abs(c.y - H / 2) < FIELD.goalH / 2;
    if (c.x < L) { c.x = L; c.vx = Math.abs(c.vx) * 0.5; if (!goalNear) c.vy += clamp((c.y - H / 2) / 100, -2, 2); }
    if (c.x > R) { c.x = R; c.vx = -Math.abs(c.vx) * 0.5; if (!goalNear) c.vy += clamp((c.y - H / 2) / 100, -2, 2); }
    if (c.y < T) { c.y = T; c.vy = Math.abs(c.vy) * 0.55; }
    if (c.y > B) { c.y = B; c.vy = -Math.abs(c.vy) * 0.55; }
  }

  // ---- main step ----
  update(dt) {
    if (this.finished || this.paused) return;
    const ball = this.ball;

    this.time -= dt;
    if (this.time <= 0) { this.time = 0; this.endGame(); return; }

    this.kickTimer = Math.max(0, this.kickTimer - dt);
    if (this.kickTimer > 0) return; // kickoff/celebration freeze

    this.flash = Math.max(0, this.flash - dt * 1.4);

    let humanBoosting = false;

    for (const c of this.cars) {
      if (c.hit > 0) c.hit -= dt;
      let drive = 0, turn = 0, target = c.angle;
      let carBoosting = false;

      if (c.role === 'human') {
        const ctrl = this.humanControls;
        drive = ctrl.throttle; turn = ctrl.steer;
        const human = c;
        if (Math.abs(human.vx) + Math.abs(human.vy) > 25) {
          const drift = ctrl.drift ? 0.55 : 1;
          human.angle += turn * dt * (2.7 + Math.min(human.speed / 160, 0.7)) * drift * (human.speed < 0 ? -1 : 1);
        } else human.angle += turn * dt * 2.8;
        carBoosting = ctrl.boost && c.boost > 0 && drive >= 0;
        humanBoosting = carBoosting;
        if (carBoosting) {
          drive = 1; c.boost -= PHYS.boostDrain * dt;
          for (let k = 0; k < 2; k++) this.particles.push({
            x: c.x - Math.cos(c.angle) * 26 + (this.rng() - 0.5) * 10, y: c.y - Math.sin(c.angle) * 26 + (this.rng() - 0.5) * 10,
            vx: -Math.cos(c.angle) * (70 + this.rng() * 100) + (this.rng() - 0.5) * 70, vy: -Math.sin(c.angle) * (70 + this.rng() * 100) + (this.rng() - 0.5) * 70,
            life: 0.28, color: this.rng() > 0.5 ? '#5cddff' : '#dffaff', r: 3 + this.rng() * 4,
          });
        }
      } else {
        target = this.aiTarget(c);
        const diff = Math.atan2(Math.sin(target - c.angle), Math.cos(target - c.angle));
        turn = clamp(diff * 2.2, -1, 1);
        drive = Math.abs(diff) > 2.3 ? -0.3 : 1;
        if (Math.hypot(c.targetX - c.x, c.targetY - c.y) < 55) drive = 0.25;
        if (c.team === 'orange' && c.x > FX + FW * 0.59 && this.rng() < 0.003) drive = 1.2;
      }

      // movement (original applies to every car)
      let max, acc;
      if (c.role === 'human') { max = carBoosting ? PHYS.humanMaxBoost : PHYS.humanMax; acc = PHYS.humanAcc; }
      else { max = PHYS.aiMax * c.speedMul; acc = PHYS.aiAcc * c.accMul; }
      // human car also gets gentle stat scaling on top of baseline
      if (c.role === 'human') { max *= c.speedMul; acc *= c.accMul; }

      c.vx += Math.cos(c.angle) * acc * drive * dt;
      c.vy += Math.sin(c.angle) * acc * drive * dt;
      if (c.role === 'ai' && Math.abs(turn) > 0.55) c.angle += turn * PHYS.aiTurnSlow * dt * c.turnMul;
      else if (c.role === 'ai') c.angle += turn * PHYS.aiTurnFast * dt * c.turnMul;

      let v = Math.hypot(c.vx, c.vy);
      if (v > max) { c.vx = c.vx / v * max; c.vy = c.vy / v * max; }
      const damp = Math.pow(c.role === 'human' ? PHYS.humanDamp : PHYS.aiDamp, dt * 60);
      c.vx *= damp; c.vy *= damp;
      c.speed = v;
      c.x += c.vx * dt; c.y += c.vy * dt;
      this.wallCar(c);
    }

    // human boost meter regen/drain bookkeeping
    const human = this.humanCar;
    if (human) {
      if (humanBoosting) { /* drained above */ }
      else human.boost = Math.min(PHYS.boostMax, human.boost + PHYS.boostRegen * dt);
      human.boost = clamp(human.boost, 0, PHYS.boostMax);
    }

    // car-to-car impacts
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.r + b.r;
      if (d < min && d > 0) {
        const nx = dx / d, ny = dy / d, over = min - d;
        a.x -= nx * over * 0.5; a.y -= ny * over * 0.5; b.x += nx * over * 0.5; b.y += ny * over * 0.5;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = -rel * 0.65;
          a.vx -= nx * imp; a.vy -= ny * imp; b.vx += nx * imp; b.vy += ny * imp;
          if (Math.abs(rel) > 150) { a.hit = b.hit = 0.18; }
        }
      }
    }

    // ball physics
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.006;
    ball.vx *= Math.pow(PHYS.ballDamp, dt * 60); ball.vy *= Math.pow(PHYS.ballDamp, dt * 60);
    const left = FX, right = FX + FW, top = FY, bottom = FY + FH;
    const insideGoal = Math.abs(ball.y - H / 2) < FIELD.goalH / 2 - ball.r;
    if (ball.x - ball.r < left && !insideGoal) { ball.x = left + ball.r; ball.vx = Math.abs(ball.vx) * PHYS.ballRestitution; }
    if (ball.x + ball.r > right && !insideGoal) { ball.x = right - ball.r; ball.vx = -Math.abs(ball.vx) * PHYS.ballRestitution; }
    if (ball.y - ball.r < top) { ball.y = top + ball.r; ball.vy = Math.abs(ball.vy) * PHYS.ballRestitution; }
    if (ball.y + ball.r > bottom) { ball.y = bottom - ball.r; ball.vy = -Math.abs(ball.vy) * PHYS.ballRestitution; }
    if (ball.x < left - PHYS.goalInset && insideGoal) { this.goal('orange'); return; }
    if (ball.x > right + PHYS.goalInset && insideGoal) { this.goal('blue'); return; }

    // car-ball collisions
    for (const c of cars) {
      const dx = ball.x - c.x, dy = ball.y - c.y, d = Math.hypot(dx, dy), min = ball.r + c.r;
      if (d < min && d > 0) {
        const nx = dx / d, ny = dy / d, over = min - d;
        ball.x += nx * over * 0.65; ball.y += ny * over * 0.65; c.x -= nx * over * 0.35; c.y -= ny * over * 0.35;
        const forward = c.vx * nx + c.vy * ny;
        const impact = Math.max(110, Math.abs(forward) * 1.55 + 90);
        ball.vx += nx * impact; ball.vy += ny * impact; ball.vx += c.vx * 0.34; ball.vy += c.vy * 0.34;
        c.vx -= nx * impact * 0.13; c.vy -= ny * impact * 0.13;
        if (c.role === 'human' && impact > 260) this.emit('niceShot', { side: c.team });
        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed > PHYS.ballMaxSpeed) { ball.vx = ball.vx / speed * PHYS.ballMaxSpeed; ball.vy = ball.vy / speed * PHYS.ballMaxSpeed; }
      }
    }

    // particles
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.vx *= 0.97; p.vy *= 0.97; }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  endGame() {
    this.finished = true;
    this.time = 0;
    if (this.score.blue > this.score.orange) this.winner = 'blue';
    else if (this.score.orange > this.score.blue) this.winner = 'orange';
    else this.winner = 'draw';
    this.emit('end', { score: { ...this.score }, winner: this.winner });
  }

  // convenience getters for UI
  get human() { return this.humanCar ?? null; }
  get boost() { return this.humanCar ? this.humanCar.boost : PHYS.boostMax; }
  result() {
    return {
      blue: this.score.blue, orange: this.score.orange, winner: this.winner,
      homeScore: this.score.blue, awayScore: this.score.orange,
    };
  }
}

export { W, H, FIELD };
