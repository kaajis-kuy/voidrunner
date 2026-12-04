// Voidrunner — ship.js: the salvage ship. Its physics live here as small pure
// helpers (the world step calls them); its silhouette is drawn here too:
// a slim triangle with salvage wings and a little crane arm.
import { CFG } from './config.js';

/** Thrust acceleration for this ship right now. Fuel is mass: an emptier tank is livelier. */
export function thrustAccel(ship) {
  const lightness = 1 + (1 - ship.fuel / ship.fuelMax) * CFG.lightShipBonus;
  return CFG.thrustAccel * lightness;
}

/** The ship, drawn at its position and nose angle, in world coordinates. */
export function drawShip(ctx, ship, t) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  // Engine flame while thrusting: a flickering triangle behind the ship.
  if (ship.thrusting) {
    const flick = 14 + Math.sin(t * 42) * 5 + Math.random() * 4;
    const grad = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
    grad.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    grad.addColorStop(0.5, 'rgba(255, 140, 40, 0.8)');
    grad.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }
  // Hull: a slim dart.
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -9);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fillStyle = '#dfe7f2';
  ctx.fill();
  ctx.strokeStyle = '#7d8aa0';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Salvage wings.
  ctx.beginPath();
  ctx.moveTo(-2, -7); ctx.lineTo(-14, -16); ctx.lineTo(-12, -4);
  ctx.moveTo(-2, 7); ctx.lineTo(-14, 16); ctx.lineTo(-12, 4);
  ctx.fillStyle = '#e8a54b';
  ctx.fill();
  // Little crane arm on the nose.
  ctx.beginPath();
  ctx.moveTo(10, -3); ctx.lineTo(20, -7); ctx.lineTo(22, -4); ctx.lineTo(12, 0);
  ctx.fillStyle = '#9fb2c8';
  ctx.fill();
  // Cockpit glint.
  ctx.beginPath();
  ctx.arc(6, 0, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#7fd4ff';
  ctx.fill();
  ctx.restore();
}

/** Exhaust puffs the render loop spawns while the ship thrusts. */
export function exhaustParticle(ship) {
  const back = ship.angle + Math.PI;
  const spread = 0.5;
  const a = back + (Math.random() - 0.5) * spread;
  const speed = 60 + Math.random() * 60;
  return {
    x: ship.x + Math.cos(back) * 14,
    y: ship.y + Math.sin(back) * 14,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    life: 0.45 + Math.random() * 0.25,
    maxLife: 0.7,
    size: 2 + Math.random() * 2.5,
    color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2a',
  };
}
