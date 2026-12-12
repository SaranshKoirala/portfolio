import { getFocus } from "./focusState";
import {
  hornDown,
  hornUp,
  setEngineSpeed,
  toggleRadio,
  skipSong,
  nudgeVolume,
  setIgnition,
  setReverseBeep,
} from "./sfx";
import { TRACK_LEN } from "./three/constants";

// Single source of scroll-derived motion, shared by the 3D scene and the DOM HUD.
//
// The mutable `drive` object is read directly inside useFrame — three.js needs
// per-frame values and must never trigger a React render to get them.
// React consumers use subscribe() instead.
export const drive = {
  y: 0,
  progress: 0,
  speed: 0,
  x: 0, // lateral position on the road
  steer: 0, // smoothed -1..1 — the steering wheel, i.e. front wheel angle
  heading: 0, // radians the car is pointing off the road axis
  vel: 0, // signed road speed, world units/sec — negative is reversing
  accel: 0, // smoothed longitudinal acceleration, units/sec² — pitches the body
  atEnd: false, // parked in the tunnel at the end of the road
  lap: 0, // completed loops
  started: false, // ignition — nothing moves until the engine is running
  turbo: false, // cheat code engaged
  reduced: false,
  shake: 0, // crash jolt for the camera, decays on its own
  fpp: false, // first-person view from the driver's seat (V toggles)
};

// Driving controls, not document controls. Up accelerates, Down reverses —
// the opposite of what the arrow keys do to a page, so they are intercepted.
// Page Up/Down and the space bar are left alone for ordinary paging.
//
// Held keys drive a velocity that is applied every frame, rather than firing a
// discrete scrollBy per keydown. Two reasons that matters:
//   1. `html` carries scroll-behavior: smooth, so each discrete scrollBy
//      animated — and the OS key-repeat kept interrupting the previous
//      animation before it finished, which is why holding a key crawled.
//   2. Key repeat only starts after the OS delay (~500ms) and then fires at a
//      fixed rate, so motion was stuttery rather than continuous.
const KEY_MAX = 1875; // px per second at full throttle
const KEY_ACCEL = 7; // autopilot's easing toward its target speed
// Driven by hand it behaves like a car: the engine pulls hardest from rest
// and fades toward top speed, the brakes are stronger than the engine, and
// off the throttle it rolls on, slowed by rolling resistance and drag.
const ENGINE = 1500; // px/s² from a standstill
const BRAKE = 2200; // px/s², pressing against the direction of travel
const ROLLING = 90; // px/s², always
const DRAG = 5e-5; // × v², so it bites at speed

// Steering behaves like a car, not a crab. Left/right set the front wheel
// angle; the wheel angle sets a heading; the car then travels ALONG that
// heading. Two consequences that matter:
//   - steering does nothing while stationary, as in a real car
//   - the car visibly points where it is going instead of sliding sideways
const STEER_LIMIT = 5.2; // road is 13 wide, car ~2 — keeps the wheels on tarmac
const STEER_EASE = 7; // how fast the wheels follow the key
const MAX_HEADING = 0.14; // radians; beyond this it looks like a skid
const TURN_GAIN = 0.009; // heading change per unit of steer per unit of travel
const CENTRE_RATE = 2.6; // how fast the heading returns once you let go
const VEL_EASE = 10; // smooths the frame-to-frame velocity estimate

const held = { up: false, down: false, left: false, right: false };
let keyVel = 0;
let autoTarget = null; // autopilot destination in scroll px, null when off
let turboUntil = 0;
let typed = ""; // last few letters, for the cheat code

const editable = (el) =>
  el &&
  (el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.isContentEditable);

// The flat fallback (reduced motion / no WebGL) is an ordinary page — it must
// keep ordinary scrolling, so none of the driving controls apply there.
// Autopilot: starts the engine if needed, then drives the car to a scroll
// position with the same throttle the keys use — the world goes past instead
// of teleporting. Any steering or throttle input hands control straight back.
export const driveTo = (y) => {
  if (flat()) {
    window.scrollTo({ top: y, behavior: "smooth" });
    return;
  }
  if (!drive.started) {
    drive.started = true;
    setIgnition(true); // the click is a user gesture, so audio unlocks here
  }
  autoTarget = y;
};

// A collision: bounce back off whatever was hit and drop the autopilot.
export const crash = (power = 0.5) => {
  keyVel *= -0.35;
  drive.shake = Math.max(drive.shake, power);
  autoTarget = null;
};

