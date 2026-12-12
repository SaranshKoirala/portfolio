import React, { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Box3, BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } from "three";
import * as CANNON from "cannon-es";
import { drive, crash } from "../driveState";
import { getFocus } from "../focusState";
import { thud } from "../sfx";
import { buildCar } from "./carModel";
import { ROAD_W, TRACK_LEN, zAt, CROSSINGS, STOP_GAP, signalAt } from "./constants";

// Two-lane traffic on a real rigid-body world (cannon-es). A vehicle on the
// road is a dynamic body whose velocity is steered every frame; once anything
// hits it hard enough it is let go, and from then on it is pure physics —
// mass, friction, inertia, rollovers, pile-ups, bouncing off the barrier.
//
// The player's car follows the scroll, not the physics, so it is a kinematic
// body: effectively infinite mass, it shoves whatever it meets.
const LANE = ROAD_W / 4;
const ONCOMING = { x: -LANE, dir: 1, speed: 22, count: 3 };
const SAME = { x: LANE, dir: -1, speed: 13, count: 2 };
const BEHIND = 33; // just behind the camera (which trails the car by 19)
const AHEAD = 300; // spawn out in the fog
const MIN_GAP = 18;
const END = -TRACK_LEN - 24; // inside the end tunnel's dark bore
const RAIL_X = ROAD_W / 2 + 1.1;
const WRECK_AT = 3; // m/s of impact that turns a vehicle into a wreck

// From here the engine owns it: gravity, friction, tumbling.
const letGo = (c) => {
  c.wreck = true;
  c.body.type = CANNON.Body.DYNAMIC;
  c.body.wakeUp();
};

const url = (f) => `${process.env.PUBLIC_URL}/models/vehicles/${f}.glb`;

// the taxi's roof lamp, lit, on a little plinth
const taxiSign = (car, pr) => {
  const sign = new Mesh(new BoxGeometry(0.42, 0.13, 0.16), new MeshBasicMaterial({ color: "#FFE680" }));
  sign.position.set(0, pr.roof(0.1) + 0.1, -0.1);
  car.add(sign);
};

// Built 80s Japanese vehicles (carModel), one of each, in period colours.
// Mass in kg; scale sizes the bus up from the car-sized profile.
const MODELS = [
  { kind: "sedan", colour: "#1F1F22", mass: 1450, extra: taxiSign }, // black cab
  { kind: "sedan", colour: "#E4E0D4", mass: 1400 },
  { kind: "bus", colour: "#EDE6D2", mass: 11000, scale: 1.3 },
  { kind: "hatch", colour: "#B8231E", mass: 1000 },
  { kind: "van", colour: "#C9CED3", mass: 1600 },
];
const DEBRIS = ["debris-tire", "debris-door", "debris-bumper", "debris-plate-a"];
DEBRIS.forEach((f) => useGLTF.preload(url(f)));

const noise = (i) => {
  const s = Math.sin(i * 91.7 + 3.1) * 43758.5453;
  return s - Math.floor(s);
};

const yawQuat = (yaw) => new CANNON.Quaternion().setFromEuler(0, yaw, 0);

// Bodywork on bodywork glances off; tyres on tarmac grip (the default).
const BODYWORK = new CANNON.Material("bodywork");
const COM_DROP = 0.18; // centre of mass sits low, as a fraction of height

