import React from "react";
import Section from "./Section";
import { about } from "../data";

const About = () => (
  <Section id="about" index="04" title="Player bio">
    <div className="max-w-[66ch] space-y-5 text-lg leading-relaxed text-dim">
      {about.map((para) => (
        <p key={para.slice(0, 24)}>{para}</p>
      ))}
    </div>
  </Section>
);

export default About;
