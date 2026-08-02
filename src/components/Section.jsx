import React from "react";

// Section headers read like a game menu title: a gold index chip, the name,
// then a rule running to the edge.
const Section = ({ id, index, title, note, children }) => (
  <section id={id} className="py-20 md:py-28">
    <div className="shell">
      <div className="mb-10 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="border-2 border-gold px-2 py-1 font-display text-xs text-gold">
          {index}
        </span>
        <h2 className="font-display text-xl uppercase text-fg md:text-2xl">
          {title}
        </h2>
        <span className="hidden h-0.5 flex-1 bg-rule sm:block" />
        {note && <span className="label">{note}</span>}
      </div>
      {children}
    </div>
  </section>
);

export default Section;
