// A car lofted from cross-sections, not extruded from a side view. Along the
// length, curves give the bonnet/deck line, roofline, floor and plan width;
// at each of ~90 stations a rounded section (square-ish below, rounded at
// the shoulder, leaning in above) is swept through them. So the flanks
// curve, the nose tapers, the haunches swell over the rear wheels, and the
// arches are cut out of the outer skin only. Shared by the player's car and
// the traffic; geometry is cached per kind.
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector2,
  Matrix4,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils";

// Car space: forward is -z, x across, y up from the body's origin (0.55 above
// the road). Profiles use u = -z (forward distance) and y.
export const WHEEL_R = 0.36;
export const WHEEL_Y = WHEEL_R - 0.55; // tyres on the road
export const WHEEL_BASE = [-1.4, 1.5]; // front, rear axle z
const ARCH_R = WHEEL_R + 0.06;

// [u, y] (or [u, half-width]) knots, front to back. belt = top of the lower
// body (bonnet, waist, deck), bot = underside, w = plan half-width,
// roof = top of the glasshouse, from the windscreen base to the rear glass.
const KINDS = {
  // late-80s Japanese wedge (FC-style): a low flat bonnet with pop-up
  // lamps, a bumper-faced nose, slab sides with mild arch crests, a short
  // roof and a big bubble hatch glass down to a stubby tail. Sized around the
  // cockpit (Car.jsx), so the glass you look through from inside is where
  // the glass is outside.
  sport: {
    cowl: 0.92,
    belt: [[2.3, -0.05], [2.24, 0.03], [2.0, 0.1], [1.5, 0.13], [0.92, 0.14], [0.6, 0.2], [0, 0.23], [-1.0, 0.25], [-1.75, 0.27], [-2.15, 0.26], [-2.3, 0.19]],
    fender: [[2.3, 0], [2.15, 0.06], [1.9, 0.12], [1.4, 0.14], [0.95, 0.08], [0.6, 0], [-0.9, 0], [-1.3, 0.04], [-1.6, 0.05], [-2.0, 0.03], [-2.3, 0]],
    bot: [[2.3, -0.33], [2.12, -0.42], [-2.05, -0.4], [-2.3, -0.27]],
    w: [[2.3, 0.8], [2.2, 0.91], [1.9, 0.95], [1.4, 0.97], [0, 0.96], [-1.5, 0.98], [-2.1, 0.96], [-2.3, 0.9]],
    roof: [[0.92, 0.14], [0.44, 0.71], [0.15, 0.77], [-0.45, 0.78], [-0.75, 0.74], [-1.3, 0.52], [-1.8, 0.33], [-1.98, 0.28]],
    tumble: 0.76,
    // painted roof, and the rear pillars between the quarter glass and the
    // hatch (whose glass wraps over the top)
    panels: [[0.4, -0.7, 0.3, 0.7], [-0.75, -1.62, -0.4, 0.17], [-0.75, -1.62, 0.83, 1.4]],
  },
  // ── traffic: 80s Japanese boxes. Square shoulders (box), upright glass,
  // flat roofs, flush rectangular lamps.
  // notchback saloon (also the taxi): long flat bonnet, three-box shape
  sedan: {
    box: true,
    cowl: 1.05,
    belt: [[2.35, 0.2], [2.3, 0.29], [2.0, 0.31], [1.05, 0.33], [0, 0.36], [-1.4, 0.38], [-2.25, 0.38], [-2.35, 0.3]],
    bot: [[2.35, -0.3], [2.2, -0.36], [-2.2, -0.36], [-2.35, -0.3]],
    w: [[2.35, 0.88], [2.25, 0.92], [1.9, 0.94], [0, 0.94], [-2.0, 0.94], [-2.35, 0.9]],
    roof: [[1.05, 0.33], [0.65, 0.86], [0.45, 0.92], [-0.75, 0.93], [-0.95, 0.88], [-1.35, 0.42], [-1.42, 0.38]],
    tumble: 0.86,
    panels: [[0.45, -0.75, 0.25, 0.75], [-0.55, -1.1, -0.4, 0.22], [-0.55, -1.1, 0.78, 1.4]],
    fenderMirrors: true,
  },
  // three-door hatchback: short, light, a steep glass hatch
  hatch: {
    box: true,
    cowl: 1.0,
    belt: [[2.1, 0.16], [2.05, 0.25], [1.8, 0.27], [1.0, 0.3], [0, 0.33], [-1.6, 0.36], [-2.0, 0.36], [-2.1, 0.3]],
    bot: [[2.1, -0.3], [1.95, -0.36], [-1.95, -0.36], [-2.1, -0.3]],
    w: [[2.1, 0.84], [2.0, 0.88], [1.7, 0.9], [0, 0.9], [-1.9, 0.9], [-2.1, 0.86]],
    roof: [[1.0, 0.3], [0.55, 0.8], [0.35, 0.86], [-0.9, 0.86], [-1.2, 0.8], [-1.95, 0.4], [-2.0, 0.36]],
    tumble: 0.84,
    panels: [[0.35, -0.95, 0.25, 0.75], [-0.5, -1.4, -0.4, 0.2], [-0.5, -1.4, 0.8, 1.4]],
  },
  // one-box van: the cab sits over the front wheels, a tall flat roof
  van: {
    box: true,
    cowl: 1.6,
    belt: [[2.25, 0.3], [2.2, 0.42], [1.9, 0.5], [0, 0.55], [-2.15, 0.55], [-2.25, 0.45]],
    bot: [[2.25, -0.3], [2.1, -0.34], [-2.1, -0.34], [-2.25, -0.3]],
    w: [[2.25, 0.86], [2.1, 0.92], [0, 0.93], [-2.25, 0.92]],
    roof: [[2.05, 0.5], [1.7, 1.22], [1.5, 1.3], [-2.05, 1.32], [-2.15, 1.26], [-2.2, 0.6]],
    tumble: 0.93,
    // roof and the blind cargo sides behind the cab windows
    panels: [[1.5, -2.08, 0.22, 0.78], [-0.3, -2.12, -0.4, 0.22], [-0.3, -2.12, 0.78, 1.4]],
  },
  // city bus (Traffic scales it up 1.3×): a long box with a band of windows
  bus: {
    box: true,
    cowl: 3.0,
    axles: [-2.3, 2.2],
    belt: [[3.4, 0.35], [3.35, 0.55], [3.0, 0.6], [-3.3, 0.6], [-3.4, 0.5]],
    bot: [[3.4, -0.3], [3.3, -0.33], [-3.3, -0.33], [-3.4, -0.3]],
    w: [[3.4, 0.9], [3.3, 0.95], [-3.3, 0.95], [-3.4, 0.93]],
    roof: [[3.38, 0.58], [3.3, 1.6], [3.1, 1.66], [-3.2, 1.66], [-3.35, 1.6], [-3.38, 0.6]],
    tumble: 0.96,
    panels: [[3.1, -3.2, 0.2, 0.8], [3.2, -3.3, 0.06, 0.2], [3.2, -3.3, 0.8, 0.94]],
  },
};

