import React, { useEffect, useState } from "react";
import { getFocus, setFocus, subscribeFocus } from "../focusState";
import { blip } from "../sfx";

// Fixed to the viewport, deliberately outside the 3D transform — an exit
// control attached to the board itself goes off-screen the moment the camera
// pulls in far enough to be useful.
const FocusBar = () => {
  const [id, setId] = useState(getFocus());
  useEffect(() => subscribeFocus(setId), []);

  if (!id) return null;

  return (
    <div className="focus-bar">
      <button
        type="button"
        onClick={() => {
          setFocus(null);
          blip(360);
        }}
      >
        ✕ Back to the road
      </button>
      <span>or press Esc</span>
    </div>
  );
};

export default FocusBar;
