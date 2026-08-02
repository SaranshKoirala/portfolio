import React from "react";
import BoardFace from "./BoardFace";
import { skillGroups } from "../data";

const SEGMENTS = 12;
const ACCENT = { cyan: "s-cyan", coral: "s-coral", gold: "s-gold" };

const Skills = () => (
  <BoardFace
    index="04"
    title="Skills"
    note="self-rated out of 12"
    pages={skillGroups.map(({ group, accent, skills }) => (
      <article key={group}>
        <h3 className="board-title">{group}</h3>
        <ul className="meters">
          {skills.map(([name, level]) => (
            <li key={name}>
              <div className="row-between">
                <span className="strong">{name}</span>
                <span className="t-dim">
                  {level}/{SEGMENTS}
                </span>
              </div>
              <div className="meter" aria-hidden="true">
                {Array.from({ length: SEGMENTS }, (_, i) => (
                  <span
                    key={i}
                    className={i < level ? ACCENT[accent] : "s-off"}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      </article>
    ))}
  />
);

export default Skills;
