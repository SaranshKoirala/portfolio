import React, { useEffect } from "react";
import useDrive from "../useDrive";
import { setEngineSpeed } from "../sfx";

const MAX_SPEED = 240;
const TRACK_KM = 4.8; // the page, expressed as a distance

// -120° at rest, +120° at redline
const needleAngle = (speed) => -120 + (Math.min(speed, MAX_SPEED) / MAX_SPEED) * 240;

const ticks = Array.from({ length: 9 }, (_, i) => -120 + i * 30);

const Hud = () => {
  const { speed, progress } = useDrive();

  // engine note tracks speed; no-ops entirely while sound is muted
  useEffect(() => setEngineSpeed(speed / MAX_SPEED), [speed]);

  const gear = Math.min(6, Math.max(1, Math.ceil((speed / MAX_SPEED) * 6) || 1));

  return (
    <div aria-hidden="true" className="hud">
      <svg viewBox="0 0 120 74" className="hud-dial">
        <path
          d="M 14 62 A 46 46 0 0 1 106 62"
          fill="none"
          stroke="#2E2A46"
          strokeWidth="7"
          strokeLinecap="round"
        />
        {/* redline */}
        <path
          d="M 88 26 A 46 46 0 0 1 106 62"
          fill="none"
          stroke="#FF4D6D"
          strokeWidth="7"
          strokeLinecap="round"
          opacity="0.65"
        />
        {ticks.map((angle) => (
          <line
            key={angle}
            x1="60"
            y1="24"
            x2="60"
            y2="29"
            stroke="#9A93B0"
            strokeWidth="1.5"
            transform={`rotate(${angle} 60 62)`}
          />
        ))}
        <line
          x1="60"
          y1="62"
          x2="60"
          y2="28"
          stroke="#FFD23F"
          strokeWidth="2.5"
          strokeLinecap="round"
          transform={`rotate(${needleAngle(speed)} 60 62)`}
          style={{ transition: "transform 90ms linear" }}
        />
        <circle cx="60" cy="62" r="4" fill="#FFD23F" />
      </svg>

      <div className="hud-readout">
        <div>
          <span className="hud-value">{String(speed).padStart(3, "0")}</span>
          <span className="hud-unit">km/h</span>
        </div>
        <div className="hud-meta">
          <span>
            GEAR <b className="text-gold">{gear}</b>
          </span>
          <span>
            {(progress * TRACK_KM).toFixed(1)} / {TRACK_KM} km
          </span>
        </div>
      </div>
    </div>
  );
};

export default Hud;
