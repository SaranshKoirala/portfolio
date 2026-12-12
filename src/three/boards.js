import { ROAD_W, TRACK_LEN } from "./constants";

// Where each board stands. `side` is -1 for the left verge, +1 for the right.
// `at` is filled in by measuring the matching scroll spacer, so the board is
// alongside you exactly when that section is current.
export const BOARDS = [
  { id: "stages", side: -1 },
  { id: "campaign", side: 1 },
  { id: "education", side: -1 },
  { id: "skills", side: 1 },
  { id: "about", side: -1 },
  { id: "contact", side: 1 },
];

export const GROUND = -0.36;

// The face is DOM projected through drei's <Html transform>, so its world size
// is a function of distanceFactor. Calibrated by measuring the projected size
// against a known camera distance; everything else is DERIVED from it.
//
// Picking BOARD_Y and BOARD_X by hand, independently of how big the face
// actually resolves to, is how the panel ended up sitting 1.7 units off the
// ground with no room for a pole to show.
export const BOARD_FACTOR = 8;
const WORLD_PER_PX = 0.002516 * BOARD_FACTOR;

export const FACE_PX_W = 880;
export const FACE_PX_H = 560;
export const FACE_W = FACE_PX_W * WORLD_PER_PX;
export const FACE_H = FACE_PX_H * WORLD_PER_PX;

// Bare pole standing between the ground and the bottom of the panel.
export const POLE_H = 8;

// Derived: the panel always clears the ground by POLE_H...
export const BOARD_Y = GROUND + POLE_H + FACE_H / 2;
// ...and always clears the tarmac, whatever width the face resolves to.
export const BOARD_X = ROAD_W / 2 + FACE_W / 2 + 1.6;

export const BOARD_TILT = 0.4; // radians, angled back toward the road

// Stand the board further down the road than its anchor. The camera trails the
// car, so anchoring it exactly puts the board level with you and half off-frame.
export const BOARD_LEAD = 32;

// Visibility window, in scroll progress either side of a board's anchor.
// Shared by Scene (what to mount) and Billboard (how opaque to be) — they were
// duplicated, which is exactly the kind of pair that drifts apart.
//
// BOARD_BEHIND - BOARD_FADE must exceed (BOARD_LEAD + 19) / TRACK_LEN, the
// point at which the board passes the camera. Then the fade-out happens
// entirely behind you and is never seen; only the approach fade is visible.
// Set in world units, so they hold whatever the road length.
export const BOARD_AHEAD = 72 / TRACK_LEN;
export const BOARD_BEHIND = 96 / TRACK_LEN;
export const BOARD_FADE = 33.6 / TRACK_LEN;

// The DOM layer the billboard faces render into — BEHIND the canvas. Each
// board cuts a transparent hole in the canvas where its face is, depth-tested
// like any mesh, so whatever is nearer (the cockpit, a car, a tree) covers the
// face pixel-perfectly. Scene owns the element.
export const boardLayer = { current: null };
// 0 while the rear-view mirror renders: a hole there would be a black box
export const boardHoles = { value: 1 };
