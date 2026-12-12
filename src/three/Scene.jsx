import React, { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { drive, subscribe } from "../driveState";
import { zAt, TRACK_LEN } from "./constants";
import {
  BOARDS,
  BOARD_LEAD,
  BOARD_X,
  BOARD_Y,
  BOARD_TILT,
  BOARD_AHEAD,
  BOARD_BEHIND,
  BOARD_FACTOR,
} from "./boards";
import { getFocus } from "../focusState";
import { useTheme } from "../themeState";
import { paletteFor } from "./palette";
import Track from "./Track";
import Car from "./Car";
import { boardLayer } from "./boards";
import Traffic from "./Traffic";
import Crossings from "./Crossings";
import { Buildings, Planes } from "./Scenery";
import { Grass, Trees } from "./Nature";
import { Benches } from "./Benches";
import { Animals } from "./Animals";
import Billboard from "./Billboard";
import Sky from "./Sky";
import Stages from "../components/Stages";
import Campaign from "../components/Campaign";
import Education from "../components/Education";
import Skills from "../components/Skills";
import About from "../components/About";
import Contact from "../components/Contact";

const CONTENT = {
  stages: <Stages />,
  campaign: <Campaign />,
  education: <Education />,
  skills: <Skills />,
  about: <About />,
  contact: <Contact />,
};

// Boards stand where their scroll spacer sits, so a board is alongside you
// exactly when its section is current. Measured, never guessed.
const useCheckpoints = () => {
  const [at, setAt] = useState({});

  useEffect(() => {
    const measure = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const next = {};
      BOARDS.forEach(({ id }) => {
        const el = document.getElementById(id);
        next[id] = el && max > 0 ? Math.min(el.offsetTop / max, 1) : 0;
      });
      setAt(next);
    };

    measure();
    const settle = setTimeout(measure, 700); // fonts and layout
    window.addEventListener("resize", measure);
    return () => {
      clearTimeout(settle);
      window.removeEventListener("resize", measure);
    };
  }, []);

  return at;
};

// Chase camera. Lerped rather than pinned, so hard scroll flicks read as the
// camera catching up rather than the whole world teleporting.
// far enough that the board's full height fits the viewport, not just its width
const FOCUS_DIST = 3 * BOARD_FACTOR; // scales with the face
const FOCUS_RISE = 0.3 * BOARD_FACTOR;

const CameraRig = ({ at }) => {
  const { camera } = useThree();
  // the main view sees every layer; only the mirrors leave some out
  useEffect(() => camera.layers.enableAll(), [camera]);

  useFrame((state, dt) => {
    const ease = (cur, to, k) => cur + (to - cur) * Math.min(dt * k, 1);

    // pulled in on a board: sit on its normal, square to the face
    const id = getFocus();
    const board = id && BOARDS.find((b) => b.id === id);
    if (board && at[id] !== undefined) {
      const bx = board.side * BOARD_X;
      const bz = -at[id] * TRACK_LEN - BOARD_LEAD;
      const nx = -board.side * Math.sin(BOARD_TILT);
      const nz = Math.cos(BOARD_TILT);

      camera.position.x = ease(camera.position.x, bx + nx * FOCUS_DIST, 3.2);
      // translate camera and target together by the same amount: the board
      // drops clear of the fixed nav without the face tilting off square
      camera.position.y = ease(camera.position.y, BOARD_Y + FOCUS_RISE, 3.2);
      camera.position.z = ease(camera.position.z, bz + nz * FOCUS_DIST, 3.2);
      camera.lookAt(bx, BOARD_Y + FOCUS_RISE, bz);
      camera.fov = ease(camera.fov, 46, 3);
      camera.updateProjectionMatrix();
      return;
    }

    const throttle = drive.speed / 240;
    const t = state.clock.elapsedTime;
    const x = drive.x;
    const z = zAt(drive.progress);
    const shake = throttle * 0.07 + drive.shake * 0.6;

    // first person: the car places the camera itself, in step with its own
    // movement (see Car)
    if (drive.fpp) return;

    camera.position.x = ease(
      camera.position.x,
      x * 0.55 + Math.sin(t * 30) * shake,
      6
    );
    camera.position.y = ease(
      camera.position.y,
      7 + Math.cos(t * 26) * shake,
      6
    );
    // Rigid, not eased. An eased follow lags by roughly speed/k, so the gap to
    // the car grew while accelerating and snapped shut when you let go — which
    // is the zoom you could see. Lateral and vertical stay eased; only the
    // distance down the road has to be constant.
    camera.position.z = z + 19;

    // look well down the road, not at the car — keeps the car small and low
    // in frame instead of blocking the centre where the boards stand
    camera.lookAt(x * 0.5, 0.4, z - 30);

    // Fixed FOV. Widening it with speed read as the whole scene zooming out
    // while driving. Still eased rather than assigned, so it returns smoothly
    // from the 46 used in focus mode.
    camera.fov = ease(camera.fov, 55, 3);
    camera.updateProjectionMatrix();
  });

  return null;
};

