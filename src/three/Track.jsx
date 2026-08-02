import React, { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Object3D } from "three";
import { drive } from "../driveState";
import { ROAD_W, zAt } from "./constants";

const GROUND = -0.36;

// The road has no end. Everything uniform — tarmac, verge, markings, lighting,
// barrier — is tiled around the car and recycled as it passes, so you can
// drive forever without reaching a seam. Only the billboards sit at absolute
// positions, because those genuinely belong somewhere.
const BEHIND = 70;
const AHEAD = 340;
const SPAN = BEHIND + AHEAD;

const DASH_GAP = 9;
const DASHES = Math.ceil(SPAN / DASH_GAP);
const POLE_GAP = 42;
const POLES = Math.ceil(SPAN / POLE_GAP);
const RAIL_GAP = 14;
const RAILS = Math.ceil(SPAN / RAIL_GAP);
const TREE_GAP = 34;
const TREES = Math.ceil(SPAN / TREE_GAP);

// z of tile i, tiled continuously around the car. Fine for identical objects
// — every one shifts by a gap at once and you cannot tell them apart.
const tileZ = (i, gap, carZ) =>
  Math.ceil((carZ + BEHIND) / gap) * gap - i * gap;

// Anything that varies per item needs a ring buffer instead: the object keeps
// its own identity and only jumps once it is safely behind the camera. With
// tileZ, every tree changed shape and every lamp swapped sides simultaneously
// each time you travelled one gap.
const CAM_TRAIL = 34; // camera rides 19 behind the car; clear it comfortably

const recycle = (obj, ring, carZ) => {
  let guard = 0;
  while (obj.position.z > carZ + CAM_TRAIL && guard++ < 40) obj.position.z -= ring;
  while (obj.position.z < carZ + CAM_TRAIL - ring && guard++ < 80) obj.position.z += ring;
};

