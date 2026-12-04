// Voidrunner — shots.js: the deterministic scenes behind ?shot=title|play|
// discovery|station. Each one plays the real rules forward from a fresh world
// for a fixed time, steered by a simple autopilot, so the frame is what a real
// game looks like and the same seed always gives the same frame.
import { CFG } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, createGame, resetGame, stepGame } from './world.js';

const STEP = CFG.step;

/** Where the autopilot wants to go right now: fuel/oxygen first, then the mission. */
function pickTarget(G) {
  const s = G.ship;
  const distTo = (x, y) => Math.hypot(x - s.x, y - s.y);
  // A shot that wants the ship home (station scene, or a full set of artefacts).
  if (G._shotReturn || s.artifacts >= CFG.artifactsToWin) {
    return { x: G.station.x, y: G.station.y, station: true, kind: 'station' };
  }
  if (s.oxygen < 35) {
    let best = null; let bestD = Infinity;
    for (const p of G.world.planets) {
      if (p.depleted || (p.type !== 'ice' && p.type !== 'ocean')) continue;
      const d = distTo(p.x, p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    const stationD = distTo(G.station.x, G.station.y);
    if (best && bestD < stationD) return { x: best.x, y: best.y, planet: best, kind: 'oxygen' };
    return { x: G.station.x, y: G.station.y, station: true, kind: 'station' };
  }
  if (s.fuel < 30) {
    let best = null; let bestD = Infinity;
    for (const p of G.world.planets) {
      if (p.depleted || p.type !== 'gas') continue;
      const d = distTo(p.x, p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    const stationD = distTo(G.station.x, G.station.y);
    if (best && bestD < stationD) return { x: best.x, y: best.y, planet: best, kind: 'fuel' };
    return { x: G.station.x, y: G.station.y, station: true, kind: 'station' };
  }
  // Mission: the nearest revealed, unharvested planet; lava first when we can see one.
  // A shot may prefer one type (the cover wants a ringed gas giant).
  let best = null; let bestD = Infinity;
  for (const p of G.world.planets) {
    if (!p.revealed || p.depleted) continue;
    let d = distTo(p.x, p.y) - (p.type === 'lava' ? 400 : 0);
    if (G._shotPrefer && p.type === G._shotPrefer) d -= 1500;
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) return { x: best.x, y: best.y, planet: best, kind: 'harvest' };
  // Nothing charted to harvest: fly toward the nearest unknown world to scan it.
  let unknown = null; let unknownD = Infinity;
  for (const p of G.world.planets) {
    if (p.revealed) continue;
    const d = distTo(p.x, p.y);
    if (d < unknownD) { unknownD = d; unknown = p; }
  }
  if (unknown) return { x: unknown.x, y: unknown.y, planet: unknown, kind: 'explore' };
  return { x: G.station.x, y: G.station.y, station: true, kind: 'station' };
}

/** One autopilot step: a PD controller that chases the target and hovers to harvest. */
function autopilot(G, target) {
  const s = G.ship;
  let tx = target.x; let ty = target.y;
  if (target.planet) {
    // Hover just outside the planet, inside harvest range.
    const d = Math.hypot(s.x - target.planet.x, s.y - target.planet.y) || 1;
    const hold = target.planet.radius + 30;
    tx = target.planet.x + ((s.x - target.planet.x) / d) * hold;
    ty = target.planet.y + ((s.y - target.planet.y) / d) * hold;
  } else if (target.station) {
    const d = Math.hypot(s.x - G.station.x, s.y - G.station.y) || 1;
    const hold = G.station.radius + 20;
    tx = G.station.x + ((s.x - G.station.x) / d) * hold;
    ty = G.station.y + ((s.y - G.station.y) / d) * hold;
  }
  const dx = tx - s.x; const dy = ty - s.y;
  const dist = Math.hypot(dx, dy);
  const wantSpeed = Math.min(210, dist * 0.55);
  const wantVx = dist > 1 ? (dx / dist) * wantSpeed : 0;
  const wantVy = dist > 1 ? (dy / dist) * wantSpeed : 0;
  const ax = (wantVx - s.vx) * 1.4;
  const ay = (wantVy - s.vy) * 1.4;
  const mag = Math.hypot(ax, ay);
  if (mag < 25) return { tx: 0, ty: 0, scan: false };
  const scan = !G._noScan && G.scan.cooldown <= 0 && G.world.planets.some((p) => !p.revealed);
  return { tx: ax / mag, ty: ay / mag, scan };
}

/** Run the simulation for `seconds`, steering with the autopilot. */
function simulate(G, seconds, until = null) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (G.screen !== SCREEN_PLAY) break;
    const target = pickTarget(G);
    const input = autopilot(G, target);
    stepGame(G, input, STEP);
    G.events.length = 0; // shots keep the frame, not the particle history
    if (i % 30 === 0) G.particles.length = 0;
    if (until && until(G)) return true;
  }
  return until ? until(G) : true;
}

/**
 * Set `G` to the named scene and return the screen to draw.
 * Scenes: title (the title screen over the live map), play (mid-game, after a
 * harvest and a scan), discovery (the moment an artefact is salvaged),
 * station (docked at home with the upgrade menu open).
 */
export function stageShot(name, G) {
  resetGame(G);
  if (name === 'title') {
    G.screen = SCREEN_TITLE;
    // Park the camera so the station sits low and the title text stays clear.
    G.camera.x = 340;
    G.camera.y = -250;
    return { screen: SCREEN_TITLE };
  }
  G.screen = SCREEN_PLAY;
  G.hint = 'WASD = thrust • E = scan • klik peta = tujuan';
  G.hintTimer = 14;
  if (name === 'play') {
    // Cover: first play normally so the log fills with real discoveries,
    // then end the flight hovering at a planet, mid-salvage, scan ring settled.
    simulate(G, 26);
    simulate(G, 90, (g) => g.harvestTarget && g.harvestTarget.harvest > 0.1 && g.harvestTarget.harvest < 0.8);
    // Quiet tail: no thrust, no scan — the ring finishes, the ship stays put.
    G._noScan = true;
    for (let i = 0; i < 150; i += 1) {
      if (G.screen !== SCREEN_PLAY) break;
      stepGame(G, { tx: 0, ty: 0 }, STEP);
      G.events.length = 0;
    }
    G._noScan = false;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'discovery') {
    const got = simulate(G, 600, (g) => g.ship.artifacts >= 1);
    if (got) {
      // Freeze on the discovery: re-fire its burst and a soft flash for the frame.
      let lava = null; let lavaD = Infinity;
      for (const p of G.world.planets) {
        if (p.type !== 'lava' || !p.depleted) continue;
        const d = Math.hypot(p.x - G.ship.x, p.y - G.ship.y);
        if (d < lavaD) { lavaD = d; lava = p; }
      }
      if (lava) {
        G.events.push({ kind: 'discovery', x: lava.x, y: lava.y, big: true });
        G.flash = 0.35;
      }
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'station') {
    simulate(G, 600, (g) => g.ship.artifacts >= 1);
    // Fly home with the first artefact and dock; the station refuels and
    // opens the upgrade menu. The mission is still open (1/5), not won.
    G._shotReturn = true;
    simulate(G, 240, (g) => g.docked);
    G._shotReturn = false;
    if (G.docked) {
      G.ship.alloy = Math.max(G.ship.alloy, 24); // enough to show a buyable upgrade
      G.upgradeOpen = true;
    }
    return { screen: SCREEN_PLAY };
  }
  return { screen: SCREEN_PLAY };
}
