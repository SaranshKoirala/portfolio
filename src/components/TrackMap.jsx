import React, { useEffect, useState } from "react";
import useDrive from "../useDrive";
import { blip } from "../sfx";

const CHECKPOINTS = [
  ["top", "Top"],
  ["stages", "Projects"],
  ["campaign", "Experience"],
  ["skills", "Skills"],
  ["about", "About"],
  ["contact", "Contact"],
];

// Real positions, measured — an evenly-spaced map would lie about where
// you are on the page.
const measure = () =>
  CHECKPOINTS.map(([id, label]) => {
    const el = document.getElementById(id);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const at = el && max > 0 ? Math.min(el.offsetTop / max, 1) : 0;
    return { id, label, at };
  });

const TrackMap = () => {
  const { progress } = useDrive();
  const [marks, setMarks] = useState([]);

  useEffect(() => {
    const update = () => setMarks(measure());
    update();
    window.addEventListener("resize", update);
    // sections shift as fonts and images settle
    const t = setTimeout(update, 600);
    return () => {
      window.removeEventListener("resize", update);
      clearTimeout(t);
    };
  }, []);

  return (
    <nav aria-label="Page sections" className="trackmap">
      <span aria-hidden="true" className="trackmap-line" />
      <span
        aria-hidden="true"
        className="trackmap-line trackmap-line-filled"
        style={{ height: `${progress * 100}%` }}
      />

      {marks.map(({ id, label, at }) => {
        const passed = progress >= at - 0.01;
        return (
          <a
            key={id}
            href={`#${id}`}
            onClick={() => blip(700)}
            style={{ top: `${at * 100}%` }}
            className={`trackmap-dot ${passed ? "is-passed" : ""}`}
          >
            <span className="trackmap-label">{label}</span>
          </a>
        );
      })}

      <span
        aria-hidden="true"
        className="trackmap-car"
        style={{ top: `${progress * 100}%` }}
      >
        ▲
      </span>
    </nav>
  );
};

export default TrackMap;