const hash = (i) => {
  const s = Math.sin(i * 78.233 + 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

const Dashes = ({ colour }) => {
  const mesh = useRef();
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(() => {
    const carZ = zAt(drive.progress);
    for (let i = 0; i < DASHES; i++) {
      dummy.position.set(0, 0.012, tileZ(i, DASH_GAP, carZ));
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    // frustumCulled off: the bounding sphere is computed once from identity
    // matrices, so once the car leaves the origin three culls the whole mesh
    // and the centre line silently disappears.
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, DASHES]}
      frustumCulled={false}
    >
      <boxGeometry args={[0.24, 0.02, 3.2]} />
      <meshBasicMaterial color={colour} />
    </instancedMesh>
  );
};

// Armco: a continuous rail on posts, recycled the same way.
const Guardrail = ({ colour, side }) => {
  const group = useRef();

  useFrame(() => {
    const carZ = zAt(drive.progress);
    group.current.children.forEach((post, i) => {
      post.position.z = tileZ(i, RAIL_GAP, carZ);
    });
  });

  return (
    <group ref={group} position={[side * (ROAD_W / 2 + 1.1), 0, 0]}>
      {Array.from({ length: RAILS }, (_, i) => (
        <group key={i}>
          <mesh position={[0, 0.36, 0]}>
            <boxGeometry args={[0.14, 0.72, 0.14]} />
            <meshStandardMaterial color={colour} roughness={0.8} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.72, 0]}>
            <boxGeometry args={[0.1, 0.3, RAIL_GAP + 0.2]} />
            <meshStandardMaterial color={colour} roughness={0.45} metalness={0.55} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const Trees = ({ trunk, canopy }) => {
  const group = useRef();

  useFrame(() => {
    const carZ = zAt(drive.progress);
    group.current.children.forEach((tree) =>
      recycle(tree, TREES * TREE_GAP, carZ)
    );
  });

  return (
    <group ref={group}>
      {Array.from({ length: TREES }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const out = ROAD_W / 2 + 12 + hash(i) * 26;
        const h = 4 + hash(i + 7) * 4;
        const fir = hash(i + 11) > 0.42;
        const lean = (hash(i + 23) - 0.5) * 0.12;
        return (
          <group
            key={i}
            position={[side * out, 0, -i * TREE_GAP]}
            rotation={[0, hash(i) * 6, lean]}
          >
            <mesh position={[0, h * 0.3, 0]}>
              <cylinderGeometry args={[0.16, 0.34, h * 0.62, 6]} />
              <meshStandardMaterial color={trunk} roughness={1} flatShading />
            </mesh>

            {fir ? (
              // three tapering skirts read as a conifer; one cone reads as a party hat
              [0, 1, 2].map((k) => (
                <mesh key={k} position={[0, h * (0.6 + k * 0.26), 0]}>
                  <coneGeometry
                    args={[(2.1 - k * 0.55) * (0.8 + hash(i + k) * 0.4), h * 0.5, 7]}
                  />
                  <meshStandardMaterial color={canopy} roughness={1} flatShading />
                </mesh>
              ))
            ) : (
              // broadleaf: overlapping lumps rather than one smooth ball
              [
                [0, h * 0.82, 0, 1],
                [0.7, h * 0.7, 0.4, 0.72],
                [-0.6, h * 0.74, -0.35, 0.66],
              ].map(([dx, dy, dz, r], k) => (
                <mesh key={k} position={[dx, dy, dz]}>
                  <icosahedronGeometry args={[(1.5 + hash(i + k) * 0.7) * r, 0]} />
                  <meshStandardMaterial color={canopy} roughness={1} flatShading />
                </mesh>
              ))
            )}
          </group>
        );
      })}
    </group>
  );
};

const StreetLights = ({ pole, bulb, lit }) => {
  const group = useRef();

  useFrame(() => {
    const carZ = zAt(drive.progress);
    group.current.children.forEach((lamp) =>
      recycle(lamp, POLES * POLE_GAP, carZ)
    );
  });

  return (
    <group ref={group}>
      {Array.from({ length: POLES }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const REACH = 2.1; // how far the arm leans over the carriageway
        const TOP = 6.4;
        return (
          <group
            key={i}
            position={[side * (ROAD_W / 2 + 2.6), 0, -i * POLE_GAP]}
          >
            {/* footing */}
            <mesh position={[0, 0.18, 0]}>
              <cylinderGeometry args={[0.32, 0.44, 0.36, 10]} />
              <meshStandardMaterial color={pole} roughness={0.9} />
            </mesh>

            {/* column */}
            <mesh position={[0, TOP / 2, 0]}>
              <cylinderGeometry args={[0.12, 0.2, TOP, 10]} />
              <meshStandardMaterial color={pole} roughness={0.55} metalness={0.45} />
            </mesh>

            {/* Arm reaching over the road. A cylinder's axis is Y, so it needs
                a near-quarter turn to lie horizontal — at 0.32rad it stood
                almost upright and the lantern floated free of it. */}
            <mesh
              position={[-side * (REACH / 2), TOP - 0.12, 0]}
              rotation={[0, 0, side * (Math.PI / 2 - 0.16)]}
            >
              <cylinderGeometry args={[0.09, 0.09, REACH, 8]} />
              <meshStandardMaterial color={pole} roughness={0.55} metalness={0.45} />
            </mesh>

            {/* diagonal stay back to the column */}
            <mesh
              position={[-side * (REACH * 0.28), TOP - 0.75, 0]}
              rotation={[0, 0, side * 0.85]}
            >
              <cylinderGeometry args={[0.05, 0.05, 1.5, 6]} />
              <meshStandardMaterial color={pole} roughness={0.7} />
            </mesh>

            {/* lantern housing, tapering down to the lens */}
            <mesh position={[-side * REACH, TOP - 0.32, 0]}>
              <cylinderGeometry args={[0.34, 0.5, 0.3, 4, 1, false, Math.PI / 4]} />
              <meshStandardMaterial color={pole} roughness={0.6} metalness={0.3} />
            </mesh>
            <mesh position={[-side * REACH, TOP - 0.5, 0]}>
              <boxGeometry args={[0.78, 0.07, 0.42]} />
              <meshBasicMaterial color={bulb} />
            </mesh>

            {lit && (
              <>
                {/* Downlight: a cone's apex is already at +Y, so it widens
                    downward on its own. The old PI turn about X inverted it
                    and the light flared up into the sky. */}
                <mesh position={[-side * REACH, (TOP - 0.5 + GROUND) / 2, 0]}>
                  <coneGeometry
                    args={[2.7, TOP - 0.5 - GROUND, 20, 1, true]}
                  />
                  <meshBasicMaterial
                    color={bulb}
                    transparent
                    opacity={0.05}
                    depthWrite={false}
                    side={2}
                  />
                </mesh>
                {/* pool it throws on the tarmac */}
                <mesh
                  position={[-side * REACH, GROUND + 0.02, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  <circleGeometry args={[2.9, 24]} />
                  <meshBasicMaterial
                    color={bulb}
                    transparent
                    opacity={0.07}
                    depthWrite={false}
                  />
                </mesh>
              </>
            )}
          </group>
        );
      })}
    </group>
  );
};

const HILLS = 16;

// A silhouette ridge that rides with the car. Without a horizon the ground
// plane just stops, and no amount of roadside detail reads as a real place.
const Hills = ({ colour }) => {
  const group = useRef();

  useFrame(() => {
    group.current.position.z = zAt(drive.progress);
  });

  return (
    <group ref={group}>
      {Array.from({ length: HILLS }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const x = side * (70 + hash(i) * 190);
        const z = -260 - hash(i + 5) * 260;
        const h = 26 + hash(i + 9) * 54;
        return (
          <mesh key={i} position={[x, h * 0.32, z]}>
            <coneGeometry args={[h * 1.5, h, 5]} />
            <meshStandardMaterial color={colour} roughness={1} flatShading fog />
          </mesh>
        );
      })}
    </group>
  );
};

const Track = ({ pal }) => {
  const surfaces = useRef();

  // tarmac and verge are uniform, so they can simply ride along with the car
  useFrame(() => {
    surfaces.current.position.z = zAt(drive.progress);
  });

  return (
    <>
      <group ref={surfaces}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.36, -140]}>
          <planeGeometry args={[340, SPAN + 200]} />
          <meshStandardMaterial color={pal.ground} roughness={1} />
        </mesh>

        <mesh position={[0, -0.25, -140]}>
          <boxGeometry args={[ROAD_W, 0.5, SPAN + 200]} />
          <meshStandardMaterial color={pal.road} roughness={0.85} />
        </mesh>

        {/* wheel tracks polished into the tarmac */}
        {[-1, 1].map((side) => (
          <mesh
            key={`wear${side}`}
            position={[side * (ROAD_W / 4), 0.03, -140]}
          >
            {/* clear of the tarmac: a coplanar face z-fights into stipple */}
            <boxGeometry args={[2.1, 0.012, SPAN + 200]} />
            <meshStandardMaterial
              color={pal.wear}
              roughness={0.6}
              transparent
              opacity={0.35}
            />
          </mesh>
        ))}

        {/* hard shoulder either side of the running lanes */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * (ROAD_W / 2 - 0.35), 0.02, -140]}>
            <boxGeometry args={[0.16, 0.04, SPAN + 200]} />
            <meshBasicMaterial color={pal.edge} />
          </mesh>
        ))}
      </group>

      <Hills colour={pal.hill} />
      <Dashes colour={pal.dash} />
      <StreetLights pole={pal.pole} bulb={pal.bulb} lit={pal.bulbLit} />
      <Trees trunk={pal.trunk} canopy={pal.canopy} />
      {[-1, 1].map((side) => (
        <Guardrail key={side} colour={pal.rail} side={side} />
      ))}
    </>
  );
};

export default Track;
