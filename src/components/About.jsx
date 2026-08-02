import React from "react";
import BoardFace from "./BoardFace";
import { about } from "../data";

// Two paragraphs to a page. One each made four pages of a board nobody is
// going to click through four times.
const PER_PAGE = 2;

const chunks = about.reduce((acc, para, i) => {
  if (i % PER_PAGE === 0) acc.push([]);
  acc[acc.length - 1].push(para);
  return acc;
}, []);

const About = () => (
  <BoardFace
    index="05"
    title="About"
    pages={chunks.map((group) => (
      <article key={group[0].slice(0, 24)}>
        {group.map((para) => (
          <p key={para.slice(0, 24)} className="board-copy board-copy-lg">
            {para}
          </p>
        ))}
      </article>
    ))}
  />
);

export default About;
