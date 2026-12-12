import React, { useState } from "react";
import { blip } from "../sfx";

const KEY = "sk-controls";

// How to drive. Bottom-right, out of the driving sightline, and collapsible —
// once you know the keys the strip is just noise. The choice sticks.
const Controls = () => {
  // hidden by default — the ? is always there for whoever wants the map
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "shown";
    } catch {
      return false;
    }
  });

  const toggle = () => {
    const next = !open;
    setOpen(next);
    blip(next ? 700 : 420);
    try {
      localStorage.setItem(KEY, next ? "shown" : "hidden");
    } catch {
      /* not fatal — it just won't persist */
    }
  };

  return (
    <div className="controls">
      {open && (
        <div className="controls-strip">
          <span>
            <kbd>E</kbd> start / stop engine
          </span>
          <span>
            <kbd>W</kbd> accelerate
          </span>
          <span>
            <kbd>S</kbd> brake · reverse
          </span>
          <span>
            <kbd>A</kbd>
            <kbd>D</kbd> steer
          </span>
          <span>
            <kbd>H</kbd> horn
          </span>
          <span>
            <kbd>V</kbd> driver's view
          </span>
          <span>
            <kbd>M</kbd> radio on / off
          </span>
          <span>
            <kbd>←</kbd>
            <kbd>→</kbd> previous / next song
          </span>
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> volume up / down
          </span>
          <span className="controls-hint">psst — the road keeps secrets</span>
        </div>
      )}
      <button
        type="button"
        className="controls-toggle"
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? "Hide controls help" : "Show controls help"}
        title={open ? "Hide controls" : "How to drive"}
      >
        {open ? "×" : "?"}
      </button>
    </div>
  );
};

export default Controls;