// Build the car, centre it on its pivot (nose is already -z), and give it a
// physics body the size of what was actually measured.
const Vehicle = ({ car, world }) => {
  const model = useMemo(() => {
    const root = buildCar(car.kind, car.colour, car.extra);
    root.updateMatrixWorld(true);
    const box = new Box3().setFromObject(root);
    const size = box.getSize(new Vector3());
    const centre = box.getCenter(new Vector3());
    const s = car.scale || 1;
    car.w = size.x * s;
    root.scale.setScalar(s);
    // the body's origin is its centre of mass, set low in the box
    root.position.set(
      -centre.x * s,
      -box.min.y * s - (size.y * s) / 2 + COM_DROP * size.y * s,
      -centre.z * s
    );
    const front = root.getObjectByName("wheel-front-left");
    const back = root.getObjectByName("wheel-back-left");
    car.len = size.z * s;
    car.h = size.y * s;
    car.wheels = [];
    root.traverse((o) => o.name.startsWith("wheel") && car.wheels.push(o));
    return { root, flip: front && back && front.position.z > back.position.z ? Math.PI : 0 };
  }, [car]);

  useLayoutEffect(() => {
    const body = new CANNON.Body({
      mass: car.mass,
      material: BODYWORK,
      position: new CANNON.Vec3(car.lane.x, car.h * (0.5 - COM_DROP) + 0.02, car.spawnZ),
      quaternion: yawQuat(car.lane.dir === 1 ? Math.PI : 0),
      // driven cars are kinematic: placed, not pushed, so contacts can't
      // make them jitter. A crash hands them to the engine (letGo).
      type: CANNON.Body.KINEMATIC,
      linearDamping: 0.02,
      angularDamping: 0.08,
    });
    body.addShape(
      new CANNON.Box(new CANNON.Vec3(car.w / 2, car.h / 2, car.len / 2)),
      new CANNON.Vec3(0, COM_DROP * car.h, 0)
    );
    body.userData = { car };
    car.body = body;
    world.addBody(body);
    return () => {
      world.removeBody(body);
      car.body = null;
    };
  }, [car, world]);

  return (
    <group rotation={[0, model.flip, 0]}>
      <primitive object={model.root} />
    </group>
  );
};

// a loose bit of car, scaled down from Kenney's unit cube
const Piece = ({ file }) => {
  const { scene } = useGLTF(url(file));
  const obj = useMemo(() => scene.clone(true), [scene]);
  return <primitive object={obj} scale={0.45} />;
};

