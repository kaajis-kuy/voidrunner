// Voidrunner — world.js: generate the star map, hold the game state, step the rules.
// This file knows nothing about drawing or sound; it only changes numbers and
// reports what happened through G.events, which main.js turns into feedback.
import { CFG, PLANET_TYPES, PLANET_NAMES, RING_PLANETS } from './config.js';
import { thrustAccel } from './ship.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

// Small deterministic RNG so a seed always builds the same map.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickName(rng, used) {
  for (let tries = 0; tries < 40; tries += 1) {
    const base = PLANET_NAMES[Math.floor(rng() * PLANET_NAMES.length)];
    const suffix = rng() < 0.5 ? `-${String.fromCharCode(97 + Math.floor(rng() * 5))}` : ` ${Math.floor(rng() * 9) + 2}`;
    const name = `${base}${suffix}`;
    if (!used.has(name)) { used.add(name); return name; }
  }
  return `KX-${Math.floor(rng() * 900) + 100}`;
}

function ringRadius(rng, ring, count, index) {
  const base = [620, 1180, 1850][ring];
  const spread = [260, 380, 480][ring];
  return base + (rng() - 0.5) * spread;
}

function planetRadiusFor(type, rng) {
  const base = { gas: 64, ice: 40, rock: 36, lava: 42, desert: 38, toxic: 34, ocean: 44 }[type] ?? 38;
  return base + (rng() - 0.5) * 10;
}

/** Build a fresh world for `seed`. Planets are placed in rings around the station. */
export function generateWorld(seed) {
  const rng = mulberry32(seed);
  const usedNames = new Set();
  const planets = [];
  const ringAngles = [0, 0, 0];
  RING_PLANETS.forEach((types, ring) => {
    const step = (Math.PI * 2) / types.length;
    const offset = rng() * Math.PI * 2;
    types.forEach((type, i) => {
      const angle = offset + i * step + (rng() - 0.5) * 0.55;
      const r = ringRadius(rng, ring, types.length, i);
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r * 0.82;
      planets.push({
        id: planets.length,
        name: pickName(rng, usedNames),
        type,
        x, y,
        radius: planetRadiusFor(type, rng),
        seed: Math.floor(rng() * 1e9),
        revealed: ring === 0, // the inner ring is charted; the rest waits for a scan
        depleted: false,
        harvest: 0, // 0..1 progress while the ship holds still beside it
        anomaly: rng() < 0.35, // a small salvage site worth a detour
        anomalyTaken: false,
        angle,
      });
    });
  });

  // Starfield layers (parallax) and nebula blobs, fixed in world space.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [90, 60, 36][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: (rng() * 2 - 1) * CFG.worldHalfWidth * 1.4,
        y: (rng() * 2 - 1) * CFG.worldHalfHeight * 1.4,
        layer,
        size: [1, 1.6, 2.4][layer] * (0.6 + rng() * 0.8),
        twinkle: rng() * Math.PI * 2,
        bright: 0.5 + rng() * 0.5,
      });
    }
  }
  const nebulas = [];
  const nebColors = ['#1d3a6e', '#4a235a', '#0e4a3a', '#233a6e'];
  for (let i = 0; i < 7; i += 1) {
    nebulas.push({
      x: (rng() * 2 - 1) * CFG.worldHalfWidth,
      y: (rng() * 2 - 1) * CFG.worldHalfHeight,
      r: 320 + rng() * 420,
      color: nebColors[i % nebColors.length],
    });
  }
  // Occasional meteors crossing the sky.
  const meteors = [];
  for (let i = 0; i < 5; i += 1) {
    meteors.push({ x: (rng() * 2 - 1) * 2000, y: (rng() * 2 - 1) * 1500, vx: 180 + rng() * 120, vy: 60 + rng() * 60, period: 9 + rng() * 14, offset: rng() * 20 });
  }
  return { planets, stars, nebulas, meteors, seed };
}

/** A fresh game state. `seed` fixes the map; the clock starts at zero. */
export function createGame(seed = 1) {
  const world = generateWorld(seed);
  return {
    seed,
    world,
    screen: SCREEN_TITLE,
    time: 0,
    ship: {
      x: 90, y: 60, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: CFG.fuelMax, fuelMax: CFG.fuelMax,
      oxygen: CFG.oxygenMax, oxygenMax: CFG.oxygenMax,
      alloy: 0, artifacts: 0,
      thrusting: false,
    },
    station: { x: 0, y: 0, radius: 46, name: 'Stasiun Merdeka' },
    upgrades: { tank: false, scan: false, engine: false },
    log: [],
    events: [], // drained by main.js each frame: {kind, ...}
    scan: { active: false, x: 0, y: 0, r: 0, maxR: CFG.scanRange, cooldown: 0 },
    strandedTimer: 0,
    docked: false,
    upgradeOpen: false,
    navTarget: null, // {x, y, label} set by clicking the map
    harvestTarget: null,
    loseReason: '',
    winTime: 0,
    stats: { scans: 0, harvested: 0, distance: 0 },
    camera: { x: 90, y: 60 },
    freeze: 0, // hit-stop seconds remaining
    trauma: 0, // screen shake 0..1
    flash: 0, // discovery flash 0..1
    particles: [],
    hint: 'WASD = thrust • E = scan • klik peta = tujuan',
    hintTimer: 14,
  };
}

