// Voidrunner — render.js: draw the world, the ship, the HUD and the screens.
// Screen space is 1280x800; the world is drawn through the camera, then the
// HUD is drawn on top in fixed corners so it reads the same in every frame.
import { CFG, PLANET_TYPES } from './config.js';
import { SCREEN_LOSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';
import { drawPlanet } from './planets.js';
import { drawShip, exhaustParticle } from './ship.js';
import { drawScanPulse, drawRevealMarker } from './scan.js';
import { burst, drawParticles, dust, shakeOffset, stepParticles } from './effects.js';
import { drawLog, drawObjective, drawResources, drawWarnings } from './log.js';

function drawBackground(ctx, G, camX, camY, t) {
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, CFG.viewWidth, CFG.viewHeight);
  // Nebula blobs (world space, slow parallax).
  for (const n of G.world.nebulas) {
    const x = (n.x - camX * 0.85) + CFG.viewWidth / 2;
    const y = (n.y - camY * 0.85) + CFG.viewHeight / 2;
    const g = ctx.createRadialGradient(x, y, 0, x, y, n.r);
    g.addColorStop(0, `${n.color}4d`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - n.r, y - n.r, n.r * 2, n.r * 2);
  }
  // Starfield, three parallax layers.
  for (const s of G.world.stars) {
    const parallax = [0.25, 0.5, 0.8][s.layer];
    const x = (s.x - camX * parallax) + CFG.viewWidth / 2;
    const y = (s.y - camY * parallax) + CFG.viewHeight / 2;
    if (x < -4 || x > CFG.viewWidth + 4 || y < -4 || y > CFG.viewHeight + 4) continue;
    const tw = 0.7 + 0.3 * Math.sin(t * 1.5 + s.twinkle);
    ctx.globalAlpha = s.bright * tw;
    ctx.fillStyle = s.layer === 2 ? '#cfe4ff' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, s.size * 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Meteors streaking past.
  for (const m of G.world.meteors) {
    const phase = ((G.time + m.offset) % m.period) / m.period;
    if (phase > 0.12) continue; // most of the time the sky is quiet
    const px = m.x + m.vx * phase * m.period * 0.12 - camX + CFG.viewWidth / 2;
    const py = m.y + m.vy * phase * m.period * 0.12 - camY + CFG.viewHeight / 2;
    const grad = ctx.createLinearGradient(px, py, px - m.vx * 0.25, py - m.vy * 0.25);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - m.vx * 0.25, py - m.vy * 0.25);
    ctx.stroke();
  }
}

