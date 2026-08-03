import React from "react";
import BoardFace from "./BoardFace";
import { about } from "../data";

// One page — the whole bio fits a single board face.
const About = () => (
  <BoardFace
    index="05"
    title="About"
    pages={[
      <article key="bio">
        {about.map((para) => (
          <p key={para.slice(0, 24)} className="board-copy board-copy-lg">
            {para}
          </p>
        ))}
      </article>,
    ]}
  />
);

export default About;
