import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CustomBlending, OneMinusSrcAlphaFactor, ShaderMaterial, ZeroFactor } from "three";
import { Html } from "@react-three/drei";
import { drive } from "../driveState";
import {
  BOARD_X,
  BOARD_Y,
  BOARD_TILT,
  BOARD_FACTOR,
  BOARD_AHEAD,
  BOARD_BEHIND,
  BOARD_FADE,
  FACE_H,
  GROUND,
  boardLayer,
  boardHoles,
} from "./boards";
import { concrete } from "./textures";
import { getFocus, setFocus, subscribeFocus } from "../focusState";
import { blip } from "../sfx";

// Anything the visitor might be clicking on its own terms.
const INTERACTIVE = "button, a, input, textarea, select, label";

// The column runs from the ground up to just inside the bottom of the face.
// The 1.5 of overlap is hidden behind the face (which stands in front of the
// post), so the joint is seamless without pixel-matching anything.
const POST_TOP = BOARD_Y - FACE_H / 2 + 1.5;
const POST_H = POST_TOP - GROUND;
const POST_CY = (POST_TOP + GROUND) / 2 - BOARD_Y;

const PLINTH_H = 1.2;
const PLINTH_CY = GROUND + PLINTH_H / 2 - BOARD_Y;
const SHADOW_Y = GROUND + 0.03 - BOARD_Y;

const ramp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// The face's hole in the canvas: scales what's already drawn (colour and
// alpha, premultiplied) by 1 - fade, so the DOM face behind shows through
// exactly as much as the board has faded in — a true crossfade to the sky.
// drei's occlude="blending" is the same idea, but sizes its hole once and
// can't fade.
const holeMaterial = () =>
  new ShaderMaterial({
    uniforms: { uFade: { value: 0 }, uOn: boardHoles },
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader:
      "uniform float uFade; uniform float uOn; void main() { if (uOn < 0.5) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, uFade); }",
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: ZeroFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });
// px of DOM → world units under <Html transform distanceFactor> (drei's ratio)
const PX = BOARD_FACTOR / 400;
// face plane, in front of the post (whose front face is at z 1.45), so the
// post's top tucks behind the face instead of covering it
const FACE_Z = 1.5;

const Billboard = ({ id, at, anchor, side, pal, children }) => {
  const [focused, setFocused] = useState(getFocus() === id);
  const wrap = useRef();
  const shadowMat = useRef();
  const plinthMat = useRef();
  const postMat = useRef();
  const hole = useRef();
  const holeMat = useMemo(holeMaterial, []);

  useEffect(() => subscribeFocus((f) => setFocused(f === id)), [id]);

  // Opacity is a function of how far past the anchor you are, written straight
  // to the node each frame. Timing a fade against mount/unmount was fragile —
  // the state machine thrashed and the board snapped to 0 before it ever got
  // the leaving class. This cannot get out of step: at the edges of the mount
  // window the value is already 0, so mounting is invisible either way.
  useFrame(() => {
    if (!wrap.current) return;
    const d = drive.progress - anchor;
    const o = focused
      ? 1
      : ramp((d + BOARD_AHEAD) / BOARD_FADE) *
        ramp((BOARD_BEHIND - d) / BOARD_FADE);
    // the face itself stays solid; the hole in the canvas does the fading
    wrap.current.style.opacity = o > 0 ? "1" : "0";
    holeMat.uniforms.uFade.value = o;
    // sized from the live face every frame: pages differ in height
    hole.current.scale.set(wrap.current.offsetWidth * PX, wrap.current.offsetHeight * PX, 1);

    // the post, plinth and contact shadow are meshes, not DOM — fade them by
    // the same factor or the furniture pops while the face dissolves
    if (postMat.current) postMat.current.opacity = o;
    if (plinthMat.current) plinthMat.current.opacity = o;
    if (shadowMat.current) shadowMat.current.opacity = pal.shadow * o;
  });

  const onClick = (e) => {
    if (focused) return; // already in — the exit bar handles leaving
    if (e.target.closest(INTERACTIVE)) return; // let the control do its job
    setFocus(id);
    blip(820);
  };

  return (
    <group
      position={[side * BOARD_X, BOARD_Y, at]}
      rotation={[0, -side * BOARD_TILT, 0]}
    >
      {/* contact shadow, so the footing reads as sitting on the ground */}
      <mesh position={[0, SHADOW_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[11, 11]} />
        <meshBasicMaterial
          ref={shadowMat}
          color="#0B0914"
          transparent
          opacity={pal.shadow}
        />
      </mesh>

      {/* footing */}
      <mesh position={[0, PLINTH_CY, 0]}>
        <boxGeometry args={[5, PLINTH_H, 5]} />
        <meshStandardMaterial
          ref={plinthMat}
          color={pal.plinth}
          map={concrete(2, 1)}
          roughness={0.9}
          emissive="#15122A"
          transparent
        />
      </mesh>

      {/* the column — light enough to read against the ground at night, or it
          just looks like the board is hovering over a void */}
      <mesh position={[0, POST_CY, 0]}>
        <boxGeometry args={[2.9, POST_H, 2.9]} />
        <meshStandardMaterial
          ref={postMat}
          color={pal.post}
          map={concrete(1, 4)}
          roughness={0.7}
          metalness={0.2}
          emissive="#1B1733"
          transparent
        />
      </mesh>

      <mesh ref={hole} position={[0, 0, FACE_Z]} material={holeMat} renderOrder={1}>
        <planeGeometry />
      </mesh>
      <Html
        transform
        distanceFactor={BOARD_FACTOR}
        position={[0, 0, FACE_Z]}
        zIndexRange={[8, 0]}
        pointerEvents="auto"
        portal={boardLayer}
      >
        <div
          ref={wrap}
          className={`board-wrap${focused ? " is-focused" : ""}`}
          onClick={onClick}
        >
          {children}

          {!focused && (
            <span className="board-hint" aria-hidden="true">
              ⤢ Click to inspect
            </span>
          )}
        </div>
      </Html>
    </group>
  );
};

export default Billboard;
