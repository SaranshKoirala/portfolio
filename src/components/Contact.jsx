import React, { useState } from "react";
import BoardFace from "./BoardFace";
import { CONTACT_ENDPOINT, CONTACT_ACCESS_KEY, EMAIL } from "../data";
import { blip } from "../sfx";

// No endpoint configured yet → hand the message to the visitor's mail client
// addressed to EMAIL, so the form still reaches the right inbox.
const openMailClient = ({ name, email, message }) => {
  const subject = `Portfolio message from ${name}`;
  const body = `${message}\n\n— ${name} (${email})`;
  window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
};

const ContactForm = () => {
  const [status, setStatus] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    const values = Object.fromEntries(new FormData(form));

    if (!CONTACT_ENDPOINT) {
      openMailClient(values);
      setStatus("mailto");
      blip(760);
      return;
    }

    setStatus("sending");
    fetch(CONTACT_ENDPOINT, { method: "POST", body: new FormData(form) })
      .then((res) => {
        if (!res.ok) throw new Error(res.statusText);
        setStatus("success");
        blip(1040);
        form.reset();
      })
      .catch(() => {
        setStatus("error");
        blip(180);
      });
  };

  return (
    <form
      onSubmit={handleSubmit}
      method="POST"
      action={CONTACT_ENDPOINT || undefined}
      className="board-form"
    >
      {CONTACT_ACCESS_KEY && (
        <input type="hidden" name="access_key" value={CONTACT_ACCESS_KEY} />
      )}

      <label htmlFor="c-name">Name</label>
      <input id="c-name" type="text" name="name" required />

      <label htmlFor="c-email">Email</label>
      <input id="c-email" type="email" name="email" required />

      <label htmlFor="c-msg">Message</label>
      <textarea id="c-msg" name="message" rows="4" required />

      <button
        type="submit"
        disabled={status === "sending"}
        className="btn btn-primary"
      >
        {status === "sending" ? "Sending…" : "▶ Send message"}
      </button>

      <p role="status" aria-live="polite" className="form-status">
        {status === "success" && (
          <span className="t-cyan">Sent. I'll reply within a day or two.</span>
        )}
        {status === "mailto" && (
          <span className="t-cyan">
            Your mail app should be opening. If it didn't, email {EMAIL}.
          </span>
        )}
        {status === "error" && (
          <span className="t-coral">
            That didn't send. Email me directly at {EMAIL}.
          </span>
        )}
      </p>
    </form>
  );
};

const Contact = () => (
  <BoardFace
    index="06"
    title="Contact"
    note="get in touch"
    pages={[
      <ContactForm key="form" />,
      <article key="reach">
        <p className="board-copy board-copy-lg">
          Hiring, collaborating, or telling me I got something wrong — all of it
          lands in the same inbox.
        </p>
        <p className="board-copy">
          Or skip the form:{" "}
          <a href={`mailto:${EMAIL}`} className="link">
            {EMAIL}
          </a>
        </p>
      </article>,
    ]}
  />
);

export default Contact;
