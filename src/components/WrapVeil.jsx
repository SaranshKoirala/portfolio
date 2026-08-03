import React, { useEffect, useRef, useState } from "react";
import { subscribe } from "../driveState";

// The darkness inside the tunnel. Fades in over the last stretch of road —
// exactly while the car is entering the portal — holds through the scroll
// wrap, then lifts over ~0.7s on the far side. The teleport happens entirely
// behind it.
const WrapVeil = () => {
  const [opacity, setOpacity] = useState(0);
  const prev = useRef(0);
  const wrapAt = useRef(0);

  useEffect(
    () =>
      subscribe((d) => {
        const p = d.progress;
        // a jump from the end to the start is the wrap
        if (prev.current > 0.5 && p < 0.1) wrapAt.current = performance.now();
        prev.current = p;

        const fadeIn = p > 0.96 ? (p - 0.96) / 0.035 : 0;
        const fadeOut = wrapAt.current
          ? Math.max(0, 1 - (performance.now() - wrapAt.current) / 700)
          : 0;
        const o = Math.min(1, Math.max(fadeIn, fadeOut));
        setOpacity((cur) => (Math.abs(cur - o) > 0.01 ? o : cur));
      }),
    []
  );

  if (opacity <= 0) return null;
  return <div className="wrap-veil" style={{ opacity }} />;
};

export default WrapVeil;
