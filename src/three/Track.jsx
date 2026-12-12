import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Object3D,
  Path,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils";
import { drive } from "../driveState";
import {
  ROAD_W,
  TRACK_LEN,
  zAt,
  recycle,
  hash,
  START_TUNNEL,
  CROSSINGS,
  groundY,
  GROUND as LAND,
  RIVER_Z,
  RIVER_W,
  WATER_Y,
} from "./constants";
import { grass, concrete } from "./textures";
import { usePbr } from "./Nature";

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

// z of tile i, tiled continuously around the car. Fine for identical objects
// — every one shifts by a gap at once and you cannot tell them apart.
const tileZ = (i, gap, carZ) =>
  Math.ceil((carZ + BEHIND) / gap) * gap - i * gap;

const Dashes = ({ colour }) => {
  const mesh = useRef();
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(() => {
    const carZ = zAt(drive.progress);
    for (let i = 0; i < DASHES; i++) {
      const z = tileZ(i, DASH_GAP, carZ);
      dummy.position.set(0, 0.012, z);
      // no centre line across a zebra
      dummy.scale.setScalar(CROSSINGS.some((c) => Math.abs(c - z) < 8) ? 0 : 1);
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

// Light in night air: brightest at the lantern, gone by the ground, and
// thinning toward the shaft's edges (where you look through less of it), so
// it never shows a hard outline. Additive, like real scattered light.
const FADE_GLSL = `float distFade = 1.0 - smoothstep(40.0, 190.0, vDist);`;
const lightMaterial = (colour, opacity, fragment) =>
  new ShaderMaterial({
    uniforms: { uColour: { value: new Color(colour) }, uOpacity: { value: opacity } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; varying float vDist;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColour; uniform float uOpacity;
      varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; varying float vDist;
      void main() { ${FADE_GLSL} ${fragment} }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });

const StreetLights = ({ pole, bulb, lit, spans }) => {
  const group = useRef();
  const [beam, pool] = useMemo(
    () => [
      lightMaterial(bulb, 0.16, `
        float facing = abs(dot(normalize(vNormal), vView));
        float a = uOpacity * pow(vUv.y, 2.2) * pow(facing, 2.5) * distFade;
        gl_FragColor = vec4(uColour * a, 1.0);`),
      lightMaterial(bulb, 0.32, `
        float r = length(vUv - 0.5) * 2.0;
        float a = uOpacity * pow(1.0 - smoothstep(0.0, 1.0, r), 2.0) * distFade;
        gl_FragColor = vec4(uColour * a, 1.0);`),
    ],
    [bulb]
  );

  useFrame(() => {
    const carZ = zAt(drive.progress);
    group.current.children.forEach((lamp) => {
      recycle(lamp, POLES * POLE_GAP, carZ);
      // the arm would poke through the tunnel wall
      lamp.visible = !spans.some(
        ([a, b]) => lamp.position.z < a + 4 && lamp.position.z > b - 4
      );
    });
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
                {/* Downlight: a soft shaft, not a solid cone. Its apex is at +Y
                    already, so it widens downward on its own. */}
                <mesh
                  position={[-side * REACH, (TOP - 0.5 + 0.02) / 2, 0]}
                  material={beam}
                  userData={{ noCast: true }}
                >
                  <coneGeometry args={[2.8, TOP - 0.5 - 0.02, 24, 1, true]} />
                </mesh>
                {/* pool it throws on the tarmac, fading out from the centre */}
                <mesh
                  position={[-side * REACH, 0.02, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  material={pool}
                  userData={{ noCast: true }}
                >
                  <circleGeometry args={[3.4, 32]} />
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
const SLICES = Math.round(ROAD_LEN / 8);
const LAND_W = 600; // wide enough that the hills never show an edge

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

// A drive-through tunnel under a grassy mound.
const BORE = START_TUNNEL[0] - START_TUNNEL[1];
const ARCH = 8; // radius = half the opening
const JAMB = 4.5; // straight wall below the arch spring line
const FACE_H = 17;
const FACE_W = 34;

const portalShape = (() => {
  const s = new Shape();
  s.moveTo(-FACE_W / 2, 0);
  s.lineTo(FACE_W / 2, 0);
  s.lineTo(FACE_W / 2, FACE_H);
  s.lineTo(-FACE_W / 2, FACE_H);
  s.closePath();
  const hole = new Path();
  hole.moveTo(-ARCH, 0);
  hole.lineTo(-ARCH, JAMB);
  hole.absarc(0, JAMB, ARCH, Math.PI, 0, true);
  hole.lineTo(ARCH, 0);
  hole.closePath();
  s.holes.push(hole);
  return s;
})();

// One drive-through tunnel, behind the start line: you set off out of it,
// and after the end tunnel's wrap you come out of it again. Between the
// boards there is always one in view, and the boards are DOM painted over
// the canvas — a hill in front of one could never actually hide it.
// [entry z, exit z]
const SPANS = [START_TUNNEL];

const DriveTunnel = ({ pal, z }) => {
  const wall = (
    <meshStandardMaterial color={pal.plinth} map={concrete(2, 2)} roughness={0.95} />
  );
  const lining = <meshStandardMaterial color="#2A2636" roughness={1} side={DoubleSide} />;
  return (
    <group position={[0, GROUND, z]}>
      {/* the hill it runs through */}
      <mesh position={[0, 0, -BORE / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[16, 16, BORE, 24, 1, true, Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color={pal.ground} map={grass(8, 4)} roughness={1} side={DoubleSide} />
      </mesh>
      {/* portals, both ends */}
      {[0, -BORE].map((pz) => (
        <mesh key={pz} position={[0, 0, pz - 1.2]}>
          <extrudeGeometry args={[portalShape, { depth: 2.4, bevelEnabled: false }]} />
          {wall}
        </mesh>
      ))}
      {[0, -BORE].map((pz) => (
        <mesh key={`r${pz}`} position={[0, JAMB, pz + (pz ? -1.25 : 1.25)]}>
          <torusGeometry args={[ARCH, 0.45, 8, 28, Math.PI]} />
          <meshStandardMaterial color={pal.pole} roughness={0.8} />
        </mesh>
      ))}
      {/* bore: straight walls, then the vault */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * ARCH, JAMB / 2, -BORE / 2]}>
          <boxGeometry args={[0.2, JAMB, BORE]} />
          {lining}
        </mesh>
      ))}
      <mesh position={[0, JAMB, -BORE / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[ARCH, ARCH, BORE, 24, 1, true, Math.PI / 2, Math.PI]} />
        {lining}
      </mesh>
      {/* sodium strips down the crown */}
      {Array.from({ length: 6 }, (_, k) => (
        <mesh key={`l${k}`} position={[0, JAMB + ARCH - 0.3, -3 - k * 6]}>
          <boxGeometry args={[1.6, 0.12, 0.5]} />
          <meshBasicMaterial color="#FFE2A0" />
        </mesh>
      ))}
    </group>
  );
};

// ── River and bridge ──────────────────────────────────────────────────────
// The valley is carved into groundY; this is the water in it, rippling
// downstream, and the bridge that carries the road over.
const SPAN_LEN = 2 * RIVER_W + 10;

// The water moves two ways: the ripple map streams downstream (and drifts
// across a little), and the surface itself swells in slow waves, with the
// normals bent to match so the light slides over them.
const waterTime = { value: 0 };
const waveWater = (shader) => {
  shader.uniforms.uTime = waterTime;
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nuniform float uTime;")
    .replace(
      "#include <beginnormal_vertex>",
      `float wa = position.x * 0.45 + uTime * 1.6;
      float wb = position.y * 1.1 - uTime * 1.2 + position.x * 0.2;
      vec3 objectNormal = normalize(vec3(-(cos(wa) * 0.45 * 0.07 + cos(wb) * 0.2 * 0.04), -cos(wb) * 1.1 * 0.04, 1.0));
      #ifdef USE_TANGENT
      vec3 objectTangent = vec3(tangent.xyz);
      #endif`
    )
    .replace(
      "#include <begin_vertex>",
      "vec3 transformed = vec3(position.xy, position.z + sin(wa) * 0.07 + sin(wb) * 0.04);"
    );
};

// A wooden jetty out from the bank, and a rowing boat tied up alongside it,
// bobbing on the swell. Built once from merged boxes and a shaped hull.
const JETTY_X = ROAD_W / 2 + 14;
const BOAT_S = 1.5; // boat scale
const BOAT_X = JETTY_X + 1.95; // alongside, clear of the posts
const DECK_Y = WATER_Y + 0.55;
const Jetty = () => {
  const boat = useRef();
  const parts = useMemo(() => {
    // the jetty starts where the bank reaches deck height, runs out over water
    let shore = RIVER_W;
    while (shore < RIVER_W + 12 && groundY(JETTY_X, RIVER_Z + shore) < DECK_Y) shore += 0.25;
    const end = RIVER_W - 2; // well out over the water
    const from = shore + 1.2;
    const planks = [];
    for (let z = end; z < from; z += 0.26) {
      const g = new BoxGeometry(1.6, 0.06, 0.22);
      g.translate(0, DECK_Y, z);
      planks.push(g);
    }
    [-0.7, 0.7].forEach((x) => {
      const g = new BoxGeometry(0.1, 0.14, from - end);
      g.translate(x, DECK_Y - 0.1, (from + end) / 2);
      planks.push(g);
    });
    const posts = [];
    for (let z = end; z < shore; z += 2) {
      [-0.75, 0.75].forEach((x) => {
        const top = DECK_Y + (z === end || z === end + 4 ? 0.5 : 0.02); // mooring bollards
        const g = new CylinderGeometry(0.08, 0.09, top + 4.4, 8);
        g.translate(x, (top - 4.4) / 2, z);
        posts.push(g);
      });
    }

    // hull: the lower half of a sphere, stretched long, pinched to a bow at
    // -z and swept up there, open on top
    const L = 1.7;
    const hull = new SphereGeometry(1, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const shape = (x, y, z) => {
      const bow = Math.max(0, -z) ** 2;
      return [x * 0.62 * (1 - 0.8 * bow), y * 0.42 + 0.14 * bow * (1 + y), z * L];
    };
    const pos = hull.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = shape(pos.getX(i), pos.getY(i), pos.getZ(i));
      pos.setXYZ(i, x, y, z);
    }
    hull.computeVertexNormals();
    const rim = new TubeGeometry(
      new CatmullRomCurve3(
        Array.from({ length: 40 }, (_, k) => {
          const a = (k / 40) * Math.PI * 2;
          return new Vector3(...shape(Math.cos(a), 0, Math.sin(a)));
        }),
        true
      ),
      80,
      0.035,
      6,
      true
    );
    const seats = mergeGeometries(
      [[-0.6, 0.9], [0.5, 1.05]].map(([z, w]) => {
        const g = new BoxGeometry(w, 0.05, 0.26);
        g.translate(0, -0.12, z);
        return g;
      })
    );
    const oars = mergeGeometries(
      [-0.22, 0.22].map((x) => {
        const g = new CylinderGeometry(0.025, 0.025, 2.4, 6);
        g.rotateX(Math.PI / 2 - 0.05);
        g.translate(x, -0.16, 0.1);
        return g;
      })
    );
    // mooring lines: bow and stern up to the two bollards, sagging
    const bz = end + 1.5;
    const line = (from, to) => {
      const mid = from.clone().lerp(to, 0.5);
      mid.y -= 0.25;
      return new TubeGeometry(new CatmullRomCurve3([from, mid, to]), 16, 0.02, 5);
    };
    const rope = mergeGeometries([
      line(new Vector3(BOAT_X - 0.1, WATER_Y + 0.55, bz - L * BOAT_S + 0.3), new Vector3(JETTY_X + 0.75, DECK_Y + 0.45, end)),
      line(new Vector3(BOAT_X - 0.3, WATER_Y + 0.45, bz + L * BOAT_S - 0.4), new Vector3(JETTY_X + 0.75, DECK_Y + 0.45, end + 4)),
    ]);
    return { deck: mergeGeometries(planks), posts: mergeGeometries(posts), hull, rim, seats, oars, rope, bz };
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const b = boat.current;
    b.position.y = WATER_Y + 0.38 + Math.sin(t * 1.4) * 0.035;
    b.rotation.set(Math.sin(t * 0.8 + 1) * 0.02, Math.sin(t * 0.3) * 0.02, Math.sin(t * 1.1) * 0.035);
  });

  const wood = <meshStandardMaterial color="#6E4A2E" roughness={0.9} />;
  return (
    <group>
      <group position-x={JETTY_X}>
        <mesh geometry={parts.deck} castShadow receiveShadow>
          {wood}
        </mesh>
        <mesh geometry={parts.posts} castShadow>
          <meshStandardMaterial color="#4A3322" roughness={0.95} />
        </mesh>
      </group>
      <mesh geometry={parts.rope}>
        <meshStandardMaterial color="#C9B98F" roughness={1} />
      </mesh>
      <group ref={boat} position={[BOAT_X, WATER_Y + 0.38, parts.bz]} scale={BOAT_S}>
        {/* painted outside, bare wood inside */}
        <mesh geometry={parts.hull} castShadow>
          <meshStandardMaterial color="#2F5D8A" roughness={0.6} />
        </mesh>
        <mesh geometry={parts.hull}>
          <meshStandardMaterial color="#8A5A33" roughness={0.9} side={BackSide} />
        </mesh>
        <mesh geometry={parts.rim}>
          <meshStandardMaterial color="#EDE6D6" roughness={0.6} />
        </mesh>
        <mesh geometry={parts.seats}>{wood}</mesh>
        <mesh geometry={parts.oars}>
          <meshStandardMaterial color="#A57A4C" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
};

const River = ({ pal }) => {
  const ripples = useTexture(`${process.env.PUBLIC_URL}/textures/water_nor.jpg`);
  useMemo(() => {
    ripples.wrapS = ripples.wrapT = RepeatWrapping;
    ripples.repeat.set(60, 3);
  }, [ripples]);
  useFrame(({ clock }, dt) => {
    ripples.offset.x += dt * 0.12; // downstream
    ripples.offset.y = Math.sin(clock.elapsedTime * 0.35) * 0.06;
    waterTime.value = clock.elapsedTime;
  });

  const wall = <meshStandardMaterial color={pal.plinth} map={concrete(2, 2)} roughness={0.95} />;
  const deckH = 1.1;
  return (
    <group position={[0, 0, RIVER_Z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WATER_Y, 0]} receiveShadow>
        {/* out to where the banks climb above the water line */}
        <planeGeometry args={[LAND_W, 2 * RIVER_W + 12, 200, 14]} />
        <meshStandardMaterial
          color={pal.water}
          normalMap={ripples}
          normalScale={[0.8, 0.8]}
          roughness={0.1}
          metalness={0.2}
          onBeforeCompile={waveWater}
        />
      </mesh>
      <Jetty />
      {/* deck under the tarmac, its edge beams and parapets */}
      <mesh position={[0, -0.5 - deckH / 2, 0]}>
        <boxGeometry args={[ROAD_W + 1.4, deckH, SPAN_LEN]} />
        {wall}
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (ROAD_W / 2 + 0.45), 0.1, 0]}>
          <boxGeometry args={[0.5, 0.7, SPAN_LEN]} />
          {wall}
        </mesh>
      ))}
      {/* two piers standing in the water */}
      {[-RIVER_W / 2, RIVER_W / 2].map((z) => (
        <mesh key={z} position={[0, (WATER_Y - 2.5 - 0.5 - deckH) / 2, z]}>
          <boxGeometry args={[ROAD_W - 1, -WATER_Y + 2.5 - 0.5 - deckH, 1.4]} />
          {wall}
        </mesh>
      ))}
    </group>
  );
};

const Track = ({ pal }) => {
  const spans = SPANS;
  // photo-scanned PBR sets (Poly Haven), tiled every few metres
  const turf = usePbr("grass", LAND_W / 7, ROAD_LEN / 7);
  // the land: flat by the road, rolling into hills either side
  const land = useMemo(() => {
    const g = new PlaneGeometry(LAND_W, ROAD_LEN, 150, Math.round(ROAD_LEN / 4));
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, groundY(pos.getX(i), pos.getZ(i) + ROAD_MID) - LAND);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const tarmac = usePbr("asphalt", ROAD_W / 6.5, ROAD_LEN / 6.5);
  return (
    <>
      <group>
        {/* receivers only: as casters they were 160k triangles redrawn into
            the shadow map every frame, for hills too far off to shade */}
        <mesh geometry={land} position={[0, LAND, ROAD_MID]} userData={{ noCast: true }}>
          <meshStandardMaterial color={pal.turf} {...turf} />
        </mesh>

        <mesh position={[0, -0.25, ROAD_MID]} userData={{ noCast: true }}>
          {/* cut along its length: one 2km sliver triangle loses depth
              precision and bleeds through whatever is in front of it */}
          <boxGeometry args={[ROAD_W, 0.5, ROAD_LEN, 1, 1, SLICES]} />
          <meshStandardMaterial color={pal.tarmac} {...tarmac} />
        </mesh>

        {/* hard shoulder either side of the running lanes */}
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * (ROAD_W / 2 - 0.35), 0.02, ROAD_MID]}
          >
            <boxGeometry args={[0.16, 0.04, ROAD_LEN, 1, 1, SLICES]} />
            <meshBasicMaterial color={pal.edge} />
          </mesh>
        ))}
      </group>

      <River pal={pal} />
      <Hills colour={pal.hill} />
      <Tunnel pal={pal} />
      {spans.map(([z]) => (
        <DriveTunnel key={z} pal={pal} z={z} />
      ))}
      <Dashes colour={pal.dash} />
      <StreetLights pole={pal.pole} bulb={pal.bulb} lit={pal.bulbLit} spans={spans} />
      {[-1, 1].map((side) => (
        <Guardrail key={side} colour={pal.rail} side={side} />
      ))}
    </>
  );
};

export default Track;
