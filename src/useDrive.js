import { useEffect, useState } from "react";
import { drive, subscribe } from "./driveState";

// React-facing view of driveState, for DOM chrome that genuinely needs to
// re-render (HUD digits, track map). The 3D scene reads `drive` directly.
export default function useDrive() {
  const [state, setState] = useState({ y: 0, progress: 0, speed: 0 });

  useEffect(
    () =>
      subscribe((d) => {
        const speed = Math.round(d.speed);
        const progress = Math.round(d.progress * 1000) / 1000;
        // bail when nothing meaningful changed, so a still page doesn't
        // re-render 60 times a second
        setState((prev) =>
          prev.speed === speed && prev.progress === progress
            ? prev
            : { y: d.y, progress, speed }
        );
      }),
    []
  );

  return state;
}

export { drive };
