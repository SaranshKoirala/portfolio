// Which board the camera is currently pulled in on, if any.
//
// ponytail: module state with a subscribe, not context — the camera rig reads
// it every frame without re-rendering, and only the boards need to observe it.
let current = null;
const listeners = new Set();

export const getFocus = () => current;

export const subscribeFocus = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// Freeze the road while inspecting. Blocking the scroll events rather than
// setting overflow:hidden keeps scrollHeight — and therefore the car's
// position — exactly where it was.
const block = (e) => {
  // long pages scroll inside the board; only the road is frozen
  const body = e.target?.closest?.(".board-body");
  if (body && body.scrollHeight > body.clientHeight) return;
  e.preventDefault();
};
const blockKeys = (e) => {
  if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) {
    e.preventDefault();
  }
};

const lockScroll = () => {
  window.addEventListener("wheel", block, { passive: false });
  window.addEventListener("touchmove", block, { passive: false });
  window.addEventListener("keydown", blockKeys);
};

const unlockScroll = () => {
  window.removeEventListener("wheel", block);
  window.removeEventListener("touchmove", block);
  window.removeEventListener("keydown", blockKeys);
};

export const setFocus = (id) => {
  if (current === id) return;
  current = id;
  if (id) lockScroll();
  else unlockScroll();
  listeners.forEach((fn) => fn(current));
};

if (typeof window !== "undefined") {
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && current) setFocus(null);
  });
}

// Land the car beside a board and pull the camera onto it. In the flat
// fallback there is no camera and no focus lock — plain scroll instead.
export const focusBoard = (id) => {
  const el = document.getElementById(id);
  if (!el) return;

  let flatPage = false;
  try {
    const c = document.createElement("canvas");
    flatPage =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    flatPage = true;
  }
  if (flatPage) {
    window.scrollTo({ top: el.offsetTop, behavior: "smooth" });
    return;
  }

  const max = document.documentElement.scrollHeight - window.innerHeight;
  const anchor = el.offsetTop / Math.max(max, 1);
  window.scrollTo({
    top: Math.round((anchor + 0.033) * max),
    behavior: "instant",
  });
  setTimeout(() => setFocus(id), 80);
};
