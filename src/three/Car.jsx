import React, { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide } from "three";
import { drive } from "../driveState";
import { zAt } from "./constants";

const WHEELS = [
  [-0.98, -1.4],
  [0.98, -1.4],
  [-0.98, 1.5],
  [0.98, 1.5],
];

// Position is driven straight from scroll — no simulation. The car's job is
// to be exactly where the page says it is; the cones react to it.
const Car = ({ pal }) => {
  const body = useRef();
  const visual = useRef();
  const wheels = useRef([]);
  const steered = useRef([]);
  const bounce = useRef(0);
  const tailMats = useRef([]);
  const glowMat = useRef();
  const flame = useRef();
  const prevAbs = useRef(0);
  const brakeGlow = useRef(0);
  const beam = useRef();
  const beamTarget = useRef();

  // Spotlights aim at a target object, not a direction. This has to re-run
  // whenever the lamps mount — they unmount in daylight, so a [] dependency
  // leaves the beam pointing at the world origin after a theme switch.
  useEffect(() => {
    if (beam.current && beamTarget.current) {
      beam.current.target = beamTarget.current;
    }
  }, [pal.headlights]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const throttle = drive.speed / 240;
    const x = drive.x;

    if (body.current) {
      body.current.position.set(x, 0.55, zAt(drive.progress));
      // Negated: in three, a POSITIVE rotation about Y swings the forward
      // vector (0,0,-1) toward -X, i.e. left. heading is positive for a right
      // turn, so using it directly pointed the car away from where it was
      // actually travelling — which is what read as a wobble.
      body.current.rotation.y = -drive.heading;
    }

    if (visual.current) {
      // suspension chatter, scaled by speed and eased so it settles
      const target = Math.sin(t * 22) * throttle * 0.07;
      bounce.current += (target - bounce.current) * Math.min(dt * 14, 1);
      visual.current.position.y = bounce.current;
      // A slight lean into the turn, pitch back under acceleration. Kept small
      // — at 0.11 the roll was the loudest part of a turn. Yaw lives on the
      // body group; doubling it here would twist the car off its own line.
      visual.current.rotation.z = drive.steer * 0.05;
      visual.current.rotation.x = -throttle * 0.035;
    }

    const spin = throttle * dt * 26;
    wheels.current.forEach((w) => {
      if (w) w.rotation.y -= spin;
    });

    // front wheels point where you're steering
    const angle = -drive.steer * 0.45; // same sign convention as the body
    steered.current.forEach((g) => {
      if (g) g.rotation.y = angle;
    });

    // tail lamps behave like a car's: bright red under braking, white in
    // reverse, dim red otherwise
    const abs = Math.abs(drive.vel);
    const decel = (prevAbs.current - abs) / Math.max(dt, 1e-4);
    prevAbs.current = abs;
    const braking = decel > 5 && abs > 1 ? 1 : 0;
    brakeGlow.current += (braking - brakeGlow.current) * Math.min(dt * 9, 1);
    const reversing = drive.vel < -1.5;
    tailMats.current.forEach((m) => {
      if (!m) return;
      if (reversing) m.color.set("#FFFFFF");
      else m.color.set(brakeGlow.current > 0.4 ? "#FF1430" : "#B22643");
    });

    // turbo: the underglow burns gold and flames flicker from the exhaust
    if (glowMat.current) {
      glowMat.current.color.set(drive.turbo ? "#FFB347" : "#4CC9F0");
      glowMat.current.opacity = drive.turbo ? 0.42 : 0.16;
    }
    if (flame.current) {
      const on = drive.turbo && throttle > 0.15;
      flame.current.visible = on;
      if (on) {
        const flicker = 0.7 + Math.sin(t * 43) * 0.3;
        flame.current.scale.set(flicker, flicker, 0.7 + throttle * flicker);
      }
    }
  });

  return (
    <group ref={body} position={[0, 0.55, 0]}>
      <group ref={visual}>
        {/* sill / lower body */}
        <mesh position={[0, -0.12, 0]}>
          <boxGeometry args={[1.94, 0.3, 4.3]} />
          <meshStandardMaterial color={pal.bodyDark} metalness={0.5} roughness={0.4} />
        </mesh>

        {/* main body */}
        <mesh position={[0, 0.14, 0]}>
          <boxGeometry args={[2.02, 0.42, 4.24]} />
          <meshStandardMaterial color={pal.body} metalness={0.55} roughness={0.28} />
        </mesh>

        {/* shoulder — narrower slab above the body fakes a curved flank */}
        <mesh position={[0, 0.42, -0.05]}>
          <boxGeometry args={[1.86, 0.22, 3.9]} />
          <meshStandardMaterial color={pal.body} metalness={0.6} roughness={0.25} />
        </mesh>

        {/* bonnet, dropped toward the nose */}
        <mesh position={[0, 0.5, -1.42]} rotation={[0.06, 0, 0]}>
          <boxGeometry args={[1.78, 0.16, 1.35]} />
          <meshStandardMaterial color={pal.body} metalness={0.6} roughness={0.25} />
        </mesh>

        {/* greenhouse */}
        <mesh position={[0, 0.76, 0.12]}>
          <boxGeometry args={[1.6, 0.5, 1.85]} />
          <meshStandardMaterial color={pal.glass} metalness={0.35} roughness={0.12} />
        </mesh>
        <mesh position={[0, 1.03, 0.12]}>
          <boxGeometry args={[1.52, 0.1, 1.7]} />
          <meshStandardMaterial color={pal.body} metalness={0.6} roughness={0.28} />
        </mesh>

        {/* raked screens front and rear */}
        <mesh position={[0, 0.72, -0.86]} rotation={[-0.62, 0, 0]}>
          <boxGeometry args={[1.56, 0.72, 0.08]} />
          <meshStandardMaterial color={pal.glass} metalness={0.5} roughness={0.08} />
        </mesh>
        <mesh position={[0, 0.74, 1.06]} rotation={[0.72, 0, 0]}>
          <boxGeometry args={[1.5, 0.62, 0.08]} />
          <meshStandardMaterial color={pal.glass} metalness={0.5} roughness={0.08} />
        </mesh>

        {/* radiator grille and plate */}
        <mesh position={[0, 0.12, -2.13]}>
          <boxGeometry args={[1.22, 0.22, 0.08]} />
          <meshStandardMaterial color={pal.trim} roughness={0.5} metalness={0.5} />
        </mesh>
        <mesh position={[0, -0.14, -2.16]}>
          <boxGeometry args={[0.6, 0.16, 0.05]} />
          <meshStandardMaterial color="#D9D6CC" roughness={0.7} />
        </mesh>

        {/* side glass, inset from the body so it reads as a window */}
        {[-0.79, 0.79].map((sx) => (
          <mesh key={`w${sx}`} position={[sx, 0.78, 0.12]}>
            <boxGeometry args={[0.04, 0.34, 1.66]} />
            <meshStandardMaterial
              color={pal.glass}
              metalness={0.55}
              roughness={0.1}
            />
          </mesh>
        ))}

        {/* door shut line */}
        {[-1.02, 1.02].map((sx) => (
          <mesh key={`d${sx}`} position={[sx, 0.16, 0.35]}>
            <boxGeometry args={[0.02, 0.36, 0.03]} />
            <meshStandardMaterial color={pal.trim} roughness={0.9} />
          </mesh>
        ))}

        {/* bumpers */}
        {[-2.16, 2.16].map((z) => (
          <mesh key={z} position={[0, -0.02, z]}>
            <boxGeometry args={[1.98, 0.28, 0.22]} />
            <meshStandardMaterial color={pal.trim} roughness={0.7} />
          </mesh>
        ))}

        {/* wheel arches */}
        {WHEELS.map(([wx, wz], i) => (
          <mesh key={`arch${i}`} position={[wx * 1.02, -0.1, wz]}>
            <boxGeometry args={[0.16, 0.62, 1.16]} />
            <meshStandardMaterial color={pal.trim} roughness={0.85} />
          </mesh>
        ))}

        {/* mirrors */}
        {[-1.08, 1.08].map((mx) => (
          <mesh key={mx} position={[mx, 0.62, -0.62]}>
            <boxGeometry args={[0.22, 0.12, 0.16]} />
            <meshStandardMaterial color={pal.trim} roughness={0.6} />
          </mesh>
        ))}

        {/* exhaust */}
        <mesh position={[0.62, -0.2, 2.24]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.22, 10]} />
          <meshStandardMaterial color="#5A5A66" metalness={0.9} roughness={0.35} />
        </mesh>

        {/* head and tail lamps */}
        {[-0.66, 0.66].map((lx) => (
          <mesh key={`h${lx}`} position={[lx, 0.2, -2.2]}>
            <boxGeometry args={[0.46, 0.2, 0.1]} />
            <meshBasicMaterial color={pal.headlights ? "#FFF3C4" : "#8E8A79"} />
          </mesh>
        ))}
        {[-0.66, 0.66].map((lx, i) => (
          <mesh key={`t${lx}`} position={[lx, 0.24, 2.2]}>
            <boxGeometry args={[0.44, 0.16, 0.1]} />
            <meshBasicMaterial
              ref={(el) => (tailMats.current[i] = el)}
              color="#B22643"
            />
          </mesh>
        ))}

        {/* visible beams — open cones, apex at the lamps, flaring down the road */}
        {pal.headlights &&
          [-0.66, 0.66].map((lx) => (
          <mesh
            key={`beam${lx}`}
            position={[lx, 0.1, -5.4]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <coneGeometry args={[0.95, 6.2, 18, 1, true]} />
            <meshBasicMaterial
              color="#FFE9A8"
              transparent
              opacity={0.028}
              side={DoubleSide}
              depthWrite={false}
            />
            </mesh>
          ))}

        {/* night only: fill from the camera side (the headlights point away
            from us, so without it the car reads as a black slab from behind)
            and the beam that actually falls on the road */}
        {pal.headlights && (
          <>
            {/* tight enough to graze the bodywork only — at distance 13 it
                pooled on the tarmac behind, lighting the car from the back */}
            <pointLight
              position={[0, 2.2, 2.4]}
              intensity={7}
              distance={6}
              decay={1.4}
              color="#C2CCFF"
            />
            <spotLight
              ref={beam}
              position={[0, 0.35, -2.1]}
              angle={0.68}
              penumbra={0.5}
              intensity={190}
              distance={120}
              decay={0.9}
              color="#FFE7B0"
            />
            <object3D ref={beamTarget} position={[0, -0.5, -22]} />
          </>
        )}

        {/* Two nested groups on purpose: the outer one yaws for steering, the
            inner lays the cylinder on its side. Putting both rotations on one
            node composes them in the wrong order and the wheel ends up askew. */}
        {WHEELS.map(([wx, wz], i) => (
          <group
            key={i}
            position={[wx, -0.26, wz]}
            ref={(el) => {
              if (i < 2) steered.current[i] = el; // front axle only
            }}
          >
            <group rotation={[0, 0, Math.PI / 2]}>
              <mesh ref={(el) => (wheels.current[i] = el)}>
                <cylinderGeometry args={[0.44, 0.44, 0.32, 18]} />
                <meshStandardMaterial color="#0B0910" roughness={0.95} />
              </mesh>
              <mesh position={[0, 0.17, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 0.04, 14]} />
                <meshStandardMaterial
                  color="#8A8798"
                  metalness={0.9}
                  roughness={0.3}
                />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
};

export default Car;
