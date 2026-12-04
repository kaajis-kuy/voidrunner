// Voidrunner — log.js: the discovery log and the resource HUD. The log is the
// game's memory: every scan and salvage writes one line to it, newest last.
// The HUD is drawn on the canvas so a screenshot carries it with the game.
import { CFG, PLANET_TYPES } from './config.js';

const PANEL = 'rgba(6, 10, 20, 0.72)';
const EDGE = 'rgba(127, 180, 255, 0.35)';

/** The log panel on the right edge: the last entries, newest at the bottom. */
export function drawLog(ctx, G) {
  const w = 308;
  const x = CFG.viewWidth - w - 14;
  const lineH = 21;
  const rows = Math.min(G.log.length, 7);
  const h = 34 + rows * lineH;
  const y = 176;
  ctx.save();
  roundPanel(ctx, x, y, w, h);
  ctx.fillStyle = '#9fc4e8';
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('◈ LOG PENEMUAN', x + 12, y + 22);
  ctx.font = '13px ui-monospace, monospace';
  const shown = G.log.slice(-rows);
  shown.forEach((entry, i) => {
    const ly = y + 44 + i * lineH;
    ctx.fillStyle = i === shown.length - 1 ? '#eaf3ff' : '#aebfd6';
    ctx.fillText(fitText(ctx, entry.text, w - 24), x + 12, ly);
  });
  ctx.restore();
}

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 4 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** Bottom-left resource panel: bars for fuel and oxygen, counts for the rest. */
export function drawResources(ctx, G) {
  const s = G.ship;
  const x = 14;
  const y = CFG.viewHeight - 118;
  const w = 300;
  const h = 104;
  ctx.save();
  roundPanel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  bar(ctx, x + 12, y + 18, w - 24, 13, s.fuel / s.fuelMax, s.fuel < 25 ? '#ff5a4a' : '#ffb347', 'FUEL', `${Math.ceil(s.fuel)} / ${s.fuelMax}`);
  bar(ctx, x + 12, y + 48, w - 24, 13, s.oxygen / s.oxygenMax, s.oxygen < 25 ? '#ff5a4a' : '#7fd4ff', 'O2', `${Math.ceil(s.oxygen)} / ${s.oxygenMax}`);
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.fillStyle = '#e8c07a';
  ctx.fillText(`◆ ALLOY ${s.alloy}`, x + 12, y + 90);
  ctx.fillStyle = '#ff8a5c';
  ctx.fillText(`✦ ARTEFAK ${s.artifacts}/${CFG.artifactsToWin}`, x + 150, y + 90);
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = '#0a1220';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.fillStyle = '#0a1220';
  ctx.fillText(label, x + 5, y + h - 3.5);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 5, y + h - 3.5);
  ctx.textAlign = 'left';
}

/** Top-left objective panel: what to do next, always in the same place. */
export function drawObjective(ctx, G) {
  const s = G.ship;
  const x = 14; const y = 14; const w = 430; const h = 58;
  ctx.save();
  roundPanel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.fillStyle = '#ffd98a';
  const goal = s.artifacts >= CFG.artifactsToWin
    ? '★ KEMBALI KE STASIUN MERDEKA — misi selesai!'
    : `MISI: kumpulkan ${CFG.artifactsToWin} artefak  •  ${s.artifacts}/${CFG.artifactsToWin} didapat`;
  ctx.fillText(goal, x + 12, y + 23);
  ctx.font = '13px ui-monospace, monospace';
  ctx.fillStyle = '#c8d6e8';
  const hint = G.hintTimer > 0 ? G.hint : 'E = scan  •  klik peta = tujuan';
  ctx.fillText(fitText(ctx, hint, w - 24), x + 12, y + 46);
  ctx.restore();
}

/** Big centre warnings: low fuel, low oxygen, stranded countdown. */
export function drawWarnings(ctx, G) {
  const s = G.ship;
  const cx = CFG.viewWidth / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px ui-monospace, monospace';
  let line = '';
  let color = '#ff6a5a';
  if (s.fuel <= 0 && G.strandedTimer > 0) {
    const left = Math.max(0, CFG.strandedGraceSec - G.strandedTimer);
    line = `⚠ FUEL HABIS — terdampar dalam ${left.toFixed(0)} dtk!`;
  } else if (s.fuel < 25 && s.fuel > 0) {
    line = '⚠ FUEL RENDAH — cari Gas Giant (cincin) atau kembali ke stasiun';
  } else if (s.oxygen < 25) {
    line = '⚠ OKSIGEN RENDAH — cari planet es (biru) atau stasiun';
  }
  if (line) {
    const pulse = 0.6 + 0.4 * Math.sin(G.time * 6);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = color;
    ctx.fillText(line, cx, 92);
  }
  ctx.restore();
}

function roundPanel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}
