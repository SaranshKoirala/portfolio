import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AnimationMixer, Box3, Object3D, Vector3 } from "three";
import { drive } from "../driveState";
import { zAt, hash } from "./constants";

// Morph-animated animals from the three.js examples (by mirada, ro.me).
const url = (f) => `${process.env.PUBLIC_URL}/models/animals/${f}.glb`;
["stork", "flamingo", "parrot"].forEach((f) => useGLTF.preload(url(f)));

// One clone of a model, `size` tall, with its own mixer
// started at a random point in the cycle so a herd doesn't move in lockstep.
const useAnimal = (file, size, seed) => {
  const { scene, animations } = useGLTF(url(file));
  return useMemo(() => {
    const o = scene.clone(true);
    let mesh;
    o.traverse((m) => m.isMesh && (mesh = m));
    // rest pose only: the morph targets inflate the geometry's own bounds.
    // Through the mesh's own transform: compressed (quantized) models keep
    // their real size in the node's scale, not in the vertex data.
    o.updateMatrixWorld(true);
    const box = new Box3().setFromBufferAttribute(mesh.geometry.attributes.position).applyMatrix4(mesh.matrixWorld);
    const len = box.getSize(new Vector3());
    o.scale.setScalar(size / len.y);
    o.position.y = -box.min.y * o.scale.y;
    o.traverse((m) => m.isMesh && (m.castShadow = true));
    const holder = new Object3D();
    holder.add(o);
    const mixer = new AnimationMixer(o);
    const action = mixer.clipAction(animations[0]);
    action.play();
    action.time = hash(seed) * animations[0].duration;
    return { holder, mixer };
  }, [scene, animations, size, seed]);
};

// ── Birds: a loose flock crossing over the road, over and over ────────────
const FLOCK = [
  ["stork", 0.9], ["stork", 0.85],
  ["parrot", 0.8], ["parrot", 0.75],
];
const SWEEP = 260; // x distance of one pass

const Bird = ({ i, file, size }) => {
  const ref = useRef();
  const { holder, mixer } = useAnimal(file, size, i + 50);
  const off = [(hash(i + 3) - 0.5) * 14, hash(i + 4) * 5, (hash(i + 5) - 0.5) * 16];

  useFrame((state, dt) => {
    mixer.update(dt);
    const t = state.clock.elapsedTime * 7;
    const b = ref.current;
    b.position.set(
      ((t + off[0]) % SWEEP) - SWEEP / 2,
      24 + off[1] + Math.sin(t * 0.08 + i) * 0.8,
      zAt(drive.progress) - 45 + off[2]
    );
  });

  return (
    // flying toward +x: nose turned from +z
    <group ref={ref} rotation={[0, Math.PI / 2, 0]}>
      <primitive object={holder} />
    </group>
  );
};

export const Animals = () => (
  <>
    {FLOCK.map(([file, size], i) => (
      <Bird key={i} i={i} file={file} size={size} />
    ))}
  </>
);