function drawStation(ctx, G, t) {
  const st = G.station;
  ctx.save();
  // Docking ring, slowly turning.
  ctx.translate(st.x, st.y);
  ctx.rotate(t * 0.15);
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, st.radius, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1d3a55';
  ctx.beginPath(); ctx.arc(0, 0, st.radius - 8, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * (st.radius - 4), Math.sin(a) * (st.radius - 4), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(-t * 0.15);
  ctx.fillStyle = '#eaf3ff';
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('⌂ STASIUN MERDEKA', 0, -st.radius - 12);
  ctx.font = '11px ui-monospace, monospace';
  ctx.fillStyle = '#9fc4e8';
  ctx.fillText('home • isi fuel & oksigen • upgrade', 0, st.radius + 20);
  ctx.restore();
}

/** Screen-space rectangles the HUD owns: a planet label must never sit on
 * one of these, or it reads as a smudge on the panel. Coordinates are fixed
 * screen space, matching log.js (objective, log, resources) and the minimap
 * and upgrade menu drawn here. */
function hudRects(G) {
  const rects = [
    { x: 14, y: 14, w: 430, h: 58 },     // objective, top-left
    { x: 1056, y: 14, w: 210, h: 150 },  // minimap, top-right
    { x: 14, y: 682, w: 300, h: 104 },   // resources, bottom-left
    { x: 440, y: 768, w: 400, h: 32 },   // bottom-centre hint line
  ];
  const rows = Math.min(G.log.length, 7);
  rects.push({ x: 958, y: 176, w: 308, h: 34 + rows * 21 }); // log, right edge
  if (G.upgradeOpen && G.docked) rects.push({ x: 380, y: 540, w: 520, h: 150 }); // upgrade menu
  return rects;
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Is this screen-space label rectangle readable where it is: fully inside
 * the frame and clear of every HUD panel (a small margin covers the shake)? */
function labelIsClear(G, rect) {
  if (rect.x < 10 || rect.y < 10 || rect.x + rect.w > CFG.viewWidth - 10
    || rect.y + rect.h > CFG.viewHeight - 10) return false;
  return !hudRects(G).some((r) => rectsOverlap(rect,
    { x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12 }));
}

function drawPlanetLabels(ctx, G, t) {
  ctx.save();
  ctx.textAlign = 'center';
  for (const p of G.world.planets) {
    const type = PLANET_TYPES[p.type];
    if (!p.revealed) {
      // Fog of war: a dim grey disc and a question mark, nothing more.
      ctx.globalAlpha = 0.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#3a4356'; ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#8b98ad';
      ctx.font = 'bold 20px ui-monospace, monospace';
      ctx.fillText('?', p.x, p.y + 7);
      ctx.globalAlpha = 1;
      continue;
    }
    // Where the two label lines land on screen (world -> screen via camera).
    const sx = p.x - G.camera.x + CFG.viewWidth / 2;
    const sy = p.y - G.camera.y + CFG.viewHeight / 2;
    ctx.font = 'bold 13px ui-monospace, monospace';
    const nameW = ctx.measureText(p.name).width;
    ctx.font = '11px ui-monospace, monospace';
    const subW = ctx.measureText(`${type.label} • ${type.sub}`).width;
    const labelW = Math.max(nameW, subW) + 10;
    const labelRect = { x: sx - labelW / 2, y: sy - p.radius - 36, w: labelW, h: 32 };
    // A label clipped at the frame's edge, or sitting on a HUD panel, is
    // worse than no label: the planet is still there, the name comes back
    // as the player flies closer.
    if (labelIsClear(G, labelRect)) {
      ctx.font = 'bold 13px ui-monospace, monospace';
      ctx.fillStyle = '#eaf3ff';
      ctx.fillText(p.name, p.x, p.y - p.radius - 22);
      ctx.font = '11px ui-monospace, monospace';
      ctx.fillStyle = type.color;
      ctx.fillText(`${type.label} • ${type.sub}`, p.x, p.y - p.radius - 8);
    }
    if (p.anomaly && !p.anomalyTaken) {
      const ax = p.x + Math.cos(p.angle + 1.9) * (p.radius + 70);
      const ay = p.y + Math.sin(p.angle + 1.9) * (p.radius + 70);
      const asx = ax - G.camera.x + CFG.viewWidth / 2;
      const asy = ay - G.camera.y + CFG.viewHeight / 2;
      const markerRect = { x: asx - 40, y: asy - 28, w: 80, h: 36 };
      if (labelIsClear(G, markerRect)) {
        const pulse = 0.6 + 0.4 * Math.sin(t * 5);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(Math.PI / 4);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#ffe27a';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
        ctx.font = '10px ui-monospace, monospace';
        ctx.fillStyle = '#ffe27a';
        ctx.fillText('ANOMALI', ax, ay - 14);
      }
    }
    // A fresh reveal keeps its dashed ring for a while after a scan.
    if (G.scan.active) drawRevealMarker(ctx, p, t);
  }
  ctx.restore();
}

function drawNavMarker(ctx, G, t) {
  if (!G.navTarget) return;
  const { x, y, label } = G.navTarget;
  const pulse = 0.5 + 0.5 * Math.sin(t * 4);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 217, 138, ${0.5 + pulse * 0.5})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(G.ship.x, G.ship.y);
  ctx.lineTo(x, y);
  ctx.strokeStyle = 'rgba(255, 217, 138, 0.25)';
  ctx.stroke();
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillStyle = '#ffd98a';
  ctx.textAlign = 'center';
  ctx.fillText(`▸ ${label}`, x, y - 34);
  ctx.restore();
}

function drawHarvestProgress(ctx, G) {
  const p = G.harvestTarget;
  if (!p) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius + 14, -Math.PI / 2, -Math.PI / 2 + p.harvest * Math.PI * 2);
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillStyle = '#c9ffd6';
  ctx.textAlign = 'center';
  ctx.fillText('MENYALVAGE…', p.x, p.y + p.radius + 24);
  ctx.restore();
}

