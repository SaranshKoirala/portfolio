import React, { useState } from "react";
import Section from "./Section";
import { stages, GH } from "../data";
import { blip } from "../sfx";

const statusOf = (s) => {
  if (s.current) return { text: "In progress", tone: "text-gold", dot: "bg-gold" };
  if (s.live) return { text: "Cleared", tone: "text-cyan", dot: "bg-cyan" };
  return { text: "Source only", tone: "text-dim", dot: "bg-rule" };
};

const Stages = () => {
  // stages are sorted hardest-first, so index 0 is the one worth landing on
  const [active, setActive] = useState(0);
  const stage = stages[active];
  const status = statusOf(stage);

  return (
    <Section
      id="stages"
      index="01"
      title="Stage select"
      note={`${stages.length} stages · hardest first`}
    >
      {/* the run map — one button per stage, connected in order */}
      <div className="-mx-5 mb-10 overflow-x-auto px-5 pb-4 md:mx-0 md:px-0">
        <ul className="flex min-w-max items-center gap-0">
          {stages.map((s, i) => {
            const st = statusOf(s);
            const selected = i === active;
            return (
              <li key={s.code} className="flex items-center">
                {i > 0 && (
                  <span aria-hidden="true" className="h-0.5 w-6 bg-rule md:w-12" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActive(i);
                    blip(560 + i * 55);
                  }}
                  aria-current={selected ? "true" : undefined}
                  aria-label={`Stage ${s.code}, ${s.name}, ${st.text}`}
                  className={`relative flex h-14 w-16 shrink-0 flex-col items-center justify-center border-2 font-display text-[0.7rem] transition-all ${
                    selected
                      ? "-translate-y-1 border-gold bg-gold text-ink"
                      : "border-rule bg-surface text-dim hover:border-gold hover:text-gold"
                  } ${s.current && !selected ? "halo border-gold/60 text-gold" : ""}`}
                >
                  {s.code}
                  <span
                    aria-hidden="true"
                    className={`mt-1 h-1.5 w-1.5 rounded-full ${
                      selected ? "bg-ink" : st.dot
                    }`}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* key= remounts the card so it re-animates on every selection */}
      <article key={active} className="pop panel p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="label text-gold">Stage {stage.code}</span>
          <span
            className={`flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] ${status.tone}`}
          >
            <span className={`h-2 w-2 rounded-full ${status.dot}`} />
            {status.text}
          </span>
        </div>

        <h3 className="mt-3 font-display text-2xl uppercase text-fg md:text-3xl">
          {stage.name}
        </h3>
        <p className="mt-2 text-sm text-dim">{stage.stack.join("  ·  ")}</p>

        <dl className="mt-7 grid gap-x-8 gap-y-5 border-t-2 border-rule pt-7 md:grid-cols-[10ch_1fr]">
          <dt className="label">Difficulty</dt>
          <dd className="tracking-[0.3em] text-coral" aria-label={`${stage.difficulty} out of 5`}>
            <span aria-hidden="true">
              {"★".repeat(stage.difficulty)}
              <span className="text-rule">{"★".repeat(5 - stage.difficulty)}</span>
            </span>
          </dd>

          <dt className="label">Boss</dt>
          <dd className="max-w-[60ch] font-semibold leading-relaxed text-fg">
            {stage.boss}
          </dd>

          <dt className="label">Loot</dt>
          <dd className="flex flex-wrap gap-2">
            {stage.loot.map((item) => (
              <span
                key={item}
                className="border border-rule bg-ink px-2.5 py-1 text-xs font-semibold text-dim"
              >
                {item}
              </span>
            ))}
          </dd>
        </dl>

        <p className="mt-7 max-w-[68ch] leading-relaxed text-dim">
          {stage.blurb}
        </p>

        {(stage.live || stage.repo) && (
          <div className="mt-8 flex flex-wrap gap-4">
            {stage.live && (
              <a
                href={stage.live}
                target="_blank"
                rel="noreferrer"
                onClick={() => blip(880)}
                className="btn btn-primary"
              >
                ▶ Play ↗
              </a>
            )}
            {stage.repo && (
              <a
                href={stage.repo}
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

      <p className="mt-6 text-sm text-dim">
        Every stage's source is on{" "}
        <a
          href={GH}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-fg underline decoration-gold decoration-2 underline-offset-4 hover:text-gold"
        >
          github.com/SaranshKoirala ↗
        </a>
      </p>
    </Section>
  );
};

export default Stages;
