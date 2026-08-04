import { getFocus } from "./focusState";
import {
  hornDown,
  hornUp,
  setEngineSpeed,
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
  atEnd: false, // parked in the tunnel at the end of the road
  lap: 0, // completed loops
  started: false, // ignition — nothing moves until the engine is running
  turbo: false, // cheat code engaged
  conesDown: 0, // lifetime cone casualties, for the milestone toasts
  reduced: false,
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
const KEY_MAX = 2200; // px per second at full throttle
const KEY_ACCEL = 7; // how quickly it reaches that, and coasts back down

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
  // The wheel no longer drives the car — arrows are the controls. The one
  // exception is reading a long focused board, which scrolls its own body.
  // Touch stays free: a phone has no arrow keys.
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
    if (down && e.key.startsWith("Arrow")) autoTarget = null;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      held.up = down;
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      held.down = down;
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      held.left = down;
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      held.right = down;
    } else if (e.key === "h" || e.key === "H") {
      if (down && !e.repeat) hornDown();
      if (!down) hornUp();
    } else if (e.key === "s" || e.key === "S") {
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
    vel += (velRaw - vel) * Math.min(dt * VEL_EASE, 1);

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
      const boost = drive.turbo ? 1.85 : 1;
      const targetVel = dir * (dir < 0 ? KEY_MAX * 0.55 : KEY_MAX * boost);
      keyVel += (targetVel - keyVel) * Math.min(dt * KEY_ACCEL, 1);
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

    // the engine drone used to be driven from the HUD component; the HUD is
    // gone, so the drive loop feeds it directly (no-op while muted)
    setEngineSpeed(drive.speed / 240, vel < -1.5);
    setReverseBeep(!drive.reduced && vel < -4);

    listeners.forEach((fn) => fn(drive));
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}
