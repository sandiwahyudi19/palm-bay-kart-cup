// Tiny WebAudio synth: engine hum that follows your speed, countdown beeps,
// pickup chimes, rocket whoosh and a finish fanfare. No audio files needed.

let ctx = null;
let engineOsc = null;
let engineGain = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 620;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

export function setEngine(speedFrac, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(58 + speedFrac * 165, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.028 + speedFrac * 0.03 : 0, t, 0.09);
}

function tone(freq, dur, type = 'square', vol = 0.08, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  countBeep() { tone(440, 0.16, 'square', 0.09); },
  goBeep() { tone(880, 0.42, 'square', 0.11); },
  pickup() { tone(784, 0.1, 'triangle', 0.1); tone(1175, 0.16, 'triangle', 0.1, null, 0.08); },
  boost() { tone(220, 0.4, 'sawtooth', 0.07, 880); },
  rocket() { tone(300, 0.5, 'sawtooth', 0.06, 1400); },
  hit() { tone(160, 0.3, 'square', 0.1, 60); },
  shield() { tone(520, 0.25, 'sine', 0.1, 780); },
  star() { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.14, 'triangle', 0.1, null, i * 0.07)); },
  lap() { tone(988, 0.14, 'triangle', 0.1); tone(1319, 0.22, 'triangle', 0.1, null, 0.12); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.26, 'triangle', 0.11, null, i * 0.16)); },
};