function drawMinimap(ctx, G) {
  const w = 210; const h = 150;
  const x = CFG.viewWidth - w - 14; const y = 14;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
  ctx.strokeStyle = 'rgba(127, 180, 255, 0.35)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.clip();
  const sx = w / (CFG.worldHalfWidth * 2);
  const sy = h / (CFG.worldHalfHeight * 2);
  const toMap = (wx, wy) => [x + (wx + CFG.worldHalfWidth) * sx, y + (wy + CFG.worldHalfHeight) * sy];
  ctx.fillStyle = '#7fd4ff';
  const [stx, sty] = toMap(G.station.x, G.station.y);
  ctx.fillRect(stx - 3, sty - 3, 6, 6);
  for (const p of G.world.planets) {
    const [px, py] = toMap(p.x, p.y);
    ctx.fillStyle = p.revealed ? PLANET_TYPES[p.type].color : '#5a6a80';
    ctx.beginPath(); ctx.arc(px, py, p.depleted ? 2 : 3.5, 0, Math.PI * 2); ctx.fill();
  }
  const [shx, shy] = toMap(G.ship.x, G.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(shx + 6, shy); ctx.lineTo(shx - 5, shy - 4); ctx.lineTo(shx - 5, shy + 4);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.strokeRect(x + (G.camera.x - CFG.viewWidth / 2 + CFG.worldHalfWidth) * sx, y + (G.camera.y - CFG.viewHeight / 2 + CFG.worldHalfHeight) * sy, CFG.viewWidth * sx, CFG.viewHeight * sy);
  ctx.fillStyle = '#9fc4e8';
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('PETA SEKTOR', x + 8, y + 14);
  ctx.restore();
}

function drawUpgradeMenu(ctx, G) {
  if (!G.docked || G.screen !== SCREEN_PLAY) return;
  const x = CFG.viewWidth / 2 - 260;
  const y = CFG.viewHeight - 260;
  const w = 520; const h = 150;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 10, 20, 0.85)';
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('⚙ UPGRADE — STASIUN MERDEKA  (alloy: ' + G.ship.alloy + ')', x + 16, y + 26);
  ctx.font = '13px ui-monospace, monospace';
  CFG.upgrades.forEach((up, i) => {
    const uy = y + 52 + i * 32;
    const owned = G.upgrades[up.id];
    const afford = G.ship.alloy >= up.cost;
    ctx.fillStyle = owned ? '#7dff9a' : afford ? '#eaf3ff' : '#7a8798';
    ctx.fillText(
      `[${up.key}] ${up.name} — ${up.desc}  •  ${owned ? 'TERPASANG' : `${up.cost} alloy`}`,
      x + 16, uy,
    );
  });
  ctx.restore();
}

function drawTitle(ctx, G, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(3, 5, 12, 0.55)';
  ctx.fillRect(0, 0, CFG.viewWidth, CFG.viewHeight);
  // A soft panel behind the text block: planets drifting behind the title
  // used to sit on top of the instruction lines. The map still shows around it.
  ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
  ctx.strokeStyle = 'rgba(127, 180, 255, 0.20)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(180, 205, 920, 395, 14); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 64px ui-monospace, monospace';
  ctx.fillText('VOIDRUNNER', CFG.viewWidth / 2, 240);
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 22px ui-monospace, monospace';
  ctx.fillText('— SALVAGE RUN —', CFG.viewWidth / 2, 282);
  ctx.fillStyle = '#eaf3ff';
  ctx.font = '19px ui-monospace, monospace';
  ctx.fillText('Kumpulkan 5 artefak dari planet lava, lalu kembali ke stasiun.', CFG.viewWidth / 2, 340);
  ctx.fillText('Jaga fuel dan oksigen. Scan untuk mengungkap peta.', CFG.viewWidth / 2, 370);
  ctx.fillStyle = '#9fc4e8';
  ctx.font = '16px ui-monospace, monospace';
  ctx.fillText('WASD / panah — thrust      E — scan      klik peta — tandai tujuan', CFG.viewWidth / 2, 430);
  ctx.fillText('Mendarat: terbang pelan di dekat planet untuk menyalvage', CFG.viewWidth / 2, 458);
  ctx.fillText('Gas Giant = fuel   •   Es = oksigen   •   Berbatu = alloy   •   Lava = artefak', CFG.viewWidth / 2, 486);
  const blink = 0.55 + 0.45 * Math.sin(t * 3);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px ui-monospace, monospace';
  ctx.fillText('TEKAN ENTER UNTUK BERANGKAT', CFG.viewWidth / 2, 560);
  ctx.restore();
}

