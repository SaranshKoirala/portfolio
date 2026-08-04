// ─────────────────────────────────────────────────────────────────────────────
// EVERYTHING THE SITE SAYS LIVES IN THIS FILE. Edit here, nowhere else.
//
// ⚠ Anything marked TODO is a placeholder Claude could not verify.
//   LinkedIn blocks automated reads, so the job history below is invented
//   structure with blank content. Fill it in before you deploy.
// ─────────────────────────────────────────────────────────────────────────────

export const GH = "https://github.com/SaranshKoirala";
export const LINKEDIN =
  "https://www.linkedin.com/in/saransh-koirala-59a217251/";
export const EMAIL = "saranshkoirala55@gmail.com";

// ─── CONTACT FORM DELIVERY ───────────────────────────────────────────────────
// The old endpoint here belonged to the template's author, not you — messages
// sent through this site went to his inbox. It has been removed.
//
// RIGHT NOW: with CONTACT_ENDPOINT empty, submitting opens the visitor's mail
// client with the message pre-filled, addressed to EMAIL above. That works
// today with no signup, but it needs the visitor to have a mail client.
//
// TO GET REAL FORM DELIVERY STRAIGHT TO YOUR GMAIL (~1 minute, no account):
//   1. Go to https://web3forms.com and enter saranshkoirala55@gmail.com
//   2. They email you an access key — paste it into CONTACT_ACCESS_KEY below
//   3. Set CONTACT_ENDPOINT to "https://api.web3forms.com/submit"
// Send yourself a test message afterwards and confirm it arrives.
export const CONTACT_ENDPOINT = "";
export const CONTACT_ACCESS_KEY = "";

export const player = {
  name: "Saransh Koirala",
  role: "Full-stack Developer", // job title
  stack: "React + Django",
  location: "Lalitpur, Nepal",
  status: "At YAJ Tech",
  since: "2026",
};

export const intro = {
  headline: "React on the front.\nDjango behind it.",
  sub: "I build the whole thing — models, endpoints, screens, and the deploy that ties them together.",
};

// ─── PROJECTS ────────────────────────────────────────────────────────────────
// Numbered in display order; the codes are just positions.
//
// complexity: 1–5, your call.
// challenge:  the single hardest problem in the build.
// learned:    what you actually walked away knowing.
//
// ⚠ The `challenge` and `blurb` lines on the student projects were inferred
//   from each repo's package.json and file tree — NOT from you. Correct
//   anything that's wrong.
export const projects = [
  {
    // ⚠ CLIENT WORK — see the NDA note at the bottom of this file before
    //   deploying. Written deliberately without naming the bank.
    code: "01",
    name: "Digital account opening",
    stack: ["React", "Django", "DRF", "PostgreSQL"],
    complexity: 5,
    challenge: "Turning a process that assumed a branch visit into something a stranger can finish on their phone",
    learned: [
      "Django REST Framework",
      "National digital ID integration",
      "Video KYC",
      "MinIO / S3",
    ],
    blurb:
      "Account opening for a Nepali commercial bank, at YAJ Tech. Applicants onboard by scanning a Nagarik App QR — the national digital ID — which prefills the application and locks the identity fields to what the ID actually returned. Behind it: OCR on uploaded documents, video-KYC session scheduling with per-slot capacity, and an onsite-visit fallback for when the digital path fails. I work both halves: React for the applicant journey, Django and DRF for the API.",
    live: null,
    repo: null,
    current: true, // renders as CURRENT instead of LIVE / SOURCE
  },
  {
    code: "02",
    name: "Portfolio",
    stack: ["React", "three.js", "WebAudio"],
    complexity: 4,
    challenge: "Putting real, selectable content inside a 3D world — the billboards are live DOM projected into the scene, not textures",
    learned: ["react-three-fiber", "Procedural textures", "Audio synthesis"],
    blurb:
      "The site you're driving through right now. A day-and-night road built in three.js where every section stands on a roadside billboard; the car, tunnel loop, engine and horn are all synthesized in code — no models, no audio files, no image assets. Source on GitHub.",
    live: "https://www.saranshkoirala.com.np",
    repo: `${GH}/portfolio`,
  },
  {
    code: "03",
    name: "bsad-datepicker",
    stack: ["React", "npm", "Zero dependencies"],
    complexity: 4,
    challenge: "Bikram Sambat and Gregorian calendars disagreeing about what month it is, with nothing off the shelf handling the switch cleanly",
    learned: ["Publishing to npm", "Library API design", "10 releases of semver"],
    // ⚠ download count is accurate as of 2026-08-02 — refresh it or drop it
    //   rather than let it quietly go stale.
    blurb:
      "A dual-mode BS/AD date picker for React, published to npm and MIT licensed. Built because Nepali banking forms need both calendars in the same field and every existing option made you pick one. No runtime dependencies, supports React 18 and 19. Around 1,500 downloads since launching in June 2026.",
    live: "https://www.npmjs.com/package/bsad-datepicker",
    repo: null, // TODO: publish the source and link it — see note below
  },
  {
    code: "04",
    name: "Food Processing System",
    stack: ["React", "MUI", "Chart.js"],
    complexity: 4,
    challenge: "Keeping a dense admin dashboard readable and fast once real row counts arrived",
    learned: ["MUI DataGrid", "Chart.js", "Date-range filtering"],
    blurb:
      "The largest codebase I've written solo — an operations dashboard with sortable data tables, charted reporting, and filtering across orders.",
    live: null,
    repo: `${GH}/Food-Processing-System`,
  },
];

