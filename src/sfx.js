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

// Ignition takes time, like a real one: half a second of starter crank, the
// catch — a rev flare that settles to idle — and on shutdown a sputter down
// to nothing instead of a hard mute. While the flare owns the engine params,
// the per-frame speed updates keep their hands off (flareUntil).
let flareUntil = 0;

const startEngine = () => {
  const c = audio();
  if (!c || engine) return;

  const t0 = c.currentTime;

  // starter motor: a low saw chewed by an 11Hz tremolo — rrr-rrr-rrr
  const crank = c.createOscillator();
  crank.type = "sawtooth";
  crank.frequency.setValueAtTime(70, t0);
  crank.frequency.linearRampToValueAtTime(95, t0 + 0.55);
  const crankGain = c.createGain();
  crankGain.gain.value = 0.06;
  const trem = c.createOscillator();
  trem.frequency.value = 11;
  const tremDepth = c.createGain();
  tremDepth.gain.value = 0.04;
  trem.connect(tremDepth);
  tremDepth.connect(crankGain.gain);
  const crankLp = c.createBiquadFilter();
  crankLp.type = "lowpass";
  crankLp.frequency.value = 500;
  crank.connect(crankLp);
  crankLp.connect(crankGain);
  crankGain.connect(c.destination);
  crank.start(t0);
  trem.start(t0);
  crank.stop(t0 + 0.55);
  trem.stop(t0 + 0.55);

  // the engine proper
  const osc = c.createOscillator();
  const filter = c.createBiquadFilter();
  const gain = c.createGain();
  osc.type = "sawtooth";
  filter.type = "lowpass";

  // catch: revs flare high the moment the starter lets go, then fall to idle
  const t1 = t0 + 0.5;
  osc.frequency.setValueAtTime(40, t1);
  osc.frequency.exponentialRampToValueAtTime(165, t1 + 0.22);
  osc.frequency.exponentialRampToValueAtTime(58, t1 + 1.1);
  filter.frequency.setValueAtTime(300, t1);
  filter.frequency.exponentialRampToValueAtTime(1100, t1 + 0.22);
  filter.frequency.exponentialRampToValueAtTime(320, t1 + 1.1);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.setValueAtTime(0.0001, t1);
  gain.gain.exponentialRampToValueAtTime(0.16, t1 + 0.2);
  gain.gain.exponentialRampToValueAtTime(0.035, t1 + 1.1);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);
  osc.start(t0);

  // reverse gear whine, silent until backing up
  const whine = c.createOscillator();
  whine.type = "triangle";
  whine.frequency.value = 900;
  const whineGain = c.createGain();
  whineGain.gain.value = 0;
  whine.connect(whineGain);
  whineGain.connect(c.destination);
  whine.start(t0);

  flareUntil = performance.now() + 1650;
  engine = { osc, gain, filter, whine, whineGain };
};

const stopEngine = () => {
  if (!engine || !ctx) return;
  const { osc, gain, filter, whine, whineGain } = engine;
  engine = null; // a fresh S press can start a new engine immediately

  // sputter down: revs collapse, a last putt-putt from the tremolo of the
  // filter closing, then silence
  const t = ctx.currentTime;
  osc.frequency.cancelScheduledValues(t);
  gain.gain.cancelScheduledValues(t);
  osc.frequency.setValueAtTime(Math.max(osc.frequency.value, 45), t);
  osc.frequency.exponentialRampToValueAtTime(18, t + 0.7);
  filter.frequency.setValueAtTime(Math.max(filter.frequency.value, 200), t);
  filter.frequency.exponentialRampToValueAtTime(90, t + 0.7);
  gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.02), t);
  gain.gain.setValueAtTime(0.05, t + 0.12); // one last cough
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
  whineGain.gain.setTargetAtTime(0, t, 0.05);

  setTimeout(() => {
    osc.stop();
    whine.stop();
    [osc, gain, filter, whine, whineGain].forEach((n) => n.disconnect());
  }, 850);
};

