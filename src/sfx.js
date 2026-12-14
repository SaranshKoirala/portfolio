// Square-wave blips plus a modelled engine. No audio files,
// no dependency.
// ponytail: sound state is a module-level flag, not context — one toggle,
// one reader. Lift it into state if anything else ever needs to observe it.
let enabled = false;
let ctx;
let engine; // the live engine graph, see startEngine

const audio = () => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  ctx = ctx || new AudioCtx();
  // Safari/Firefox can hand back a paused context; every caller is a key press
  if (ctx.state === "suspended") ctx.resume();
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

// ─── ENGINE ─────────────────────────────────────────────────────────────────
// A modelled 4-cylinder, generated sample by sample in an AudioWorklet. An
// oscillator repeats one identical wave and sounds like a buzzer; a real
// engine is a train of separate combustion pulses, each a little different
// (cylinder imbalance, cycle-to-cycle variation, timing jitter), ringing
// down an exhaust pipe. That's what's modelled: each firing is a sharp
// noisy pulse, two damped feedback delays are the exhaust's pipe resonances,
// then a soft clip pushed harder under load, a low body resonance and a
// muffler. Speed → gear → rpm, with a power cut on each upshift. Tyre rumble
// and wind rise with road speed.
const IDLE = 850;
const REDLINE = 6800;
const GEARS = [0, 0.1, 0.24, 0.42, 0.64, 1.01]; // upshift points, 0–1 of top speed
let gear = 0;
let startedAt = 0;
let shiftUntil = 0;

const WORKLET = `
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "rpm", defaultValue: ${IDLE}, automationRate: "k-rate" },
      { name: "load", defaultValue: 0, automationRate: "k-rate" },
    ];
  }
  constructor() {
    super();
    this.ph = 0; this.cyl = 0; this.amp = 1; this.per = 1;
    this.rpm = ${IDLE}; this.load = 0;
    this.d1 = new Float32Array(4096); this.d2 = new Float32Array(4096); this.w = 0;
    this.lp1 = 0; this.lp2 = 0; this.x1 = 0; this.y1 = 0;
    this.bal = [1, 0.84, 0.95, 0.78]; // no two cylinders fire quite alike
    this.L1 = Math.round(0.0034 * sampleRate); this.L2 = Math.round(0.0052 * sampleRate);
    this.dead = false;
    this.port.onmessage = () => (this.dead = true);
  }
  process(_, outputs, p) {
    const out = outputs[0][0];
    const rpmT = p.rpm[0], loadT = p.load[0];
    for (let i = 0; i < out.length; i++) {
      this.rpm += (rpmT - this.rpm) * 0.0012;
      this.load += (loadT - this.load) * 0.0015;
      this.ph += (this.rpm / 30 / sampleRate) * this.per;
      if (this.ph >= 1) {
        this.ph -= 1;
        this.cyl = (this.cyl + 1) & 3;
        this.amp = this.bal[this.cyl] * (0.78 + Math.random() * 0.44);
        // idle hunts a little; under load it fires like clockwork
        this.per = 1 + (Math.random() - 0.5) * 0.06 * (1.2 - this.load);
      }
      const t = this.ph;
      const env = t < 0.025 ? t / 0.025 : Math.exp(-(t - 0.025) * 7);
      const n = Math.random() * 2 - 1;
      const x = this.amp * env * (0.7 + (0.3 + 0.4 * this.load) * n);
      const r1 = this.d1[(this.w - this.L1) & 4095];
      const r2 = this.d2[(this.w - this.L2) & 4095];
      this.lp1 += (r1 - this.lp1) * 0.35;
      this.lp2 += (r2 - this.lp2) * 0.28;
      this.d1[this.w] = x + this.lp1 * 0.55;
      this.d2[this.w] = x + this.lp2 * 0.5;
      this.w = (this.w + 1) & 4095;
      const y = x * 0.35 + this.lp1 * 0.5 + this.lp2 * 0.45;
      const o = y - this.x1 + 0.995 * this.y1; // the pulses are one-sided: block DC
      this.x1 = y; this.y1 = o;
      out[i] = o * 1.6;
    }
    return !this.dead;
  }
}
registerProcessor("engine", Engine);
`;

