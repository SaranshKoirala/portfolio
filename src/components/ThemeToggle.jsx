import React from "react";
import { useTheme, toggleTheme } from "../themeState";
import { blip } from "../sfx";

// A pocket of sky. The knob is the sun or the moon and it travels across as
// you switch, stars fade out, a cloud drifts in — the control is a small
// version of what the whole page is about to do.
const ThemeToggle = () => {
  const theme = useTheme();
  const day = theme === "day";

  return (
    <button
      type="button"
      className={`sky${day ? " is-day" : ""}`}
      onClick={() => {
        toggleTheme();
        blip(day ? 420 : 780);
      }}
      role="switch"
      aria-checked={day}
      aria-label={day ? "Switch to night" : "Switch to morning"}
      title={day ? "Switch to night" : "Switch to morning"}
    >
      <span className="sky-stars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="sky-cloud" aria-hidden="true" />
      <span className="sky-body" aria-hidden="true" />
    </button>
  );
};

export default ThemeToggle;
