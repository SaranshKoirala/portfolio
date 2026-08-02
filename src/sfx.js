// Square-wave blips plus a speed-tracking engine drone. No audio files,
// no dependency.
// ponytail: sound state is a module-level flag, not context — one toggle,
// one reader. Lift it into state if anything else ever needs to observe it.
let enabled = false;
let ctx;
let engine; // { osc, gain, filter }

const audio = () => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  ctx = ctx || new AudioCtx();
  return ctx;
};

export const isSfxOn = () => enabled;

export const blip = (freq = 520) => {
  const c = enabled && audio();
  if (!c) return;

  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "square";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.04, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.11);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + 0.11);
};

const startEngine = () => {
  const c = audio();
  if (!c || engine) return;

  const osc = c.createOscillator();
  const filter = c.createBiquadFilter();
  const gain = c.createGain();

  osc.type = "sawtooth";
  osc.frequency.value = 55;
  filter.type = "lowpass";
  filter.frequency.value = 220;
  gain.gain.value = 0; // idle silent until the page actually moves

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);
  osc.start();

  engine = { osc, gain, filter };
};

const stopEngine = () => {
  if (!engine) return;
  engine.osc.stop();
  engine.osc.disconnect();
  engine.gain.disconnect();
  engine.filter.disconnect();
  engine = null;
};

// t is 0–1 of redline. Called every frame from the HUD; cheap no-op when muted.
export const setEngineSpeed = (t) => {
  if (!engine || !ctx) return;
  const now = ctx.currentTime;
  engine.osc.frequency.setTargetAtTime(55 + t * 145, now, 0.08);
  engine.filter.frequency.setTargetAtTime(220 + t * 900, now, 0.08);
  engine.gain.gain.setTargetAtTime(t * 0.05, now, 0.12);
};

export const toggleSfx = () => {
  enabled = !enabled;
  if (enabled) startEngine();
  else stopEngine();
  return enabled;
};
