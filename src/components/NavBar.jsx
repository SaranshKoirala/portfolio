import React, { useState } from "react";
import { FaBars, FaTimes, FaVolumeUp, FaVolumeMute } from "react-icons/fa";
import { blip, isSfxOn, toggleSfx } from "../sfx";

const links = [
  ["stages", "Stages"],
  ["campaign", "Campaign"],
  ["skills", "Skills"],
  ["about", "About"],
  ["contact", "Contact"],
];

const NavBar = () => {
  const [open, setOpen] = useState(false);
  const [sfx, setSfx] = useState(isSfxOn());

  const handleSfx = () => {
    const next = toggleSfx();
    setSfx(next);
    if (next) blip(880); // confirm it works the moment it's switched on
  };

  return (
    <header className="fixed inset-x-0 top-0 z-30 h-[4.5rem] border-b-2 border-rule bg-ink/95 backdrop-blur">
      <nav className="shell flex h-full items-center justify-between gap-4">
        <a href="#top" className="font-display text-sm text-fg md:text-base">
          SARANSH<span className="text-gold">.</span>
        </a>

        <ul className="hidden items-center gap-7 text-sm font-semibold uppercase tracking-wider lg:flex">
          {links.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                onMouseEnter={() => blip(660)}
                className="text-dim transition-colors hover:text-gold"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSfx}
            aria-pressed={sfx}
            aria-label={sfx ? "Turn sound off" : "Turn sound on"}
            className={`border-2 p-2 transition-colors ${
              sfx
                ? "border-gold text-gold"
                : "border-rule text-dim hover:text-fg"
            }`}
          >
            {sfx ? <FaVolumeUp size={14} /> : <FaVolumeMute size={14} />}
          </button>

          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            className="border-2 border-rule p-2 text-dim lg:hidden"
          >
            {open ? <FaTimes size={14} /> : <FaBars size={14} />}
          </button>
        </div>
      </nav>

      {open && (
        <ul className="border-b-2 border-rule bg-ink px-5 py-4 text-lg font-semibold uppercase lg:hidden">
          {links.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                onClick={() => setOpen(false)}
                className="block py-2.5 text-dim"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
};

export default NavBar;
