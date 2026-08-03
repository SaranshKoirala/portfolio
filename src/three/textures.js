import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

// Procedural surface textures — no image assets, same canvas trick as the
// moon and clouds. All of them are near-white GRAYSCALE: a `map` multiplies
// the material's colour, so one texture serves both themes' tints (the road
// stays violet at night and grey in daylight).

// deterministic PRNG so the speckle never reshuffles between mounts
const rng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const build = (size, draw) => {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
};

// repeat is a property OF the texture, so consumers with different tilings
// can't share one instance — cache per (name, repeat) instead.
const cache = {};
const get = (key, rx, ry, size, draw) => {
  const k = `${key}:${rx},${ry}`;
  if (!cache[k]) {
    cache[k] = build(size, draw);
    cache[k].repeat.set(rx, ry);
  }
  return cache[k];
};

export const asphalt = (rx, ry) =>
  get("asphalt", rx, ry, 256, (ctx, s) => {
    const r = rng(7);
    ctx.fillStyle = "#E4E4E4";
    ctx.fillRect(0, 0, s, s);
    // aggregate speckle
    for (let i = 0; i < 9000; i++) {
      const v = 190 + Math.floor(r() * 65);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
    }
    // No patch-repair blobs: tiled ~200x down the road they repeated as
    // dark rectangles that read as shapes painted on the tarmac.
  });

export const grass = (rx, ry) =>
  get("grass", rx, ry, 256, (ctx, s) => {
    const r = rng(23);
    ctx.fillStyle = "#DADADA";
    ctx.fillRect(0, 0, s, s);
    // short blade strokes, mostly vertical
    for (let i = 0; i < 7000; i++) {
      const v = 160 + Math.floor(r() * 95);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      const x = r() * s;
      const y = r() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * 2, y - 2 - r() * 3);
      ctx.stroke();
    }
  });

export const bark = (rx, ry) =>
  get("bark", rx, ry, 128, (ctx, s) => {
    const r = rng(41);
    ctx.fillStyle = "#D8D8D8";
    ctx.fillRect(0, 0, s, s);
    // vertical striations
    for (let i = 0; i < 220; i++) {
      const v = 130 + Math.floor(r() * 110);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = 1 + r() * 2;
      const x = r() * s;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (r() - 0.5) * 10, s);
      ctx.stroke();
    }
  });

export const leaf = (rx, ry) =>
  get("leaf", rx, ry, 128, (ctx, s) => {
    const r = rng(61);
    ctx.fillStyle = "#DCDCDC";
    ctx.fillRect(0, 0, s, s);
    // clumps of foliage, light over dark
    for (let i = 0; i < 900; i++) {
      const v = 150 + Math.floor(r() * 105);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(r() * s, r() * s, 1.5 + r() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

export const concrete = (rx, ry) =>
  get("concrete", rx, ry, 128, (ctx, s) => {
    const r = rng(83);
    ctx.fillStyle = "#E9E9E9";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const v = 200 + Math.floor(r() * 55);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
    }
    // weather streaks running down the face
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`;
      ctx.fillRect(r() * s, 0, 2 + r() * 5, s);
    }
  });