let workletReady;
const loadWorklet = (c) =>
  (workletReady =
    workletReady ||
    c.audioWorklet.addModule(
      URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }))
    ));

let noiseBuf;
const noise = (c) => {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = c.createBufferSource();
  n.buffer = noiseBuf;
  n.loop = true;
  return n;
};

const tanhCurve = (() => {
  const k = new Float32Array(1024);
  for (let i = 0; i < k.length; i++) k[i] = Math.tanh(((i / 1023) * 2 - 1) * 2.2);
  return k;
})();

const startEngine = () => {
  const c = audio();
  if (!c || engine || !c.audioWorklet) return; // ponytail: no worklet (insecure origin) = no engine
  const t0 = c.currentTime;

  // the cabin: from the driver's seat, with the windows up, the engine and the
  // road reach you muffled and quieter. Wide open from outside (chase view).
  const cabin = c.createBiquadFilter();
  cabin.type = "lowpass";
  cabin.frequency.value = 20000;
  const cabinGain = c.createGain();
  cabin.connect(cabinGain);
  cabinGain.connect(c.destination);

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
  crankGain.connect(cabin);
  crank.start(t0);
  trem.start(t0);
  crank.stop(t0 + 0.55);
  trem.stop(t0 + 0.55);

  // engine → soft clip (harder under load) → body resonance → muffler
  const drive_ = c.createGain();
  drive_.gain.value = 0.8;
  const shaper = c.createWaveShaper();
  shaper.curve = tanhCurve;
  shaper.oversample = "2x";
  const body = c.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 140; // higher and softer = a lighter, less boomy note
  body.Q.value = 1.1;
  body.gain.value = 3;
  const muffler = c.createBiquadFilter();
  muffler.type = "lowpass";
  muffler.Q.value = 0.7;
  muffler.frequency.value = 700;
  const gain = c.createGain();
  gain.gain.value = 0;
  drive_.connect(shaper);
  shaper.connect(body);
  body.connect(muffler);
  muffler.connect(gain);
  gain.connect(cabin);

  // road: tyre rumble (low) and wind (airy), both from road speed
  const road = noise(c);
  const tyreLp = c.createBiquadFilter();
  tyreLp.type = "lowpass";
  tyreLp.frequency.value = 220;
  const tyreGain = c.createGain();
  tyreGain.gain.value = 0;
  const windBp = c.createBiquadFilter();
  windBp.type = "bandpass";
  windBp.frequency.value = 1400;
  windBp.Q.value = 0.4;
  const windGain = c.createGain();
  windGain.gain.value = 0;
  road.connect(tyreLp);
  tyreLp.connect(tyreGain);
  tyreGain.connect(cabin);
  road.connect(windBp);
  windBp.connect(windGain);
  windGain.connect(cabin);

  // reverse gear whine, silent until backing up
  const whine = c.createOscillator();
  whine.type = "triangle";
  whine.frequency.value = 900;
  const whineGain = c.createGain();
  whineGain.gain.value = 0;
  whine.connect(whineGain);
  whineGain.connect(cabin);

  road.start(t0);
  whine.start(t0);

  gear = 0;
  startedAt = performance.now();
  const e = {
    node: null, // the worklet, once its module has loaded (a few ms)
    srcs: [road, whine],
    nodes: [cabin, cabinGain, crankGain, drive_, shaper, body, muffler, gain, tyreLp, tyreGain, windBp,
      windGain, whineGain],
    drive_, muffler, gain, tyreGain, windGain, whine, whineGain, cabin, cabinGain,
  };
  engine = e;
  loadWorklet(c)
    .then(() => {
      if (engine !== e) return; // switched off before it loaded
      e.node = new AudioWorkletNode(c, "engine");
      e.node.connect(drive_);
    })
    .catch(() => {});
};

