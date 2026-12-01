/**
 * All landing-page copy and links in one place.
 * Copy is taken verbatim from the W3GENT Master Design Handoff v2 (21 Nov 2026).
 * Links: the handoff allows only real destinations. Until they exist, Launch Studio points to STUDIO_URL
 * (placeholder '#') and the nav/footer show no other links.
 */
export const STUDIO_URL = "/app";
export const CTA_LABEL = "Launch Studio"; // the only CTA wording, everywhere
// O1: a live, read-only example dashboard (VoltParts on production). The link shows only when set.
export const DEMO_DASHBOARD_URL = process.env.NEXT_PUBLIC_DEMO_DASHBOARD || "";
export const DEMO_LABEL = "See a live dashboard";

export const hero = {
  eyebrow: "W3GENT — The Agentic Web Engine",
  headline: ["The Agentic Web.", "Under Your Command."],
  body: "Turn the capabilities of the agentic web into something extraordinary. Connect, create, and bring new possibilities to life.",
};

export const platform = {
  eyebrow: "Section 02 · The Platform",
  headline: ["Everything Connected.", "Everything in Control."],
  body: "A unified space to explore the agentic web, connect capabilities across websites, and build experiences on your terms.",
  // Illustrative composition (generic example domains; not a claim about specific integrations).
  sources: [
    { domain: "shop.example", tag: "Product search", mono: "S" },
    { domain: "travel.example", tag: "Booking", mono: "T" },
    { domain: "docs.example", tag: "Knowledge", mono: "D" },
    { domain: "pay.example", tag: "Checkout", mono: "P" },
  ],
  experience: {
    title: "Your experience",
    rows: [
      { label: "Find the right option", via: "shop.example" },
      { label: "Reserve a slot", via: "travel.example" },
      { label: "Answer with context", via: "docs.example" },
      { label: "Complete with approval", via: "pay.example" },
    ],
  },
  nodes: [
    { id: "explore", label: "Explore", detail: "the agentic web" },
    { id: "connect", label: "Connect", detail: "capabilities across websites" },
    { id: "build", label: "Build", detail: "experiences on your terms" },
  ],
};

export const superpowers = {
  eyebrow: "Section 03 · Superpowers · How it works",
  headline: "Meet Your Superpowers.",
  body: "Four core capabilities. Working together to turn the agentic web into real outcomes.",
  // Working microcopy (handoff p.16) — may be copy-edited before launch without changing behaviour.
  powers: [
    { id: "discover", label: "Discover", color: "#238DFF", text: "Find agent-ready capabilities across the web." },
    { id: "connect", label: "Connect", color: "#25E992", text: "Bring compatible websites and agents together." },
    { id: "create", label: "Create", color: "#B75DFF", text: "Build experiences using reusable web capabilities." },
    { id: "act", label: "Act", color: "#FF8732", text: "Turn intentions into outcomes, with control over execution." },
  ],
} as const;

export const trust = {
  eyebrow: "04 / Trust & Control",
  headline: ["Power,", "With Permission."],
  body: "Know what's happening. Decide what runs. See what happened.",
  kicker: "One request. Three moments of control.",
  steps: [
    { n: "01", title: "Visibility", text: "Understand the requested operation, scope and destination." },
    { n: "02", title: "Authority", text: "Review and approve or reject sensitive actions." },
    { n: "03", title: "Traceability", text: "Inspect authorization, execution and the result." },
  ],
  // The single illustrative request that travels through all three states (conceptual UI only).
  request: {
    title: "Send a message",
    summary: "An agent proposes sending a message on your behalf.",
    source: "Website agent",
    destination: "example.com",
    operation: "Send one message",
  },
};

export const faq = {
  eyebrow: "Frequently asked questions",
  headline: ["Good Questions.", "Clear Answers."],
  body: "Everything worth knowing before getting started.",
  // Only the first answer is approved in the handoff. The others are short neutral placeholders —
  // replace them with validated product copy before launch.
  items: [
    {
      q: "Does W3GENT work with every website?",
      a: "Designed for compatible agent-enabled websites — ordinary sites aren't automatically converted into agents.",
    },
    { q: "Do I need to build my own agents?", a: "Answer to be confirmed before launch." },
    { q: "What can I build with W3GENT?", a: "Answer to be confirmed before launch." },
    { q: "Can agents execute actions without my approval?", a: "Answer to be confirmed before launch." },
    { q: "Can I see what my agents have done?", a: "Answer to be confirmed before launch." },
  ],
};

export const finalCta = {
  headline: "The Next Move Is Yours.",
  body: "Take your ideas further with W3GENT.",
  tagline: "Connect. Verify. Act.",
};

/**
 * Footer. The handoff allows only REAL destinations: on-page sections are real today; legal / social / contact
 * entries render only once a URL is filled in.
 */
export const footer = {
  tagline: "The Agentic Web Engine",
  blurb: "Turn the capabilities of the agentic web into something extraordinary.",
  sections: [
    { label: "Platform", href: "#platform" },
    { label: "Superpowers", href: "#superpowers" },
    { label: "Trust & Control", href: "#trust" },
    { label: "FAQ", href: "#faq" },
  ],
  // fill in when ready, e.g. { label: "Privacy", href: "https://…" }
  legal: [] as { label: string; href: string }[],
  social: [] as { label: string; href: string }[],
  contact: "" as string, // e.g. "hello@…"
};
