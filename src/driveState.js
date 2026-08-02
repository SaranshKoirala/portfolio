// Single source of scroll-derived motion, shared by the 3D scene and the DOM HUD.
//
// The mutable `drive` object is read directly inside useFrame — three.js needs
// per-frame values and must never trigger a React render to get them.
// React consumers use subscribe() instead.
export const drive = { y: 0, progress: 0, speed: 0, reduced: false };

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
const KEY_MAX = 4200; // px per second at full throttle
const KEY_ACCEL = 7; // how quickly it reaches that, and coasts back down

const held = { up: false, down: false };
let keyVel = 0;

const editable = (el) =>
  el &&
  (el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.isContentEditable);

if (typeof window !== "undefined") {
  const setKey = (e, down) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (editable(e.target)) return; // the contact form keeps its own arrows
    if (e.key === "ArrowUp") {
      e.preventDefault();
      held.up = down;
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      held.down = down;
    }
  };

  window.addEventListener("keydown", (e) => setKey(e, true), { passive: false });
  window.addEventListener("keyup", (e) => setKey(e, false), { passive: false });
  // a key held while the tab loses focus never sends keyup
  window.addEventListener("blur", () => {
    held.up = false;
    held.down = false;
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

  const tick = () => {
    const now = performance.now();
    // clamp: a backgrounded tab returns a huge delta on its first frame back
    const dt = Math.min((now - lastT) / 1000, 0.1);
    lastT = now;

    // held-key throttle, eased so it pulls away and coasts rather than snapping
    const dir = (held.up ? 1 : 0) - (held.down ? 1 : 0);
    keyVel += (dir * KEY_MAX - keyVel) * Math.min(dt * KEY_ACCEL, 1);
    if (Math.abs(keyVel) > 1) {
      // instant, or scroll-behavior: smooth turns every frame into its own
      // animation and they cancel each other out
      window.scrollBy({ top: keyVel * dt, behavior: "instant" });
    }

    let y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;

    // Reaching the end puts you back at the start. Every uniform thing in the
    // world is tiled, so the road, verge and lighting are identical either
    // side of the wrap and the jump is invisible.
    if (max > 0 && y >= max - 2) {
      window.scrollTo({ top: 1, behavior: "instant" });
      y = 1;
      lastY = 1; // skip this frame's delta, or the wrap reads as a huge lurch
      velocity = 0;
    }

    const delta = Math.abs(y - lastY);

    // exponential smoothing — a raw per-frame delta makes everything twitch
    velocity = velocity * 0.86 + delta * 0.14;
    lastY = y;

    drive.y = y;
    drive.progress = max > 0 ? Math.min(y / max, 1) : 0;
    drive.speed = drive.reduced ? 0 : Math.min(velocity * 4, 240);

    listeners.forEach((fn) => fn(drive));
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}
