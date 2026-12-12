import React, { useEffect, useState } from "react";
import { drive, subscribe } from "../driveState";
import { blip } from "../sfx";
import { focusBoard } from "../focusState";

// Shown parked in the dark at the end of the road. Driving on (hold W or keep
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
    focusBoard("contact");
  };

  return (
    <div className="end-card" role="dialog" aria-label="End of the road">
      <p className="end-flag" aria-hidden="true">
        🏁
      </p>
      <h2>End of the road</h2>
      <p className="end-sub">
        {state.lap === 0 && "That's the whole run — every project, the lot."}
        {state.lap === 1 && "Lap 2 done. Still here? I like you."}
        {state.lap === 2 &&
          "Lap 3. The traffic respawns — my gratitude doesn't run out."}
        {state.lap === 3 && "Lap 4. Have you found all the secrets yet?"}
        {state.lap >= 4 &&
          `Lap ${state.lap + 1}?! Just email me already — the form's one board back.`}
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
