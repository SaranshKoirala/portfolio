import React from "react";
import { ROAD_W, groundY } from "./constants";

// Two park benches on the verge, facing the road. Fixed places on the lap,
// clear of the boards, crossings and river.
const BENCHES = [
  { z: -150, side: -1 },
  { z: -760, side: 1 },
];
const SEAT_Y = 0.46;

const wood = <meshStandardMaterial color="#8A5A34" roughness={0.75} />;
const iron = <meshStandardMaterial color="#2B2D31" roughness={0.5} metalness={0.6} />;

const Bench = () => (
  <group>
    {/* seat and back slats */}
    {[-0.16, 0, 0.16].map((z) => (
      <mesh key={z} position={[0, SEAT_Y, z]} castShadow>
        <boxGeometry args={[1.8, 0.05, 0.13]} />
        {wood}
      </mesh>
    ))}
    {[0.62, 0.8].map((y) => (
      <mesh key={y} position={[0, y, -0.3 - (y - 0.5) * 0.18]} rotation={[-0.18, 0, 0]} castShadow>
        <boxGeometry args={[1.8, 0.11, 0.04]} />
        {wood}
      </mesh>
    ))}
    {/* cast-iron ends: front leg, back leg running up into the backrest, armrest */}
    {[-0.82, 0.82].map((x) => (
      <group key={x} position={[x, 0, 0]}>
        <mesh position={[0, SEAT_Y / 2, 0.2]} castShadow>
          <boxGeometry args={[0.06, SEAT_Y, 0.06]} />
          {iron}
        </mesh>
        <mesh position={[0, 0.45, -0.3]} rotation={[-0.18, 0, 0]} castShadow>
          <boxGeometry args={[0.06, 0.92, 0.06]} />
          {iron}
        </mesh>
        <mesh position={[0, 0.66, -0.02]} castShadow>
          <boxGeometry args={[0.06, 0.05, 0.5]} />
          {iron}
        </mesh>
      </group>
    ))}
  </group>
);

export const Benches = () => (
  <>
    {BENCHES.map(({ z, side }) => {
      const x = side * (ROAD_W / 2 + 5.5);
      return (
        // the bench's front is +z; turn it to face the road
        <group key={z} position={[x, groundY(x, z), z]} rotation={[0, (-side * Math.PI) / 2, 0]}>
          <Bench />
        </group>
      );
    })}
  </>
);
