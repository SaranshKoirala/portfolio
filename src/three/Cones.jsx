import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { drive } from "../driveState";
import { thud } from "../sfx";
import { ROAD_W, zAt } from "./constants";

const COUNT = 26;
// ring length (COUNT * SPACING) must exceed the furthest fog plane — 300 in
// daylight — or cones surface inside view instead of out of the haze
const SPACING = 16;
const BEHIND = 34; // clear of the camera, which trails the car by 19
const GRAVITY = 26;
const REST = 0.5; // resting centre height

// Deterministic scatter — Math.random() would reshuffle on every remount.
const noise = (i) => {
  const s = Math.sin(i * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

// Each cone integrates its own fall: velocity, angular velocity, gravity,
// a bounce with restitution, and damping until it settles.
//
// ponytail: this replaces @react-three/rapier, which cost 978 kB gzip
// (base64 WASM, essentially incompressible) to do exactly this. The engine
// buys cone-to-cone collision and stacking, which nothing here uses.
// Bring it back only if cones need to hit each other.
const Cones = () => {
  const groups = useRef([]);
  const prevZ = useRef(0);

  const cones = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        slot: i,
        x: (noise(i) - 0.5) * (ROAD_W - 3.5),
        z: -i * SPACING,
        hit: false,
        px: 0,
        py: 0,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        rz: 0,
        wx: 0,
        wz: 0,
      })),
    []
  );

  useFrame((_, delta) => {
    // clamp: a backgrounded tab returns a huge delta and blows up the integration
    const dt = Math.min(delta, 0.05);

    const carX = drive.x;
    const carZ = zAt(drive.progress);
    // sweep between frames so an anchor-link jump still knocks cones down
    // a scroll wrap teleports the car; sweeping that gap would knock over
    // every cone on the track in one frame
    const jumped = Math.abs(carZ - prevZ.current) > 40;
    const near = jumped ? carZ - 2.2 : Math.min(prevZ.current, carZ) - 2.2;
    const far = jumped ? carZ + 2.2 : Math.max(prevZ.current, carZ) + 2.2;
    prevZ.current = carZ;

    cones.forEach((c, i) => {
      const group = groups.current[i];
      if (!group) return;

      // Recycle one cone at a time, only once it is behind the camera. The
      // old form recomputed a shared ring origin, so every cone on the track
      // teleported together the moment that boundary was crossed.
      const ring = COUNT * SPACING;
      if (c.z > carZ + BEHIND) {
        c.z -= ring;
        c.x = (noise(c.slot + Math.round(c.z)) - 0.5) * (ROAD_W - 3.5);
        c.hit = false;
        c.px = c.py = c.pz = 0;
        c.vx = c.vy = c.vz = 0;
        c.rx = c.rz = c.wx = c.wz = 0;
        group.position.set(c.x, REST, c.z);
        group.rotation.set(0, 0, 0);
      }

      if (!c.hit) {
        if (c.z > near && c.z < far && Math.abs(c.x - carX) < 1.5) {
          c.hit = true;
          const power = 3 + (drive.speed / 240) * 12;
          thud(drive.speed / 240);
          drive.conesDown += 1;
          const quip = {
            5: "🚧 5 cones down. The road crew has questions.",
            15: "🚧 15 cones. This is a pattern now.",
            30: "🚧 30 CONES. Legendary. Please email the road crew an apology.",
          }[drive.conesDown];
          if (quip) {
            window.dispatchEvent(
              new CustomEvent("egg:toast", { detail: { text: quip } })
            );
          }
          const side = Math.sign(c.x - carX) || 1;
          c.vx = side * power * 0.5;
          c.vy = power * 0.35;
          c.vz = -power * 0.8;
          c.wx = -power * 1.6;
          c.wz = side * power * 0.9;
        }
        return;
      }

      c.vy -= GRAVITY * dt;
      c.px += c.vx * dt;
      c.py += c.vy * dt;
      c.pz += c.vz * dt;
      c.rx += c.wx * dt;
      c.rz += c.wz * dt;

      if (c.py < 0) {
        c.py = 0;
        c.vy *= -0.28; // restitution
        c.vx *= 0.72;
        c.vz *= 0.72;
        c.wx *= 0.55;
        c.wz *= 0.55;
        if (Math.abs(c.vy) < 0.4) c.vy = 0;
      }

      group.position.set(c.x + c.px, REST + c.py, c.z + c.pz);
      group.rotation.set(c.rx, 0, c.rz);
    });
  });

  return (
    <>
      {cones.map((c, i) => (
        <group
          key={i}
          ref={(el) => (groups.current[i] = el)}
          position={[c.x, REST, c.z]}
        >
          <mesh>
            <coneGeometry args={[0.38, 0.9, 14]} />
            <meshStandardMaterial color="#E8442F" roughness={0.55} />
          </mesh>
          {/* retroreflective sleeves */}
          <mesh position={[0, 0.04, 0]}>
            <coneGeometry args={[0.256, 0.16, 14, 1, true]} />
            <meshStandardMaterial color="#F2F0EA" roughness={0.35} side={2} />
          </mesh>
          <mesh position={[0, -0.2, 0]}>
            <coneGeometry args={[0.32, 0.14, 14, 1, true]} />
            <meshStandardMaterial color="#F2F0EA" roughness={0.35} side={2} />
          </mesh>
          <mesh position={[0, -0.46, 0]}>
            <boxGeometry args={[0.74, 0.07, 0.74]} />
            <meshStandardMaterial color="#2A2733" roughness={0.95} />
          </mesh>
        </group>
      ))}
    </>
  );
};

export default Cones;