export function resetGame(G) {
  const fresh = createGame(G.seed);
  Object.keys(fresh).forEach((k) => { G[k] = fresh[k]; });
}

export function addLog(G, text) {
  G.log.push({ text, t: G.time });
  if (G.log.length > 8) G.log.shift();
}

function emit(G, event) { G.events.push(event); }

function scanRange(G) {
  return CFG.scanRange * (G.upgrades.scan ? 1.6 : 1);
}

function fuelCostPerSec(G) {
  return CFG.fuelThrustPerSec * (G.upgrades.engine ? 0.65 : 1);
}

function nearestPlanet(G, x, y, onlyType = null) {
  let best = null; let bestD = Infinity;
  for (const p of G.world.planets) {
    if (onlyType && p.type !== onlyType) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { planet: best, dist: bestD };
}

function applyYield(G, planet) {
  const y = CFG.yields[planet.type] ?? {};
  const ship = G.ship;
  const parts = [];
  if (y.fuel) { ship.fuel = Math.min(ship.fuelMax, ship.fuel + y.fuel); parts.push(`+${y.fuel} FUEL`); }
  if (y.oxygen) { ship.oxygen = Math.min(ship.oxygenMax, ship.oxygen + y.oxygen); parts.push(`+${y.oxygen} OKSIGEN`); }
  if (y.alloy) { ship.alloy += y.alloy; parts.push(`+${y.alloy} ALLOY`); }
  if (y.artifact) { ship.artifacts += y.artifact; parts.push('+1 ARTEFAK'); }
  return parts.join('  ');
}

/** Fire a scan pulse: reveal every uncharted planet inside range. */
export function doScan(G) {
  if (G.scan.cooldown > 0 || G.screen !== SCREEN_PLAY) return false;
  const range = scanRange(G);
  G.scan = { active: true, x: G.ship.x, y: G.ship.y, r: 20, maxR: range, cooldown: CFG.scanCooldownSec };
  G.stats.scans += 1;
  const newly = [];
  for (const p of G.world.planets) {
    if (!p.revealed && Math.hypot(p.x - G.ship.x, p.y - G.ship.y) <= range) {
      p.revealed = true; newly.push(p);
    }
  }
  emit(G, { kind: 'scan', x: G.ship.x, y: G.ship.y, range });
  if (newly.length > 0) {
    if (newly.length === 1) {
      addLog(G, `Scan: ${newly[0].name} terungkap — ${PLANET_TYPES[newly[0].type].label}.`);
    } else {
      addLog(G, `Scan: ${newly.length} situs terungkap — ${newly.slice(0, 2).map((p) => p.name).join(', ')}.`);
    }
    const lava = newly.find((p) => p.type === 'lava');
    if (lava) addLog(G, `⚠ ${lava.name} menyimpan ARTEFAK.`);
  }
  return true;
}

/** Buy an upgrade while docked. Returns a message for the log, or null. */
export function buyUpgrade(G, key) {
  if (!G.docked || G.screen !== SCREEN_PLAY) return null;
  const up = CFG.upgrades.find((u) => u.key === key);
  if (!up || G.upgrades[up.id]) return null;
  if (G.ship.alloy < up.cost) { addLog(G, `Alloy kurang untuk ${up.name} (butuh ${up.cost}).`); return null; }
  G.ship.alloy -= up.cost;
  G.upgrades[up.id] = true;
  if (up.id === 'tank') { G.ship.fuelMax += 50; G.ship.fuel += 50; }
  addLog(G, `Upgrade dipasang: ${up.name} — ${up.desc}.`);
  emit(G, { kind: 'upgrade', x: G.ship.x, y: G.ship.y });
  return up.name;
}

function dockCheck(G) {
  const s = G.ship;
  const d = Math.hypot(s.x - G.station.x, s.y - G.station.y);
  const speed = Math.hypot(s.vx, s.vy);
  const was = G.docked;
  G.docked = d < G.station.radius + 34 && speed < 80;
  if (G.docked && !was) {
    s.fuel = s.fuelMax; s.oxygen = s.oxygenMax; G.strandedTimer = 0;
    addLog(G, 'Merapat di Stasiun — fuel & oksigen penuh.');
    emit(G, { kind: 'dock', x: G.station.x, y: G.station.y });
    if (s.artifacts >= CFG.artifactsToWin) {
      G.screen = SCREEN_WIN; G.winTime = G.time;
      addLog(G, `MISI SELESAI — ${s.artifacts} artefak kembali ke stasiun.`);
      emit(G, { kind: 'win', x: s.x, y: s.y });
    } else if (s.artifacts > 0) {
      G.hint = `Artefak ${s.artifacts}/5 — cari planet lava lagi.`;
      G.hintTimer = 8;
    }
  }
  if (!G.docked) G.upgradeOpen = false;
}

function harvestCheck(G, dt) {
  const s = G.ship;
  const speed = Math.hypot(s.vx, s.vy);
  let target = null;
  for (const p of G.world.planets) {
    if (p.depleted) continue;
    const d = Math.hypot(p.x - s.x, p.y - s.y);
    if (d < p.radius + CFG.harvestRadiusPad && speed < CFG.harvestMaxSpeed) { target = p; break; }
  }
  if (target) {
    target.harvest += dt / CFG.harvestSeconds;
    G.harvestTarget = target;
    if (target.harvest >= 1) {
      target.depleted = true; target.harvest = 0; G.harvestTarget = null;
      G.stats.harvested += 1;
      const gain = applyYield(G, target);
      const big = target.type === 'lava';
      addLog(G, big
        ? `✦ ARTEFAK ${target.name} — +1.`
        : `✓ ${target.name} — ${gain}.`);
      if (big) {
        G.flash = 1; G.freeze = 0.09; G.trauma = Math.min(1, G.trauma + 0.55);
        G.hint = s.artifacts >= CFG.artifactsToWin
          ? 'Semua artefak terkumpul — KEMBALI KE STASIUN!'
          : `Artefak ${s.artifacts}/5 — cari planet lava lagi.`;
        G.hintTimer = 9;
      } else {
        G.trauma = Math.min(1, G.trauma + 0.18);
      }
      emit(G, { kind: big ? 'discovery' : 'harvest', x: target.x, y: target.y, big });
    }
  } else {
    if (G.harvestTarget) G.harvestTarget.harvest = 0;
    G.harvestTarget = null;
  }
}

function anomalyCheck(G) {
  const s = G.ship;
  for (const p of G.world.planets) {
    if (!p.anomaly || p.anomalyTaken || !p.revealed) continue;
    const ax = p.x + Math.cos(p.angle + 1.9) * (p.radius + 70);
    const ay = p.y + Math.sin(p.angle + 1.9) * (p.radius + 70);
    if (Math.hypot(ax - s.x, ay - s.y) < 34) {
      p.anomalyTaken = true;
      s.alloy += 8;
      addLog(G, `Anomali di ${p.name}: reruntuhan — +8 ALLOY.`);
      emit(G, { kind: 'anomaly', x: ax, y: ay });
    }
  }
}

/**
 * One fixed step of the rules. `input` is {tx, ty} thrust (-1..1 each),
 * {scan: true} on the frame the player pressed scan, and {upgradeKey}.
 * Runs only while screen is 'play'; title/win/lose screens step nothing here.
 */
export function stepGame(G, input, dt) {
  if (G.screen !== SCREEN_PLAY) return;
  if (G.freeze > 0) { G.freeze -= dt; return; } // hit-stop: the world holds still
  const s = G.ship;
  G.time += dt;

  // Oxygen always drains; it is the clock on every run.
  s.oxygen = Math.max(0, s.oxygen - CFG.oxygenDrainPerSec * dt);
  if (s.oxygen <= 0) {
    G.screen = SCREEN_LOSE; G.loseReason = 'Oksigen habis — kapal menjadi sunyi di antara bintang.';
    addLog(G, '⚠ OKSIGEN HABIS.');
    emit(G, { kind: 'lose', x: s.x, y: s.y });
    return;
  }
  if (s.oxygen < 25 && Math.floor(G.time * 2) !== Math.floor((G.time - dt) * 2)) {
    emit(G, { kind: 'lowOxygen' });
  }

  // Thrust: lighter ships (emptier tanks) accelerate harder.
  const mag = Math.hypot(input.tx, input.ty);
  s.thrusting = mag > 0.1 && s.fuel > 0;
  if (s.thrusting) {
    const nx = input.tx / (mag || 1); const ny = input.ty / (mag || 1);
    const accel = thrustAccel(s);
    s.vx += nx * accel * dt;
    s.vy += ny * accel * dt;
    s.angle = Math.atan2(ny, nx);
    s.fuel = Math.max(0, s.fuel - fuelCostPerSec(G) * dt);
    emit(G, { kind: 'thrust', x: s.x, y: s.y, angle: s.angle });
  }

  // Gravity wells bend the flight path near planets.
  for (const p of G.world.planets) {
    const dx = p.x - s.x; const dy = p.y - s.y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2);
    if (d < CFG.gravityRadius && d > p.radius) {
      const a = Math.min(CFG.gravityMaxAccel, CFG.gravityStrength / Math.max(d2, 900));
      s.vx += (dx / d) * a * dt;
      s.vy += (dy / d) * a * dt;
    }
  }

  // Drag and speed cap.
  const dragF = Math.max(0, 1 - CFG.drag * dt);
  s.vx *= dragF; s.vy *= dragF;
  const speed = Math.hypot(s.vx, s.vy);
  if (speed > CFG.maxSpeed) { s.vx *= CFG.maxSpeed / speed; s.vy *= CFG.maxSpeed / speed; }

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  G.stats.distance += speed * dt;

  // World edge: a soft push back, not a wall the player hits.
  const bx = CFG.worldHalfWidth; const by = CFG.worldHalfHeight;
  if (s.x < -bx) { s.x = -bx; s.vx = Math.abs(s.vx) * 0.5; }
  if (s.x > bx) { s.x = bx; s.vx = -Math.abs(s.vx) * 0.5; }
  if (s.y < -by) { s.y = -by; s.vy = Math.abs(s.vy) * 0.5; }
  if (s.y > by) { s.y = by; s.vy = -Math.abs(s.vy) * 0.5; }

  // Bounce off planet surfaces.
  for (const p of G.world.planets) {
    const dx = s.x - p.x; const dy = s.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = p.radius + CFG.shipRadius;
    if (d < min && d > 0.01) {
      const nx = dx / d; const ny = dy / d;
      const into = s.vx * nx + s.vy * ny;
      if (into < 0) {
        s.vx -= (1 + CFG.bounceRestitution) * into * nx;
        s.vy -= (1 + CFG.bounceRestitution) * into * ny;
        s.x = p.x + nx * min; s.y = p.y + ny * min;
        if (-into > CFG.hardHitSpeed) {
          s.fuel = Math.max(0, s.fuel - CFG.hardHitFuelCost);
          G.trauma = Math.min(1, G.trauma + 0.4);
          addLog(G, `Benturan di ${p.name} — -${CFG.hardHitFuelCost} fuel.`);
          emit(G, { kind: 'crash', x: s.x, y: s.y });
        }
      }
    }
  }

  if (input.scan) doScan(G);
  if (input.upgradeKey) buyUpgrade(G, input.upgradeKey);

  if (G.scan.cooldown > 0) G.scan.cooldown -= dt;
  if (G.scan.active) {
    G.scan.r += 260 * dt;
    if (G.scan.r >= G.scan.maxR) G.scan.active = false;
  }

  harvestCheck(G, dt);
  anomalyCheck(G);
  dockCheck(G);

  // Stranded: no fuel, drifting, nothing to refuel from nearby.
  if (s.fuel <= 0) {
    const near = nearestPlanet(G, s.x, s.y, 'gas');
    const stationD = Math.hypot(s.x - G.station.x, s.y - G.station.y);
    const rescue = (near.planet && near.dist < near.planet.radius + 260) || stationD < 260;
    if (!rescue && speed < 40) {
      G.strandedTimer += dt;
      if (G.strandedTimer >= CFG.strandedGraceSec) {
        G.screen = SCREEN_LOSE;
        G.loseReason = 'Fuel habis dan terdampar jauh dari bantuan — kapal melayang tanpa daya.';
        addLog(G, '⚠ FUEL HABIS — TERDAMPAR.');
        emit(G, { kind: 'lose', x: s.x, y: s.y });
        return;
      }
    } else G.strandedTimer = 0;
  } else G.strandedTimer = 0;

  // Camera follows the ship; hint fades.
  G.camera.x += (s.x - G.camera.x) * Math.min(1, 5 * dt);
  G.camera.y += (s.y - G.camera.y) * Math.min(1, 5 * dt);
  if (G.hintTimer > 0) G.hintTimer -= dt;
  if (G.trauma > 0) G.trauma = Math.max(0, G.trauma - 1.6 * dt);
  if (G.flash > 0) G.flash = Math.max(0, G.flash - 2.2 * dt);
}