// point every rpm-dependent param at once
const setRpm = (rpm, load, level) => {
  const e = engine;
  const now = ctx.currentTime;
  if (e.node) {
    e.node.parameters.get("rpm").setValueAtTime(rpm, now);
    e.node.parameters.get("load").setValueAtTime(load, now);
  }
  e.drive_.gain.setTargetAtTime(0.6 + load * 1.3, now, 0.08);
  e.muffler.frequency.setTargetAtTime(600 + rpm * 0.3 + load * 1300, now, 0.08);
  e.gain.gain.setTargetAtTime(level, now, 0.08);
};

const stopEngine = () => {
  if (!engine || !ctx) return;
  const e = engine;
  engine = null; // a fresh E press can start a new engine immediately

  // sputter down: revs collapse, one last cough, then silence
  const t = ctx.currentTime;
  if (e.node) e.node.parameters.get("rpm").setValueAtTime(120, t);
  e.gain.gain.cancelScheduledValues(t);
  e.gain.gain.setValueAtTime(Math.max(e.gain.gain.value, 0.02), t);
  e.gain.gain.setValueAtTime(0.07, t + 0.12);
  e.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
  [e.tyreGain, e.windGain, e.whineGain].forEach((g) => g.gain.setTargetAtTime(0, t, 0.08));

  setTimeout(() => {
    if (e.node) {
      e.node.port.postMessage("stop");
      e.node.disconnect();
    }
    e.srcs.forEach((s) => {
      s.stop();
      s.disconnect();
    });
    e.nodes.forEach((n) => n.disconnect());
  }, 900);
};

// t is 0–1 of top speed, load 0–1 is the throttle. Called every frame from the
// drive loop; cheap no-op while the engine is off.
export const setEngineSpeed = (t, reversing = false, load = 0, inside = false) => {
  if (!engine || !ctx) return;
  const e = engine;
  const now = ctx.currentTime;
  e.cabin.frequency.setTargetAtTime(inside ? 650 : 20000, now, 0.15);
  e.cabinGain.gain.setTargetAtTime(inside ? 0.45 : 1, now, 0.15);
  const ms = performance.now();
  const since = (ms - startedAt) / 1000;

  // road noise is the road's, whatever the engine is doing
  e.tyreGain.gain.setTargetAtTime(Math.min(t * 2.5, 1) * 0.05, now, 0.15);
  e.windGain.gain.setTargetAtTime(t * t * 0.035, now, 0.2);

  if (since < 0.5) return; // still cranking
  if (since < 1.8) {
    // the catch: flare to ~2800rpm, fall back to idle
    const k = since < 0.7 ? (since - 0.5) / 0.2 : Math.exp(-(since - 0.7) * 3);
    setRpm(IDLE + k * 2000, k, 0.09 + k * 0.06);
    return;
  }

  let rpm;
  if (reversing) {
    rpm = IDLE + Math.min(t / 0.3, 1) * 3200;
    e.whine.frequency.setTargetAtTime(750 + t * 2200, now, 0.06);
    e.whineGain.gain.setTargetAtTime(Math.min(t * 3, 1) * 0.02, now, 0.08);
  } else {
    // gearbox with a little hysteresis so it doesn't hunt between two gears;
    // an upshift cuts the power for a beat, as the clutch does
    const was = gear;
    while (gear < GEARS.length - 2 && t > GEARS[gear + 1]) gear++;
    while (gear > 0 && t < GEARS[gear] - 0.03) gear--;
    if (gear > was) shiftUntil = ms + 180;
    const frac = Math.min(Math.max((t - GEARS[gear]) / (GEARS[gear + 1] - GEARS[gear]), 0), 1);
    rpm = gear === 0 ? IDLE + frac * (REDLINE - 1400 - IDLE) : 2600 + frac * (REDLINE - 2600);
    e.whineGain.gain.setTargetAtTime(0, now, 0.08);
  }
  if (ms < shiftUntil) load = 0;
  // off the throttle it's quieter and darker (engine braking), on it, it barks
  setRpm(rpm, load, 0.07 + (rpm / REDLINE) * 0.045 + load * 0.05);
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

// dull thump for an impact, scaled by its speed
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

export const hornDown = () => {
  const c = audio();
  if (!c || horn) return;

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
    radioOff();
  }
};