// t is 0–1 of redline. Called every frame from the drive loop; cheap no-op
// when muted. Reversing sounds like reversing: the engine holds low revs and
// a gear whine rises with speed instead.
export const setEngineSpeed = (t, reversing = false) => {
  if (!engine || !ctx) return;
  if (performance.now() < flareUntil) return; // the start flare owns the params
  const now = ctx.currentTime;
  if (reversing) {
    engine.osc.frequency.setTargetAtTime(52 + t * 60, now, 0.08);
    engine.filter.frequency.setTargetAtTime(280 + t * 400, now, 0.08);
    engine.gain.gain.setTargetAtTime(0.03 + t * 0.1, now, 0.12);
    engine.whine.frequency.setTargetAtTime(750 + t * 2200, now, 0.06);
    engine.whineGain.gain.setTargetAtTime(Math.min(t * 3, 1) * 0.025, now, 0.08);
  } else {
    engine.osc.frequency.setTargetAtTime(55 + t * 145, now, 0.08);
    engine.filter.frequency.setTargetAtTime(300 + t * 1100, now, 0.08);
    engine.gain.gain.setTargetAtTime(0.02 + t * 0.16, now, 0.12);
    engine.whineGain.gain.setTargetAtTime(0, now, 0.08);
  }
};

// ─── REVERSE BEEPER ─────────────────────────────────────────────────────────
// The back-up alarm every real vehicle has: a 950Hz square pip twice a second,
// only while actually rolling backwards. Respects the mute toggle.
let beepTimer = null;

const pip = () => {
  if (!enabled) return;
  const c = audio();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "square";
  o.frequency.value = 950;
  g.gain.setValueAtTime(0.05, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.16);
  o.connect(g);
  g.connect(c.destination);
  o.start();
  o.stop(c.currentTime + 0.16);
};

export const setReverseBeep = (on) => {
  if (on && !beepTimer) {
    pip();
    beepTimer = setInterval(pip, 500);
  } else if (!on && beepTimer) {
    clearInterval(beepTimer);
    beepTimer = null;
  }
};

// dull thump for ploughing through a cone, scaled by impact speed
export const thud = (power = 0.5) => {
  if (!enabled) return;
  const c = audio();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(110, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(45, c.currentTime + 0.09);
  g.gain.setValueAtTime(0.04 + power * 0.08, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.11);
  o.connect(g);
  g.connect(c.destination);
  o.start();
  o.stop(c.currentTime + 0.11);
};

// ─── HORN ───────────────────────────────────────────────────────────────────
// Two-tone horn, held while H is held. Deliberately ignores the mute toggle:
// pressing H IS the request for sound, unlike ambient blips and engine drone.
let horn = null;

// three honks inside 2.5s wakes the sky up (meteors by night, a rainbow by
// day). Cooldown so leaning on the horn doesn't strobe it.
let honks = [];
// -Infinity, NOT 0: performance.now() is ms since page load, so a zero here
// silently locked the secret for the first 20 seconds of every visit.
let lastSkyEgg = -Infinity;

export const hornDown = () => {
  const c = audio();
  if (!c || horn) return;

  const now = performance.now();
  honks = honks.filter((t) => now - t < 2500);
  honks.push(now);
  if (honks.length >= 3 && now - lastSkyEgg > 20000) {
    lastSkyEgg = now;
    honks = [];
    window.dispatchEvent(new CustomEvent("egg:sky"));
  }

  const gain = c.createGain();
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1600;
  gain.gain.setValueAtTime(0.0001, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.14, c.currentTime + 0.02);
  filter.connect(gain);
  gain.connect(c.destination);

  // a real horn is two notes a rough third apart, slightly detuned
  const oscs = [420, 505].map((f) => {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.detune.value = 6;
    o.connect(filter);
    o.start();
    return o;
  });

  horn = { oscs, gain };
};

export const hornUp = () => {
  if (!horn || !ctx) return;
  const { oscs, gain } = horn;
  horn = null;
  gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
  oscs.forEach((o) => o.stop(ctx.currentTime + 0.15));
};

// Ignition. Sound is no longer a nav toggle — it comes on with the engine.
// The S press is a user gesture, so the AudioContext unlocks right here.
export const setIgnition = (on) => {
  enabled = on;
  if (on) {
    startEngine();
    thud(0.9); // starter thunk
  } else {
    stopEngine();
  }
};
