// Synthesised rink sounds: the rumble of a sliding stone, the clack of
// granite, the swish of the brush and a small chime when an end is scored.
// Everything is made with WebAudio oscillators and filtered noise, so the
// game ships no audio files and makes no network requests.

let context = null;
let master = null;
let slideGain = null;
let slideFilter = null;
let muted = false;

function ensureContext() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  master = context.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(context.destination);

  // A looping noise bed for the sliding stone; its gain and brightness
  // follow the stone's speed, set every frame by setSlide().
  const length = context.sampleRate * 2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  slideFilter = context.createBiquadFilter();
  slideFilter.type = 'lowpass';
  slideFilter.frequency.value = 420;
  slideGain = context.createGain();
  slideGain.gain.value = 0;
  source.connect(slideFilter).connect(slideGain).connect(master);
  source.start();
  return context;
}

export function unlockAudio() {
  ensureContext();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

/** Stone speed 0..650 and whether the brush is working, once per frame. */
export function setSlide(speed, sweeping) {
  if (!context || !slideGain) return;
  const level = Math.min(0.34, (speed / 650) * 0.34) * (sweeping ? 1.25 : 1);
  slideGain.gain.setTargetAtTime(level, context.currentTime, 0.06);
  slideFilter.frequency.setTargetAtTime(
    320 + speed * 1.1 + (sweeping ? 500 : 0),
    context.currentTime,
    0.06,
  );
}

function tone(freq, seconds, type = 'sine', gain = 0.16, slideTo = null) {
  if (!ensureContext()) return;
  const osc = context.createOscillator();
  const amp = context.createGain();
  const now = context.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp).connect(master);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

export function playRelease() {
  tone(190, 0.22, 'triangle', 0.10, 120);
}

export function playClack(force) {
  // Granite on granite: a short bright knock, louder on a harder hit.
  const level = Math.min(0.4, 0.06 + force / 700);
  tone(1180 + Math.min(700, force), 0.09, 'square', level * 0.5, 700);
  tone(2400, 0.05, 'sine', level, 1500);
}

export function playSweepCall() {
  tone(660, 0.12, 'triangle', 0.12);
  setTimeout(() => tone(880, 0.16, 'triangle', 0.12), 110);
}

export function playScore(big) {
  const notes = big ? [523, 659, 784, 1047] : [523, 659, 784];
  notes.forEach((freq, i) => setTimeout(() => tone(freq, 0.34, 'triangle', 0.15), i * 130));
}

export function playWhistle() {
  tone(2100, 0.28, 'sine', 0.08, 1900);
}