// ─── EXPERIENCE ─────────────────────────────────────────────────
// Company, role and dates come from your LinkedIn export; the company summary
// from yajtechnologies.com. The `wins` are the one thing nobody but you knows —
// they are still TODO and they are the most valuable lines on this page.
export const experience = [
  {
    company: "YAJ Tech Pvt. Ltd.",
    role: "Web Developer",
    period: "2026 – Present",
    summary:
      "Kathmandu software house building custom platforms across fintech, e-governance, blockchain and ed-tech for clients in Nepal and abroad.",
    // ⚠ Drafted from your commit history across the three work repos. Every
    //   line is something you actually did — but read the NDA note below and
    //   check these with your lead before they go public.
    wins: [
      "Built the applicant-facing account opening journey in React: a multi-step form that prefills from a Nagarik App QR scan, keeps identity fields read-only to whatever the national ID returned, and drops to manual entry when the scan fails.",
      "Worked the Django and DRF side of the same product — video-KYC session assignment and per-slot capacity, document storage on MinIO, PDF generation, response audit logging, and reporting exports for the operations team.",
      "Moved hardcoded third-party credentials into environment config and fixed a reported vulnerability in the account-type reporting path.",
      "Contributed to a separate insurance customer portal in Next.js: canvas-based digital signatures on KYC forms, payload and validation fixes across policy editing, and manual-redirect fallbacks when QR onboarding fails.",
    ],
  },
];

export const education = {
  school: "New Summit College",
  degree: "BSc Computer Science & Information Technology",
  period: "2022 – 2026",
};

// ─── SKILLS ────────────────────────────────────────────────────────────
// Levels are self-assessed out of 12. Set them honestly — an interviewer will
// probe whatever you rate highest.
export const skillGroups = [
  {
    group: "Frontend",
    accent: "cyan",
    skills: [
      ["React", 10],
      ["TypeScript", 7],
      ["Next.js", 7],
      ["Tailwind", 9],
      ["Zustand / React Query", 7],
    ],
  },
  {
    group: "Backend",
    accent: "coral",
    skills: [
      ["Django", 9],
      ["Django REST Framework", 9],
      ["PostgreSQL", 7],
      ["JWT auth", 8],
      ["Node / Express", 7],
    ],
  },
  {
    group: "Tooling",
    accent: "gold",
    skills: [
      ["Git / GitLab", 9],
      ["MinIO / S3", 7],
      ["npm publishing", 8],
      ["Docker", 5],
      ["Testing", 5],
    ],
  },
];

export const about = [
  "I'm a full-stack developer in Lalitpur. React on the front, Django behind it — and the part I actually enjoy is where the two have to agree: the shape of a payload, who owns validation, what happens when a request fails halfway through a form someone has spent ten minutes filling in.",
  "Right now that means regulated fintech, where the failure cases matter more than the happy path. A QR scan that doesn't resolve, an ID that returns a name in a different script, a video-KYC slot that's already full — most of the work is the fallback, not the flow.",
  "The projects above run most complex first. The last few are student work and they're rough; I've left them in on purpose, because the distance between the bottom of that list and the top of it is the part I'm proud of.",
];

// ─── ⚠ NDA / CLIENT WORK ─────────────────────────────────────────────────────
// Project 01 and the experience entries describe work done for YAJ Tech's clients
// (a commercial bank and an insurer). They are written without naming the
// client, without internal URLs, and without architecture detail — roughly the
// level most employment agreements permit.
//
// That is a judgement call, not legal advice. YAJ Tech advertises NDAs on its
// own site. Before you deploy, ask your lead whether you may:
//   (a) describe the work at all,  (b) name the client,  (c) name the sector.
// If the answer to (a) is no, cut project 01 and the experience bullets — you still
// have bsad-datepicker, which is entirely yours and entirely public.
