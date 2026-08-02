// Tiny square-wave blips. No audio files, no dependency.
// ponytail: sound state is a module-level flag, not context — one toggle,
// one reader. Lift it into state if anything else ever needs to observe it.
let enabled = false;
let ctx;

export const isSfxOn = () => enabled;
export const toggleSfx = () => (enabled = !enabled);

export const blip = (freq = 520) => {
  if (!enabled) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  ctx = ctx || new AudioCtx();

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "square";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.04, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.11);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.11);
};
