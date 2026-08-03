import React, { useEffect, useState } from "react";
import { drive, subscribe } from "../driveState";
import { blip } from "../sfx";
import { setFocus } from "../focusState";

// Shown parked in the dark at the end of the road. Driving on (hold ↑ or keep
// scrolling) also answers it — the buttons are for people who want buttons.
const EndCard = () => {
  const [state, setState] = useState({ show: false, lap: 0 });

  useEffect(
    () =>
      subscribe((d) => {
        setState((cur) =>
          cur.show === d.atEnd && cur.lap === d.lap
            ? cur
            : { show: d.atEnd, lap: d.lap }
        );
      }),
    []
  );

  if (!state.show) return null;

  const again = () => {
    blip(760);
    // the drive loop counts the lap when it sees the jump-to-start
    window.scrollTo({ top: 1, behavior: "instant" });
    drive.lap += 1;
  };

  const contact = () => {
    blip(560);
    const el = document.getElementById("contact");
    if (!el) return;
    // land just short of the board, then pull the camera onto it — the same
    // focus zoom as clicking the board, so the form is front and centre
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const anchor = el.offsetTop / Math.max(max, 1);
    window.scrollTo({
      top: Math.round((anchor + 0.033) * max),
      behavior: "instant",
    });
    setTimeout(() => setFocus("contact"), 80);
  };

  return (
    <div className="end-card" role="dialog" aria-label="End of the road">
      <p className="end-flag" aria-hidden="true">
        🏁
      </p>
      <h2>End of the road</h2>
      <p className="end-sub">
        {state.lap === 0
          ? "That's the whole run — every project, the lot."
          : `Lap ${state.lap + 1} done. Still here? I like you.`}
        <br />
        The tunnel loops back to the start.
      </p>
      <div className="end-actions">
        <button type="button" className="btn btn-primary" onClick={again}>
          ⟳ One more lap
        </button>
        <button type="button" className="btn" onClick={contact}>
          ✉ Straight to contact
        </button>
      </div>
      <p className="end-hint">…or just keep driving</p>
    </div>
  );
};

export default EndCard;
