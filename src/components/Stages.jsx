import React from "react";
import BoardFace from "./BoardFace";
import { projects, GH } from "../data";
import { blip } from "../sfx";

const statusOf = (p) => {
  if (p.current) return { text: "Current", tone: "t-gold", dot: "d-gold" };
  if (p.live) return { text: "Live", tone: "t-cyan", dot: "d-cyan" };
  return { text: "Source only", tone: "t-dim", dot: "d-dim" };
};

const ProjectPage = ({ project }) => {
  const status = statusOf(project);
  return (
    <article>
      <div className="row-between">
        <span className="tag tag-gold">Project {project.code}</span>
        <span className={`tag ${status.tone}`}>
          <i className={`dot ${status.dot}`} />
          {status.text}
        </span>
      </div>

      <h3 className="board-title">{project.name}</h3>
      <p className="board-sub">{project.stack.join("  ·  ")}</p>

      <dl className="board-dl">
        <dt>Complexity</dt>
        <dd className="stars" aria-label={`${project.complexity} out of 5`}>
          <span aria-hidden="true">
            {"★".repeat(project.complexity)}
            <i>{"★".repeat(5 - project.complexity)}</i>
          </span>
        </dd>
        <dt>Challenge</dt>
        <dd className="strong">{project.challenge}</dd>
        <dt>Learned</dt>
        <dd className="chips">
          {project.learned.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </dd>
      </dl>

      <p className="board-copy">{project.blurb}</p>

      {(project.live || project.repo) && (
        <div className="board-actions">
          {project.live && (
            <a
              href={project.live}
              target="_blank"
              rel="noreferrer"
              onClick={() => blip(880)}
              className="btn btn-primary"
            >
              Live site ↗
            </a>
          )}
          {project.repo && (
            <a
              href={project.repo}
              target="_blank"
              rel="noreferrer"
              onClick={() => blip(440)}
              className="btn"
            >
              Source ↗
            </a>
          )}
        </div>
      )}
    </article>
  );
};

const Projects = () => (
  <BoardFace
    index="01"
    title="Projects"
    note="most complex first"
    pages={[
      ...projects.map((p) => <ProjectPage key={p.code} project={p} />),
      <article key="all">
        <h3 className="board-title">Everything else</h3>
        <p className="board-copy">
          Every project's source, plus the smaller experiments that didn't
          make this list.
        </p>
        <div className="board-actions">
          <a href={GH} target="_blank" rel="noreferrer" className="btn">
            github.com/SaranshKoirala ↗
          </a>
        </div>
      </article>,
    ]}
  />
);

export default Projects;