function drawEnd(ctx, G, won) {
  ctx.save();
  ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
  ctx.fillRect(0, 0, CFG.viewWidth, CFG.viewHeight);
  ctx.textAlign = 'center';
  const s = G.ship;
  if (won) {
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 54px ui-monospace, monospace';
    ctx.fillText('MISI SELESAI', CFG.viewWidth / 2, 300);
    ctx.fillStyle = '#eaf3ff';
    ctx.font = '20px ui-monospace, monospace';
    ctx.fillText(`${s.artifacts} artefak kembali ke Stasiun Merdeka dalam ${Math.floor(G.winTime)} detik.`, CFG.viewWidth / 2, 350);
    ctx.fillText(`Jarak ditempuh ${Math.floor(G.stats.distance)} px  •  ${G.stats.scans} scan  •  ${G.stats.harvested} salvage`, CFG.viewWidth / 2, 382);
  } else {
    ctx.fillStyle = '#ff6a5a';
    ctx.font = 'bold 54px ui-monospace, monospace';
    ctx.fillText('KAPAL HILANG', CFG.viewWidth / 2, 300);
    ctx.fillStyle = '#eaf3ff';
    ctx.font = '19px ui-monospace, monospace';
    ctx.fillText(G.loseReason, CFG.viewWidth / 2, 350);
    ctx.fillStyle = '#9fc4e8';
    ctx.fillText(`Artefak ${s.artifacts}/${CFG.artifactsToWin}  •  jarak ${Math.floor(G.stats.distance)} px  •  ${G.stats.harvested} salvage`, CFG.viewWidth / 2, 382);
  }
  const blink = 0.55 + 0.45 * Math.sin(G.time * 3 + 2);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px ui-monospace, monospace';
  ctx.fillText('TEKAN R UNTUK MENGULANG', CFG.viewWidth / 2, 470);
  ctx.restore();
}

/** One full frame. `t` is the animation clock in seconds. */
export function render(ctx, G, t) {
  const shake = shakeOffset(G, t);
  const camX = G.camera.x + shake.x;
  const camY = G.camera.y + shake.y;
  drawBackground(ctx, G, camX, camY, t);

  ctx.save();
  ctx.translate(CFG.viewWidth / 2 - camX, CFG.viewHeight / 2 - camY);
  drawStation(ctx, G, t);
  for (const p of G.world.planets) {
    if (p.revealed) drawPlanet(ctx, p, t);
  }
  drawPlanetLabels(ctx, G, t);
  drawScanPulse(ctx, G.scan, t);
  drawNavMarker(ctx, G, t);
  drawHarvestProgress(ctx, G);
  drawParticles(ctx, G);
  drawShip(ctx, G.ship, t);
  ctx.restore();

  // Discovery flash washes the frame briefly.
  if (G.flash > 0) {
    ctx.fillStyle = `rgba(255, 220, 150, ${G.flash * 0.12})`;
    ctx.fillRect(0, 0, CFG.viewWidth, CFG.viewHeight);
  }

  if (G.screen === SCREEN_PLAY) {
    drawObjective(ctx, G);
    drawResources(ctx, G);
    drawLog(ctx, G);
    drawMinimap(ctx, G);
    drawWarnings(ctx, G);
    drawUpgradeMenu(ctx, G);
    // Warp-in line while the scan is cooling down, bottom centre.
    if (G.scan.cooldown > 0 && !G.scan.active) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(159, 196, 232, 0.8)';
      ctx.font = '12px ui-monospace, monospace';
      ctx.fillText(`scan siap dalam ${G.scan.cooldown.toFixed(0)} dtk`, CFG.viewWidth / 2, CFG.viewHeight - 16);
      ctx.restore();
    }
  } else if (G.screen === SCREEN_TITLE) {
    drawTitle(ctx, G, t);
  } else if (G.screen === SCREEN_WIN) {
    drawEnd(ctx, G, true);
  } else if (G.screen === SCREEN_LOSE) {
    drawEnd(ctx, G, false);
  }
}

/** Drain this frame's events into particles, flashes and shake. */
export function handleEvents(G) {
  for (const ev of G.events) {
    if (ev.kind === 'thrust') {
      G.particles.push(exhaustParticle(G.ship));
    } else if (ev.kind === 'harvest') {
      burst(G, ev.x, ev.y, '#7dff9a', 22, 150);
      dust(G, ev.x, ev.y, 10);
    } else if (ev.kind === 'discovery') {
      burst(G, ev.x, ev.y, '#ffd98a', 46, 260);
      burst(G, ev.x, ev.y, '#ff8a5c', 24, 190);
      dust(G, ev.x, ev.y, 16);
    } else if (ev.kind === 'anomaly') {
      burst(G, ev.x, ev.y, '#ffe27a', 18, 130);
    } else if (ev.kind === 'crash') {
      burst(G, ev.x, ev.y, '#ff6a5a', 20, 170);
    } else if (ev.kind === 'dock' || ev.kind === 'upgrade') {
      burst(G, ev.x, ev.y, '#7fd4ff', 18, 120);
    }
  }
  G.events.length = 0;
}

// Keep particles moving even while a hit-stop holds the world still.
export { stepParticles };