// A board is only mounted while you're near it: visible from a way back as you
// approach, gone shortly after you pass. Keeps five boards' worth of DOM off
// the page, and means they arrive out of the dark instead of hanging there
// from the first frame.

// Mount a little wider than the fade band so a board is always already at
// opacity 0 by the time it appears or disappears.
// The key light rides with the car — a fixed shadow camera only covers a
// 140-unit box, so parked at the origin its shadows would end mid-drive.
const SunRig = ({ pal }) => {
  const light = useRef();
  const target = useRef();

  useFrame(() => {
    if (!light.current || !target.current) return;
    const z = zAt(drive.progress);
    const [ox, oy, oz] = pal.key.position;
    light.current.position.set(ox, oy, z + oz);
    target.current.position.set(0, 0, z - 20);
    target.current.updateMatrixWorld();
    light.current.target = target.current;
  });

  return (
    <>
      <directionalLight
        ref={light}
        castShadow
        intensity={pal.key.intensity}
        color={pal.key.color}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-camera-near={1}
        shadow-camera-far={220}
        shadow-bias={-0.0005}
      />
      <object3D ref={target} />
    </>
  );
};

// Flags every opaque mesh to cast and receive. Traversal instead of a prop on
// each of ~60 meshes; throttled, and skips transparent materials — a shadow
// pass ignores alpha, so the headlight beam cones would cast giant wedges.
const ShadowFlags = () => {
  const { scene } = useThree();
  const n = useRef(0);

  useFrame(() => {
    if (n.current++ % 90) return; // once every ~1.5s catches late mounts
    scene.traverse((o) => {
      if (o.isMesh && !o.material?.transparent) {
        o.castShadow = !o.userData.noCast;
        o.receiveShadow = true;
      }
    });
  });

  return null;
};

const Boards = ({ at, pal }) => {
  const [near, setNear] = useState({});

  useEffect(
    () =>
      subscribe((d) => {
        setNear((prev) => {
          const next = {};
          let changed = false;
          BOARDS.forEach(({ id }) => {
            const a = at[id];
            const on =
              getFocus() === id ||
              (a !== undefined &&
                d.progress > a - BOARD_AHEAD - 0.01 &&
                d.progress < a + BOARD_BEHIND + 0.01);
            next[id] = on;
            if (prev[id] !== on) changed = true;
          });
          return changed ? next : prev;
        });
      }),
    [at]
  );

  return (
    <>
      {BOARDS.filter(({ id }) => near[id]).map(({ id, side }) => (
        <Billboard
          key={id}
          id={id}
          at={-(at[id] ?? 0) * TRACK_LEN - BOARD_LEAD}
          anchor={at[id] ?? 0}
          side={side}
          pal={pal}
        >
          {CONTENT[id]}
        </Billboard>
      ))}
    </>
  );
};

const Scene = () => {
  const at = useCheckpoints();
  const theme = useTheme();
  const pal = paletteFor(theme);

  return (
    <div className="scene">
    <Canvas
      dpr={[1, 1.5]}
      shadows
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ fov: 55, near: 0.1, far: 700, position: [0, 7, 19] }}
    >
      <color attach="background" args={[pal.sky]} />
      <fog attach="fog" args={pal.fog} />

      {/* night: cool moonlight and headlights do the work. day: a warm low
          sun and enough fill that nothing needs its lamps on. */}
      <ambientLight intensity={pal.ambient.intensity} color={pal.ambient.color} />
      <SunRig pal={pal} />
      {/* sky-vs-ground bounce: without it every roadside object at night is a
          flat black silhouette, however bright the headlights are */}
      <hemisphereLight
        args={[pal.hemi.sky, pal.hemi.ground, pal.hemi.intensity]}
      />

      {/* moon and stars, or sun and drifting cloud */}
      <Sky night={theme === "night"} />

      <Suspense fallback={null}>
        <Track pal={pal} />
        <Car pal={pal} />
        <Boards at={at} pal={pal} />
        <Crossings />
      </Suspense>
      {/* model files stream in on their own, never holding up the road */}
      <Suspense fallback={null}>
        <Traffic />
      </Suspense>
      <Suspense fallback={null}>
        <Grass tint={pal.grassTint} />
        <Trees />
        <Benches />
      </Suspense>
      {/* real sky light for reflections on paint and glass, by day only */}
      {theme === "day" && (
        <Suspense fallback={null}>
          <Environment files={`${process.env.PUBLIC_URL}/hdri/day.hdr`} />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <Buildings night={theme === "night"} />
        <Planes night={theme === "night"} />
      </Suspense>
      <Suspense fallback={null}>
        <Animals />
      </Suspense>

      <ShadowFlags />
      <CameraRig at={at} />
      </Canvas>
      {/* billboard faces render here, above the canvas (see boards.js) */}
      <div className="board-layer" ref={(el) => (boardLayer.current = el)} />
    </div>
  );
};

export default Scene;
