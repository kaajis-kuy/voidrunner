// Voidrunner — Salvage Run: the game loop and the screen state machine.
// Title -> play -> win/lose, with a fixed timestep so the ship feels the same
// on every machine. With ?shot= in the URL this file stages one deterministic
// scene instead and renders a single frame, for the screenshots.
import { CFG } from './config.js';
import {
  SCREEN_LOSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
  createGame, resetGame, stepGame, addLog,
} from './world.js';
import { render, handleEvents, stepParticles } from './render.js';
import {
  attachInput, readThrust, takeScan, takeUpgradeKey, takeClick, takeEnter, takeRestart,
} from './input.js';
import {
  unlockAudio, toggleMute, playScan, playHarvest, playDiscovery, playDock,
  playCrash, playUpgrade, playLowOxygen, startThrustHum, stopThrustHum,
} from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CFG.viewWidth;
canvas.height = CFG.viewHeight;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shotName = params.get('shot');

const G = createGame(seed);
window.__game = G; // for playtesting from the console / automation
window.__shotReady = false;

attachInput(canvas);

function playEventSounds() {
  for (const ev of G.events) {
    if (ev.kind === 'scan') playScan();
    else if (ev.kind === 'harvest') playHarvest();
    else if (ev.kind === 'discovery') playDiscovery();
    else if (ev.kind === 'dock') playDock();
    else if (ev.kind === 'crash') playCrash();
    else if (ev.kind === 'upgrade') playUpgrade();
    else if (ev.kind === 'lowOxygen') playLowOxygen();
  }
}

function screenToWorld(sx, sy) {
  return {
    x: sx - CFG.viewWidth / 2 + G.camera.x,
    y: sy - CFG.viewHeight / 2 + G.camera.y,
  };
}

function handleClick(click) {
  if (!click || G.screen !== SCREEN_PLAY) return;
  const w = screenToWorld(click.x, click.y);
  // Snap to a nearby planet when the player clicks close to one.
  let best = null; let bestD = 70;
  for (const p of G.world.planets) {
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    G.navTarget = { x: best.x, y: best.y, label: best.revealed ? best.name : 'Situs belum dipindai' };
  } else {
    G.navTarget = { x: w.x, y: w.y, label: 'Tujuan' };
  }
}

function startGame() {
  resetGame(G);
  G.screen = SCREEN_PLAY;
  addLog(G, 'Misi dimulai — Stasiun Merdeka, sektor Veyra.');
  addLog(G, 'Tujuan: 5 artefak dari planet lava, lalu pulang.');
  unlockAudio();
}

// ---- screenshot mode: one deterministic frame, then stop ----
if (shotName) {
  const staged = stageShot(shotName, G);
  G.screen = staged.screen;
  handleEvents(G); // spawn the frame's particles (discovery burst, ...)
  render(ctx, G, 12.5);
  window.__shotReady = true;
} else {
  // ---- interactive mode ----
  let last = performance.now();
  let acc = 0;
  let animT = 0;

  window.addEventListener('voidrunner:mute', () => {
    const muted = toggleMute();
    addLog(G, muted ? 'Suara dimatikan (M).' : 'Suara dinyalakan (M).');
  });
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    animT += dt;

    if (takeEnter() && G.screen === SCREEN_TITLE) startGame();
    if (takeRestart() && (G.screen === SCREEN_WIN || G.screen === SCREEN_LOSE)) {
      resetGame(G);
      G.screen = SCREEN_TITLE;
    }
    handleClick(takeClick());

    if (G.screen === SCREEN_PLAY) {
      const thrust = readThrust();
      acc += dt;
      while (acc >= CFG.step) {
        acc -= CFG.step;
        const input = {
          tx: thrust.tx, ty: thrust.ty,
          scan: takeScan(),
          upgradeKey: takeUpgradeKey(),
        };
        stepGame(G, input, CFG.step);
        playEventSounds();
        handleEvents(G);
        stepParticles(G, CFG.step);
        if (G.screen !== SCREEN_PLAY) break;
      }
      if (G.ship.thrusting) startThrustHum(); else stopThrustHum();
    } else {
      // Title/win/lose: the world idles behind the overlay; particles settle.
      stepParticles(G, dt);
    }

    render(ctx, G, animT);
  }
  requestAnimationFrame(frame);
}
