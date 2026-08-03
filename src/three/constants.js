// World units. The whole page maps onto this length of road.
// Shorter track = less road covered per pixel of scroll = a slower car.
// Lengthening the page instead would work too, but it is already 12,700px.
export const TRACK_LEN = 480;
export const ROAD_W = 13;

// Where the car sits for a given scroll progress (0–1).
export const zAt = (progress) => -progress * TRACK_LEN;

// Lateral position is no longer scripted — it comes from drive.x, steered with
// the left/right keys. A sine sway on top would fight the player's input.
