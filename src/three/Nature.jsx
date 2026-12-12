import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF, useTexture } from "@react-three/drei";
import {
  Box3,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  LOD,
  MeshStandardMaterial,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils";
import { drive } from "../driveState";
import { ROAD_W, zAt, recycle, hash, START_TUNNEL, groundY, GROUND_Y_GLSL, WATER_Y, nearRiver, GRASS_LAYER } from "./constants";

const pub = (p) => `${process.env.PUBLIC_URL}/${p}`;

// Photo-scanned PBR set from Poly Haven: colour, normal and roughness maps,
// tiled `rx` × `ry` times across the surface. Spread onto a standard material.
export const usePbr = (name, rx, ry) => {
  const [map, normalMap, roughnessMap] = useTexture([
    pub(`textures/${name}_diff.jpg`),
    pub(`textures/${name}_nor.jpg`),
    pub(`textures/${name}_rough.jpg`),
  ]);
  useMemo(() => {
    [map, normalMap, roughnessMap].forEach((t) => {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = 8; // the road is seen at a grazing angle
      t.needsUpdate = true;
    });
    map.colorSpace = SRGBColorSpace;
  }, [map, normalMap, roughnessMap, rx, ry]);
  return { map, normalMap, roughnessMap, roughness: 1 };
};

const GROUND = -0.36;

// ── Grass: instanced blades swaying in a travelling wind ───────────────────
// One patch of blades is laid out once and repeated end to end; the field
// snaps forward a whole patch at a time, so it never visibly slides.
const PATCH = 20;
const PATCHES = 12; // 240 units: from behind the camera out into the fog
const PER_PATCH = 12000;

// A clump: nine tapered blades fanned out from one root, each leaning and
// sized a little differently. One instance draws a tuft, not a pin.
const CLUMP = 9;
const bladeGeometry = () => {
  const parts = [];
  const root = new Color("#2C4E19");
  const tip = new Color("#5C8C30");
  for (let b = 0; b < CLUMP; b++) {
    // two segments to bend, and the top one a single triangle: the blade
    // tapers to a point anyway. 3 triangles, not the 4 a plane would cost.
    const g = new BufferGeometry();
    g.setAttribute(
      "position",
      new Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, -0.035, 0.5, 0, 0.035, 0.5, 0, 0, 1, 0], 3)
    );
    g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    const pos = g.attributes.position;
    const h = 0.6 + hash(b + 101) * 0.55;
    const lean = 0.12 + hash(b + 7) * 0.3;
    const colours = [];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setX(i, pos.getX(i) * (1 - y * 0.92)); // taper to a point
      pos.setY(i, y * h);
      pos.setZ(i, y * y * lean); // droop outward toward the tip
      const c = root.clone().lerp(tip, y);
      colours.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new Float32BufferAttribute(colours, 3));
    g.rotateY((b / CLUMP) * Math.PI * 2 + hash(b) * 0.6);
    g.translate((hash(b + 3) - 0.5) * 0.18, 0, (hash(b + 5) - 0.5) * 0.18);
    parts.push(g);
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
};

