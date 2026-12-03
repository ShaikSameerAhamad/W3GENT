// skill/SKILL.md and its exact schemas (owner design 10.1), for personal and coding agents.
const cell = (s) => String(s ?? "").replace(/\s+/g, " ").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/`/g, "'").replace(/</g, "&lt;").trim();
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "site";

const inputs = (schema) => {
  const required = new Set(Array.isArray(schema?.required) ? schema.required : []);
  const names = Object.entries(schema?.properties ?? {}).map(([n, p]) => `${cell(n)}: ${cell(p?.type ?? "any")}${required.has(n) ? "" : " (optional)"}`);
  return names.join(", ") || "none";
};

export function skillFiles({ site, name, caps, header }) {
  const about = cell(site.snapshot?.description) || `The ${name} website.`;
  const table = caps.length
    ? ["| Action | Effect | Inputs | What it does |", "| --- | --- | --- | --- |", ...caps.map((c) => `| \`${c.actionName}\` | ${c.effect} | ${inputs(c.inputSchema)} | ${cell(c.description)} |`)].join("\n")
    : "This site shares no actions yet.";
  const md = `---
name: ${slug(name)}
description: ${JSON.stringify(`Use ${name}'s own website actions. ${about}`.slice(0, 900))}
---
<!-- ${header} -->

# ${cell(name)}

${about}

## How to call it

The site is part of the open agentic web. Its network is at ${site.networkUrl} and it is
called through the open agentic web runtime (https://github.com/cognizant-ai-labs/agentic-web).
The exact input schemas are in \`references/actions.json\`.

## Actions

${table}

These are the actions the site's bridge shares with W3GENT. The site decides which other
sites may call each one.

## Rules

- Writes and irreversible actions open the site's own window, and the visitor confirms there.
- Never send personal data unless the action asks for it.
- Report only what the site returns.
`;
  const json = JSON.stringify({ generated: header, network: site.networkUrl, actions: caps.map((c) => ({ name: c.actionName, effect: c.effect, description: c.description, inputSchema: c.inputSchema })) }, null, 2) + "\n";
  return [
    { path: "skill/SKILL.md", text: md },
    { path: "skill/references/actions.json", text: json },
  ];
}
