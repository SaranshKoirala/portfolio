import React from "react";
import ThemeToggle from "./ThemeToggle";

// Name and time of day. The sound button is gone — audio comes on with the
// engine when the car is started (E), like a car's does.
const NavBar = () => (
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
      </div>
    </div>
  </header>
);

export default NavBar;
