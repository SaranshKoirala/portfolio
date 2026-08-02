import React, { useEffect, useRef, useState } from "react";
import Section from "./Section";
import { skillGroups } from "../data";

const SEGMENTS = 12;

// full class strings so Tailwind's scanner sees them
const ACCENT = { cyan: "bg-cyan", coral: "bg-coral", gold: "bg-gold" };

const Skills = () => {
  const [seen, setSeen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSeen(true); // no observer support — just show them filled
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Section id="skills" index="03" title="Stats" note="self-assessed / 12">
      <div ref={ref} className="grid gap-10 md:grid-cols-3">
        {skillGroups.map(({ group, accent, skills }) => (
          <div key={group}>
            <h3 className="label mb-5 border-b-2 border-rule pb-3">{group}</h3>
            <ul className="space-y-5">
              {skills.map(([name, level]) => (
                <li key={name}>
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-fg">{name}</span>
                    <span className="text-xs font-bold text-dim">
                      {level}/{SEGMENTS}
                    </span>
                  </div>
                  <div className="flex gap-1" aria-hidden="true">
                    {Array.from({ length: SEGMENTS }, (_, i) => (
                      <span
                        key={i}
                        style={{ transitionDelay: `${i * 30}ms` }}
                        className={`seg h-3.5 flex-1 origin-bottom ${
                          seen ? "seg-on" : ""
                        } ${i < level ? ACCENT[accent] : "bg-rule"}`}
                      />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
};

export default Skills;
