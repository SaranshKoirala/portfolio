import React from "react";
import Section from "./Section";
import { campaign, education } from "../data";

const Campaign = () => (
  <Section id="campaign" index="02" title="Campaign" note="paid work">
    <div className="space-y-8">
      {campaign.map((job) => (
        <article key={job.company} className="panel p-6 md:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h3 className="font-display text-xl uppercase text-fg">
              {job.company}
            </h3>
            <span className="label">{job.period}</span>
          </div>

          <p className="mt-2 font-semibold text-gold">{job.role}</p>
          <p className="mt-4 max-w-[66ch] leading-relaxed text-dim">
            {job.summary}
          </p>

          <ul className="mt-7 space-y-4 border-t-2 border-rule pt-7">
            {job.wins.map((win) => (
              <li key={win} className="flex gap-4">
                <span aria-hidden="true" className="mt-1 text-coral">
                  ▸
                </span>
                <span className="max-w-[64ch] leading-relaxed text-fg">
                  {win}
                </span>
              </li>
            ))}
          </ul>
        </article>
      ))}

      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-2 border-dashed border-rule p-6">
        <div>
          <span className="label">Education</span>
          <p className="mt-2 font-semibold text-fg">{education.school}</p>
          <p className="text-sm text-dim">{education.degree}</p>
        </div>
        <span className="label">{education.period}</span>
      </div>
    </div>
  </Section>
);

export default Campaign;
