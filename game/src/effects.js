// Voidrunner — effects.js: particles, screen shake, the discovery flash and
// hit-stop. Small feedback that fires together on one event, never alone:
// a discovery is a flash + burst + shake + a held frame, a pickup a small pop.
import { CFG } from './config.js';

/** Burst of sparks at (x, y): the "something happened" pop. */
export function burst(G, x, y, color, count = 26, speed = 190) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    G.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + Math.random() * 0.5, maxLife: 1,
      size: 1.5 + Math.random() * 3,
      color,
    });
  }
}

/** Landing dust: slow, pale, settles. */
export function dust(G, x, y, count = 14) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = 20 + Math.random() * 50;
    G.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.8 + Math.random() * 0.6, maxLife: 1.4,
      size: 2 + Math.random() * 3,
      color: '#c8d2e0',
    });
  }
}

/** Step every particle one frame (fixed dt). Dead ones are dropped. */
export function stepParticles(G, dt) {
  for (let i = G.particles.length - 1; i >= 0; i -= 1) {
    const p = G.particles[i];
    p.life -= dt;
    if (p.life <= 0) { G.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= (1 - 1.6 * dt);
    p.vy *= (1 - 1.6 * dt);
  }
}

/** Draw all live particles (world coordinates). */
export function drawParticles(ctx, G) {
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Screen-shake offset for this frame. Shake grows with the square of trauma. */
export function shakeOffset(G, t) {
  const mag = G.trauma * G.trauma * 13;
  if (mag < 0.2) return { x: 0, y: 0 };
  return {
    x: (Math.random() * 2 - 1) * mag,
    y: (Math.random() * 2 - 1) * mag,
  };
}
