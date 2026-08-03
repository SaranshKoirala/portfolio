import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Object3D } from "three";
import { drive } from "../driveState";
import { ROAD_W, TRACK_LEN, zAt } from "./constants";
import { asphalt, grass, bark, leaf, concrete } from "./textures";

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

const Trees = ({ trunk, canopy, canopyAlt }) => {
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
        const leafColour = hash(i + 31) > 0.5 ? canopy : canopyAlt;
        const lean = (hash(i + 23) - 0.5) * 0.12;
        return (
          <group
            key={i}
            position={[side * out, 0, -i * TREE_GAP]}
            rotation={[0, hash(i) * 6, lean]}
          >
            <mesh position={[0, h * 0.3, 0]}>
              <cylinderGeometry args={[0.16, 0.34, h * 0.62, 6]} />
              <meshStandardMaterial
                color={trunk}
                map={bark(2, 2)}
                roughness={1}
                flatShading
              />
            </mesh>

            {fir ? (
              // three tapering skirts read as a conifer; one cone reads as a party hat
              [0, 1, 2].map((k) => (
                <mesh key={k} position={[0, h * (0.6 + k * 0.26), 0]}>
                  <coneGeometry
                    args={[(2.1 - k * 0.55) * (0.8 + hash(i + k) * 0.4), h * 0.5, 7]}
                  />
                  <meshStandardMaterial
                    color={leafColour}
                    map={leaf(2, 2)}
                    roughness={1}
                    flatShading
                  />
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
                  <meshStandardMaterial
                    color={leafColour}
                    map={leaf(2, 2)}
                    roughness={1}
                    flatShading
                  />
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

// One static slab covering the whole track plus the fog range either side.
// The surfaces USED to ride along with the car — which pinned the asphalt's
// patch marks and the wear strips to the screen, where they read as shadows
// stuck to the road. Static, every mark is world-fixed and scrolls past.
const ROAD_LEN = TRACK_LEN + 840;
const ROAD_MID = -TRACK_LEN / 2;

// low shrubs between the guardrail and the tree line
const BUSH_GAP = 15;
const BUSHES = Math.ceil(SPAN / BUSH_GAP);

const Bushes = ({ pal }) => {
  const group = useRef();

  useFrame(() => {
    const carZ = zAt(drive.progress);
    group.current.children.forEach((b) =>
      recycle(b, BUSHES * BUSH_GAP, carZ)
    );
  });

  return (
    <group ref={group}>
      {Array.from({ length: BUSHES }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const out = ROAD_W / 2 + 3.6 + hash(i + 7) * 5;
        const r = 0.5 + hash(i + 17) * 0.7;
        const colour = hash(i + 27) > 0.5 ? pal.canopy : pal.canopyAlt;
        return (
          <group key={i} position={[side * out, -0.36, -i * BUSH_GAP]}>
            <mesh position={[0, r * 0.55, 0]}>
              <icosahedronGeometry args={[r, 0]} />
              <meshStandardMaterial color={colour} map={leaf(1, 1)} roughness={1} flatShading />
            </mesh>
            <mesh position={[r * 0.8, r * 0.4, 0.2]}>
              <icosahedronGeometry args={[r * 0.7, 0]} />
              <meshStandardMaterial color={colour} map={leaf(1, 1)} roughness={1} flatShading />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

// the odd boulder on the verge
const ROCK_GAP = 57;
const ROCKS = Math.ceil(SPAN / ROCK_GAP);

const Rocks = ({ pal }) => {
  const group = useRef();

  useFrame(() => {
    const carZ = zAt(drive.progress);
    group.current.children.forEach((b) =>
      recycle(b, ROCKS * ROCK_GAP, carZ)
    );
  });

  return (
    <group ref={group}>
      {Array.from({ length: ROCKS }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const out = ROAD_W / 2 + 6 + hash(i + 9) * 22;
        const r = 0.4 + hash(i + 19) * 0.8;
        return (
          <mesh
            key={i}
            position={[side * out, r * 0.4 - 0.36, -i * ROCK_GAP]}
            rotation={[hash(i) * 3, hash(i + 5) * 3, 0]}
          >
            <dodecahedronGeometry args={[r, 0]} />
            <meshStandardMaterial color={pal.rock} roughness={1} flatShading />
          </mesh>
        );
      })}
    </group>
  );
};

// The loop's seam, made into a place: an arched tunnel portal at the end of
// the road. The car visibly crosses the face just before the veil completes,
// and the wrap happens inside the dark.
const Tunnel = ({ pal }) => {
  const Z = -TRACK_LEN + 6; // face — the car crosses it before the wrap fires
  const G = -0.36;
  const HALF = 8; // arch radius, matches the opening width
  const RECT = 5; // straight jamb height under the arch spring line
  const TOP = 17; // headwall
  const DEPTH = 30;

  const wall = (
    <meshStandardMaterial color={pal.plinth} map={concrete(2, 2)} roughness={0.95} />
  );

  return (
    <group position={[0, G, Z]}>
      {/* headwall cheeks either side of the opening */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (HALF + 4.5), TOP / 2, 0]}>
          <boxGeometry args={[9, TOP, 2.4]} />
          {wall}
        </mesh>
      ))}
      {/* band above the arch */}
      <mesh position={[0, RECT + (TOP - RECT) / 2, 0]}>
        <boxGeometry args={[HALF * 2, TOP - RECT, 2.4]} />
        {wall}
      </mesh>
      {/* parapet cap */}
      <mesh position={[0, TOP + 0.5, 0]}>
        <boxGeometry args={[HALF * 2 + 9 * 2 + 1, 1, 3.2]} />
        <meshStandardMaterial color={pal.pole} roughness={0.9} />
      </mesh>

      {/* the arch itself: black semicircle over the open jamb, with a ring */}
      <mesh position={[0, RECT, 1.26]}>
        <circleGeometry args={[HALF, 28, 0, Math.PI]} />
        <meshBasicMaterial color="#060509" />
      </mesh>
      <mesh position={[0, RECT, 1.3]}>
        <torusGeometry args={[HALF, 0.55, 8, 28, Math.PI]} />
        <meshStandardMaterial color={pal.pole} roughness={0.8} />
      </mesh>

      {/* wing walls angling away from the road */}
      {[-1, 1].map((side) => (
        <mesh
          key={`w${side}`}
          position={[side * (HALF + 12), 3.2, 2.6]}
          rotation={[0, side * 0.55, 0]}
        >
          <boxGeometry args={[10, 6.4, 1.6]} />
          {wall}
        </mesh>
      ))}

      {/* bore: walls, ceiling, far dark — so the approach looks INTO a tube */}
      {[-1, 1].map((side) => (
        <mesh
          key={`b${side}`}
          position={[side * (HALF + 0.7), 6.5, -DEPTH / 2]}
        >
          <boxGeometry args={[1.4, 13, DEPTH]} />
          <meshStandardMaterial color="#1A1626" roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, 13.2, -DEPTH / 2]}>
        <boxGeometry args={[HALF * 2 + 1.4, 1.2, DEPTH]} />
        <meshStandardMaterial color="#1A1626" roughness={1} />
      </mesh>
      <mesh position={[0, 6.5, -DEPTH - 0.4]}>
        <planeGeometry args={[HALF * 2 + 2, 13.4]} />
        <meshBasicMaterial color="#060509" />
      </mesh>

      {/* sodium strips receding down the ceiling — tunnels are lit day and
          night, and the row of lights is what sells the depth */}
      {[-4, -10, -16, -22, -28].map((z) => (
        <mesh key={z} position={[0, 12.4, z]}>
          <boxGeometry args={[1.8, 0.12, 0.5]} />
          <meshBasicMaterial color="#FFE2A0" />
        </mesh>
      ))}

      {/* wall lamps flanking the arch, bracket + amber head */}
      {[-1, 1].map((side) => (
        <group key={`fl${side}`} position={[side * (HALF + 2.2), RECT + 3.6, 1.4]}>
          <mesh>
            <boxGeometry args={[0.5, 1.1, 0.35]} />
            <meshStandardMaterial color={pal.pole} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.1, 0.2]}>
            <boxGeometry args={[0.34, 0.6, 0.12]} />
            <meshBasicMaterial color="#FFE2A0" />
          </mesh>
        </group>
      ))}

      {/* marker lights along the parapet */}
      {[-14, -7, 0, 7, 14].map((x) => (
        <mesh key={`p${x}`} position={[x, TOP + 1.15, 1.2]}>
          <boxGeometry args={[0.45, 0.3, 0.3]} />
          <meshBasicMaterial color="#FFE2A0" />
        </mesh>
      ))}

      {/* Tunnel roadway: a dedicated dark deck over the outside road surface.
          The sun's shadow map ends at the portal, and the half-shadowed outdoor
          asphalt underneath read as broken slabs — this covers it with one
          clean, deliberately darker surface, plus kerbs like a real bore. */}
      <mesh position={[0, 0.41, -DEPTH / 2 + 1]}>
        <boxGeometry args={[HALF * 2 - 1, 0.1, DEPTH + 2]} />
        <meshStandardMaterial color="#17141F" roughness={1} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`k${side}`} position={[side * (HALF - 0.9), 0.55, -DEPTH / 2 + 1]}>
          <boxGeometry args={[0.5, 0.4, DEPTH + 2]} />
          <meshStandardMaterial color={pal.rail} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
};

const Track = ({ pal }) => {
  return (
    <>
      <group>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.36, ROAD_MID]}>
          <planeGeometry args={[340, ROAD_LEN]} />
          <meshStandardMaterial
            color={pal.ground}
            map={grass(46, 240)}
            roughness={1}
          />
        </mesh>

        <mesh position={[0, -0.25, ROAD_MID]}>
          <boxGeometry args={[ROAD_W, 0.5, ROAD_LEN]} />
          <meshStandardMaterial
            color={pal.road}
            map={asphalt(2, 195)}
            roughness={0.85}
          />
        </mesh>

        {/* wheel tracks polished into the tarmac */}
        {[-1, 1].map((side) => (
          <mesh
            key={`wear${side}`}
            position={[side * (ROAD_W / 4), 0.03, ROAD_MID]}
          >
            {/* clear of the tarmac: a coplanar face z-fights into stipple */}
            <boxGeometry args={[2.1, 0.012, ROAD_LEN]} />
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
          <mesh
            key={side}
            position={[side * (ROAD_W / 2 - 0.35), 0.02, ROAD_MID]}
          >
            <boxGeometry args={[0.16, 0.04, ROAD_LEN]} />
            <meshBasicMaterial color={pal.edge} />
          </mesh>
        ))}
      </group>

      <Hills colour={pal.hill} />
      <Tunnel pal={pal} />
      <Bushes pal={pal} />
      <Rocks pal={pal} />
      <Dashes colour={pal.dash} />
      <StreetLights pole={pal.pole} bulb={pal.bulb} lit={pal.bulbLit} />
      <Trees trunk={pal.trunk} canopy={pal.canopy} canopyAlt={pal.canopyAlt} />
      {[-1, 1].map((side) => (
        <Guardrail key={side} colour={pal.rail} side={side} />
      ))}
    </>
  );
};

export default Track;
