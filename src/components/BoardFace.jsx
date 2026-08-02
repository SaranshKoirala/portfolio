import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { blip } from "../sfx";

// The face of a roadside board. Pages through its content in place — you can't
// read a paragraph off a hoarding you're passing, so the board shows one thing
// at a time and you click through it.
const BoardFace = ({ index, title, note, pages }) => {
  const [page, setPage] = useState(0);
  const count = pages.length;
  const go = (delta, freq) => {
    setPage((p) => (p + delta + count) % count);
    blip(freq);
  };

  return (
    <div className="board">
      <div className="board-lamps" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="board-glow" aria-hidden="true" />

      <div className="board-face">
        <div className="board-head">
          <span className="board-cp">{index}</span>
          <h2>{title}</h2>
          {note && <span className="board-note">{note}</span>}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={page}
            className="board-body"
            initial={{ opacity: 0, x: 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -22 }}
            transition={{ duration: 0.2, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {pages[page]}
          </motion.div>
        </AnimatePresence>

        {count > 1 && (
          <nav className="board-pager" aria-label={`${title} pages`}>
            <button type="button" onClick={() => go(-1, 440)}>
              ‹ Prev
            </button>
            <span aria-live="polite">
              {page + 1} / {count}
            </span>
            <button type="button" onClick={() => go(1, 680)}>
              Next ›
            </button>
          </nav>
        )}
      </div>

    </div>
  );
};

export default BoardFace;