export const Grass = ({ tint }) => {
  const group = useRef();
  const time = useRef({ value: 0 });

  const mesh = useMemo(() => {
    const mat = new MeshStandardMaterial({
      vertexColors: true,
      color: tint,
      side: DoubleSide,
      roughness: 0.85,
    });
    const [tunnelIn, tunnelOut] = START_TUNNEL;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time.current;
      shader.vertexShader = `uniform float uTime;\n${GROUND_Y_GLSL}\n${shader.vertexShader}`
        // stand each tuft on the hills: lift after instancing, so the
        // tuft's own height scale doesn't scale the lift too
        .replace(
          "#include <project_vertex>",
          `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
          mvPosition.y += lift;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`
        )
        .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float lift = groundY(root.xz) - ${GROUND.toFixed(2)};
        float h = position.y;
        // slow gusts rolling down the verge, plus each blade's own flutter
        float gust = sin(uTime * 0.9 + root.z * 0.06) * 0.5 + 0.5;
        float flutter = sin(uTime * 2.3 + root.x * 0.9 + root.z * 0.4);
        float bend = (gust * 0.32 + flutter * 0.07) * h * h;
        transformed.x += bend;
        transformed.z += bend * 0.35;
        transformed.y -= bend * bend * 0.4;
        // none inside the start tunnel's hill
        if (abs(root.x) < 16.5 && root.z < ${tunnelIn.toFixed(1)} && root.z > ${tunnelOut.toFixed(1)}) transformed *= 0.0;
        // nor under the river
        if (lift + ${GROUND.toFixed(2)} < ${(WATER_Y + 0.2).toFixed(2)}) transformed *= 0.0;
        // shrink away toward the outer edge, so the field melts into the turf
        transformed *= 1.0 - smoothstep(${(ROAD_W / 2 + 38).toFixed(1)}, ${(ROAD_W / 2 + 60).toFixed(1)}, abs(root.x));`
      )
        // lit as if they were the ground: no glinting blade faces, no dark
        // backs, so the field and the bare turf beyond shade the same
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);");
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\n normal = normalize(vNormal);"
      );
    };

    // Every patch is the same layout, so it's uploaded once: one instance
    // buffer shared by six meshes. Each patch is then its own draw, so the
    // ones out of view are frustum-culled, and the far ones draw only part
    // of their (randomly ordered) instances — see useFrame.
    const geo = bladeGeometry();
    const m = new InstancedMesh(geo, mat, PER_PATCH);

    const o = new Object3D();
    const shade = new Color();
    for (let i = 0; i < PER_PATCH; i++) {
      const side = i % 2 ? 1 : -1;
      // even cover from the tarmac out onto the hills
      const out = ROAD_W / 2 + 0.25 + hash(i * 3 + 1) * 60;
      const x = side * out;
      const z = -hash(i * 3 + 2) * PATCH;
      const h = 0.22 + hash(i * 7 + 5) * 0.2; // kept short, like a mown verge
      const tone = 0.85 + hash(i * 11 + 3) * 0.2;
      shade.setRGB(tone * (0.8 + hash(i + 9) * 0.15), tone, tone * 0.7);
      o.position.set(x, GROUND, z);
      o.rotation.set((hash(i + 13) - 0.5) * 0.3, hash(i * 5) * Math.PI, 0);
      o.scale.set(1.8, h, 1.8); // wide, low tufts knit into a lawn
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, shade);
    }
    m.computeBoundingSphere();
    m.boundingSphere.radius += 20; // the shader lifts blades onto the hills
    return Array.from({ length: PATCHES }, (_, p) => {
      const patch = p ? new InstancedMesh(geo, mat, PER_PATCH) : m;
      patch.instanceMatrix = m.instanceMatrix;
      patch.instanceColor = m.instanceColor;
      patch.boundingSphere = m.boundingSphere;
      patch.position.z = -p * PATCH;
      patch.userData.noCast = true; // blades in the shadow pass cost more than they show
      patch.receiveShadow = true;
      patch.layers.set(GRASS_LAYER);
      return patch;
    });
  }, [tint]);

  useFrame((state) => {
    time.current.value = state.clock.elapsedTime;
    const carZ = zAt(drive.progress);
    const base = Math.ceil((carZ + 40) / PATCH) * PATCH;
    group.current.position.z = base;
    // Far patches draw a random subset, thinning about as fast as a tuft
    // shrinks on screen, so the field looks equally dense all the way out
    // while the triangle count falls. A patch wholly behind the camera
    // draws nothing at all.
    const cam = state.camera.position.z;
    mesh.forEach((patch, p) => {
      const near = base - p * PATCH;
      patch.visible = near - PATCH < cam;
      const d = Math.max(0, cam - near);
      patch.count = Math.round(PER_PATCH * Math.min(1, 22 / Math.max(d, 1) + 0.12));
    });
  });

  return (
    <group ref={group}>
      {mesh.map((patch, p) => (
        <primitive key={p} object={patch} />
      ))}
    </group>
  );
};

// ── Trees: scanned Poly Haven models, decimated for the web ─────
// A file holding several props side by side (the fir saplings)
// gives one variant per top-level node; each is re-centred on its own base.
const useVariants = (file, sizeOf) => {
  const { scene } = useGLTF(pub(`models/nature/${file}.glb`));
  return useMemo(() => {
    const nodes = scene.children.length > 1 ? scene.children : [scene];
    return nodes.map((node) => {
      const o = node.clone(true);
      o.position.set(0, 0, 0);
      // blended leaves sort badly and cast no shadow; cut them out instead
      o.traverse((m) => {
        if (m.isMesh && m.material.transparent) {
          m.material = m.material.clone();
          m.material.transparent = false;
          m.material.alphaTest = 0.5;
          m.material.depthWrite = true;
        }
      });
      const holder = new Object3D();
      holder.add(o);
      holder.updateMatrixWorld(true);
      const box = new Box3().setFromObject(holder);
      const size = box.getSize(new Vector3());
      const centre = box.getCenter(new Vector3());
      const s = sizeOf(size);
      o.position.set(-centre.x, -box.min.y, -centre.z);
      holder.scale.setScalar(s);
      return holder;
    });
  }, [scene, sizeOf]);
};

// The far version of a tree: the same tree with a share of its leaf clusters
// (whole cards or sprigs, found by shared vertices), each grown about its own
// centre so the canopy covers what it did. Past LOD_AT the difference is
// below what the eye resolves; the triangle count is not.
const LOD_AT = 55;
const KEEP = 0.4;
const thinLeaves = (geo) => {
  const idx = geo.index.array;
  const pos = geo.attributes.position;
  const parent = new Int32Array(pos.count).map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = find(idx[t]);
    parent[find(idx[t + 1])] = a;
    parent[find(idx[t + 2])] = a;
  }
  const keep = (root) => hash(root * 0.37) < KEEP;
  const sums = new Map();
  for (let i = 0; i < pos.count; i++) {
    const r = find(i);
    if (!keep(r)) continue;
    const c = sums.get(r) || [0, 0, 0, 0];
    c[0] += pos.getX(i); c[1] += pos.getY(i); c[2] += pos.getZ(i); c[3]++;
    sums.set(r, c);
  }
  const out = geo.clone();
  const op = out.attributes.position;
  const grow = 1 / Math.sqrt(KEEP);
  for (let i = 0; i < op.count; i++) {
    const c = sums.get(find(i));
    if (!c) continue;
    const [cx, cy, cz] = [c[0] / c[3], c[1] / c[3], c[2] / c[3]];
    op.setXYZ(i, cx + (op.getX(i) - cx) * grow, cy + (op.getY(i) - cy) * grow, cz + (op.getZ(i) - cz) * grow);
  }
  const kept = [];
  for (let t = 0; t < idx.length; t += 3) if (keep(find(idx[t]))) kept.push(idx[t], idx[t + 1], idx[t + 2]);
  out.setIndex(kept);
  out.computeBoundingSphere();
  return out;
};
const withLod = (near) => {
  const far = near.clone(true);
  far.traverse((m) => {
    if (m.isMesh && m.geometry.index && /leaves|twigs/i.test(m.material.name)) m.geometry = thinLeaves(m.geometry);
  });
  return () => {
    const lod = new LOD();
    lod.addLevel(near.clone(true), 0);
    lod.addLevel(far.clone(true), LOD_AT);
    return lod;
  };
};

const treeHeight = (size) => 9 / size.y; // normalised, then varied per tree
["island_tree", "fir"].forEach((f) => useGLTF.preload(pub(`models/nature/${f}.glb`)));

const SPAN = 410;
const TREE_GAP = 13;
const TREES = Math.ceil(SPAN / TREE_GAP);

export const Trees = () => {
  const group = useRef();
  const broadNear = useVariants("island_tree", treeHeight);
  const firsNear = useVariants("fir", treeHeight);
  const broad = useMemo(() => broadNear.map(withLod), [broadNear]);
  const firs = useMemo(() => firsNear.map(withLod), [firsNear]);

  const trees = useMemo(
    () =>
      Array.from({ length: TREES }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        // three tiers: the verge, the field, and up on the hills
        const tier = hash(i + 61);
        const out = tier < 0.4 ? 12 : tier < 0.75 ? 26 : 46;
        const isFir = hash(i + 11) > 0.35;
        const pool = isFir ? firs : broad;
        return {
          obj: pool[Math.floor(hash(i + 71) * pool.length)](),
          x: side * (ROAD_W / 2 + out + hash(i) * (out > 40 ? 40 : 18)),
          z: -i * TREE_GAP - hash(i + 5) * 6,
          scale: (isFir ? 0.75 : 0.9) + hash(i + 7) * 0.55,
          yaw: hash(i + 3) * Math.PI * 2,
        };
      }),
    [broad, firs]
  );

  useFrame(() => {
    const carZ = zAt(drive.progress);
    group.current.children.forEach((t) => {
      recycle(t, TREES * TREE_GAP, carZ);
      t.position.y = groundY(t.position.x, t.position.z) - 0.15; // roots in, on any slope
      t.visible = !nearRiver(t.position.z, 3);
    });
  });

  return (
    <group ref={group}>
      {trees.map((t, i) => (
        <group key={i} position={[t.x, GROUND, t.z]} rotation={[0, t.yaw, 0]} scale={t.scale}>
          <primitive object={t.obj} />
        </group>
      ))}
    </group>
  );
};
