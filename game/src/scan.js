// Voidrunner — scan.js: the scan pulse. It expands as a ring from the ship and
// the worlds it passes light up one by one, so the answer to a scan is visible.
import { PLANET_TYPES } from './config.js';

/** Draw the expanding scan ring (world coordinates). */
export function drawScanPulse(ctx, scan, t) {
  if (!scan.active) return;
  const progress = scan.r / scan.maxR;
  const alpha = Math.max(0, 0.85 * (1 - progress));
  ctx.save();
  ctx.beginPath();
  ctx.arc(scan.x, scan.y, scan.r, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(127, 212, 255, ${alpha})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(scan.x, scan.y, scan.r * 0.92, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(127, 212, 255, ${alpha * 0.4})`;
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.restore();
}

/** A small "ping" marker over a planet the scan just revealed. */
export function drawRevealMarker(ctx, planet, t) {
  const type = PLANET_TYPES[planet.type];
  const pulse = 0.5 + 0.5 * Math.sin(t * 4);
  ctx.save();
  ctx.beginPath();
  ctx.arc(planet.x, planet.y, planet.radius + 12 + pulse * 4, 0, Math.PI * 2);
  ctx.strokeStyle = type.color;
  ctx.globalAlpha = 0.35 + pulse * 0.45;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.restore();
}
