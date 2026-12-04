// Voidrunner — input.js: keyboard and mouse, turned into one small object per
// frame. WASD or arrows thrust, E scans, M mutes, R restarts, Enter starts.
// Clicking the map drops a navigation marker the ship can fly toward.
const keys = new Set();
let scanQueued = false;
let upgradeKey = null;
let click = null; // {x, y} in canvas pixels, consumed by main.js
let enterPressed = false;
let restartPressed = false;

const THRUST_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);

export function attachInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (THRUST_KEYS.has(e.code) || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyE') scanQueued = true;
    if (e.code === 'KeyM') window.dispatchEvent(new CustomEvent('voidrunner:mute'));
    if (e.code === 'KeyR') restartPressed = true;
    if (e.code === 'Enter' || e.code === 'Space') enterPressed = true;
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
      upgradeKey = e.code.slice(-1);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    click = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  });
}

/** Thrust vector for this frame, from the keys held down (-1..1 each axis). */
export function readThrust() {
  let tx = 0; let ty = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) tx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) tx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) ty -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ty += 1;
  return { tx, ty };
}

export function takeScan() { const v = scanQueued; scanQueued = false; return v; }
export function takeUpgradeKey() { const v = upgradeKey; upgradeKey = null; return v; }
export function takeClick() { const v = click; click = null; return v; }
export function takeEnter() { const v = enterPressed; enterPressed = false; return v; }
export function takeRestart() { const v = restartPressed; restartPressed = false; return v; }
