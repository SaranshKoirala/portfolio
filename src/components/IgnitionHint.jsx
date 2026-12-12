import React, { useEffect, useState } from "react";
import { subscribe } from "../driveState";

// The one thing a visitor must learn before anything moves. Shows until the
// engine has been started once, then never again this visit.
const IgnitionHint = () => {
  const [gone, setGone] = useState(false);

  useEffect(
    () =>
      subscribe((d) => {
        if (d.started) setGone(true);
      }),
    []
  );

  if (gone) return null;
  return (
    <div className="ignition-hint" aria-live="polite">
      press <kbd>E</kbd> to start the engine
    </div>
  );
};

export default IgnitionHint;
