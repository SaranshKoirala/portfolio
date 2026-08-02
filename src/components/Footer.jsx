import React from "react";
import { GH, LINKEDIN, EMAIL } from "../data";

const socials = [
  ["GitHub", GH],
  ["LinkedIn", LINKEDIN],
  ["Email", `mailto:${EMAIL}`],
];

const Footer = () => (
  <footer className="border-t-2 border-rule py-10">
    <div className="shell flex flex-col gap-6 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="label">
        © {new Date().getFullYear()} Saransh Koirala — Nepal
      </p>
      <ul className="flex flex-wrap gap-6 font-semibold uppercase tracking-wider">
        {socials.map(([label, href]) => (
          <li key={label}>
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-dim transition-colors hover:text-gold"
            >
              {label} ↗
            </a>
          </li>
        ))}
      </ul>
    </div>
  </footer>
);

export default Footer;
