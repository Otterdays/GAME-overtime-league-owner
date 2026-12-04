// Canvas rendering for MatchSim. Pure read-only; ported from original OVERTIME.
import { W, H, FIELD } from './constants.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TEAM_COLOR = { blue: '#31c8ed', orange: '#f27b37' };

function roundedRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

export function render(ctx, sim) {
  const { ball, cars, particles, flash } = sim;
  ctx.clearRect(0, 0, W, H);
  drawPitch(ctx);
  drawGoals(ctx);
  for (const c of cars) drawCar(ctx, c, sim);
  drawBall(ctx, ball);
  ctx.globalAlpha = 1;
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawVignette(ctx);
  if (flash) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.12})`; ctx.fillRect(0, 0, W, H); }
}

function drawPitch(ctx) {
  const { x, y, w, h, r } = FIELD;
  ctx.save();
  ctx.shadowColor = '#000b'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 24;
  ctx.fillStyle = '#122037'; roundedRect(ctx, x - 8, y - 8, w + 16, h + 16, r + 8); ctx.fill();
  ctx.restore();
  ctx.save();
  roundedRect(ctx, x, y, w, h, r); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#216477'); g.addColorStop(0.5, '#194756'); g.addColorStop(1, '#193b55');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  const stripe = w / 12;
  for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 === 0 ? '#ffffff05' : '#0713250b'; ctx.fillRect(x + i * stripe, y, stripe, h); }
  ctx.strokeStyle = '#a7f1f322'; ctx.lineWidth = 2;
  for (let i = 0; i < 30; i++) { ctx.beginPath(); ctx.moveTo(x + i * 49, y); ctx.lineTo(x + i * 49 - 110, y + h); ctx.stroke(); }
  ctx.restore();
  ctx.save();
  ctx.lineWidth = 3; ctx.strokeStyle = '#d4f6f8a0';
  roundedRect(ctx, x, y, w, h, r); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W / 2, y); ctx.lineTo(W / 2, y + h); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 132, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 6, 0, Math.PI * 2); ctx.fillStyle = '#d4f6f8'; ctx.fill();
  for (const side of [0, 1]) {
    const gx = side ? x + w : x, sign = side ? -1 : 1;
    ctx.beginPath(); ctx.arc(gx, H / 2, 205, side ? Math.PI / 2 : -Math.PI / 2, side ? -Math.PI / 2 : Math.PI / 2); ctx.stroke();
    ctx.strokeRect(side ? gx - 170 : gx, H / 2 - 205, 170, 410);
    ctx.strokeRect(side ? gx - 70 : gx, H / 2 - 120, 70, 240);
  }
  ctx.restore();
  for (let i = 0; i < 10; i++) { const px = x + 90 + i * 124, py = y + h - 35; ctx.fillStyle = '#c5faff26'; ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill(); }
}

function drawGoals(ctx) {
  for (const t of ['blue', 'orange']) {
    const left = t === 'blue';
    const x = left ? FIELD.x - 30 : FIELD.x + FIELD.w - 8;
    const y = H / 2 - FIELD.goalH / 2, w = 38, h = FIELD.goalH;
    ctx.save();
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, t === 'blue' ? '#39d9ff88' : '#ff843c88'); grad.addColorStop(1, '#07111b05');
    ctx.fillStyle = grad; ctx.fillRect(x, y, w, h);
    const stroke = t === 'blue' ? '#5fe4ff' : '#ff9d5a';
    ctx.strokeStyle = stroke; ctx.shadowColor = stroke; ctx.shadowBlur = 14; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(left ? FIELD.x : FIELD.x + FIELD.w, y);
    ctx.lineTo(left ? FIELD.x - 32 : FIELD.x + FIELD.w + 32, y);
    ctx.lineTo(left ? FIELD.x - 32 : FIELD.x + FIELD.w + 32, y + h);
    ctx.lineTo(left ? FIELD.x : FIELD.x + FIELD.w, y + h);
    ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 0.23; ctx.lineWidth = 1;
    for (let i = 1; i < 7; i++) { const yy = y + h * i / 7; ctx.beginPath(); ctx.moveTo(left ? FIELD.x - 30 : FIELD.x, yy); ctx.lineTo(left ? FIELD.x : FIELD.x + FIELD.w + 30, yy); ctx.stroke(); }
    ctx.restore();
  }
}

function drawCar(ctx, c, sim) {
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(c.angle);
  const main = c.color || TEAM_COLOR[c.team] || '#888';
  const light = '#eef6ff', dark = '#16202e';
  ctx.globalAlpha = 0.28; ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(-2, 9, c.r + 5, c.r * 0.85, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  // tires
  ctx.fillStyle = '#0c1420';
  for (const [tx, ty] of [[-9, -15], [-9, 15], [10, -15], [10, 15]]) { roundedRect(ctx, tx - 4, ty - 5, 12, 10, 3); ctx.fill(); }
  // body
  ctx.fillStyle = main; ctx.shadowColor = main; ctx.shadowBlur = c.role === 'human' ? 15 : 7;
  roundedRect(ctx, -c.r * 0.82, -c.r * 0.70, c.r * 1.65, c.r * 1.4, 9); ctx.fill(); ctx.shadowBlur = 0;
  // hood + windshield
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.moveTo(c.r * 0.86, 0); ctx.lineTo(c.r * 0.38, -c.r * 0.59); ctx.lineTo(-c.r * 0.52, -c.r * 0.5); ctx.lineTo(-c.r * 0.6, 0); ctx.lineTo(-c.r * 0.52, c.r * 0.5); ctx.lineTo(c.r * 0.38, c.r * 0.59); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.moveTo(c.r * 0.42, -c.r * 0.38); ctx.lineTo(-c.r * 0.35, -c.r * 0.34); ctx.lineTo(-c.r * 0.45, 0); ctx.lineTo(-c.r * 0.35, c.r * 0.34); ctx.lineTo(c.r * 0.42, c.r * 0.38); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8faff'; roundedRect(ctx, c.r * 0.66, -c.r * 0.43, 5, 7, 2); ctx.fill(); roundedRect(ctx, c.r * 0.66, c.r * 0.15, 5, 7, 2); ctx.fill();
  // number
  ctx.fillStyle = '#0b1220'; ctx.font = '700 11px Barlow Condensed, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(c.role === 'human' ? '★' : String(c.number ?? c.i).padStart(2, '0'), 0, 0);
  if (c.hit > 0) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.globalAlpha = c.hit * 4; ctx.beginPath(); ctx.arc(0, 0, c.r + 5, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
  if (c.role === 'human') {
    ctx.fillStyle = '#c5f9ff'; ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.moveTo(c.x, c.y - 37); ctx.lineTo(c.x - 6, c.y - 47); ctx.lineTo(c.x + 6, c.y - 47); ctx.fill(); ctx.globalAlpha = 1;
  }
}

function drawBall(ctx, ball) {
  const glow = ctx.createRadialGradient(ball.x, ball.y, 2, ball.x, ball.y, 65);
  glow.addColorStop(0, '#ffe7a555'); glow.addColorStop(1, '#ffad4d00');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(ball.x, ball.y, 65, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(ball.x, ball.y); ctx.rotate(ball.spin);
  ctx.shadowColor = '#ffe1a0'; ctx.shadowBlur = 16;
  const bg = ctx.createRadialGradient(-9, -11, 2, 2, 3, ball.r * 1.3);
  bg.addColorStop(0, '#fff8d8'); bg.addColorStop(0.48, '#ffc86b'); bg.addColorStop(1, '#c7742c');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, ball.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = '#7a3d23aa'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; ctx.beginPath(); ctx.arc(Math.cos(a) * 8, Math.sin(a) * 8, 9, a, a + Math.PI * 1.15); ctx.stroke(); }
  ctx.strokeStyle = '#fff8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(-5, -6, ball.r * 0.55, Math.PI * 1.1, Math.PI * 1.8); ctx.stroke();
  ctx.restore();
}

function drawVignette(ctx) {
  const v = ctx.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 990);
  v.addColorStop(0.65, '#07101a00'); v.addColorStop(1, '#05091766');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
