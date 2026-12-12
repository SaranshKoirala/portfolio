import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshBasicMaterial } from "three";
import { drive } from "../driveState";
import { ROAD_W, zAt, CROSSINGS, STOP_GAP, signalAt } from "./constants";

// Zebra crossings with signal heads over each lane. The phase is a pure
// function of time (constants.signalAt), which the traffic reads too.
const STRIPE_W = 0.55;
const STRIPE_LEN = 4.2;
const STRIPES = Math.floor((ROAD_W - 1.2) / (STRIPE_W * 2));
const POLE_X = ROAD_W / 2 + 1.7; // just outside the barrier line
const POLE_H = 5.6;
const ARM = 4.2; // reaches out over the lane

const LAMPS = [
  ["red", "#FF2B1C", "#3A0D0A"],
  ["amber", "#FFB21C", "#3A2A0A"],
  ["green", "#2BFF6A", "#0A3A18"],
];

// One signal head on an arm, facing traffic that approaches along `face`.
const Signal = ({ x, z, side, face, mats }) => (
  <group position={[x, 0, z]} rotation={[0, face, 0]}>
    <mesh position={[0, POLE_H / 2 - 0.36, 0]}>
      <cylinderGeometry args={[0.11, 0.15, POLE_H, 10]} />
      <meshStandardMaterial color="#5B5F68" roughness={0.5} metalness={0.6} />
    </mesh>
    <mesh position={[side * ARM * 0.5, POLE_H - 0.5, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.07, 0.07, ARM, 8]} />
      <meshStandardMaterial color="#5B5F68" roughness={0.5} metalness={0.6} />
    </mesh>
    <group position={[side * ARM, POLE_H - 1.45, 0]}>
      <mesh>
        <boxGeometry args={[0.5, 1.55, 0.42]} />
        <meshStandardMaterial color="#17181C" roughness={0.6} />
      </mesh>
      {LAMPS.map(([name], k) => (
        <group key={name} position={[0, 0.48 - k * 0.48, 0.22]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.16, 0.16, 0.04, 16]} />
            <primitive object={mats[name]} attach="material" />
          </mesh>
          {/* visor */}
          <mesh position={[0, 0.14, 0.1]} rotation={[0.5, 0, 0]}>
            <boxGeometry args={[0.38, 0.03, 0.22]} />
            <meshStandardMaterial color="#0E0F12" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  </group>
);

const Crossings = () => {
  const ran = useRef({ z: zAt(0), warned: new Set() });

  // three lamp materials shared by every head: one phase, one write each
  const mats = useMemo(
    () => Object.fromEntries(LAMPS.map(([n, , off]) => [n, new MeshBasicMaterial({ color: off })])),
    []
  );

  useFrame(() => {
    const phase = signalAt(performance.now() / 1000);
    LAMPS.forEach(([n, on, off]) => mats[n].color.set(phase === n ? on : off));

    // running a red: the car crossed a stop line heading forward on red
    const carZ = zAt(drive.progress);
    const prev = ran.current.z;
    ran.current.z = carZ;
    if (carZ >= prev || prev - carZ > 40) return; // reversing, or a wrap
    CROSSINGS.forEach((c) => {
      const line = c + STOP_GAP;
      if (prev >= line && carZ < line && phase === "red" && drive.started) {
        const key = `${drive.lap}:${c}`;
        if (ran.current.warned.has(key)) return;
        ran.current.warned.add(key);
        window.dispatchEvent(
          new CustomEvent("egg:toast", { detail: { text: "🚦 That was a red light. I didn't see anything." } })
        );
      }
    });
  });

  return (
    <>
      {CROSSINGS.map((c) => (
        <group key={c}>
          {/* the zebra: stripes run with the traffic, laid across the road */}
          {Array.from({ length: STRIPES }, (_, k) => (
            <mesh key={k} position={[-ROAD_W / 2 + 0.9 + k * STRIPE_W * 2 + STRIPE_W / 2, 0.014, c]}>
              <boxGeometry args={[STRIPE_W, 0.02, STRIPE_LEN]} />
              <meshStandardMaterial color="#EDEDE8" roughness={0.65} />
            </mesh>
          ))}
          {/* stop lines: oncoming lane before it from -z, ours from +z */}
          {[
            [-ROAD_W / 4, c - STOP_GAP],
            [ROAD_W / 4, c + STOP_GAP],
          ].map(([x, z]) => (
            <mesh key={z} position={[x, 0.014, z]}>
              <boxGeometry args={[ROAD_W / 2 - 0.5, 0.02, 0.45]} />
              <meshStandardMaterial color="#EDEDE8" roughness={0.65} />
            </mesh>
          ))}
          {/* our side: kerb on the right, facing +z; oncoming: left, facing -z */}
          <Signal x={POLE_X} z={c + STOP_GAP + 1} side={-1} face={0} mats={mats} />
          <Signal x={-POLE_X} z={c - STOP_GAP - 1} side={-1} face={Math.PI} mats={mats} />
        </group>
      ))}
    </>
  );
};

export default Crossings;
