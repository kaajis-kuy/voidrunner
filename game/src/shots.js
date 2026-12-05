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
  // A shot may pin one planet (the cover stages a ringed gas giant). A
  // depleted pin still counts: the ship hovers beside its rings.
  if (G._shotPlanet) {
    const pinned = G._shotPlanet;
    if (pinned.revealed) {
      return { x: pinned.x, y: pinned.y, planet: pinned, kind: 'harvest' };
    }
    // Not charted yet: fall through — normal explore/scan logic finds it.
  }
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

/** The cover's gas giant: the revealed one with the most other revealed
 * worlds nearby (so the frame holds more than one planet). Ties go to the
 * nearest. Unharvested giants first; a depleted one still stages fine —
 * the ship hovers beside its rings with the HABIS badge. Null when no gas
 * giant is charted yet. */
function pickCoverGas(G) {
  for (const wantFresh of [true, false]) {
    let best = null; let bestScore = -1; let bestD = Infinity;
    for (const g of G.world.planets) {
      if (g.type !== 'gas' || !g.revealed) continue;
      if (wantFresh && g.depleted) continue;
      if (!wantFresh && !g.depleted) continue;
      let neighbours = 0;
      for (const p of G.world.planets) {
        if (p === g || !p.revealed) continue;
        if (Math.abs(p.x - g.x) < 640 && Math.abs(p.y - g.y) < 400) neighbours += 1;
      }
      const d = Math.hypot(g.x - G.ship.x, g.y - G.ship.y);
      if (neighbours > bestScore || (neighbours === bestScore && d < bestD)) {
        best = g; bestScore = neighbours; bestD = d;
      }
    }
    if (best) return best;
  }
  return null;
}

/** Frame the cover: park the camera midway between the gas giant and its
 * nearest other revealed world, so both (and the station) share the frame. */
function frameCoverCamera(G, gas) {
  let near = null; let nearD = Infinity;
  for (const p of G.world.planets) {
    if (p === gas || !p.revealed) continue;
    const d = Math.hypot(p.x - gas.x, p.y - gas.y);
    if (d < nearD) { nearD = d; near = p; }
  }
  if (!near) return;
  G.camera.x = (gas.x + near.x) / 2;
  G.camera.y = (gas.y + near.y) / 2;
}

/** Nudge the camera (at most 120px per axis) so no on-screen planet's disc
 * crosses the viewport edge — a half planet at the frame's edge reads as a
 * mistake in a still. Only for staged shots, never during play. When two
 * planets pull one axis in opposite directions, that axis is left alone. */
function clearEdgePlanets(G) {
  const need = { x: [], y: [] };
  for (const p of G.world.planets) {
    const sx = p.x - G.camera.x + CFG.viewWidth / 2;
    const sy = p.y - G.camera.y + CFG.viewHeight / 2;
    if (sx < -p.radius || sx > CFG.viewWidth + p.radius || sy < -p.radius || sy > CFG.viewHeight + p.radius) continue;
    if (sx - p.radius < 8) need.x.push(sx - p.radius - 8);
    if (sx + p.radius > CFG.viewWidth - 8) need.x.push(sx + p.radius - (CFG.viewWidth - 8));
    if (sy - p.radius < 8) need.y.push(sy - p.radius - 8);
    if (sy + p.radius > CFG.viewHeight - 8) need.y.push(sy + p.radius - (CFG.viewHeight - 8));
  }
  for (const axis of ['x', 'y']) {
    const shifts = need[axis];
    if (shifts.length === 0) continue;
    const lo = Math.min(...shifts); const hi = Math.max(...shifts);
    if (lo < 0 && hi > 0) continue; // opposite pulls: leave the axis alone
    const shift = lo < 0 ? lo : hi;
    G.camera[axis] += Math.max(-120, Math.min(120, shift));
  }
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
    // then end the flight hovering at a ringed gas giant, mid-salvage, with
    // a scan ring settled in the frame.
    simulate(G, 26);
    // Let any salvage in progress finish, so the log keeps all four entries
    // before the ship is sent to the staged giant.
    simulate(G, 10, (g) => !g.harvestTarget);
    const gas = pickCoverGas(G);
    if (gas) { G._shotPlanet = gas; G._shotPrefer = 'gas'; }
    // End the flight hovering at the gas giant: mid-salvage when it is fresh,
    // or parked beside its rings when it is already depleted.
    simulate(G, 90, (g) => {
      const pinned = g._shotPlanet;
      if (pinned) {
        return Math.hypot(g.ship.x - pinned.x, g.ship.y - pinned.y) < pinned.radius + 80;
      }
      return g.harvestTarget && g.harvestTarget.harvest > 0.1 && g.harvestTarget.harvest < 0.8;
    });
    // Quiet tail: no thrust — the ring finishes, the ship stays put. One scan
    // fires late in the tail so its ring is mid-expansion in the final frame.
    G._noScan = true;
    for (let i = 0; i < 150; i += 1) {
      if (G.screen !== SCREEN_PLAY) break;
      const input = { tx: 0, ty: 0 };
      if (i === 126) { G.scan.cooldown = 0; input.scan = true; }
      stepGame(G, input, STEP);
      G.events.length = 0;
    }
    G._noScan = false;
    if (gas) frameCoverCamera(G, gas);
    G._shotPlanet = null; G._shotPrefer = null;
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
      clearEdgePlanets(G); // keep every on-screen planet's disc inside the frame
    }
    return { screen: SCREEN_PLAY };
  }
  return { screen: SCREEN_PLAY };
}
