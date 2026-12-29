// All sound is synthesised in the browser: granite on pebbled ice, the
// brush, the clack of a takeout, and a low aurora pad under the arena.
// Nothing is loaded, so the game plays offline exactly as it ships.

let ctx = null;
let master = null;
let slideGain = null;
let slideFilter = null;
let muted = false;
let padStarted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.85;
  master.connect(ctx.destination);
  // The travelling stone: filtered noise whose body follows its speed.
  const noise = noiseBuffer(2);
  const src = ctx.createBufferSource();
  src.buffer = noise; src.loop = true;
  slideFilter = ctx.createBiquadFilter();
  slideFilter.type = 'bandpass'; slideFilter.frequency.value = 420; slideFilter.Q.value = 0.7;
  slideGain = ctx.createGain(); slideGain.gain.value = 0;
  src.connect(slideFilter).connect(slideGain).connect(master);
  src.start();
  startPad();
}

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28; // soften toward ice rumble
    data[i] = last * 1.6;
  }
  return buf;
}

function startPad() {
  if (padStarted || !ctx) return;
  padStarted = true;
  const padGain = ctx.createGain();
  padGain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 640;
  padGain.connect(filter).connect(master);
  // A slow Am9 wash, detuned pairs breathing against each other.
  for (const [freq, detune] of [[110, -4], [164.8, 3], [246.9, -2], [329.6, 5]]) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.value = freq; osc.detune.value = detune;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05 + Math.random() * 0.05;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 6;
    lfo.connect(lfoGain).connect(osc.detune);
    osc.connect(padGain);
    osc.start(); lfo.start();
  }
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.85;
  return muted;
}
export function isMuted() { return muted; }

// speed in m/s of the fastest live stone; sweep 0..1 adds brush hiss.
export function updateSlide(speed, sweep) {
  if (!ctx || !slideGain) return;
  const t = ctx.currentTime;
  const level = Math.min(0.34, speed * 0.075) + sweep * 0.10;
  slideGain.gain.setTargetAtTime(level, t, 0.08);
  slideFilter.frequency.setTargetAtTime(340 + speed * 190 + sweep * 900, t, 0.1);
}

export function clack(strength) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1180 + strength * 700, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.07);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.10 + strength * 0.30, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(gain).connect(master);
  osc.start(t); osc.stop(t + 0.18);
  // Granite tick on top.
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.05);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 2600;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.12 * strength, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  src.connect(hp).connect(ng).connect(master);
  src.start(t);
}

export function uiClick() { blip(660, 0.05, 0.06); }
export function releaseStone() { blip(196, 0.14, 0.10); }
export function scoreChime(points) {
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  for (let i = 0; i < Math.min(4, 1 + points); i++) {
    setTimeout(() => blip(notes[i], 0.34, 0.11), i * 115);
  }
}
export function sadHorn() {
  if (!ctx) return;
  blip(233, 0.4, 0.10);
  setTimeout(() => blip(196, 0.55, 0.10), 180);
}

function blip(freq, seconds, level) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine'; osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(master);
  osc.start(t); osc.stop(t + seconds + 0.02);
}
