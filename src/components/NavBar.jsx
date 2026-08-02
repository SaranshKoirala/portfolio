import React, { useState } from "react";
import { FaVolumeUp, FaVolumeMute } from "react-icons/fa";
import { blip, isSfxOn, toggleSfx } from "../sfx";
import ThemeToggle from "./ThemeToggle";

// Not a nav bar — two floating clusters over the scene. The header itself is
// transparent and click-through; only the clusters take pointer events, so the
// road behind stays visible and clickable right up to the top of the page.
const NavBar = () => {
  const [sfx, setSfx] = useState(isSfxOn());

  const handleSfx = () => {
    const next = toggleSfx();
    setSfx(next);
    if (next) blip(880); // confirm it works the moment it's switched on
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex h-[4.5rem] items-center">
      <div className="shell flex w-full items-center justify-between gap-4">
        <a
          href="#top"
          className="brand-mark pointer-events-auto font-display text-sm text-fg transition-opacity hover:opacity-70 md:text-base"
        >
          SARANSH<span className="text-gold">.</span>
        </a>

        <div className="chrome-cluster pointer-events-auto">
          <ThemeToggle />

          <button
            type="button"
            onClick={handleSfx}
            aria-pressed={sfx}
            aria-label={sfx ? "Turn sound off" : "Turn sound on"}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              sfx ? "text-gold" : "text-dim hover:text-fg"
            }`}
          >
            {sfx ? <FaVolumeUp size={14} /> : <FaVolumeMute size={14} />}
          </button>
        </div>
      </div>
    </header>
  );
};

export default NavBar;
