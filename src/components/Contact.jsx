import React, { useState } from "react";
import Section from "./Section";
import { CONTACT_ENDPOINT, CONTACT_ACCESS_KEY, EMAIL } from "../data";
import { blip } from "../sfx";

const field =
  "w-full border-2 border-rule bg-ink px-4 py-3 text-fg transition-colors focus:border-gold focus:outline-none";

// No endpoint configured yet → hand the message to the visitor's mail client
// addressed to EMAIL, so the form still reaches the right inbox.
const openMailClient = ({ name, email, message }) => {
  const subject = `Portfolio message from ${name}`;
  const body = `${message}\n\n— ${name} (${email})`;
  window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
};

const Contact = () => {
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
    fetch(CONTACT_ENDPOINT, {
      method: "POST",
      body: new FormData(form),
    })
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
    <Section id="contact" index="05" title="Continue?" note="1 credit">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.25fr]">
        <div className="max-w-[34ch] space-y-5">
          <p className="text-lg leading-relaxed text-dim">
            Hiring, collaborating, or telling me I got something wrong — all of
            it lands in the same inbox.
          </p>
          <p className="text-sm text-dim">
            Or skip the form:{" "}
            <a
              href={`mailto:${EMAIL}`}
              className="font-semibold text-fg underline decoration-gold decoration-2 underline-offset-4 hover:text-gold"
            >
              {EMAIL}
            </a>
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          method="POST"
          action={CONTACT_ENDPOINT || undefined}
          className="panel space-y-6 p-6 md:p-8"
        >
          {CONTACT_ACCESS_KEY && (
            <input type="hidden" name="access_key" value={CONTACT_ACCESS_KEY} />
          )}

          <div>
            <label htmlFor="name" className="label mb-2 block">
              Name
            </label>
            <input id="name" type="text" name="name" required className={field} />
          </div>

          <div>
            <label htmlFor="email" className="label mb-2 block">
              Email
            </label>
            <input
              id="email"
              type="email"
              name="email"
              required
              className={field}
            />
          </div>

          <div>
            <label htmlFor="message" className="label mb-2 block">
              Message
            </label>
            <textarea
              id="message"
              name="message"
              rows="5"
              required
              className={`${field} resize-none`}
            />
          </div>

          <button
            type="submit"
            disabled={status === "sending"}
            className="btn btn-primary w-full justify-center disabled:opacity-60"
          >
            {status === "sending" ? "Sending…" : "▶ Send message"}
          </button>

          <p role="status" aria-live="polite" className="text-sm font-semibold">
            {status === "success" && (
              <span className="text-cyan">
                Sent. I'll reply within a day or two.
              </span>
            )}
            {status === "mailto" && (
              <span className="text-cyan">
                Your mail app should be opening. If it didn't, email {EMAIL}.
              </span>
            )}
            {status === "error" && (
              <span className="text-coral">
                That didn't send. Email me directly at {EMAIL}.
              </span>
            )}
          </p>
        </form>
      </div>
    </Section>
  );
};

export default Contact;
