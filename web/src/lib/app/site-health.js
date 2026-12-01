// A site's health as the owner sees it at a glance (the header pill), and the one next move the
// Overview suggests. Both come from stored records only: the server's file checks, the latest live
// test, the capability records and the listing. Nothing here is estimated.
import { AGENTIFY_URL } from "../agentic/readiness.js";

const CORS = "Send the header Access-Control-Allow-Origin: * on agent-manifest.json and the network file so other sites' browsers can read them.";
export const CHECK_FIXES = {
  https: "Serve the site over HTTPS; plain HTTP works only for local testing.",
  manifest_found: `Publish agent-manifest.json at the site's base address; Cognizant's agentify-website guide shows how: ${AGENTIFY_URL}`,
  manifest_cors: CORS,
  manifest_valid: "Fix agent-manifest.json so it matches the agentic web spec (MVP Profile 0.3).",
  network_found: "Publish the network file your manifest names, at the address it gives.",
  network_cors: CORS,
  network_valid: `Fix the network file so it matches the spec; the agentify-website guide shows a valid one: ${AGENTIFY_URL}`,
  front_agent: "Name a front agent (front_man) in the network file.",
  two_agents: "Add at least one agent besides the front agent, so the network can delegate work.",
};
const TITLES = {
  https: "Served over HTTPS",
  manifest_found: "agent-manifest.json is public",
  manifest_cors: "Other sites can read the manifest",
  manifest_valid: "The manifest is valid",
  network_found: "The network file is public",
  network_cors: "Other sites can read the network file",
  network_valid: "The network file is valid",
  front_agent: "It has a front agent",
  two_agents: "It has at least two agents",
};
export const checkTitle = (id) => TITLES[id] ?? id;

export function healthSummary({ filesCheck }) {
  const checks = Array.isArray(filesCheck?.checks) ? filesCheck.checks : null;
  if (!checks || !checks.length) return { status: "unchecked", label: "Not checked yet", passed: 0, total: 0, firstFailure: null, checkedAt: null };
  const passed = checks.filter((c) => c.status === "passed").length;
  // A check it never reached (after an earlier failure) isn't a separate thing to fix.
  const failures = checks.filter((c) => c.status !== "passed" && c.detail !== "not checked");
  const first = failures[0] ?? null;
  const total = checks.length;
  return {
    status: first ? "fix" : "healthy",
    label: first ? `${passed}/${total} checks · ${failures.length} to fix` : `Healthy · ${passed}/${total} checks`,
    passed,
    total,
    firstFailure: first ? { id: first.id, title: checkTitle(first.id), detail: first.detail, fix: CHECK_FIXES[first.id] ?? "" } : null,
    checkedAt: filesCheck.checkedAt ?? null,
  };
}

// The single most useful thing to do next, in this order. Null until the site has been checked.
export function nextMove({ filesCheck, latestTest, capsCount, listed }) {
  const h = healthSummary({ filesCheck });
  if (h.status === "unchecked") return null;
  if (h.firstFailure) return { id: "fix", text: h.firstFailure.fix, cta: "Show the fix", section: "health#checks" };
  if (latestTest?.outcome !== "passed") return { id: "test", text: "Run the full test: W3GENT runs your agents once in this browser, the way a visitor's would.", cta: "Run the full test", section: "health#network" };
  if (!capsCount) return { id: "read", text: "Read the actions your site lets other sites call, so you can share them and see who uses them.", cta: "Read them", section: "actions" };
  if (!listed) return { id: "list", text: "List it in W3GENT's open index so people and agents can find it.", cta: "List it", section: "health#listing" };
  return { id: "share", text: "Share a capability as a link or an embed, and see what people do with it.", cta: "Share one", section: "actions#shares" };
}