// smooth curve through knots (cubic Hermite, Catmull-Rom tangents)
const curve = (knots) => {
  const p = [...knots].sort((a, b) => a[0] - b[0]);
  const n = p.length - 1;
  return (u) => {
    if (u <= p[0][0]) return p[0][1];
    if (u >= p[n][0]) return p[n][1];
    let i = 0;
    while (p[i + 1][0] < u) i++;
    const [x0, y0] = p[i];
    const [x1, y1] = p[i + 1];
    const h = x1 - x0;
    const m0 = i > 0 ? (y1 - p[i - 1][1]) / (x1 - p[i - 1][0]) : (y1 - y0) / h;
    const m1 = i + 2 <= n ? (p[i + 2][1] - y0) / (p[i + 2][0] - x0) : (y1 - y0) / h;
    const t = (u - x0) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
  };
};

const spow = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// Sweep a section through stations u0 → u1 (front to back). section(u, θ)
// returns [x, y, dark]. Closed rings get end caps; open arcs don't.
const loft = (u0, u1, steps, R, section, { closed = true, arc = [0, Math.PI * 2], open = [] } = {}) => {
  const pos = [];
  const col = [];
  const idx = [];
  const ring = closed ? R : R + 1;
  for (let i = 0; i <= steps; i++) {
    const u = u0 + ((u1 - u0) * i) / steps;
    for (let k = 0; k < ring; k++) {
      const [x, y, dark] = section(u, arc[0] + ((arc[1] - arc[0]) * k) / R);
      pos.push(x, y, -u);
      const c = dark ? 0.06 : 1;
      col.push(c, c, c);
    }
  }
  const at = (i, k) => i * ring + (closed ? k % R : k);
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < R; k++) {
      const a = at(i, k), b = at(i + 1, k), c = at(i, k + 1), d = at(i + 1, k + 1);
      idx.push(a, c, b, c, d, b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (!closed) return g;
  // flat end caps, their own vertices so they keep a crisp edge
  const capped = new BufferGeometry();
  const p2 = [...pos];
  const c2 = [...col];
  const i2 = [...idx];
  [[0, false], [steps, true]].forEach(([i, back]) => {
    if (open.includes(i === 0 ? "front" : "back")) return; // the nose/body seam
    const base = p2.length / 3;
    let cx = 0, cy = 0;
    for (let k = 0; k < R; k++) {
      cx += pos[at(i, k) * 3] / R;
      cy += pos[at(i, k) * 3 + 1] / R;
      p2.push(pos[at(i, k) * 3], pos[at(i, k) * 3 + 1], pos[at(i, k) * 3 + 2]);
      c2.push(1, 1, 1);
    }
    p2.push(cx, cy, pos[at(i, 0) * 3 + 2]);
    c2.push(1, 1, 1);
    for (let k = 0; k < R; k++) {
      const a = base + k, b = base + ((k + 1) % R);
      if (back) i2.push(base + R, a, b);
      else i2.push(base + R, b, a);
    }
  });
  capped.setAttribute("position", new Float32BufferAttribute(p2, 3));
  capped.setAttribute("color", new Float32BufferAttribute(c2, 3));
  capped.setIndex(i2);
  // normals: the sides' smooth ones, plus flat ±z for the caps
  const n = [...g.attributes.normal.array];
  for (let v = pos.length / 3; v < p2.length / 3; v++) n.push(0, 0, p2[v * 3 + 2] > 0 ? 1 : -1);
  capped.setAttribute("normal", new Float32BufferAttribute(n, 3));
  return capped;
};

export const profile = (kind) => {
  const k = KINDS[kind];
  const belt = curve(k.belt);
  const bot = curve(k.bot);
  const w = curve(k.w);
  const roof = curve(k.roof);
  return {
    belt, bot, w, roof,
    front: k.belt[0][0],
    tail: k.belt[k.belt.length - 1][0],
    roofFront: k.roof[0][0],
    roofBack: k.roof[k.roof.length - 1][0],
    cowl: k.cowl,
    fender: k.fender && curve(k.fender),
    tumble: k.tumble,
    panels: k.panels,
    box: !!k.box,
    axles: k.axles || WHEEL_BASE,
    fenderMirrors: !!k.fenderMirrors,
  };
};

// lower body: flat-bottomed, full at the sill, rounded at the shoulder,
// leaning in toward the waist; arches cut from the outer skin
const lowerSection = (pr) => (u, th) => {
  const W = pr.w(u);
  const top = pr.belt(u);
  const b = pr.bot(u);
  const c = Math.cos(th);
  const s = Math.sin(th);
  const lo = s < 0;
  const e = lo ? 0.25 : pr.box ? 0.3 : 0.6; // boxes have square shoulders
  const yn = spow(s, e);
  let x = W * spow(c, e) * (1 - (pr.box ? 0.04 : 0.1) * Math.max(0, yn) ** 2);
  let y = (top + b) / 2 + ((top - b) / 2) * yn;
  if (pr.fender && !lo) {
    // raised wings: the top lifts toward the outer edge, the bonnet stays low
    const r = Math.min(Math.abs(x) / W, 1);
    const sm = Math.min(Math.max((r - 0.3) / 0.42, 0), 1);
    y += Math.max(0, pr.fender(u)) * sm * sm * (3 - 2 * sm) * Math.sqrt(Math.max(yn, 0));
  }
  let dark = false;
  for (const z of pr.axles) {
    const du = u + z; // u of this station minus the axle's u (= -z)
    if (Math.abs(du) < ARCH_R && Math.abs(x) > 0.66) { // the tyre's band only
      const ya = WHEEL_Y + Math.sqrt(ARCH_R * ARCH_R - du * du);
      if (y < ya) {
        y = ya;
        x *= 0.97;
        dark = Math.abs(x) < W * 0.9; // the liner, not the painted lip
      }
    }
  }
  return [x, y, dark];
};

// Where the lower body's skin is: its outer x at height y, or its top y at
// half-width x, sampled from the section itself (for placing trim on it).
const sampleSection = (pr, u) => {
  const f = lowerSection(pr);
  return Array.from({ length: 241 }, (_, i) => f(u, -Math.PI / 2 + (i / 240) * Math.PI));
};
export const surfaceX = (pr, u, y) =>
  Math.abs(sampleSection(pr, u).reduce((a, p) => (Math.abs(p[1] - y) < Math.abs(a[1] - y) ? p : a))[0]);
export const surfaceY = (pr, u, x) =>
  sampleSection(pr, u)
    .filter((p) => p[1] > (pr.belt(u) + pr.bot(u)) / 2)
    .reduce((a, p) => (Math.abs(Math.abs(p[0]) - x) < Math.abs(Math.abs(a[0]) - x) ? p : a))[1];

// glasshouse: narrower at the top, rounded over the roof
const glassSection = (pr, grow = 0) => (u, th) => {
  const yb = pr.belt(u) - 0.04;
  const yt = Math.max(pr.roof(u), yb + 0.02) + grow;
  const Wb = pr.w(u) * 0.86 + grow;
  const e = pr.box ? 0.45 : 0.7;
  const yn = spow(Math.sin(th), e);
  const f = (yn + 1) / 2;
  return [spow(Math.cos(th), e) * (Wb + (Wb * pr.tumble - Wb) * f), yb + (yt - yb) * f, false];
};

const cache = {};
export const carGeometry = (kind = "sedan") => {
  if (cache[kind]) return cache[kind];
  const pr = profile(kind);
  const lower = lowerSection(pr);
  const len = pr.front - pr.tail;
  const st = (a, b) => Math.max(4, Math.round(((a - b) / len) * 90));
  cache[kind] = {
    pr,
    nose: loft(pr.front, pr.cowl, st(pr.front, pr.cowl), 48, lower, { open: ["back"] }),
    rear: loft(pr.cowl, pr.tail, st(pr.cowl, pr.tail), 48, lower, { open: ["front"] }),
    glass: loft(pr.roofFront + 0.02, pr.roofBack, 40, 28, glassSection(pr)),
    panels: pr.panels.map(([a, b, t0, t1]) =>
      loft(a, b, 24, 16, glassSection(pr, 0.012), { closed: false, arc: [Math.PI * t0, Math.PI * t1] })
    ),
  };
  return cache[kind];
};

// ── wheels: axle along x, roll by rotating about x ──────────────────────────
let wheelGeo;
export const wheelGeometry = () => {
  if (wheelGeo) return wheelGeo;
  const R = WHEEL_R;
  const Rr = R - 0.1; // big rim, low-profile tyre
  // tyre: rounded sidewalls and a flat tread, turned on a lathe
  const tyre = new LatheGeometry(
    [[Rr, -0.13], [Rr + 0.05, -0.145], [R - 0.012, -0.125], [R, -0.08], [R, 0.08],
      [R - 0.012, 0.125], [Rr + 0.05, 0.145], [Rr, 0.13]].map(([r, y]) => new Vector2(r, y)),
    28
  );
  const barrel = new CylinderGeometry(Rr, Rr, 0.26, 24, 1, true);
  const face = new CylinderGeometry(Rr - 0.01, Rr - 0.01, 0.02, 24);
  const hub = new CylinderGeometry(0.05, 0.06, 0.05, 12);
  const spoke = new BoxGeometry(0.05, 0.03, Rr - 0.05);
  spoke.translate(0, 0, (Rr - 0.05) / 2 + 0.03);
  const disc = new CylinderGeometry(Rr - 0.04, Rr - 0.04, 0.03, 24);
  const caliper = new BoxGeometry(0.07, 0.11, 0.16);
  [tyre, barrel, face, hub, spoke, disc, caliper].forEach((g) => g.rotateZ(Math.PI / 2));
  // cross-laced mesh (BBS-style): 24 slanted spokes merged into one buffer,
  // built straight in the axle-along-x frame
  const parts = [];
  const r0 = 0.065;
  const r1 = Rr - 0.025;
  for (let k = 0; k < 24; k++) {
    const a0 = (k / 12) * Math.PI;
    const a1 = a0 + (k % 2 ? 0.42 : -0.42);
    const z0 = r0 * Math.cos(a0), y0 = r0 * Math.sin(a0);
    const z1 = r1 * Math.cos(a1), y1 = r1 * Math.sin(a1);
    const L = Math.hypot(z1 - z0, y1 - y0);
    const g = new BoxGeometry(0.012, 0.011, L);
    g.applyMatrix4(new Matrix4().makeRotationX(-Math.atan2(y1 - y0, z1 - z0)));
    g.translate((k % 2) * 0.006, (y0 + y1) / 2, (z0 + z1) / 2);
    parts.push(g);
  }
  const mesh = mergeGeometries(parts);
  const lip = new TorusGeometry(Rr - 0.012, 0.016, 8, 40);
  lip.rotateY(Math.PI / 2);
  wheelGeo = { tyre, barrel, face, hub, spoke, disc, caliper, mesh, lip };
  return wheelGeo;
};

export const RUBBER = new MeshStandardMaterial({ color: "#121214", roughness: 0.92 });
export const ALLOY = new MeshStandardMaterial({ color: "#B8BCC4", metalness: 1, roughness: 0.28 });
export const DARK_METAL = new MeshStandardMaterial({ color: "#3A3B40", metalness: 0.8, roughness: 0.5 });
export const CALIPER = new MeshStandardMaterial({ color: "#B3202C", roughness: 0.5 });
export const TRIM = new MeshStandardMaterial({ color: "#101014", roughness: 0.55 });
export const CHROME = new MeshStandardMaterial({ color: "#D6D8DE", metalness: 1, roughness: 0.12 });
export const GLASS = new MeshPhysicalMaterial({
  color: "#0B1018",
  metalness: 0.2,
  roughness: 0.05,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
});

// body paint: vertex colours darken the wheel-arch liners
const paints = new Map();
export const paint = (colour) => {
  if (!paints.has(colour)) {
    paints.set(
      colour,
      new MeshPhysicalMaterial({
        color: colour,
        vertexColors: true,
        metalness: 0.55,
        roughness: 0.32,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
      })
    );
  }
  return paints.get(colour);
};

// One wheel: the outer group steers, `spin` rolls. side -1 = left.
export const buildWheel = (side, caliper = CALIPER, style = "five") => {
  const g = wheelGeometry();
  const outer = new Group();
  const spin = new Group();
  outer.add(spin);
  spin.add(new Mesh(g.tyre, RUBBER));
  spin.add(new Mesh(g.barrel, DARK_METAL));
  const out = side * 0.12; // the alloy face sits on the outboard side
  const face = new Mesh(g.face, DARK_METAL);
  face.position.x = out - side * 0.015;
  spin.add(face);
  if (style === "mesh") {
    const m = new Mesh(g.mesh, ALLOY);
    m.position.x = out - side * 0.004;
    const lip = new Mesh(g.lip, CHROME); // polished outer lip
    lip.position.x = out + side * 0.012;
    spin.add(m, lip);
  } else {
    for (let k = 0; k < 5; k++) {
      const s = new Mesh(g.spoke, ALLOY);
      s.position.x = out;
      s.rotation.x = (k / 5) * Math.PI * 2;
      spin.add(s);
    }
  }
  const hub = new Mesh(g.hub, ALLOY);
  hub.position.x = out + side * 0.01;
  spin.add(hub);
  const disc = new Mesh(g.disc, DARK_METAL);
  disc.position.x = -side * 0.02;
  spin.add(disc);
  const cal = new Mesh(g.caliper, caliper); // fixed to the hub, doesn't roll
  cal.position.set(side * 0.02, WHEEL_R * 0.4, WHEEL_R * 0.3);
  outer.add(cal);
  return { outer, spin };
};

const box = (w, h, d, mat, x, y, z) => {
  const g = new BoxGeometry(w, h, d);
  // paint reads vertex colours (arch liners), so painted parts need them
  if (mat.vertexColors) g.setAttribute("color", new Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(1), 3));
  const m = new Mesh(g, mat);
  m.position.set(x, y, z);
  return m;
};