const flat = () => {
  if (drive.reduced) return true;
  try {
    const c = document.createElement("canvas");
    return !(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return true;
  }
};

if (typeof window !== "undefined" && !flat()) {
  // The wheel no longer drives the car — WASD are the controls. The one
  // exception is reading a long focused board, which scrolls its own body.
  // Touch stays free: a phone has no keyboard.
  window.addEventListener(
    "wheel",
    (e) => {
      const body = e.target?.closest?.(".board-body");
      if (body && body.scrollHeight > body.clientHeight) return;
      e.preventDefault();
    },
    { passive: false }
  );

  const setKey = (e, down) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (editable(e.target)) return; // the contact form keeps its own arrows
    // WASD by physical key so it works on any keyboard layout; the arrows
    // are the radio's: ↑/↓ volume, ←/→ previous/next song
    const control = { KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right" }[e.code];
    const radioKey = {
      ArrowUp: () => nudgeVolume(1),
      ArrowDown: () => nudgeVolume(-1),
      ArrowLeft: () => skipSong(-1),
      ArrowRight: () => skipSong(1),
      KeyM: toggleRadio,
    }[e.key.startsWith("Arrow") ? e.key : e.code];
    if (radioKey) {
      e.preventDefault(); // or the arrows scroll the page, i.e. drive the car
      const text = down && !e.repeat && radioKey();
      // in the driver's seat the dash LCD shows it; volume only toasts outside
      if (text && !(drive.fpp && text.startsWith("🔊")))
        window.dispatchEvent(new CustomEvent("egg:toast", { detail: { text } }));
    } else if (control) {
      e.preventDefault();
      if (down) autoTarget = null;
      held[control] = down;
    } else if (e.key === "h" || e.key === "H") {
      if (down && !e.repeat) hornDown();
      if (!down) hornUp();
    } else if (e.key === "v" || e.key === "V") {
      if (down && !e.repeat) drive.fpp = !drive.fpp;
    } else if (e.key === "e" || e.key === "E") {
      if (down && !e.repeat) {
        drive.started = !drive.started;
        setIgnition(drive.started);
      }
    }

    // the cheat code: type it anywhere outside a form field
    if (down && !e.repeat && /^[a-z]$/i.test(e.key)) {
      typed = (typed + e.key.toLowerCase()).slice(-5);
      if (typed === "turbo") {
        typed = "";
        turboUntil = performance.now() + 12000;
        window.dispatchEvent(
          new CustomEvent("egg:toast", {
            detail: { text: "🔥 TURBO — 12 seconds. Floor it." },
          })
        );
      }
    } else if (
      !drive.started &&
      (e.key === "PageDown" || e.key === "PageUp" || e.key === " ")
    ) {
      e.preventDefault(); // before ignition the car is truly parked
    }
  };

  window.addEventListener("keydown", (e) => setKey(e, true), { passive: false });
  window.addEventListener("keyup", (e) => setKey(e, false), { passive: false });
  // a key held while the tab loses focus never sends keyup
  window.addEventListener("blur", () => {
    held.up = held.down = held.left = held.right = false;
    hornUp(); // a key held across a focus loss never sends its keyup
  });
}

const listeners = new Set();

export const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

if (typeof window !== "undefined") {
  drive.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let lastY = 0;
  let velocity = 0;
  let lastT = performance.now();
  let lastZ = 0;
  let vel = 0;
  let arrivedAt = 0;

  const tick = () => {
    const now = performance.now();
    // clamp: a backgrounded tab returns a huge delta on its first frame back
    const dt = Math.min((now - lastT) / 1000, 0.1);
    lastT = now;

    // Inspecting a board freezes the road, and before ignition nothing moves
    // at all. focusState blocks events, but the throttle below calls scrollBy
    // directly and preventDefault cannot reach that — checked here instead.
    const parked = !!getFocus() || !drive.started;

    // How fast, and WHICH WAY, the car is travelling. Signed: this used to be
    // Math.abs, which threw the direction away, so reversing swung the nose
    // the same way as driving forward. That is what felt wrong backing up.
    const zNow = -drive.progress * TRACK_LEN;
    const velRaw = -(zNow - lastZ) / Math.max(dt, 1e-4);
    lastZ = zNow;
    const velBefore = vel;
    vel += (velRaw - vel) * Math.min(dt * VEL_EASE, 1);
    const accelRaw = (vel - velBefore) / Math.max(dt, 1e-4);
    drive.accel += (accelRaw - drive.accel) * Math.min(dt * 8, 1);

    // the wheels follow the key
    const steerDir = parked ? 0 : (held.right ? 1 : 0) - (held.left ? 1 : 0);
    drive.steer += (steerDir - drive.steer) * Math.min(dt * STEER_EASE, 1);

    // Bicycle model: heading rate is proportional to the steering angle AND to
    // signed velocity. Falls out of that for free — steering does nothing at a
    // standstill, and backing up turns the nose the other way, like a real car.
    drive.heading += drive.steer * TURN_GAIN * vel * dt;
    if (steerDir === 0) {
      drive.heading -= drive.heading * Math.min(dt * CENTRE_RATE, 1);
    }
    drive.heading = Math.max(
      -MAX_HEADING,
      Math.min(MAX_HEADING, drive.heading)
    );

    // and the car travels along its heading, again signed
    drive.x += Math.sin(drive.heading) * vel * dt;
    drive.x = Math.max(-STEER_LIMIT, Math.min(STEER_LIMIT, drive.x));

    // held-key throttle, eased so it pulls away and coasts rather than
    // snapping. Reverse is geared like a car's: a little over half of forward.
    const dir = parked ? 0 : (held.up ? 1 : 0) - (held.down ? 1 : 0);

    // autopilot: throttle proportional to remaining distance, so it pulls
    // away hard and brakes smoothly into the destination
    if (autoTarget !== null) {
      if (parked) autoTarget = null; // focusing a board is also "hands on"
      else {
        const remaining = autoTarget - window.scrollY;
        if (Math.abs(remaining) < 8 && Math.abs(keyVel) < 60) {
          autoTarget = null;
          keyVel = 0;
        } else {
          const want =
            Math.sign(remaining) *
            Math.min(KEY_MAX, 140 + Math.abs(remaining) * 2.4);
          keyVel += (want - keyVel) * Math.min(dt * KEY_ACCEL, 1);
        }
      }
    }
    drive.turbo = now < turboUntil;
    if (autoTarget === null) {
      const top = KEY_MAX * (drive.turbo ? 1.85 : 1);
      const back = KEY_MAX * 0.55; // reverse is geared low
      const moving = Math.sign(keyVel);
      if (dir !== 0 && moving !== 0 && dir !== moving) {
        // braking: stop first, only then will it go the other way
        const next = keyVel + dir * BRAKE * dt;
        keyVel = Math.sign(next) === moving ? next : 0;
      } else if (dir !== 0) {
        const limit = dir > 0 ? top : back;
        const pull = ENGINE * (dir > 0 ? 1 : 0.6) * Math.max(0, 1 - (keyVel * dir) / limit);
        keyVel += dir * pull * dt;
        // over the limit (turbo ran out): settle back like coasting
        if (keyVel * dir > limit) keyVel -= dir * Math.min(keyVel * dir - limit, (ROLLING + DRAG * limit * limit) * dt);
      } else if (moving !== 0) {
        const slow = (ROLLING + DRAG * keyVel * keyVel) * dt;
        keyVel = Math.abs(keyVel) > slow ? keyVel - moving * slow : 0;
      }
    }
    if (Math.abs(keyVel) > 1) {
      // instant, or scroll-behavior: smooth turns every frame into its own
      // animation and they cancel each other out
      window.scrollBy({ top: keyVel * dt, behavior: "instant" });
    }

    let y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;

    // Reaching the end no longer wraps by itself: you park in the dark of the
    // tunnel and the end card asks whether to go again. Holding up answers
    // yes — but only after a short pause: arriving with the key still held
    // used to wrap in the same frame, so the card never appeared at all.
    const nowAtEnd = max > 0 && y >= max - 2;
    if (nowAtEnd && !drive.atEnd) {
      arrivedAt = now;
      keyVel = Math.min(keyVel, 0); // kill leftover forward momentum
    }
    drive.atEnd = nowAtEnd;
    if (drive.atEnd && drive.started && held.up && now - arrivedAt > 1100) {
      window.scrollTo({ top: 1, behavior: "instant" });
      y = 1;
      lastY = 1; // skip this frame's delta, or the wrap reads as a huge lurch
      velocity = 0;
      keyVel = Math.max(keyVel, 0);
      drive.lap += 1;
      drive.atEnd = false;
    }

    const delta = Math.abs(y - lastY);

    // exponential smoothing — a raw per-frame delta makes everything twitch
    velocity = velocity * 0.86 + delta * 0.14;
    lastY = y;

    drive.y = y;
    drive.progress = max > 0 ? Math.min(y / max, 1) : 0;
    drive.speed = drive.reduced ? 0 : Math.min(velocity * 4, 240);

    drive.vel = vel;
    drive.shake *= 1 - Math.min(dt * 3.5, 1);

    // the engine drone used to be driven from the HUD component; the HUD is
    // gone, so the drive loop feeds it directly (no-op while muted)
    const load = autoTarget !== null ? 0.6 : dir !== 0 && dir === Math.sign(keyVel) ? 1 : 0;
    setEngineSpeed(drive.speed / 240, vel < -1.5, load, drive.fpp);
    setReverseBeep(!drive.reduced && vel < -4);

    listeners.forEach((fn) => fn(drive));
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}
