import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AdditiveBlending, Box3, BoxGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { drive } from "../driveState";
import { ROAD_W, zAt, recycle, hash, groundY, nearRiver } from "./constants";

const v3 = new Vector3();
// footprint sample points, as fractions of the half-extents: centre, corners, edge midpoints
const FOOT = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
// how far up the slope under its footprint a house sits: 0 = on the low
// side (back buried), 1 = on the high side (all foundation)
const CUT = 0.4;
// the stone foundation a house on a slope stands on; one shared box, scaled
const FOUND_GEO = new BoxGeometry(1, 1, 1).translate(0, -0.5, 0); // top face at y 0
const FOUND_MAT = new MeshStandardMaterial({ color: "#8C877F", roughness: 0.95 });
const model = (dir, f) => `${process.env.PUBLIC_URL}/models/${dir}/${f}.glb`;

// ── Buildings: Kenney houses (CC0), no two alike ──────────────────────────
// 21 designs; each copy gets its own size, height, tint and mirroring, and
// stands on the hills. Two rows: the near street and the far slopes.
const HOUSES = "abcdefghijklmnopqrstu"
  .split("")
  .map((l) => model("buildings", `building-type-${l}`));
HOUSES.forEach((u) => useGLTF.preload(u));

// Kenney City Kit Commercial (CC0): shops, offices and skyscrapers for a
// skyline behind the houses. Same atlas layout; its windows are both blue cells.
const CITY = "abcdefghijklmn"
  .split("")
  .map((l) => `building-${l}`)
  .concat("abcde".split("").map((l) => `building-skyscraper-${l}`))
  .map((f) => model("city", f));
CITY.forEach((u) => useGLTF.preload(u));

const KITS = {
  houses: { pool: HOUSES, windows: [[320, 128, 384, 256]] },
  city: { pool: CITY, windows: [[256, 128, 384, 256]] },
};

const RING = 420; // past the furthest fog plane
const ROWS = [
  { gap: 21, from: 44, spread: 22, seed: 0, kit: "houses" },
  { gap: 30, from: 76, spread: 50, seed: 500, kit: "houses" },
  { gap: 22, from: 100, spread: 60, seed: 900, kit: "city" },
];
const TINTS = ["#FFFFFF", "#FFF1E0", "#E6EEFF", "#FFE4E1", "#E9F5E1", "#F1E8FF", "#FFF6D2", "#E2E2E2"];

// The kit's atlas is a grid of colour swatches. Window glass lives in some
// cells (pixel rects in the 512² atlas); a mask of them, glowing warm, is
// the emissive map — so at night the windows light, nothing else.
const masks = {};
const windowMaskTexture = (kit) => {
  if (masks[kit]) return masks[kit];
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#FFFFFF";
  KITS[kit].windows.forEach(([x0, y0, x1, y1]) => g.fillRect(x0, y0, x1 - x0, y1 - y0));
  masks[kit] = new CanvasTexture(c);
  masks[kit].flipY = false; // glTF UV convention, same as the atlas
  return masks[kit];
};

const House = ({ url, kit, seed, night }) => {
  const { scene } = useGLTF(url);
  const { obj, mats, lit, glow } = useMemo(() => {
    const o = scene.clone(true);
    o.updateMatrixWorld(true);
    const b = new Box3().setFromObject(o);
    const s = 6 + hash(seed + 1) * 3.5;
    const tall = s * (0.85 + hash(seed + 2) * 0.45);
    o.scale.set(hash(seed + 3) > 0.5 ? -s : s, tall, s); // mirrored half the time
    o.position.set(0, -b.min.y * tall - 0.05, 0); // base at y 0, just seated
    // footprint in this group's space (mirroring flips x), and a foundation
    // under it that Row stretches down to the lowest ground each frame
    const sx = o.scale.x;
    const fx = [b.min.x * sx, b.max.x * sx];
    const foot = {
      cx: (fx[0] + fx[1]) / 2,
      cz: ((b.min.z + b.max.z) / 2) * s,
      hx: Math.abs(fx[1] - fx[0]) / 2,
      hz: ((b.max.z - b.min.z) / 2) * s,
    };
    const base = new Mesh(FOUND_GEO, FOUND_MAT);
    base.position.set(foot.cx, 0, foot.cz);
    base.scale.set(foot.hx * 2 * 0.98, 0.01, foot.hz * 2 * 0.98);
    base.receiveShadow = true;
    const g = new Group();
    g.add(o, base);
    g.userData = { foot, base };
    const tint = TINTS[Math.floor(hash(seed + 4) * TINTS.length)];
    const mats = [];
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.material = m.material.clone();
      m.material.color.set(tint);
      m.material.emissive.set("#FFC46B");
      m.material.emissiveMap = windowMaskTexture(kit);
      m.material.emissiveIntensity = 0;
      mats.push(m.material);
    });
    return { obj: g, mats, lit: hash(seed + 5) < 0.85, glow: 1.6 + hash(seed + 6) * 1.4 };
  }, [scene, seed, kit]);

  useEffect(() => {
    mats.forEach((m) => (m.emissiveIntensity = night && lit ? glow : 0));
  }, [mats, night, lit, glow]);

  return <primitive object={obj} />;
};

