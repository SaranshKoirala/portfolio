import React from "react";
import { GH, LINKEDIN, player, intro } from "../data";
import { driveTo } from "../driveState";
import { focusBoard } from "../focusState";
import { blip } from "../sfx";

const card = [
  ["ROLE", player.role],
  ["STACK", player.stack],
  ["LOCATION", player.location],
  ["STATUS", player.status],
];

const Home = () => (
  <section
    id="top"
    className="relative flex min-h-screen items-center overflow-hidden pt-28 pb-16"
  >
    {/* single ambient glow, sitting behind everything */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-40 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 rounded-full opacity-20 blur-[120px]"
      style={{ background: "radial-gradient(circle,#FFD23F,transparent 70%)" }}
    />

    <div className="shell relative grid items-center gap-12 lg:max-w-none lg:grid-cols-[30vw_1fr_30vw] lg:px-[clamp(1rem,3vw,3.5rem)]">
      <div className="lg:col-start-1">
        <p
          className="rise flex items-center gap-2 text-xs font-bold uppercase tracking-[0.3em] text-gold"
          style={{ animationDelay: "0ms" }}
        >
          <span className="h-2 w-2 bg-gold" />
          Web Developer · YAJ Tech
        </p>

        <h1
          className="rise mt-5 font-display text-[clamp(1.9rem,7vw,4.25rem)] leading-[1.08] text-fg"
          style={{ animationDelay: "70ms" }}
        >
          {player.name.toUpperCase()}
        </h1>

        <p
          className="rise mt-6 max-w-[24ch] whitespace-pre-line text-[clamp(1.35rem,3.2vw,2rem)] font-bold leading-tight text-gold"
          style={{ animationDelay: "140ms" }}
        >
          {intro.headline}
        </p>

        <p
          className="rise mt-5 max-w-[52ch] text-lg leading-relaxed text-dim"
          style={{ animationDelay: "210ms" }}
        >
          {intro.sub}
        </p>

        <div
          className="rise mt-10 flex flex-wrap gap-4"
          style={{ animationDelay: "280ms" }}
        >
          <button
            type="button"
            onClick={() => {
              blip(760);
              const el = document.getElementById("stages");
              if (!el) return;
              // pull up just past the anchor, where the board stands alongside
              const max =
                document.documentElement.scrollHeight - window.innerHeight;
              driveTo(Math.round(el.offsetTop + max * 0.033));
            }}
            className="btn btn-primary"
          >
            ▶ Drive to projects
          </button>
          <button
            type="button"
            onClick={() => {
              blip(560);
              focusBoard("contact");
            }}
            className="btn"
          >
            ✉ Contact
          </button>
        </div>

        <p
          className="rise mt-6 flex gap-6 text-xs font-bold uppercase tracking-[0.2em]"
          style={{ animationDelay: "340ms" }}
        >
          <a
            href={GH}
            target="_blank"
            rel="noreferrer"
            className="text-dim transition-colors hover:text-gold"
          >
            GitHub ↗
          </a>
          <a
            href={LINKEDIN}
            target="_blank"
            rel="noreferrer"
            className="text-dim transition-colors hover:text-gold"
          >
            LinkedIn ↗
          </a>
        </p>
      </div>

      {/* player card */}
      <dl
        className="rise panel p-6 lg:col-start-3"
        style={{ animationDelay: "350ms", boxShadow: "8px 8px 0 #2E2A46" }}
      >
        {card.map(([key, value], i) => (
          <div
            key={key}
            className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 ${
              i ? "border-t border-rule" : ""
            }`}
          >
            <dt className="label">{key}</dt>
            <dd className="text-right font-semibold text-fg">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  </section>
);

export default Home;
