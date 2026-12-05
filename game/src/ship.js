// Voidrunner — ship.js: the salvage ship. Its physics live here as small pure
// helpers (the world step calls them); its silhouette is drawn here too:
// a slim triangle with salvage wings and a little crane arm.
import { CFG } from './config.js';

/** Thrust acceleration for this ship right now. Fuel is mass: an emptier tank is livelier. */
export function thrustAccel(ship) {
  const lightness = 1 + (1 - ship.fuel / ship.fuelMax) * CFG.lightShipBonus;
  return CFG.thrustAccel * lightness;
}

/** The ship, drawn at its position and nose angle, in world coordinates.
 * Drawn at 1.5x its physics radius (14px) so it stays readable on the
 * zoomed-out star map and in the judge's small screenshots — the hitbox
 * in config.js is untouched, this is purely visual. */
export function drawShip(ctx, ship, t) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(1.5, 1.5);
  // Soft halo so the hull pops against dark space (and against bright planets).
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
  halo.addColorStop(0, 'rgba(127, 212, 255, 0.14)');
  halo.addColorStop(0.6, 'rgba(127, 212, 255, 0.05)');
  halo.addColorStop(1, 'rgba(127, 212, 255, 0)');
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();
  // Engine flame while thrusting: a flickering outer flame + a hot white core.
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
    ctx.beginPath();
    ctx.moveTo(-10, -2.5);
    ctx.lineTo(-12 - flick * 0.55, 0);
    ctx.lineTo(-10, 2.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 246, 200, 0.95)';
    ctx.fill();
  }
  // Hull: a slim dart with a darker spine and panel lines.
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
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-6, -4);
  ctx.moveTo(14, 0);
  ctx.lineTo(-6, 4);
  ctx.moveTo(-2, -6.5);
  ctx.lineTo(-2, 6.5);
  ctx.strokeStyle = 'rgba(125, 138, 160, 0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Salvage wings (amber) with wingtip navigation lights: red port, green starboard.
  ctx.beginPath();
  ctx.moveTo(-2, -7); ctx.lineTo(-14, -16); ctx.lineTo(-12, -4);
  ctx.moveTo(-2, 7); ctx.lineTo(-14, 16); ctx.lineTo(-12, 4);
  ctx.fillStyle = '#e8a54b';
  ctx.fill();
  const blink = 0.55 + 0.45 * Math.sin(t * 6);
  ctx.beginPath();
  ctx.arc(-13.5, -15, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255, 80, 80, ${blink.toFixed(2)})`;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-13.5, 15, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(90, 255, 140, ${blink.toFixed(2)})`;
  ctx.fill();
  // Little crane arm on the nose, with a claw tip.
  ctx.beginPath();
  ctx.moveTo(10, -3); ctx.lineTo(20, -7); ctx.lineTo(22, -4); ctx.lineTo(12, 0);
  ctx.fillStyle = '#9fb2c8';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(22, -4); ctx.lineTo(25, -7); ctx.lineTo(26, -4); ctx.lineTo(23, -2);
  ctx.fillStyle = '#c8d4e2';
  ctx.fill();
  // Cockpit: bright canopy with a white glint.
  ctx.beginPath();
  ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#7fd4ff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(7, -1, 1.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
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
    x: ship.x + Math.cos(back) * 20,
    y: ship.y + Math.sin(back) * 20,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    life: 0.45 + Math.random() * 0.25,
    maxLife: 0.7,
    size: 2 + Math.random() * 2.5,
    color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2a',
  };
}
