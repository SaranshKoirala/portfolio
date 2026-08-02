import React from "react";
import BoardFace from "./BoardFace";
import { experience } from "../data";

const Experience = () => (
  <BoardFace
    index="02"
    title="Experience"
    note="professional"
    pages={[
      ...experience.map((job) => (
        <article key={job.company}>
          <div className="row-between">
            <h3 className="board-title">{job.company}</h3>
            <span className="tag t-dim">{job.period}</span>
          </div>
          <p className="board-sub t-gold">{job.role}</p>
          <p className="board-copy">{job.summary}</p>
          <ul className="board-list">
            {job.wins.map((win) => (
              <li key={win}>
                <i aria-hidden="true">▸</i>
                <span>{win}</span>
              </li>
            ))}
          </ul>
        </article>
      )),
    ]}
  />
);

export default Experience;
