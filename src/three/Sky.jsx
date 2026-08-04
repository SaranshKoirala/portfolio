import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Shape,
  SRGBColorSpace,
} from "three";

// Deterministic scatter — Math.random() would reshuffle the sky on remount.
const hash = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const texture = (size, draw) => {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
};

// Lit from the upper left, with maria and craters shaded rather than drawn as
// hard circles — a flat disc reads as a sticker.
const moonTexture = () =>
  texture(512, (ctx, s) => {
    const r = s / 2;
    ctx.clearRect(0, 0, s, s);

    const body = ctx.createRadialGradient(r * 0.72, r * 0.68, r * 0.1, r, r, r);
    body.addColorStop(0, "#FFFDF4");
    body.addColorStop(0.55, "#E8E6DC");
    body.addColorStop(0.88, "#BFBDB4");
    body.addColorStop(1, "#9E9C95");
    ctx.beginPath();
    ctx.arc(r, r, r * 0.97, 0, Math.PI * 2);
    ctx.fillStyle = body;
    ctx.fill();

    // maria — big soft dark plains
    ctx.globalAlpha = 0.16;
    [
      [0.62, 0.42, 0.26],
      [0.42, 0.62, 0.2],
      [0.68, 0.66, 0.14],
    ].forEach(([x, y, rad]) => {
      const g = ctx.createRadialGradient(x * s, y * s, 0, x * s, y * s, rad * s);
      g.addColorStop(0, "#6F6C66");
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x * s, y * s, rad * s, 0, Math.PI * 2);
      ctx.fill();
    });

    // craters, each with a lit rim and a shaded floor
    ctx.globalAlpha = 1;
    for (let i = 0; i < 26; i++) {
      const a = hash(i) * Math.PI * 2;
      const d = Math.sqrt(hash(i + 40)) * r * 0.86;
      const cx = r + Math.cos(a) * d;
      const cy = r + Math.sin(a) * d;
      const rad = (2 + hash(i + 80) * 16) * (s / 512);
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = "#8B8880";
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = rad * 0.22;
      ctx.beginPath();
      ctx.arc(cx - rad * 0.12, cy - rad * 0.12, rad, 0.6, 2.6);
      ctx.stroke();
    }

    // soften the limb so it isn't a cut-out
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-in";
    const mask = ctx.createRadialGradient(r, r, r * 0.9, r, r, r);
    mask.addColorStop(0, "#000");
    mask.addColorStop(1, "transparent");
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, s, s);
  });

const glowTexture = (inner, outer) =>
  texture(256, (ctx, s) => {
    const r = s / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.42, outer);
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

// Overlapping soft lobes, denser and flat-bottomed — a single blob reads as a
// smudge rather than cumulus.
const cloudTexture = () =>
  texture(512, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const puff = (x, y, rad, alpha) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(255,255,255,${alpha})`);
      g.addColorStop(0.55, `rgba(255,255,255,${alpha * 0.7})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    };
    [
      [0.3, 0.58, 0.19, 1],
      [0.46, 0.46, 0.25, 1],
      [0.62, 0.54, 0.2, 1],
      [0.75, 0.62, 0.15, 0.95],
      [0.22, 0.64, 0.13, 0.9],
      [0.54, 0.66, 0.18, 1],
    ].forEach(([x, y, r, a]) => puff(x * s, y * s, r * s, a));

    // shaded base — a cloud lit only from above reads as a smudge
    ctx.globalCompositeOperation = "source-atop";
    const base = ctx.createLinearGradient(0, s * 0.5, 0, s * 0.82);
    base.addColorStop(0, "rgba(255,255,255,0)");
    base.addColorStop(1, "rgba(150,168,196,0.5)");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = "source-over";
  });

