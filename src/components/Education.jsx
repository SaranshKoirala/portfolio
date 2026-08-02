import React from "react";
import BoardFace from "./BoardFace";
import { education } from "../data";

const Education = () => (
  <BoardFace
    index="03"
    title="Education"
    note="degree"
    pages={[
      <article key="degree">
        <h3 className="board-title">{education.school}</h3>
        <p className="board-sub t-gold">{education.degree}</p>
        <p className="board-copy">{education.period}</p>
      </article>,
    ]}
  />
);

export default Education;
