// Voidrunner — audio.js: every sound is a small WebAudio synth, made at runtime.
// No audio files, no network: thrust hums, a scan pings, a discovery chimes.
let ctx = null;
let muted = false;
let thrustNodes = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Call from the first user gesture so the browser unlocks sound. */
export function unlockAudio() { audio(); }

export function toggleMute() {
  muted = !muted;
  if (muted) stopThrustHum();
  return muted;
}
export function isMuted() { return muted; }

function blip(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playScan() { blip(880, 0.5, 'sine', 0.1, 1760); blip(440, 0.3, 'sine', 0.06, 880); }
export function playHarvest() { blip(520, 0.15, 'triangle', 0.12); setTimeout(() => blip(780, 0.2, 'triangle', 0.12), 90); }
export function playDiscovery() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'sine', 0.13), i * 110));
}
export function playDock() { blip(330, 0.25, 'triangle', 0.1, 495); }
export function playCrash() { blip(140, 0.3, 'sawtooth', 0.14, 60); }
export function playUpgrade() { blip(660, 0.12, 'square', 0.07); setTimeout(() => blip(990, 0.18, 'square', 0.07), 100); }
export function playLowOxygen() { blip(220, 0.18, 'square', 0.06, 180); }

/** A soft filtered-noise hum while the thruster fires. */
export function startThrustHum() {
  if (muted || thrustNodes) return;
  const ac = audio();
  if (!ac) return;
  const src = ac.createBufferSource();
  const len = ac.sampleRate * 1;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  src.buffer = buf;
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const g = ac.createGain();
  g.gain.value = 0.05;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
  thrustNodes = { src, g };
}
export function stopThrustHum() {
  if (!thrustNodes) return;
  try { thrustNodes.src.stop(); } catch { /* already stopped */ }
  thrustNodes = null;
}