// ─── RADIO ──────────────────────────────────────────────────────────────────
// Plays the MP3s in public/radio/ (kept out of git: they're copyrighted).
// Only with the ignition on, like a real car. M on/off, ←/→ song, ↑/↓ volume.
// A file that fails to load is skipped; a song that ends moves to the next.
// ponytail: a hard-coded list; a playlist.json when it changes often.
const TRACKS = [
  ["Nirvana", "Drain You", "Nirvana - Drain You (Audio).mp3"],
  ["Alice in Chains", "Down in a Hole", "Alice In Chains - Down In A Hole (Official HD Video).mp3"],
  ["Audioslave", "Be Yourself", "Audioslave - Be Yourself.mp3"],
  ["John Denver", "Take Me Home, Country Roads", "John Denver - Take Me Home, Country Roads (Lyrics).mp3"],
].map(([artist, title, file]) => ({ artist, title, file: `radio/${encodeURIComponent(file)}` }));

let station = 0; // remembered while off, so M resumes the same song
let radio = null; // { stop }
let volume = 0.6;
let music; // the volume knob every song plays through
let misses = 0; // files failed in a row, so a radio with none can't spin

// what the dashboard shows; Car.jsx listens for radio:change
const announce = () =>
  window.dispatchEvent(
    new CustomEvent("radio:change", {
      // the name only once it's really playing; until then the dash says TUNING
      detail: { song: radio && radio.live ? TRACKS[station] : null, tuning: !!radio && !radio.live, volume },
    })
  );

const radioOff = () => {
  if (!radio) return;
  radio.stop();
  radio = null;
  announce();
};

const play = (c, to) => {
  radio?.stop(); // quietly: the dash goes straight to TUNING, no OFF blink
  radio = null;
  station = (to + TRACKS.length) % TRACKS.length;
  if (!music) {
    music = c.createGain();
    music.connect(c.destination);
  }
  music.gain.value = volume;
  const el = new Audio(`${process.env.PUBLIC_URL}/${TRACKS[station].file}`);
  const src = c.createMediaElementSource(el);
  src.connect(music);
  const me = {
    stop: () => {
      el.onerror = el.onended = el.onplaying = null;
      el.pause();
      el.removeAttribute("src");
      src.disconnect();
    },
  };
  el.onplaying = () => {
    misses = 0;
    if (me.live) return; // resumed after a stall: already announced
    me.live = true;
    announce();
    const t = TRACKS[station];
    window.dispatchEvent(new CustomEvent("egg:toast", { detail: { text: `📻 ${t.artist} — ${t.title}` } }));
  };
  el.onended = () => radio === me && play(c, station + 1);
  el.onerror = () => {
    if (radio !== me) return;
    if (++misses >= TRACKS.length) {
      radioOff(); // nothing playable: say so, rather than sit silent
      window.dispatchEvent(new CustomEvent("egg:toast", { detail: { text: "📻 No songs found in /radio" } }));
    } else play(c, station + 1);
  };
  el.play().catch(() => {});
  radio = me;
  announce();
};

// Each returns a short message for a toast, or null when there's nothing to
// say yet (a song toasts its own name once it actually starts).
const radioReady = () => (enabled ? audio() : null);

// M: on / off
export const toggleRadio = () => {
  const c = radioReady();
  if (!c) return "📻 Start the engine first (E)";
  if (radio) {
    radioOff();
    return "📻 Radio off";
  }
  misses = 0;
  play(c, station);
  return null; // the song announces itself when it starts
};

// ← / →: previous / next song (switches the radio on)
export const skipSong = (dir) => {
  const c = radioReady();
  if (!c) return "📻 Start the engine first (E)";
  misses = 0;
  play(c, station + dir);
  return null;
};

// ↑ / ↓: music volume, 0–100% in tenths
export const nudgeVolume = (dir) => {
  volume = Math.round(Math.min(Math.max(volume + dir * 0.1, 0), 1) * 10) / 10;
  if (music) music.gain.setTargetAtTime(volume, ctx.currentTime, 0.03);
  announce();
  return `🔊 Volume ${Math.round(volume * 100)}%`;
};
