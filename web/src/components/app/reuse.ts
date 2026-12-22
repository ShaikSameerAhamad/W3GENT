import { ensureWorkspace } from "@/lib/app/ensure.js";
// Shared types and words for capabilities and shares (Worker shapes, plan Task 2).
import type { BridgeClientClass } from "@/lib/agentic/embed-run.js";

export type Capability = {
  id: string;
  siteId: string;
  actionName: string;
  description: string;
  effect: "read" | "write" | "irreversible";
  availability: string;
  inputSchema: Record<string, unknown>;
  bridgeUrl: string;
  providerName: string;
  reuse: "none" | "read" | "write";
  embedOrigins: string[] | "*";
  basis: string;
  watch: Record<string, unknown> | null;
  readAt: string;
  siteVerified: boolean;
  shares: number;
};

export type Widget = {
  id: string;
  token: string;
  title: string;
  status: "active" | "paused" | "revoked";
  origins: string[] | "*";
  parts: { provider: { name: string; origin: string }; readShareId: string; writeShareId: string | null; actionName: string; args: Record<string, unknown>; alert: { field: string; op: string; value: number } | null }[];
  counts: { opened: number; bookOpened: number; confirmed: number; alertsStarted: number };
  createdAt: string;
};

export type Share = {
  id: string;
  token?: string;
  capabilityId: string;
  actionName: string;
  effect: string;
  provider: { name: string; origin: string; networkUrl: string };
  embedOrigins: string[] | "*";
  args: Record<string, string | number | boolean | null>;
  status: "active" | "paused" | "revoked";
  pausedBy: "owner" | "site_owner" | null;
  createdAt: string;
  revokedAt: string | null;
  counts: { opened: number; writeOpened: number; confirmed: number; cancelled: number; unknown: number };
};

export function reuseLabel(c: Pick<Capability, "reuse" | "embedOrigins">) {
  if (c.reuse === "none") return "Not reusable";
  const where = c.embedOrigins === "*" ? "any site" : c.embedOrigins.length ? "on " + c.embedOrigins.join(", ") : "full page only";
  return `Reusable: ${c.reuse}, ${where}`;
}

export function basisSentence(c: Pick<Capability, "basis" | "effect">) {
  switch (c.basis) {
    case "declared":
      return "Set by the provider's own declaration (/.well-known/w3gent.json).";
    case "not_declared":
      return "The provider's declaration doesn't list it, so it isn't reusable.";
    case "effect_mismatch":
      return "The declaration and the site disagree about what it does, so reuse is off.";
    case "default":
      return c.effect === "read" ? "The provider publishes no declaration: its shared reads may be reused anywhere." : "The provider publishes no declaration: writes are never reusable without one.";
    case "declaration_invalid":
      return "The provider's declaration isn't valid, so reuse is off.";
    case "declaration_unavailable":
      return "W3GENT's server couldn't read the provider's declaration just now, so reuse is off. Read the capabilities again later.";
    case "other_network":
      return "The provider's declaration is for another network on this site, so the default applies.";
    default:
      return "";
  }
}

export const effectLabel = (e: string) => (e === "read" ? "read" : e === "irreversible" ? "irreversible write" : "write");

let loading: Promise<BridgeClientClass> | null = null;
// The pinned runtime's bridge client (served from /runtime/), loaded once.
export function loadBridgeClient(): Promise<BridgeClientClass> {
  loading ??= import(/* webpackIgnore: true */ "/runtime/action-transport.js" as string).then((m) => m.ActionBridgeClient as BridgeClientClass);
  return loading;
}

let windowed: Promise<BridgeClientClass> | null = null;
// A client that opens a provider's window straight from the visitor's click (no extra dialog). It
// comes from its own copy of the module (the query string makes a separate instance), because the
// window handler is module-wide and the agent panel on the same page sets its own.
export function loadWindowedBridgeClient(): Promise<BridgeClientClass> {
  windowed ??= import(/* webpackIgnore: true */ "/runtime/action-transport.js?w3g-window" as string).then((m) => {
    m.setActionWindowPrompt(({ url }: { url: string }) => {
      const popup = window.open(url, "_blank", "popup,width=700,height=650");
      return popup ? Promise.resolve(popup) : Promise.reject(new Error("Allow pop-ups for this page, then try again."));
    });
    return m.ActionBridgeClient as BridgeClientClass;
  });
  return windowed;
}

// A page opened directly (a notification click, a bookmark) may be the first W3GENT page this
// browser sees. One shared ensure, as useWorkspace does: the first call sets the cookie, the
// second creates the workspace.
export async function apiJson(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null }> {
  const call = async () => {
    const r = await fetch(path, { cache: "no-store", ...init }).catch(() => null);
    const data = r ? await r.json().catch(() => null) : null;
    return { ok: Boolean(r?.ok), status: r?.status ?? 0, data };
  };
  const first = await call();
  // Refused before anything ran, so asking again after the workspace exists is safe.
  if (first.status !== 401 || first.data?.reason !== "workspace_cookie_missing") return first;
  await ensureWorkspace();
  return call();
}
