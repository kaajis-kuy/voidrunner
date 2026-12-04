// Voidrunner — planets.js: every planet is drawn from code, one look per type.
// A gas giant gets bands and a ring, lava gets glowing cracks, ice gets caps,
// rock gets craters — so the map reads at a glance, with no image files.
import { PLANET_TYPES } from './config.js';
import { mulberry32 } from './world.js';

function rngFor(planet) { return mulberry32(planet.seed); }

/** A ring around a gas giant: a tilted ellipse, drawn in two halves (behind/in front). */
function drawRing(ctx, planet, back) {
  const rx = planet.radius * 1.9;
  const ry = planet.radius * 0.5;
  ctx.save();
  ctx.translate(planet.x, planet.y);
  ctx.rotate(-0.35);
  ctx.beginPath();
  if (back) ctx.arc(0, 0, rx, Math.PI, Math.PI * 2);
  else ctx.arc(0, 0, rx, 0, Math.PI);
  ctx.ellipse(0, 0, rx, ry, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
  ctx.strokeStyle = 'rgba(232, 190, 120, 0.55)';
  ctx.lineWidth = planet.radius * 0.22;
  ctx.stroke();
  ctx.restore();
}

/** The planet body, in world coordinates. `t` is the animation clock (seconds). */
export function drawPlanet(ctx, planet, t) {
  const type = PLANET_TYPES[planet.type];
  const rng = rngFor(planet);
  const r = planet.radius;

  if (type.ring) drawRing(ctx, planet, true);

  const g = ctx.createRadialGradient(
    planet.x - r * 0.35, planet.y - r * 0.4, r * 0.1,
    planet.x, planet.y, r,
  );
  g.addColorStop(0, lighten(type.color, 0.55));
  g.addColorStop(0.55, type.color);
  g.addColorStop(1, darken(type.color, 0.55));
  ctx.beginPath();
  ctx.arc(planet.x, planet.y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();

  // Surface detail, clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(planet.x, planet.y, r, 0, Math.PI * 2);
  ctx.clip();
  if (planet.type === 'gas') {
    for (let i = 0; i < 6; i += 1) {
      const y = planet.y - r + ((i + 0.5) / 6) * r * 2;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(60,30,10,0.16)';
      ctx.fillRect(planet.x - r, y - r * 0.09, r * 2, r * 0.18);
    }
    // The great storm spot.
    ctx.beginPath();
    ctx.ellipse(planet.x + r * 0.3, planet.y + r * 0.25, r * 0.26, r * 0.14, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(200, 80, 40, 0.5)';
    ctx.fill();
  } else if (planet.type === 'lava') {
    // Glowing cracks that pulse slowly.
    const pulse = 0.45 + 0.35 * Math.sin(t * 2.2 + planet.seed % 7);
    ctx.strokeStyle = `rgba(255, 190, 60, ${pulse})`;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 5; i += 1) {
      const a = rng() * Math.PI * 2;
      const x0 = planet.x + Math.cos(a) * r * 0.3;
      const y0 = planet.y + Math.sin(a) * r * 0.3;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + (rng() - 0.5) * r, y0 + (rng() - 0.5) * r);
      ctx.lineTo(x0 + (rng() - 0.5) * r * 1.4, y0 + (rng() - 0.5) * r * 1.4);
      ctx.stroke();
    }
  } else if (planet.type === 'ice') {
    // Bright caps top and bottom, faint floes between.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(planet.x, planet.y - r * 0.72, r * 0.85, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(planet.x, planet.y + r * 0.75, r * 0.7, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.ellipse(planet.x + (rng() - 0.5) * r, planet.y + (rng() - 0.5) * r, r * 0.2, r * 0.1, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planet.type === 'rock' || planet.type === 'desert' || planet.type === 'toxic') {
    // Craters.
    for (let i = 0; i < 6; i += 1) {
      const cx = planet.x + (rng() - 0.5) * r * 1.3;
      const cy = planet.y + (rng() - 0.5) * r * 1.3;
      const cr = r * (0.08 + rng() * 0.14);
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx - cr * 0.2, cy - cr * 0.2, cr * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
    }
    if (planet.type === 'toxic') {
      ctx.fillStyle = 'rgba(160, 255, 90, 0.18)';
      ctx.beginPath(); ctx.ellipse(planet.x, planet.y + r * 0.3, r * 0.9, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (planet.type === 'ocean') {
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(planet.x + (rng() - 0.5) * r, planet.y + (rng() - 0.5) * r, r * 0.3, r * 0.12, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Night side shading, always on the lower right.
  const shade = ctx.createRadialGradient(
    planet.x + r * 0.5, planet.y + r * 0.55, r * 0.2,
    planet.x + r * 0.3, planet.y + r * 0.3, r * 1.15,
  );
  shade.addColorStop(0, 'rgba(0,0,10,0.42)');
  shade.addColorStop(1, 'rgba(0,0,10,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(planet.x - r, planet.y - r, r * 2, r * 2);
  ctx.restore();

  // Atmosphere rim.
  ctx.beginPath();
  ctx.arc(planet.x, planet.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = hexWithAlpha(type.color, 0.85);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(planet.x, planet.y, r + 3, 0, Math.PI * 2);
  ctx.strokeStyle = hexWithAlpha(type.color, 0.22);
  ctx.lineWidth = 5;
  ctx.stroke();

  if (type.ring) drawRing(ctx, planet, false);

  // Depleted worlds look stripped: a grey veil and a small mark.
  if (planet.depleted) {
    ctx.beginPath(); ctx.arc(planet.x, planet.y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 24, 34, 0.45)'; ctx.fill();
    ctx.fillStyle = '#cfd6e4';
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('✓ HABIS', planet.x, planet.y + 4);
  }
}

function lighten(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return `rgb(${Math.round(r + (255 - r) * f)}, ${Math.round(g + (255 - g) * f)}, ${Math.round(b + (255 - b) * f)})`;
}
function darken(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return `rgb(${Math.round(r * (1 - f))}, ${Math.round(g * (1 - f))}, ${Math.round(b * (1 - f))})`;
}
function hexWithAlpha(hex, a) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