const Traffic = () => {
  const groups = useRef([]);
  const bits = useRef([]);
  const hits = useRef(0);

  const { world, player, rails } = useMemo(() => {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.defaultContactMaterial.friction = 0.55; // rubber and steel on asphalt
    world.defaultContactMaterial.restitution = 0.12; // crumple, don't bounce
    world.addContactMaterial(
      new CANNON.ContactMaterial(BODYWORK, BODYWORK, { friction: 0.08, restitution: 0.25 })
    );

    const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(ground);

    // armco either side, riding with the car like the visible one does
    const rails = [-1, 1].map((side) => {
      const b = new CANNON.Body({
        type: CANNON.Body.KINEMATIC,
        shape: new CANNON.Box(new CANNON.Vec3(0.15, 0.6, 400)),
        position: new CANNON.Vec3(side * RAIL_X, 0.6, 0),
      });
      world.addBody(b);
      return b;
    });

    const player = new CANNON.Body({
      type: CANNON.Body.KINEMATIC,
      material: BODYWORK,
      shape: new CANNON.Box(new CANNON.Vec3(1.01, 0.7, 2.15)),
      position: new CANNON.Vec3(0, 0.7, 0),
    });
    world.addBody(player);
    return { world, player, rails };
  }, []);

  const cars = useMemo(() => {
    const list = [];
    [ONCOMING, SAME].forEach((lane, l) => {
      for (let i = 0; i < lane.count; i++) {
        const n = l * 10 + i;
        list.push({
          // one of each kind, so the road never fills with clones
          ...MODELS[(l * ONCOMING.count + i) % MODELS.length],
          lane,
          len: 4,
          h: 2,
          wheels: [],
          body: null,
          spawnZ: -40 - i * (AHEAD / lane.count) - noise(n + 9) * 20,
          v: lane.speed,
          seed: n,
          wreck: false,
          pre: new CANNON.Vec3(), // velocity going into the physics step
        });
      }
    });
    return list;
  }, []);

  const debris = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const body = new CANNON.Body({
          mass: 25,
          shape: new CANNON.Box(new CANNON.Vec3(0.35, 0.2, 0.35)),
          angularDamping: 0.2,
        });
        // joins the world only while it is flying about
        return { file: DEBRIS[i % DEBRIS.length], on: false, body };
      }),
    []
  );

  const fling = (x, z, speed, top) => {
    let n = Math.min(1 + Math.floor(speed / 8), 3);
    for (const d of debris) {
      if (n === 0) break;
      if (d.on) continue;
      n--;
      d.on = true;
      const b = d.body;
      world.addBody(b);
      // spawned clear above the wreck: inside its box, the solver would
      // eject it at absurd speed
      b.position.set(x + (Math.random() - 0.5), top + 0.5, z + (Math.random() - 0.5));
      b.velocity.set(
        (Math.random() - 0.5) * speed * 0.6,
        2 + Math.random() * speed * 0.35,
        (Math.random() - 0.5) * speed * 0.6
      );
      b.angularVelocity.set(
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20
      );
      b.wakeUp();
    }
  };

  // Car-on-car impacts, from the engine: hard enough, and both are let go.
  // Closing speed is taken from BEFORE the step — contacts are reported after
  // the solver has run, when both bodies have already been stopped.
  useLayoutEffect(() => {
    const onContact = ({ bodyA, bodyB }) => {
      const a = bodyA.userData?.car;
      const b = bodyB.userData?.car;
      if (!a || !b) return;
      if (a.pre.vsub(b.pre).length() > WRECK_AT) [a, b].forEach(letGo);
    };
    world.addEventListener("beginContact", onContact);
    return () => world.removeEventListener("beginContact", onContact);
  }, [world]);

  // place a vehicle at z, nudged until it clears the rest of its lane
  const respawn = (c, z) => {
    const lane = cars.filter((o) => o !== c && o.lane === c.lane && o.body);
    for (let guard = 0; guard < 20; guard++) {
      let clash = false;
      for (const o of lane) if (Math.abs(o.body.position.z - z) < MIN_GAP) clash = true;
      if (!clash) break;
      z += c.lane.dir === 1 ? -MIN_GAP : MIN_GAP;
    }
    const b = c.body;
    c.seed += 13;
    c.v = c.lane.speed;
    c.wreck = false;
    b.type = CANNON.Body.KINEMATIC;
    b.position.set(c.lane.x, c.h * (0.5 - COM_DROP) + 0.02, z);
    b.quaternion.copy(yawQuat(c.lane.dir === 1 ? Math.PI : 0));
    b.velocity.setZero();
    b.angularVelocity.setZero();
    b.wakeUp();
  };

  // Hits against the player's car are found here rather than from contact
  // events: a car still being driven has its velocity re-imposed every frame,
  // which overrides the solver, so it would just drive through the player.
  // The player is effectively an immovable mass, so the struck car rebounds
  // off it like a wall, plus a shove sideways and a spin from the offset
  // impact. From then on the engine owns it.
  const hitPlayer = (carZ) => {
    const now = performance.now();
    const pv = player.velocity;
    for (const c of cars) {
      const b = c.body;
      if (!b || now - (c.hitAt || 0) < 600) continue;
      const dx = b.position.x - player.position.x;
      const dz = b.position.z - carZ;
      if (Math.abs(dx) > c.w / 2 + 1.01 || Math.abs(dz) > c.len / 2 + 2.15) continue;
      if (b.position.y > c.h + 0.6) continue; // airborne, passing over

      const rel = Math.hypot(b.velocity.x - pv.x, b.velocity.z - pv.z);
      if (c.wreck && rel < WRECK_AT) continue; // just resting against it
      c.hitAt = now;
      letGo(c);

      const side = Math.sign(dx) || Math.sign(c.lane.x);
      const restitution = 0.3;
      // rebound along the road off an immovable body
      b.velocity.z = pv.z - (b.velocity.z - pv.z) * restitution;
      b.velocity.x += side * (1.5 + rel * 0.22);
      b.velocity.y += Math.min(rel * 0.06, 3);
      // an off-centre hit spins it; a hard one can roll it
      const offset = Math.min(Math.abs(dx) / (c.w / 2 + 1.01), 1);
      b.angularVelocity.set(
        (Math.random() - 0.5) * rel * 0.02,
        side * rel * (0.04 + offset * 0.08),
        -side * (rel > 18 ? rel * 0.05 : rel * 0.01)
      );
      // and out of the overlap, so the solver isn't fighting interpenetration
      b.position.z = carZ + Math.sign(dz || 1) * (c.len / 2 + 2.2);
      b.wakeUp();

      const live = drive.started && !getFocus();
      if (!live || rel < WRECK_AT) continue;
      const power = Math.min(rel / 25, 1) * Math.min(c.mass / 1400, 2.5);
      thud(0.3 + Math.min(power, 1) * 0.7);
      crash(0.2 + Math.min(power, 1.4) * 0.5);
      fling(b.position.x, b.position.z, rel, b.position.y + c.h);
      hits.current += 1;
      const quip = {
        1: "💥 Ouch. Traffic is real out here — the centre line is safe.",
        5: "💥 5 crashes. Your insurer has blocked your number.",
        12: "💥 12 crashes. Are you… aiming for them?",
      }[hits.current];
      if (quip) {
        window.dispatchEvent(new CustomEvent("egg:toast", { detail: { text: quip } }));
      }
    }
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const carZ = zAt(drive.progress);
    const phase = signalAt(performance.now() / 1000);

    // the player: where the scroll says, moving as fast as the scroll moves
    player.position.set(drive.x, 0.7, carZ);
    player.velocity.set(Math.sin(drive.heading) * drive.vel, 0, -drive.vel);
    player.quaternion.copy(yawQuat(-drive.heading));
    rails.forEach((r) => (r.position.z = carZ - 100));

    cars.forEach((c) => {
      const b = c.body;
      if (!b) return;
      const { lane } = c;

      if (!c.wreck) {
        // Speed is the lowest of: cruising, a safe gap to whatever is ahead
        // in the lane (a queue, a wreck), and stopping at a red light.
        let target = lane.speed;
        const front = b.position.z + (lane.dir * c.len) / 2;
        for (const o of cars) {
          if (o === c || !o.body) continue;
          if (Math.abs(o.body.position.x - b.position.x) > (c.w + o.w) / 2 + 0.6) continue;
          const gap = (o.body.position.z - b.position.z) * lane.dir - (c.len + o.len) / 2;
          if (gap > -1 && gap < 40) target = Math.min(target, Math.max(0, (gap - 2.5) * 1.1));
        }
        if (phase !== "green") {
          for (const cz of CROSSINGS) {
            const line = cz - lane.dir * STOP_GAP;
            const toLine = (line - front) * lane.dir;
            // amber with no room to stop: go through, as a driver would
            if (phase === "amber" && toLine < c.v * 0.6) continue;
            if (toLine > -0.5 && toLine < 45) target = Math.min(target, Math.max(0, toLine * 0.7));
          }
        }
        const braking = target < c.v;
        c.v += (target - c.v) * Math.min(dt * (braking ? 3 : 0.8), 1);
        // drive it: hold the lane and the speed, keep it upright
        b.velocity.x = (lane.x - b.position.x) * 3;
        b.velocity.z = lane.dir * c.v;
        b.angularVelocity.setZero();
        b.quaternion.copy(yawQuat(lane.dir === 1 ? Math.PI : 0));
        for (const w of c.wheels) w.rotation.x -= c.v * dt * 1.6;
      }

      // recycle: behind the camera, or lost far ahead (outran us, or the
      // scroll wrap teleported the car)
      const z = b.position.z;
      const far = Math.max(carZ - AHEAD - noise(c.seed) * 60, END);
      if (z > carZ + BEHIND + 1) respawn(c, far);
      else if (z < carZ - AHEAD - 120 || z < END - 4) respawn(c, lane.dir === 1 ? far : carZ + BEHIND);
    });

    debris.forEach((d) => {
      if (d.on && (d.body.position.z > carZ + BEHIND || d.body.position.z < carZ - AHEAD)) {
        d.on = false;
        world.removeBody(d.body);
      }
    });

    cars.forEach((c) => c.body && c.pre.copy(c.body.velocity));
    hitPlayer(carZ);
    world.step(1 / 60, dt, 5);

    cars.forEach((c, i) => {
      const g = groups.current[i];
      if (!g || !c.body) return;
      // interpolated: physics runs at a fixed 60Hz, the screen does not
      g.position.copy(c.body.interpolatedPosition);
      g.quaternion.copy(c.body.interpolatedQuaternion);
    });
    debris.forEach((d, i) => {
      const g = bits.current[i];
      if (!g) return;
      g.visible = d.on;
      g.position.copy(d.body.interpolatedPosition);
      g.quaternion.copy(d.body.interpolatedQuaternion);
    });
  });

  return (
    <>
      {cars.map((c, i) => (
        <group key={i} ref={(el) => (groups.current[i] = el)} position={[c.lane.x, 1, c.spawnZ]}>
          <Vehicle car={c} world={world} />
        </group>
      ))}
      {debris.map((d, i) => (
        <group key={`d${i}`} ref={(el) => (bits.current[i] = el)} visible={false}>
          <Piece file={d.file} />
        </group>
      ))}
    </>
  );
};

export default Traffic;