const Row = ({ gap, from, spread, seed, kit, night }) => {
  const { pool } = KITS[kit];
  const group = useRef();
  const count = Math.round(RING / gap);

  useFrame(() => {
    const carZ = zAt(drive.progress);
    group.current.children.forEach((h) => {
      recycle(h, count * gap, carZ);
      // Built the way hillside houses are: cut into the slope at the back
      // (uphill, away from the road), standing on a short stone foundation at
      // the front. Fully level with the high side puts the steep ones on a
      // pedestal as tall as the house; level with the low side buries them.
      const house = h.children[0]?.userData;
      if (house?.foot) {
        const { cx, cz, hx, hz } = house.foot;
        const c = Math.cos(h.rotation.y);
        const sn = Math.sin(h.rotation.y);
        let lo = Infinity;
        let hi = -Infinity;
        for (const [dx, dz] of FOOT) {
          const lx = cx + dx * hx;
          const lz = cz + dz * hz;
          const y = groundY(h.position.x + lx * c + lz * sn, h.position.z - lx * sn + lz * c);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
        const y = lo + (hi - lo) * CUT;
        h.position.y = y;
        house.base.scale.y = y - lo + 0.4; // reaches a little below the low side
      } else h.position.y = groundY(h.position.x, h.position.z);
      h.visible = !nearRiver(h.position.z, 16); // no houses on the banks
    });
  });

  return (
    <group ref={group}>
      {Array.from({ length: count }, (_, i) => {
        const k = seed + i;
        const side = i % 2 ? 1 : -1;
        const out = ROAD_W / 2 + from + hash(k + 41) * spread;
        return (
          // the kit's fronts face +z; turn each toward the road, not quite square
          <group
            key={i}
            position={[side * out, 0, -i * gap - hash(k + 3) * gap * 0.6]}
            rotation={[0, (-side * Math.PI) / 2 + (hash(k + 7) - 0.5) * 0.5, 0]}
          >
            <House url={pool[Math.floor(hash(k + 51) * pool.length)]} kit={kit} seed={k * 7} night={night} />
          </group>
        );
      })}
    </group>
  );
};

export const Buildings = ({ night }) => (
  <>
    {ROWS.map((r) => (
      <Row key={r.seed} {...r} night={night} />
    ))}
  </>
);

// ── Planes: airliners crossing the sky right to left, up in the cloud deck ──
// They live in camera-relative space like the clouds in Sky.jsx, so they stay
// far off instead of sliding past like scenery.
// One crossing per lap, alternating airframes. Far back and small: at the
// same elevation angle as the clouds, but well behind most of them.
const FLIGHTS = [
  { file: "a320", y: 62, z: -380, speed: 11 },
  { file: "b738", y: 66, z: -400, speed: 10 },
];
const LAUNCH_AT = 0.06; // progress into the lap before the plane sets off
FLIGHTS.forEach((f) => useGLTF.preload(model("planes", f.file)));
const PLANE_SCALE = 0.28; // smaller reads as further away
const EDGE = 420; // enter and leave well outside the view
const TRAIL = 200; // longest contrail, in sky units

// soft white streak, thin and solid at the tail, wide and faded far behind
const trailTexture = () => {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 32;
  const g = c.getContext("2d");
  for (let x = 0; x < 256; x++) {
    const k = x / 255;
    const half = 2 + k * 12;
    const grad = g.createLinearGradient(0, 16 - half, 0, 16 + half);
    const a = (1 - k) ** 1.4 * 0.85;
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.5, `rgba(255,255,255,${a})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(x, 16 - half, 1, half * 2);
  }
  return new CanvasTexture(c);
};

const glowTexture = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,246,220,0.6)");
  grad.addColorStop(1, "rgba(255,240,200,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
};

// Nose to -z. The highest vertex is the top of the tail fin, which says which
// way round the model was built — some models have no separate fin node.
const Plane = ({ file, night, glow }) => {
  const { scene } = useGLTF(model("planes", file));
  const { obj, flip, span, len } = useMemo(() => {
    const obj = scene.clone(true);
    obj.updateMatrixWorld(true);
    let top = -Infinity;
    let topZ = 0;
    obj.traverse((o) => {
      if (o.material) o.material.fog = false;
      const pos = o.geometry?.attributes?.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        v3.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (v3.y > top) {
          top = v3.y;
          topZ = v3.z;
        }
      }
    });
    const all = new Box3().setFromObject(obj);
    const mid = all.getCenter(new Vector3()).z;
    return {
      obj,
      flip: topZ < mid ? Math.PI : 0,
      span: all.max.x - all.min.x,
      len: all.max.z - all.min.z,
    };
  }, [scene]);

  return (
    <group>
      <group rotation={[0, flip, 0]}>
        <primitive object={obj} />
      </group>
      {/* nav lights: red port (left, -x facing -z), green starboard */}
      {[
        [-1, "#FF3B3B"],
        [1, "#3BFF7A"],
      ].map(([s, c]) => (
        <mesh key={c} position={[s * span * 0.49, 0, 0]}>
          <sphereGeometry args={[0.5, 8, 8]} />
          <meshBasicMaterial color={c} fog={false} />
        </mesh>
      ))}
      {night && (
        <>
          {/* landing light on the nose, and the beam it throws ahead */}
          <sprite position={[0, -0.5, -len / 2]} scale={[9, 9, 1]}>
            <spriteMaterial map={glow} blending={AdditiveBlending} depthWrite={false} fog={false} />
          </sprite>
          <mesh position={[0, -1.5, -len / 2 - 22]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[6, 44, 20, 1, true]} />
            <meshBasicMaterial
              color="#FFF1C8"
              transparent
              opacity={0.07}
              blending={AdditiveBlending}
              depthWrite={false}
              side={DoubleSide}
              fog={false}
            />
          </mesh>
        </>
      )}
    </group>
  );
};

export const Planes = ({ night }) => {
  const { camera } = useThree();
  const sky = useRef();
  const planes = useRef([]);
  const trails = useRef([]);
  const strobes = useRef([]);
  const trailMap = useMemo(trailTexture, []);
  const glow = useMemo(glowTexture, []);
  const legs = useMemo(() => FLIGHTS.map(() => ({ x: EDGE, on: false })), []);
  const flown = useRef(-1); // last lap that has had its plane

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (sky.current) sky.current.position.copy(camera.position);

    FLIGHTS.forEach((f, i) => {
      const leg = legs[i];
      if (
        flown.current !== drive.lap &&
        drive.started &&
        drive.progress > LAUNCH_AT &&
        drive.lap % FLIGHTS.length === i
      ) {
        flown.current = drive.lap;
        leg.on = true;
        leg.x = EDGE;
      }
      if (leg.on) {
        leg.x -= f.speed * dt;
        if (leg.x < -EDGE - TRAIL) leg.on = false; // gone, trail and all
      }

      const p = planes.current[i];
      if (p) {
        p.visible = leg.on;
        p.position.set(leg.x, f.y, f.z);
      }

      // contrail from the tail back to wherever it entered, capped in length
      const tr = trails.current[i];
      if (tr) {
        const tail = leg.x + 18 * PLANE_SCALE;
        const length = Math.min(TRAIL, EDGE + 40 - tail);
        tr.visible = !night && leg.on && length > 1;
        tr.position.set(tail + length / 2, f.y - 0.6, f.z);
        tr.scale.set(length, 2, 1);
      }

      const s = strobes.current[i];
      if (s) s.visible = (t + i * 0.4) % 1.2 < 0.08;
    });
  });

  return (
    <group ref={sky}>
      {FLIGHTS.map((f, i) => (
        <React.Fragment key={i}>
          <group ref={(el) => (planes.current[i] = el)} scale={PLANE_SCALE} visible={false}>
            {/* heading -x: right to left across the screen */}
            <group rotation={[0, Math.PI / 2, 0]}>
              <Plane file={f.file} night={night} glow={glow} />
              <mesh ref={(el) => (strobes.current[i] = el)} position={[0, 3, 0]}>
                <sphereGeometry args={[0.8, 8, 8]} />
                <meshBasicMaterial color="#FFFFFF" fog={false} />
              </mesh>
            </group>
          </group>
          <mesh ref={(el) => (trails.current[i] = el)} visible={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={trailMap} transparent depthWrite={false} fog={false} />
          </mesh>
        </React.Fragment>
      ))}
    </group>
  );
};