// Everything outside: shell, glass, lamps, trim, wheels. Head and tail lamp
// materials are the car's own, so the player's can light up and brake.
export const buildBody = (kind, colour) => {
  const geo = carGeometry(kind);
  const pr = geo.pr;
  const body = paint(colour);
  const car = new Group();
  const nose = new Mesh(geo.nose, body);
  car.add(nose, new Mesh(geo.rear, body), new Mesh(geo.glass, GLASS));
  geo.panels.forEach((g) => car.add(new Mesh(g, body)));

  const head = new MeshBasicMaterial({ color: "#E8EEF5" });
  const pops = [];
  if (kind === "sport") {
    // Pop-up lamps: a painted pod hinged at its front edge. Lying down
    // (rotation.x = userData.down) its back is a flush patch of bonnet; raised
    // (0) it stands up with the lens facing the road. Car.jsx flips them.
    const uh = pr.front - 0.36;
    const slope = Math.atan((pr.belt(uh + 0.03) - pr.belt(uh - 0.03)) / 0.06);
    [-1, 1].forEach((side) => {
      const x = side * 0.6;
      const pod = new Group();
      // hinge just under the skin, so the folded pod lies flush
      pod.position.set(x, surfaceY(pr, uh, Math.abs(x)) - 0.05, -uh);
      pod.add(box(0.34, 0.19, 0.052, body, 0, 0.095, 0.026));
      pod.add(box(0.3, 0.12, 0.012, TRIM, 0, 0.11, -0.003));
      pod.add(box(0.25, 0.08, 0.012, head, 0, 0.11, -0.008));
      pod.userData.down = -Math.PI / 2 + slope;
      pod.rotation.x = pod.userData.down;
      car.add(pod);
      pops.push(pod);
    });
    // bumper face: parking strips up top, intake, corner lamps, lower lip
    const zf = -pr.front - 0.006;
    const amber = new MeshBasicMaterial({ color: "#E8962E" });
    [-1, 1].forEach((side) => {
      car.add(box(0.36, 0.03, 0.02, head, side * 0.48, -0.11, zf));
      car.add(box(0.2, 0.055, 0.02, amber, side * 0.6, -0.22, zf));
      car.add(box(0.03, 0.05, 0.1, amber, side * surfaceX(pr, 2.02, -0.2), -0.2, -2.02)); // side marker
    });
    car.add(box(0.74, 0.08, 0.02, TRIM, 0, -0.21, zf));
    car.add(box(1.5, 0.025, 0.14, TRIM, 0, -0.41, -pr.front + 0.06));
    // black rubbing strip along the doors, and the door handles
    [-1, 1].forEach((side) => {
      car.add(box(0.025, 0.05, 1.7, TRIM, side * (surfaceX(pr, 0, -0.17) + 0.005), -0.17, 0.05));
      car.add(box(0.02, 0.025, 0.13, TRIM, side * (surfaceX(pr, -0.35, 0.13) + 0.006), 0.13, 0.35));
    });
  } else {
    // the flat 80s face: square lamps either side of a grille, amber
    // indicators under them, a bumper across the bottom
    const zf = -pr.front - 0.006;
    const wf = pr.w(pr.front);
    const top = pr.belt(pr.front);
    const bus = kind === "bus";
    const yl = bus ? -0.08 : top - 0.13;
    const bumper = kind === "sedan" ? CHROME : TRIM;
    const amber = new MeshBasicMaterial({ color: "#E8962E" });
    [-1, 1].forEach((side) => {
      const x = side * (wf - 0.27);
      car.add(box(0.4, 0.17, 0.02, TRIM, x, yl, zf + 0.004));
      car.add(box(0.34, 0.12, 0.02, head, x, yl, zf));
      car.add(box(0.2, 0.06, 0.02, amber, side * (wf - 0.2), yl - 0.14, zf));
    });
    if (!bus) {
      car.add(box(wf * 2 - 1.2, 0.13, 0.02, TRIM, 0, yl, zf + 0.002)); // grille
      for (let k = -1; k <= 1; k++) car.add(box(wf * 2 - 1.24, 0.008, 0.02, CHROME, 0, yl + k * 0.04, zf - 0.002));
    } else {
      // destination blind over the windscreen
      car.add(box(1.2, 0.16, 0.02, new MeshBasicMaterial({ color: "#F2B33D" }), 0, 1.5, zf));
    }
    car.add(box(wf * 2 + 0.06, 0.1, 0.12, bumper, 0, pr.bot(pr.front) + 0.08, zf + 0.02));
    if (pr.fenderMirrors) {
      // fender mirrors, out on the front wings as Japanese cars had them
      [-1, 1].forEach((side) => {
        const u = pr.front - 0.55;
        const m = new Group();
        m.position.set(side * (pr.w(u) - 0.1), pr.belt(u) + 0.08, -u);
        m.add(box(0.015, 0.12, 0.015, TRIM, 0, -0.04, 0), box(0.09, 0.06, 0.05, TRIM, 0, 0.03, 0));
        car.add(m);
      });
    }
    if (bus) {
      // window pillars down both sides, and a coloured waist stripe
      const stripe = paint("#2E6B4E");
      for (let z = -2.6; z <= 3.0; z += 0.9)
        [-1, 1].forEach((side) => car.add(box(0.03, 0.95, 0.08, body, side * 0.84, 1.08, z)));
      [-1, 1].forEach((side) =>
        car.add(box(0.02, 0.12, 6.5, stripe, side * (surfaceX(pr, 0, 0.35) + 0.006), 0.35, 0))
      );
    }
  }

  // tail: a lamp bar across a dark panel on the flat tail face, plate below
  const zt = -pr.tail;
  const yt = pr.belt(pr.tail) - 0.09;
  const wt = pr.w(pr.tail);
  const tails = [0, 1, 2].map(() => new MeshBasicMaterial({ color: "#B3172E" }));
  car.add(box(wt * 1.8, 0.13, 0.03, TRIM, 0, yt, zt + 0.01));
  const [tw, th] = kind === "sport" ? [0.5, 0.11] : [0.34, 0.08]; // wide 80s lamps
  [-1, 1].forEach((side, i) =>
    car.add(box(tw, th, 0.03, tails[i], side * (wt - 0.06 - tw / 2), yt, zt + 0.02))
  );
  car.add(box(wt * 1.5, 0.022, 0.03, tails[2], 0, yt, zt + 0.02));
  car.add(box(0.5, 0.11, 0.02, new MeshStandardMaterial({ color: "#D9D6CC" }), 0, (yt + pr.bot(pr.tail)) / 2, zt + 0.02));
  if (pr.box) car.add(box(wt * 2 + 0.06, 0.1, 0.12, kind === "sedan" ? CHROME : TRIM, 0, pr.bot(pr.tail) + 0.08, zt)); // bumper
  else car.add(box(wt * 1.5, 0.08, 0.3, TRIM, 0, pr.bot(pr.tail) + 0.03, zt - 0.12)); // diffuser
  if (kind === "sport") {
    // hatch spoiler on two stubby stands, and twin pipes
    const us = -1.98;
    const lip = box(1.5, 0.03, 0.2, body, 0, pr.roof(us) + 0.07, -us + 0.02);
    lip.rotation.x = -0.12;
    car.add(lip);
    [-0.55, 0.55].forEach((x) => car.add(box(0.04, 0.07, 0.08, body, x, pr.roof(us) + 0.035, -us)));
    [-0.32, 0.32].forEach((x) => {
      const pipe = new Mesh(new CylinderGeometry(0.05, 0.05, 0.12, 14), CHROME);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x, pr.bot(pr.tail) + 0.04, zt + 0.02);
      car.add(pipe);
    });
  }

  // wing mirrors just behind the windscreen base
  const um = pr.cowl - 0.22;
  (pr.fenderMirrors ? [] : [-1, 1]).forEach((side) => {
    const m = new Group();
    m.position.set(side * (pr.w(um) * 0.86 + 0.1), pr.belt(um) + 0.07, -um);
    m.add(box(0.17, 0.09, 0.12, body, side * 0.02, 0.02, 0), box(0.12, 0.03, 0.05, TRIM, -side * 0.06, -0.03, 0.02));
    car.add(m);
  });

  const wheels = [];
  [["front", pr.axles[0]], ["back", pr.axles[1]]].forEach(([axle, z]) =>
    [-1, 1].forEach((side) => {
      const w = buildWheel(side, DARK_METAL, kind === "sport" ? "mesh" : "five");
      w.outer.position.set(side * 0.86, WHEEL_Y, z);
      w.spin.name = `wheel-${axle}-${side < 0 ? "left" : "right"}`;
      car.add(w.outer);
      wheels.push(w);
    })
  );
  // order: front-left, front-right, back-left, back-right
  return { car, nose, head, tails, wheels, pops, pr };
};

// A whole car for the traffic, with an optional extra (the taxi's sign).
export const buildCar = (kind, colour, extra) => {
  const { car, pr } = buildBody(kind, colour);
  if (extra) extra(car, pr);
  return car;
};
