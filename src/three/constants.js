// World units. The whole page maps onto this length of road.
// Shorter track = less road covered per pixel of scroll = a slower car.
// Lengthening the page instead would work too, but it is already 12,700px.
export const TRACK_LEN = 2000;
export const ROAD_W = 13;

// Where the car sits for a given scroll progress (0–1).
export const zAt = (progress) => -progress * TRACK_LEN;

// Lateral position is no longer scripted — it comes from drive.x, steered with
// the left/right keys. A sine sway on top would fight the player's input.

// Anything that varies per item needs a ring buffer instead: the object keeps
// its own identity and only jumps once it is safely behind the camera. With
// tileZ, every tree changed shape and every lamp swapped sides simultaneously
// each time you travelled one gap.
const CAM_TRAIL = 34; // camera rides 19 behind the car; clear it comfortably

export const recycle = (obj, ring, carZ) => {
  let guard = 0;
  while (obj.position.z > carZ + CAM_TRAIL && guard++ < 40) obj.position.z -= ring;
  while (obj.position.z < carZ + CAM_TRAIL - ring && guard++ < 80) obj.position.z += ring;
};

export const hash = (i) => {
  const s = Math.sin(i * 78.233 + 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

// The drive-through tunnel behind the start line: [entry z, exit z].
export const START_TUNNEL = [41, 5];

// Render layer for the grass, so secondary views (the mirrors) can skip it.
export const GRASS_LAYER = 1;

// ── Land ───────────────────────────────────────────────────────────────────
// Rolling hills either side of the road, dead flat for 30 units out so the
// verge, barrier and boards never sit on a slope. One formula, used by the
// ground mesh, everything placed on the land, and (as GLSL) the grass.
export const GROUND = -0.36;
// One river crosses under the road in a valley; the land falls to its bed
// whatever the hills were doing, and the road goes over on a bridge.
export const RIVER_Z = -0.46 * TRACK_LEN;
export const RIVER_W = 9; // half-width of the water
export const WATER_Y = -2.4;
const RIVER_BED = -4.2;
const BANK = 12; // how far the valley sides run up from the water's edge
export const nearRiver = (z, margin = 0) => Math.abs(z - RIVER_Z) < RIVER_W + margin;

export const groundY = (x, z) => {
  const t = Math.min(Math.max((Math.abs(x) - 30) / 45, 0), 1);
  const ramp = t * t * (3 - 2 * t);
  const hills =
    GROUND +
    ramp * (9 + 6 * Math.sin(z * 0.011 + x * 0.021) + 3.5 * Math.sin(z * 0.029 - x * 0.047 + 1.3));
  const v = Math.min(Math.max((Math.abs(z - RIVER_Z) - RIVER_W) / BANK, 0), 1);
  return RIVER_BED + (hills - RIVER_BED) * v * v * (3 - 2 * v);
};
export const GROUND_Y_GLSL = `
float groundY(vec2 p) {
  float t = clamp((abs(p.x) - 30.0) / 45.0, 0.0, 1.0);
  float ramp = t * t * (3.0 - 2.0 * t);
  float hills = -0.36 + ramp * (9.0 + 6.0 * sin(p.y * 0.011 + p.x * 0.021) + 3.5 * sin(p.y * 0.029 - p.x * 0.047 + 1.3));
  float v = smoothstep(0.0, 1.0, (abs(p.y - (${RIVER_Z.toFixed(2)})) - ${RIVER_W.toFixed(1)}) / ${BANK.toFixed(1)});
  return ${RIVER_BED.toFixed(2)} + (hills - ${RIVER_BED.toFixed(2)}) * v;
}`;

// ── Pedestrian crossings and their lights ─────────────────────────────────
// World z of each zebra; one shared signal phase, a pure function of time so
// the lamps and the traffic that obeys them can never disagree.
export const CROSSINGS = [-0.27, -0.64].map((f) => f * TRACK_LEN);
export const STOP_GAP = 5; // stop line, either side of the crossing's centre
const CYCLE = 18;
export const signalAt = (seconds) => {
  const p = seconds % CYCLE;
  return p < 10 ? "green" : p < 12 ? "amber" : "red";
};