const sunTexture = () =>
  texture(256, (ctx, s) => {
    const r = s / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.4, "#FFF8D8");
    g.addColorStop(0.58, "#FFE9A0");
    g.addColorStop(0.68, "rgba(255,216,124,0.35)");
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

// ─── SKY SECRETS ────────────────────────────────────────────────────────────
// Honk three times (or click the moon / sun) and the sky answers: a meteor
// shower at night, a rainbow over the road by day.
const METEORS = 7;

const Meteors = ({ since }) => {
  const group = useRef();

  useFrame(() => {
    if (!group.current) return;
    const t = (performance.now() - since) / 1000;
    group.current.children.forEach((m, i) => {
      const t0 = i * 0.35; // staggered starts
      const life = t - t0;
      const on = life > 0 && life < 1.1;
      m.visible = on;
      if (!on) return;
      const k = life / 1.1;
      m.position.set(
        -280 + hash(i + since) * 520 + k * 190,
        200 - hash(i * 3 + 1) * 60 - k * 150,
        -320 - hash(i * 7 + 2) * 120
      );
      m.material.opacity = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
    });
  });

  return (
    <group ref={group}>
      {Array.from({ length: METEORS }, (_, i) => (
        <mesh key={i} rotation={[0, 0, -0.66]} visible={false}>
          <planeGeometry args={[38, 1.5]} />
          <meshBasicMaterial
            color="#EAF2FF"
            transparent
            opacity={0}
            blending={AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      ))}
    </group>
  );
};

// Day secret: a flock crossing the sky, wings flapping out of phase. A
// rainbow was tried first and cut — birds belong to this world's vocabulary
// (trees, mountains, weather) in a way a spectrum arc didn't.
const BIRDS = 9;

// Distant birds, done the way distant birds actually read: small, two-panel
// wings with a bend at the wrist forming the classic shallow "M", and flap
// that comes in bursts with glides between — constant maximum flapping is
// what made the last version look like bats.
const innerWing = (() => {
  const sh = new Shape();
  sh.moveTo(0, 0);
  sh.lineTo(0.52, 0.09);
  sh.lineTo(0.54, 0.0);
  sh.lineTo(0.03, -0.06);
  sh.closePath();
  return sh;
})();

const outerWing = (() => {
  const sh = new Shape();
  sh.moveTo(0, 0);
  sh.quadraticCurveTo(0.3, 0.1, 0.52, 0.02);
  sh.quadraticCurveTo(0.28, -0.04, 0.03, -0.07);
  sh.closePath();
  return sh;
})();

const Birds = ({ since }) => {
  const group = useRef();

  useFrame(() => {
    if (!group.current) return;
    const t = (performance.now() - since) / 1000;
    group.current.children.forEach((b, i) => {
      const t0 = i * 0.3;
      const life = t - t0;
      const on = life > 0 && life < 9;
      b.visible = on;
      if (!on) return;
      const k = life / 9;
      // in front of the whole cloud deck (planes from z -200), below its mass
      b.position.set(
        -170 + k * 340 + hash(i + 40) * 26,
        26 + hash(i * 5 + 9) * 18 + Math.sin(life * 1.6 + i) * 2.5,
        -140 - hash(i * 3 + 4) * 45
      );

      // flap in bursts, glide between — the glide is what sells "bird"
      const burst = Math.max(0, Math.sin(life * 0.9 + i * 1.3));
      const amp = 0.14 + 0.5 * burst;
      const ph = Math.sin(life * 9 + i * 1.9);
      const flap = Math.sign(ph) * Math.pow(Math.abs(ph), 0.65) * amp;

      for (const w of [b.children[2], b.children[3]]) {
        w.rotation.z = 0.14 + flap; // shoulder
        w.children[1].rotation.z = 0.1 + flap * 0.7; // wrist folds further
      }
      b.rotation.z = Math.cos(life * 1.6 + i) * 0.06;
    });
  });

  return (
    <group ref={group}>
      {Array.from({ length: BIRDS }, (_, i) => {
        const size = 1.7 + hash(i + 61) * 0.9;
        return (
          <group key={i} visible={false}>
            <mesh rotation={[0, 0, -Math.PI / 2]} position={[0, -0.02, 0]}>
              <coneGeometry args={[size * 0.06, size * 0.42, 5]} />
              <meshBasicMaterial color="#2E2B38" fog={false} />
            </mesh>
            <mesh position={[size * 0.24, size * 0.02, 0]}>
              <sphereGeometry args={[size * 0.055, 5, 5]} />
              <meshBasicMaterial color="#2E2B38" fog={false} />
            </mesh>
            {/* wings: inner panel from the shoulder, outer folds at the wrist */}
            {[-1, 1].map((side) => (
              <group
                key={side}
                position={[side * size * 0.03, 0, 0]}
                scale={[side, 1, 1]}
              >
                <mesh scale={[size, size, 1]}>
                  <shapeGeometry args={[innerWing]} />
                  <meshBasicMaterial color="#2E2B38" side={2} fog={false} />
                </mesh>
                <group position={[size * 0.52, size * 0.06, 0]}>
                  <mesh scale={[size, size, 1]}>
                    <shapeGeometry args={[outerWing]} />
                    <meshBasicMaterial color="#2E2B38" side={2} fog={false} />
                  </mesh>
                </group>
              </group>
            ))}
          </group>
        );
      })}
    </group>
  );
};

const STARS = 520;

const Stars = () => {
  const material = useRef();

  const geometry = useMemo(() => {
    const pos = new Float32Array(STARS * 3);
    for (let i = 0; i < STARS; i++) {
      pos[i * 3] = (hash(i) - 0.5) * 900;
      pos[i * 3 + 1] = 40 + hash(i + 17) * 260;
      pos[i * 3 + 2] = -120 - hash(i + 31) * 420;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    return g;
  }, []);

  // a slow collective shimmer, cheaper than per-star twinkling
  useFrame((state) => {
    if (material.current) {
      material.current.opacity =
        0.75 + Math.sin(state.clock.elapsedTime * 0.7) * 0.12;
    }
  });

  return (
    <points geometry={geometry}>
      <pointsMaterial
        ref={material}
        size={1.5}
        sizeAttenuation
        color="#FFFFFF"
        transparent
        opacity={0.8}
        depthWrite={false}
        fog={false}
      />
    </points>
  );
};

const CLOUDS = [
  [-140, 58, -260, 110],
  [80, 74, -300, 140],
  [-30, 46, -200, 82],
  [190, 54, -240, 96],
  [-240, 82, -340, 158],
  [260, 66, -280, 120],
];

const Clouds = () => {
  const map = useMemo(cloudTexture, []);
  const group = useRef();

  useFrame((_, dt) => {
    if (!group.current) return;
    group.current.children.forEach((c, i) => {
      c.position.x += dt * (0.6 + (i % 3) * 0.35); // slow, uneven drift
      if (c.position.x > 460) c.position.x = -460;
    });
  });

  return (
    <group ref={group}>
      {CLOUDS.map(([x, y, z, w], i) => (
        <mesh key={i} position={[x, y, z]}>
          <planeGeometry args={[w, w * 0.55]} />
          <meshBasicMaterial
            map={map}
            transparent
            opacity={0.9}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      ))}
    </group>
  );
};

// The sky rides with the camera, so the moon and stars stay put as you drive
// instead of sliding past like scenery. Rotation is untouched — only position.
const Sky = ({ night }) => {
  const group = useRef();
  const { camera } = useThree();
  const [skyEgg, setSkyEgg] = useState(0);

  useEffect(() => {
    const fire = () => setSkyEgg(performance.now());
    window.addEventListener("egg:sky", fire);
    return () => window.removeEventListener("egg:sky", fire);
  }, []);

  const wake = () => window.dispatchEvent(new CustomEvent("egg:sky"));

  const moon = useMemo(moonTexture, []);
  const moonGlow = useMemo(
    () => glowTexture("rgba(214,226,255,0.5)", "rgba(180,198,255,0.14)"),
    []
  );
  const sunGlow = useMemo(
    () => glowTexture("rgba(255,250,222,0.85)", "rgba(255,214,120,0.3)"),
    []
  );
  const sun = useMemo(sunTexture, []);

  useFrame(() => {
    if (group.current) group.current.position.copy(camera.position);
  });

  return (
    <group ref={group}>
      {night ? (
        <>
          <Stars />
          <mesh position={[-161, 62, -400]}>
            <planeGeometry args={[110, 110]} />
            <meshBasicMaterial
              map={moonGlow}
              transparent
              depthWrite={false}
              fog={false}
              blending={AdditiveBlending}
            />
          </mesh>
          <mesh position={[-161, 62, -399]} onClick={wake}>
            <planeGeometry args={[30, 30]} />
            <meshBasicMaterial
              map={moon}
              transparent
              depthWrite={false}
              fog={false}
            />
          </mesh>
          {skyEgg > 0 && <Meteors since={skyEgg} key={`m${skyEgg}`} />}
        </>
      ) : (
        <>
          <mesh position={[-146, 85, -400]}>
            <planeGeometry args={[210, 210]} />
            <meshBasicMaterial
              map={sunGlow}
              transparent
              depthWrite={false}
              fog={false}
              blending={AdditiveBlending}
            />
          </mesh>
          <mesh position={[-146, 85, -399]} onClick={wake}>
            <planeGeometry args={[34, 34]} />
            <meshBasicMaterial
              map={sun}
              transparent
              depthWrite={false}
              fog={false}
              blending={AdditiveBlending}
            />
          </mesh>
          <Clouds />
          {skyEgg > 0 && <Birds since={skyEgg} key={`b${skyEgg}`} />}
        </>
      )}
    </group>
  );
};

export default Sky;
