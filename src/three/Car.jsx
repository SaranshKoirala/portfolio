import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RoundedBox, useFBO } from "@react-three/drei";
import { CanvasTexture, DoubleSide, Object3D, PerspectiveCamera, Shape, SRGBColorSpace } from "three";
import { drive } from "../driveState";
import { getFocus } from "../focusState";
import { boardHoles } from "./boards";
import { zAt } from "./constants";
import { buildBody } from "./carModel";

// ── Cockpit: what you see from the driver's seat (V) ──────────────────────
// Car space: forward is -z, the driver sits at x -0.38. Only drawn in first
// person, when the outside of the car is hidden. Modelled at a roomy scale,
// then dropped and squashed (COCKPIT_FIT) into the low coupé body, with the
// side glass leaning in as the glasshouse does: the screen, pillars, roof and
// wing mirrors line up with the outside of the car.
// The eye is an anchor inside the body, so the view pitches under braking and
// leans in corners along with the car around you.
export const driverEye = new Object3D();
driverEye.position.set(-0.38, 0.98, 0.42);
driverEye.rotation.x = -0.03;

// floor to the road's clearance, lining under the coupé's roof (carModel sport)
const COCKPIT_FIT = { y: -0.436, s: 0.88 };
const LEAN = 0.28; // side glass tumblehome, radians
// Layers (the main camera sees them all): grass is left out of the mirror's render (the cost is all vertices,
// and it's a green blur at that size anyway), and the cockpit too, or the
// mirror would just see the inside of the car.
const COCKPIT_LAYER = 2; // grass is on GRASS_LAYER (1)

// a soft band of tint across the top of the windscreen, as real ones have
const shadeBand = () =>
  canvasTexture(4, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#fff");
    grad.addColorStop(0.18, "#888");
    grad.addColorStop(0.32, "#1a1a1a");
    grad.addColorStop(1, "#1a1a1a");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });

const canvasTexture = (w, h, draw) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// a gauge face, 80s style: white, dark ticks round a 240° arc, numbers (or
// names, e.g. E/F) on the majors, a red zone at the top of the rev counter
const dialFace = (max, step, label, names) =>
  canvasTexture(256, 256, (g, s) => {
    const c = s / 2;
    g.fillStyle = "#EEECE4";
    g.beginPath();
    g.arc(c, c, c, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#0E0E10";
    g.lineWidth = 10;
    g.stroke();
    const from = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const ticks = (max / step) * 2;
    for (let i = 0; i <= ticks; i++) {
      const a = from + (i / ticks) * sweep;
      const major = i % 2 === 0;
      const r0 = c * (major ? 0.7 : 0.78);
      g.strokeStyle = i / ticks > 0.82 && label === "RPM" ? "#D42A1E" : "#1A1A1C";
      g.lineWidth = major ? 5 : 2;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      g.lineTo(c + Math.cos(a) * c * 0.86, c + Math.sin(a) * c * 0.86);
      g.stroke();
      if (major) {
        g.fillStyle = "#1A1A1C";
        g.font = `bold ${names ? 30 : 22}px sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        const text = names ? names[i / 2] : String((i / 2) * step);
        g.fillText(text, c + Math.cos(a) * c * 0.55, c + Math.sin(a) * c * 0.55);
      }
    }
    g.fillStyle = "#55555C";
    g.font = "bold 18px sans-serif";
    g.fillText(label, c, c * 1.5);
  });

// the centre stack, brushed aluminium: twin vents, the heater controls with
// rotary knobs round a quartz clock, a tape deck and a graphic equaliser
const centreStack = () =>
  canvasTexture(360, 520, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#D9DADC");
    bg.addColorStop(0.5, "#B8BABD");
    bg.addColorStop(1, "#CFD0D2");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = `rgba(255,255,255,${0.04 + ((y * 7919) % 13) / 200})`;
      g.fillRect(0, y, w, 1);
    }
    const slot = (x, y, ww, hh) => g.fillRect(x, y, ww, hh);
    // vents
    [20, 186].forEach((x) => {
      g.fillStyle = "#1A1A1C";
      slot(x, 18, 154, 82);
      g.fillStyle = "#3A3A3E";
      for (let k = 0; k < 7; k++) g.fillRect(x + 6, 26 + k * 10, 142, 4);
    });
    // heater: labels, buttons, knobs and the clock
    g.fillStyle = "#2A2A2E";
    g.font = "bold 12px sans-serif";
    ["VENT", "BI-LEVEL", "HEAT", "DEF"].forEach((t, i) => g.fillText(t, 26 + i * 82, 124));
    for (let i = 0; i < 6; i++) {
      g.fillStyle = "#EEEEEE";
      slot(22 + i * 54, 132, 46, 18);
      g.strokeStyle = "#8A8A8E";
      g.strokeRect(22 + i * 54, 132, 46, 18);
    }
    const knob = (x, y) => {
      const k = g.createRadialGradient(x - 8, y - 8, 4, x, y, 30);
      k.addColorStop(0, "#F4F4F4");
      k.addColorStop(1, "#7E8084");
      g.fillStyle = k;
      g.beginPath();
      g.arc(x, y, 28, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#3A3A3E";
      g.fillRect(x - 3, y - 26, 6, 22);
    };
    knob(52, 200);
    knob(308, 200);
    knob(52, 262);
    knob(308, 262);
    g.fillStyle = "#161618";
    g.beginPath();
    g.arc(180, 225, 46, 0, Math.PI * 2);
    g.fill();
    g.textAlign = "center";
    g.fillStyle = "#CCCCCC";
    g.font = "10px sans-serif";
    g.fillText("QUARTZ", 180, 203);
    g.fillStyle = "#9FB08A";
    g.font = "bold 26px monospace";
    g.fillText("12:09", 180, 236);
    // tape deck
    g.fillStyle = "#E6E6E8";
    slot(20, 300, 320, 92);
    g.fillStyle = "#1A1A1C";
    slot(40, 316, 200, 22);
    g.fillStyle = "#555559";
    for (let i = 0; i < 6; i++) slot(40 + i * 34, 350, 28, 14);
    g.fillStyle = "#20242A";
    slot(256, 314, 70, 26);
    g.fillStyle = "#7FD1FF";
    g.font = "bold 14px monospace";
    g.fillText("88.1", 291, 332);
    // graphic equaliser
    g.fillStyle = "#E2E2E4";
    slot(20, 410, 320, 92);
    for (let i = 0; i < 9; i++) {
      const x = 42 + i * 34;
      const y = 430 + ((i * 37) % 40);
      g.fillStyle = "#2A2A2E";
      g.fillRect(x - 2, 420, 4, 70);
      g.fillStyle = "#F2F2F2";
      slot(x - 9, y, 18, 12);
      g.strokeStyle = "#555";
      g.strokeRect(x - 9, y, 18, 12);
    }
  });

// the radio's display: green-on-black LCD, artist / song / volume bar
const drawLcd = (g, w, h, song, volume, tuning) => {
  g.fillStyle = "#0B1410";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#7CFFB0";
  g.textBaseline = "middle";
  const fit = (t, y) => {
    for (let px = 34; px >= 18; px -= 2) {
      g.font = `bold ${px}px monospace`;
      if (g.measureText(t).width <= w - 24) break;
    }
    g.fillText(t, 12, y);
  };
  if (song) {
    fit(song.artist.toUpperCase(), 30);
    fit(`♪ ${song.title}`, 74);
  } else {
    g.fillStyle = tuning ? "#7CFFB0" : "#2F5A44";
    fit(tuning ? "TUNING…" : "RADIO OFF   [M]", 52);
  }
  g.fillStyle = "#2F5A44";
  g.font = "bold 22px monospace";
  g.fillText("VOL", 12, 120);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i < Math.round(volume * 10) ? "#7CFFB0" : "#1E3A2C";
    g.fillRect(70 + i * 30, 110, 22, 20);
  }
};

// burgundy leather and vinyl, red carpet, as in the reference cabin
const LEATHER = "#3E1714";
const SOFT = "#6A2A22";
const PANEL = "#58231D";
const CARPET = "#7A1212";
const ALU = { colour: "#C3C5C8", metal: 0.85, rough: 0.32 };
const CHROME = { color: "#C9CCD3", metalness: 1, roughness: 0.18 };

const Part = ({ args, radius = 0.02, colour = SOFT, rough = 0.85, metal = 0, ...props }) => (
  <RoundedBox args={args} radius={radius} smoothness={3} {...props}>
    <meshStandardMaterial color={colour} roughness={rough} metalness={metal} />
  </RoundedBox>
);

const Vent = (props) => (
  <group {...props}>
    <Part args={[0.17, 0.065, 0.03]} radius={0.012} colour={PANEL} />
    {[-0.018, 0, 0.018].map((y) => (
      <mesh key={y} position={[0, y, 0.012]} rotation={[-0.3, 0, 0]}>
        <boxGeometry args={[0.15, 0.006, 0.02]} />
        <meshStandardMaterial color="#111014" roughness={0.6} />
      </mesh>
    ))}
  </group>
);

const Dial = ({ x, needle, face }) => (
  <group position={[x, 0, 0]}>
    <mesh>
      <circleGeometry args={[0.068, 40]} />
      <meshBasicMaterial map={face} toneMapped={false} />
    </mesh>
    <mesh position={[0, 0, 0.001]}>
      <ringGeometry args={[0.068, 0.076, 40]} />
      <meshStandardMaterial {...CHROME} />
    </mesh>
    <group ref={needle} position={[0, 0, 0.003]}>
      <mesh position={[0, 0.026, 0]}>
        <planeGeometry args={[0.005, 0.054]} />
        <meshBasicMaterial color="#F59A12" toneMapped={false} />
      </mesh>
    </group>
    <mesh position={[0, 0, 0.004]}>
      <circleGeometry args={[0.008, 16]} />
      <meshStandardMaterial color="#111" />
    </mesh>
  </group>
);

// door glass outline in the glass's own plane (u = -z, v = up from y 1.04):
// its front edge follows the A-pillar's lean, so no corner pokes out past the
// windscreen as a floating tinted pane
const DOOR_GLASS = (() => {
  const s = new Shape();
  s.moveTo(-0.9, -0.26);
  s.lineTo(0.81, -0.26);
  s.lineTo(0.454, 0.26);
  s.lineTo(-0.9, 0.26);
  return s;
})();

// a pine-tree air freshener's outline, tip at the origin (it hangs from there)
const PINE = (() => {
  const s = new Shape();
  const pts = [[0, 0], [0.022, -0.022], [0.011, -0.022], [0.03, -0.045], [0.014, -0.045], [0.036, -0.07], [0.006, -0.07], [0.006, -0.082]];
  s.moveTo(0, 0);
  pts.forEach(([x, y]) => s.lineTo(x, y));
  [...pts].reverse().forEach(([x, y]) => s.lineTo(-x, y));
  return s;
})();

// The small stuff that makes a cabin read as lived-in: dash-top defroster
// and speaker grilles, a dome light, visor trim, an air freshener on the
// mirror, door cards with pleats, a window crank and speaker, a
// second switch pod, and the key in the column. Cockpit coordinates.
const Details = ({ fresh }) => {
  const dark = "#121115";
  const slots = (w, n, gap) =>
    Array.from({ length: n }, (_, i) => (
      <mesh key={i} position={[0, 0.007, (i - (n - 1) / 2) * gap]}>
        <boxGeometry args={[w, 0.003, gap * 0.45]} />
        <meshStandardMaterial color="#050506" roughness={1} />
      </mesh>
    ));
  return (
    <group>
      {/* dash top: defroster slots along the screen, speakers in the corners */}
      <group position={[0, 0.632, -0.84]} rotation={[0.14, 0, 0]}>
        <Part args={[0.7, 0.01, 0.06]} radius={0.004} colour={dark} rough={0.6} />
        {slots(0.66, 4, 0.013)}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.6, 0, 0.12]}>
            <Part args={[0.2, 0.01, 0.12]} radius={0.004} colour={dark} rough={0.6} />
            {slots(0.17, 7, 0.014)}
          </group>
        ))}
      </group>
      {/* a seam across the dash face */}
      <Part args={[1.5, 0.006, 0.01]} position={[0, 0.585, -0.357]} radius={0.002} colour="#2A100D" />

      {/* dome light in the headliner */}
      <Part args={[0.2, 0.025, 0.1]} position={[0, 1.352, 0.05]} radius={0.01} colour="#6F6B65" />
      <mesh position={[0, 1.338, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.16, 0.07]} />
        <meshStandardMaterial color="#F1EBD8" roughness={0.4} side={DoubleSide} />
      </mesh>

      {/* sun visors: stitched border, a vanity mirror flap on the passenger
          side, hinge rods out at the pillars, clips in the middle */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Part args={[0.46, 0.004, 0.16]} position={[side * 0.38, 1.316, -0.22]} radius={0.002} colour="#6B6761" />
          <Part args={[0.44, 0.004, 0.14]} position={[side * 0.38, 1.315, -0.22]} radius={0.002} colour="#7D7972" />
          {side > 0 && <Part args={[0.18, 0.006, 0.08]} position={[0.38, 1.313, -0.22]} radius={0.003} colour="#55524D" />}
          <Part args={[0.03, 0.03, 0.03]} position={[side * 0.645, 1.33, -0.29]} radius={0.008} colour={dark} />
          <Part args={[0.025, 0.02, 0.03]} position={[side * 0.11, 1.335, -0.29]} radius={0.006} colour={dark} />
        </group>
      ))}

      {/* air freshener on a string from the mirror; swings in useFrame */}
      <group ref={fresh} position={[0.05, 1.195, -0.365]}>
        <mesh position={[0, -0.015, 0]}>
          <cylinderGeometry args={[0.0012, 0.0012, 0.03, 4]} />
          <meshStandardMaterial color="#E9E4D8" />
        </mesh>
        <mesh position={[0, -0.03, 0]} scale={0.8}>
          <shapeGeometry args={[PINE]} />
          <meshStandardMaterial color="#1F7A3A" roughness={0.9} side={DoubleSide} />
        </mesh>
      </group>

      {/* doors */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* pleated insert */}
          <Part args={[0.012, 0.17, 0.9]} position={[side * 0.786, 0.5, 0.3]} radius={0.005} colour={SOFT} />
          {[0.44, 0.48, 0.52, 0.56].map((y) => (
            <Part key={y} args={[0.008, 0.006, 0.88]} position={[side * 0.779, y, 0.3]} radius={0.002} colour="#4A1C17" />
          ))}
          {/* speaker low in the card, facing in */}
          <group position={[side * 0.787, 0.3, -0.05]} rotation={[0, -side * Math.PI / 2, 0]}>
            <mesh>
              <circleGeometry args={[0.07, 28]} />
              <meshStandardMaterial color="#141316" roughness={0.95} />
            </mesh>
            <mesh position={[0, 0, 0.001]}>
              <ringGeometry args={[0.07, 0.078, 28]} />
              <meshStandardMaterial color="#2A2A2E" roughness={0.5} />
            </mesh>
          </group>
          {/* window crank: chrome boss, arm, black knob */}
          <group position={[side * 0.79, 0.4, 0.42]} rotation={[0, -side * Math.PI / 2, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.006]}>
              <cylinderGeometry args={[0.022, 0.026, 0.012, 16]} />
              <meshStandardMaterial {...CHROME} />
            </mesh>
            <group rotation={[0, 0, 0.6]}>
              <Part args={[0.085, 0.014, 0.01]} position={[0.035, 0, 0.016]} radius={0.005} colour={CHROME.color} metal={1} rough={0.2} />
              <mesh position={[0.072, 0, 0.035]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.011, 0.012, 0.035, 10]} />
                <meshStandardMaterial color="#111" roughness={0.5} />
              </mesh>
            </group>
          </group>
        </group>
      ))}

      {/* wiper/rear-demist pod, right of the cluster */}
      {[0.69, 0.63].map((y) => (
        <Part key={y} args={[0.06, 0.05, 0.03]} position={[-0.01, y, -0.39]} radius={0.008} colour="#121214" rough={0.5} />
      ))}
      {[0.69, 0.63].map((y) => (
        <mesh key={y} position={[-0.01, y, -0.373]}>
          <planeGeometry args={[0.03, 0.008]} />
          <meshBasicMaterial color="#6FA7FF" />
        </mesh>
      ))}
    </group>
  );
};

// value 0..1 → needle turn: the face's arc starts at canvas angle 0.75π
// (clockwise, y down); a needle drawn pointing up maps to -(a + π/2)
const needleAngle = (v) => -(Math.PI * 0.75 + v * Math.PI * 1.5 + Math.PI / 2);

const Cockpit = ({ bodyColour }) => {
  const group = useRef();
  const wheel = useRef();
  const speedo = useRef();
  const revs = useRef();
  const fresh = useRef();
  const faces = useMemo(
    () => [
      dialFace(240, 20, "km/h"),
      dialFace(8, 1, "RPM"),
      centreStack(),
      shadeBand(),
      dialFace(2, 1, "FUEL", ["E", "½", "F"]),
      dialFace(2, 1, "TEMP", ["C", "", "H"]),
    ],
    []
  );
  const { gl, scene } = useThree();

  const lcd = useMemo(() => canvasTexture(512, 139, (g, w, h) => drawLcd(g, w, h, null, 0.6)), []);
  useEffect(() => {
    const show = (e) => {
      const c = lcd.image;
      drawLcd(c.getContext("2d"), c.width, c.height, e.detail.song, e.detail.volume, e.detail.tuning);
      lcd.needsUpdate = true;
    };
    window.addEventListener("radio:change", show);
    return () => window.removeEventListener("radio:change", show);
  }, [lcd]);

  // The mirrors: a live view out of the back window, rendered from the
  // rear-view mirror's position into a small texture and flipped like a
  // reflection. Every other frame, without re-rendering the shadow map.
  const fbo = useFBO(512, 128);
  const mirror = useMemo(() => {
    fbo.texture.repeat.x = -1;
    fbo.texture.offset.x = 1;
    const cam = new PerspectiveCamera(24, 4, 0.5, 400);
    const eye = new Object3D();
    eye.position.set(0, 1.23, -0.4);
    eye.rotation.y = Math.PI; // facing back down the road
    return { cam, eye, frame: 0 };
  }, [fbo]);

  useLayoutEffect(() => {
    group.current.traverse((o) => o.layers.set(COCKPIT_LAYER));
  }, []);

  useFrame((state) => {
    group.current.visible = drive.fpp;
    if (!drive.fpp) return;
    // the air freshener swings with the steering and the road
    const t = state.clock.elapsedTime;
    fresh.current.rotation.z = Math.sin(t * 1.7) * 0.05 - drive.steer * 0.3;
    fresh.current.rotation.x = Math.sin(t * 1.3) * 0.04;
    if (mirror.frame++ % 2 === 0) {
      mirror.eye.getWorldPosition(mirror.cam.position);
      mirror.eye.getWorldQuaternion(mirror.cam.quaternion);
      mirror.cam.updateMatrixWorld();
      const auto = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(fbo);
      boardHoles.value = 0;
      gl.render(scene, mirror.cam);
      boardHoles.value = 1;
      gl.setRenderTarget(null);
      gl.shadowMap.autoUpdate = auto;
    }
    wheel.current.rotation.z = -drive.steer * 1.6; // a quarter turn at full lock
    // needles sweep the same 240° arc the faces are drawn on
    const k = Math.min(drive.speed / 240, 1);
    speedo.current.rotation.z = needleAngle(k);
    const rpm = 0.12 + ((k * 3.2) % 1) * 0.68 + Math.sin(state.clock.elapsedTime * 40) * 0.004;
    revs.current.rotation.z = needleAngle(rpm);
  });

  const glass = (
    <meshStandardMaterial
      color="#8FA6BC"
      transparent
      opacity={0.12}
      roughness={0.04}
      metalness={0.9}
      depthWrite={false}
      side={DoubleSide}
    />
  );
  const reflection = <meshBasicMaterial map={fbo.texture} />;

  return (
    <group ref={group} visible={false} userData={{ cockpit: true }} position={[0, COCKPIT_FIT.y, 0]} scale={[1, COCKPIT_FIT.s, 1]}>
      <primitive object={driverEye} />
      <primitive object={mirror.eye} />

      <group>
        {/* dashboard: the main moulding, a soft pad up to the screen, a
            darker lower half toward the footwells */}
        <Part args={[1.62, 0.2, 0.6]} position={[0, 0.5, -0.66]} radius={0.06} />
        <Part args={[1.62, 0.05, 0.46]} position={[0, 0.6, -0.8]} rotation={[0.14, 0, 0]} radius={0.02} colour="#1E1D23" />
        <Part args={[1.6, 0.2, 0.3]} position={[0, 0.32, -0.5]} radius={0.05} colour={LEATHER} />
        {/* glovebox lid with its latch */}
        <Part args={[0.46, 0.15, 0.02]} position={[0.5, 0.5, -0.352]} radius={0.01} colour="#7A3329" />
        <Part args={[0.08, 0.03, 0.012]} position={[0.5, 0.55, -0.34]} radius={0.005} colour="#2A1210" rough={0.5} />

        {/* instrument binnacle and its hood */}
        {/* a wide hood over a black cluster: rev counter and speedo, small
            fuel and temperature gauges either side */}
        <Part args={[0.66, 0.09, 0.24]} position={[-0.38, 0.76, -0.5]} radius={0.04} colour={SOFT} />
        <Part args={[0.6, 0.17, 0.02]} position={[-0.38, 0.665, -0.418]} rotation={[-0.3, 0, 0]} radius={0.01} colour="#0C0C0E" rough={0.5} />
        <group position={[-0.38, 0.665, -0.405]} rotation={[-0.3, 0, 0]}>
          <Dial x={-0.085} needle={revs} face={faces[1]} />
          <Dial x={0.085} needle={speedo} face={faces[0]} />
          <group position={[-0.225, -0.02, 0]} scale={0.55}>
            <Dial x={0} needle={(n) => n && (n.rotation.z = needleAngle(0.72))} face={faces[4]} />
          </group>
          <group position={[0.225, -0.02, 0]} scale={0.55}>
            <Dial x={0} needle={(n) => n && (n.rotation.z = needleAngle(0.45))} face={faces[5]} />
          </group>
        </group>
        {/* switch pods beside the cluster: lamps, and the hazard switch */}
        {[0.69, 0.63].map((y) => (
          <Part key={y} args={[0.06, 0.05, 0.03]} position={[-0.75, y, -0.39]} radius={0.008} colour="#121214" rough={0.5} />
        ))}
        <mesh position={[-0.75, 0.69, -0.373]}>
          <circleGeometry args={[0.012, 3]} />
          <meshBasicMaterial color="#D42A1E" />
        </mesh>

        {/* centre stack: a brushed-aluminium panel in a leather surround,
            running down into the console */}
        <group position={[0.1, 0.5, -0.35]} rotation={[-0.16, 0, 0]}>
          <Part args={[0.34, 0.46, 0.04]} radius={0.02} colour={SOFT} />
          <mesh position={[0, 0, 0.021]}>
            <planeGeometry args={[0.29, 0.42]} />
            <meshStandardMaterial map={faces[2]} metalness={0.6} roughness={0.38} />
          </mesh>
          <mesh position={[0, 0.16, 0.023]}>
            <planeGeometry args={[0.258, 0.07]} />
            <meshBasicMaterial map={lcd} toneMapped={false} />
          </mesh>
        </group>
        <Vent position={[-0.72, 0.53, -0.36]} />
        <Vent position={[0.72, 0.53, -0.36]} />

        {/* windscreen frame: A-pillars leaning back to the roof, the header
            rail, sun visors folded up, the lining */}
        {[-1, 1].map((side) => (
          <Part key={side} args={[0.065, 0.86, 0.075]} position={[side * 0.72, 0.97, -0.68]} rotation={[0.6, 0, side * 0.07]} radius={0.03} colour={PANEL} />
        ))}
        <Part args={[1.26, 0.07, 0.14]} position={[0, 1.33, -0.38]} radius={0.03} colour={PANEL} />
        <mesh position={[0, 1.37, 0.35]}>
          <boxGeometry args={[1.34, 0.03, 1.5]} />
          <meshStandardMaterial color="#8F8B84" roughness={0.95} />
        </mesh>
        {[-1, 1].map((side) => (
          <Part key={side} args={[0.5, 0.025, 0.2]} position={[side * 0.38, 1.33, -0.22]} radius={0.01} colour="#7D7972" />
        ))}

        {/* rear-view mirror */}
        <mesh position={[0, 1.29, -0.38]}>
          <boxGeometry args={[0.025, 0.07, 0.025]} />
          <meshStandardMaterial color="#111" />
        </mesh>
        <Part args={[0.26, 0.075, 0.035]} position={[0, 1.23, -0.37]} radius={0.02} colour="#141317" />
        <mesh position={[0, 1.23, -0.351]}>
          <planeGeometry args={[0.23, 0.055]} />
          {reflection}
        </mesh>

        {/* doors: card, armrest, chrome handle, the sill under the glass */}
        {[-1, 1].map((side) => (
          <group key={side}>
            <Part args={[0.06, 0.5, 1.8]} position={[side * 0.82, 0.5, 0.05]} radius={0.03} colour={PANEL} />
            <Part args={[0.12, 0.05, 0.42]} position={[side * 0.76, 0.66, 0.28]} radius={0.02} colour={LEATHER} />
            <Part args={[0.02, 0.03, 0.12]} position={[side * 0.785, 0.76, 0.02]} radius={0.01} colour={CHROME.color} rough={CHROME.roughness} metal={1} />
            <Part args={[0.1, 0.05, 1.8]} position={[side * 0.82, 0.76, 0.05]} radius={0.02} colour="#3A3942" />
            {/* B-pillar behind the door glass */}
            <Part args={[0.08, 0.62, 0.1]} position={[side * 0.73, 1.06, 0.95]} rotation={[0, 0, side * LEAN]} radius={0.03} colour={PANEL} />
          </group>
        ))}

        <Details fresh={fresh} />

        {/* footwell floor */}
        <mesh position={[0, 0.12, -0.2]}>
          <boxGeometry args={[1.6, 0.04, 1.6]} />
          <meshStandardMaterial color={CARPET} roughness={1} />
        </mesh>
      </group>

      {/* centre console: gear lever, cup holders, handbrake */}
      <Part args={[0.26, 0.3, 0.95]} position={[0.08, 0.3, 0.05]} radius={0.05} colour={LEATHER} />
      <Part args={[0.22, 0.02, 0.5]} position={[0.08, 0.455, 0.02]} radius={0.01} colour={ALU.colour} metal={ALU.metal} rough={ALU.rough} />
      {/* gear lever: red leather boot, chrome shaft, a glossy amber ball */}
      <mesh position={[0.08, 0.5, -0.1]}>
        <coneGeometry args={[0.06, 0.1, 16]} />
        <meshStandardMaterial color="#6E1616" roughness={0.7} />
      </mesh>
      <mesh position={[0.08, 0.57, -0.1]}>
        <cylinderGeometry args={[0.01, 0.012, 0.08, 10]} />
        <meshStandardMaterial {...CHROME} />
      </mesh>
      <mesh position={[0.08, 0.62, -0.1]}>
        <sphereGeometry args={[0.032, 20, 16]} />
        <meshPhysicalMaterial color="#F08A1C" roughness={0.08} clearcoat={1} />
      </mesh>
      {[0.02, 0.14].map((x) => (
        <mesh key={x} position={[x, 0.452, 0.14]}>
          <cylinderGeometry args={[0.04, 0.04, 0.01, 20]} />
          <meshStandardMaterial color="#09090B" roughness={0.9} />
        </mesh>
      ))}
      <Part args={[0.045, 0.045, 0.24]} position={[0.08, 0.49, 0.33]} rotation={[0.3, 0, 0]} radius={0.02} colour={CHROME.color} metal={1} rough={0.2} />

      {/* Steering wheel: rim, airbag hub with a badge, three spokes with
          buttons, and the column behind it. Its face is tipped toward the
          driver's chest; local +z is its axis, so steering turns about z. */}
      <group position={[-0.38, 0.62, -0.12]} rotation={[-0.5, 0, 0]}>
        <mesh position={[0, 0, -0.17]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.05, 0.3, 12]} />
          <meshStandardMaterial color="#141317" roughness={0.7} />
        </mesh>
        {/* the key in the column, a ring and a leather fob hanging off it */}
        <group position={[0.06, -0.025, -0.13]}>
          <Part args={[0.03, 0.02, 0.02]} radius={0.008} colour="#222" rough={0.4} />
          <Part args={[0.01, 0.03, 0.006]} position={[0.008, -0.02, 0.012]} radius={0.003} colour="#C9CCD3" metal={1} rough={0.25} />
          <mesh position={[0.008, -0.045, 0.012]}>
            <torusGeometry args={[0.009, 0.0015, 6, 16]} />
            <meshStandardMaterial {...CHROME} />
          </mesh>
          <Part args={[0.022, 0.04, 0.004]} position={[0.008, -0.07, 0.012]} radius={0.004} colour="#5A2A14" />
        </group>
        {/* indicator and wiper stalks */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.1, 0.02, -0.06]} rotation={[0, 0, side * -1.45]}>
            <cylinderGeometry args={[0.008, 0.01, 0.16, 8]} />
            <meshStandardMaterial color="#1A191E" roughness={0.6} />
          </mesh>
        ))}
        <group ref={wheel}>
          <mesh>
            <torusGeometry args={[0.18, 0.024, 14, 48]} />
            <meshStandardMaterial color="#141416" roughness={0.75} />
          </mesh>
          {/* red marker stitched at twelve o'clock */}
          <mesh rotation={[0, 0, Math.PI / 2 - 0.1]}>
            <torusGeometry args={[0.18, 0.0255, 14, 6, 0.2]} />
            <meshStandardMaterial color="#8E1C1C" roughness={0.7} />
          </mesh>
          <Part args={[0.15, 0.12, 0.05]} radius={0.03} colour="#1A191E" rough={0.6} />
          <mesh position={[0, 0.005, 0.027]}>
            <circleGeometry args={[0.022, 24]} />
            <meshStandardMaterial color="#B9BBBE" metalness={0.6} roughness={0.45} />
          </mesh>
          {/* horn pad: a red ring round the brushed boss, horn marks either side */}
          <mesh position={[0, 0.005, 0.028]}>
            <ringGeometry args={[0.022, 0.027, 24]} />
            <meshStandardMaterial color="#8E1C1C" roughness={0.6} />
          </mesh>
          {[0, Math.PI, -Math.PI / 2].map((a) => (
            <group key={a} rotation={[0, 0, a]}>
              <Part args={[0.12, 0.045, 0.025]} position={[0.12, 0, 0]} radius={0.012} colour="#1D1C22" rough={0.5} />
              {a !== -Math.PI / 2 &&
                [-0.012, 0.012].map((y) => (
                  <mesh key={y} position={[0.105, y, 0.014]}>
                    <circleGeometry args={[0.007, 12]} />
                    <meshStandardMaterial color="#5A5A66" roughness={0.4} />
                  </mesh>
                ))}
            </group>
          ))}
        </group>
      </group>

      {/* glass: a faint tint and sky reflection, the way a screen reads,
          with the shade band along the top of the windscreen */}
      <mesh position={[0, 0.96, -0.67]} rotation={[0.6, 0, 0]}>
        <planeGeometry args={[1.4, 0.86]} />
        {glass}
      </mesh>
      <mesh position={[0, 0.962, -0.668]} rotation={[0.6, 0, 0]}>
        <planeGeometry args={[1.4, 0.86]} />
        <meshBasicMaterial color="#2C4A6B" alphaMap={faces[3]} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      {/* door glass, and the frame along its top edge */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <group position={[side * 0.735, 1.04, 0.0]} rotation={[0, 0, side * LEAN]}>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <shapeGeometry args={[DOOR_GLASS]} />
              {glass}
            </mesh>
          </group>
          <Part args={[0.05, 0.04, 1.4]} position={[side * 0.66, 1.31, 0.25]} radius={0.015} colour={PANEL} />
        </group>
      ))}
      {/* Wing mirrors, mounted the way real ones are: a black sail plate on
          the door at the foot of the A-pillar, a short arm out from it, and
          the housing on the end — glass set in a dark rim, toed in toward the
          driver (more on the far side, as you'd adjust it). */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Part args={[0.05, 0.13, 0.17]} position={[side * 0.83, 0.83, -0.72]} radius={0.02} colour="#121115" rough={0.5} />
          <group position={[side * 1.0, 0.87, -0.68]} rotation={[0, side < 0 ? 0.35 : -0.55, 0]}>
            <Part args={[0.16, 0.035, 0.05]} position={[-side * 0.13, -0.045, -0.02]} radius={0.015} colour="#121115" rough={0.5} />
            <Part args={[0.25, 0.15, 0.12]} position={[0, 0, -0.025]} radius={0.05} colour={bodyColour} rough={0.3} metal={0.5} />
            <Part args={[0.22, 0.125, 0.012]} position={[0, 0, 0.034]} radius={0.03} colour="#0B0B0E" rough={0.6} />
            <mesh position={[0, 0, 0.041]}>
              <planeGeometry args={[0.2, 0.1]} />
              {reflection}
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
};

// Position is driven straight from scroll — no simulation. The car's job is
// to be exactly where the page says it is; the traffic reacts to it.
const BODY = "#ECEBE6"; // white, as in the reference

const Car = ({ pal }) => {
  const { camera } = useThree();
  const body = useRef();
  const visual = useRef();
  const cabinHidden = useRef(false);
  const wheels = useRef([]);
  const steered = useRef([]);
  const spring = useRef({ p: [0, 0], v: [0, 0] }); // pitch, roll
  const tailMats = useRef([]);
  const glowMat = useRef();
  const flame = useRef();
  const prevAbs = useRef(0);
  const brakeGlow = useRef(0);
  const beam = useRef();
  const beamTarget = useRef();
  const ext = useMemo(() => {
    const e = buildBody("sport", BODY);
    e.nose.userData.keep = true; // the bonnet ahead of you in first person
    return e;
  }, []);
  wheels.current = ext.wheels.map((w) => w.spin);
  steered.current = ext.wheels.slice(0, 2).map((w) => w.outer); // front axle
  tailMats.current = ext.tails;
  useEffect(() => {
    ext.head.color.set(pal.headlights ? "#FFF3C4" : "#C9CDD4");
  }, [ext, pal.headlights]);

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

    // From the driver's seat the outside of the car is only seen as glass,
    // roof and stray edges: swap it for the cockpit, keeping the bonnet
    // ahead of you and the headlight beams on the road.
    if (visual.current && cabinHidden.current !== drive.fpp) {
      cabinHidden.current = drive.fpp;
      visual.current.children.forEach((c) => {
        if (c.userData.cockpit) return;
        c.traverse((m) => m.isMesh && !m.userData.keep && (m.visible = !drive.fpp));
      });
    }

    if (visual.current) {
      // Weight transfer on springs: the nose lifts under acceleration and
      // dives under braking, the body leans out of a turn in proportion to
      // the cornering force (steer × speed²), and both settle with a little
      // overshoot, as a damped spring does. Yaw lives on the body group.
      const turn = drive.steer * 0.009 * drive.vel * Math.abs(drive.vel);
      const want = [
        Math.max(-0.06, Math.min(0.05, drive.accel * 0.0016)),
        Math.max(-0.07, Math.min(0.07, turn * 0.003)),
      ];
      const k = Math.min(dt, 0.05);
      const sp = spring.current;
      for (let a = 0; a < 2; a++) {
        sp.v[a] += ((want[a] - sp.p[a]) * 70 - sp.v[a] * 10) * k;
        sp.p[a] += sp.v[a] * k;
      }
      visual.current.rotation.x = sp.p[0];
      visual.current.rotation.z = sp.p[1];
      // only a fine road-surface tremor at speed, not a bounce
      visual.current.position.y = (Math.sin(t * 41) + Math.sin(t * 67)) * 0.0035 * throttle;
    }

    // pop-up lamps rise when the lights come on, fold away by day
    ext.pops.forEach((p) => {
      const to = pal.headlights ? 0 : p.userData.down;
      p.rotation.x += (to - p.rotation.x) * Math.min(dt * 5, 1);
    });

    const spin = throttle * dt * 26;
    wheels.current.forEach((w) => {
      if (w) w.rotation.x -= spin;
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
      else m.color.set(brakeGlow.current > 0.4 ? "#FF3040" : "#A3101F");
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

    // First person: the camera is placed here, in the same frame and after
    // the car has moved — set anywhere else it trails the car by a frame,
    // and the whole cabin judders against the view at speed.
    if (drive.fpp && !getFocus() && body.current) {
      body.current.updateMatrixWorld(true);
      driverEye.getWorldPosition(camera.position);
      driverEye.getWorldQuaternion(camera.quaternion);
      camera.position.x += Math.sin(t * 30) * drive.shake * 0.05;
      camera.position.y += Math.cos(t * 26) * drive.shake * 0.05;
      camera.fov += (64 - camera.fov) * Math.min(dt * 4, 1);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
  });

  return (
    <group ref={body} position={[0, 0.55, 0]}>
      <group ref={visual}>
        <Cockpit bodyColour={BODY} />
        {/* bodywork, glass, lamps, trim and wheels: carModel.buildBody */}
        <primitive object={ext.car} />

        {/* visible beams — open cones, apex at the lamps, flaring down the road */}
        {pal.headlights &&
          [-0.6, 0.6].map((lx) => (
          <mesh
            key={`beam${lx}`}
            userData={{ keep: true }}
            position={[lx, 0.2, -5.4]}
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

      </group>
    </group>
  );
};

export default Car;
