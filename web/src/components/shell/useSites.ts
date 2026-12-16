"use client";
import { ensureWorkspace } from "@/lib/app/ensure.js";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ExampleSite } from "@/lib/app/example.js";

export type ShellSite = { id: string; networkName: string; networkUrl: string; origin: string; verified: boolean; snapshot?: { description?: string; brand?: string | null } };
export type SitesView = {
  sites: ShellSite[] | null;
  /** The last read of the sites failed (sites is then [] so the shell still works). */
  failed: boolean;
  yours: ShellSite[];
  following: ShellSite[];
  lastSiteId: string | null;
  setLastSite: (id: string) => void;
  reload: () => Promise<void>;
  /** VoltParts' public dashboard as the read-only example; null when not configured or off; undefined while loading. */
  example: ExampleSite | null | undefined;
};

const LAST = "w3g_last_site";
export const SitesContext = createContext<SitesView | null>(null);

// The workspace's sites for the shell (switcher, palette, front door), split into the ones this
// workspace verified and the ones it follows. The last opened site lives in this browser only.
export function useSitesState(): SitesView {
  const [sites, setSites] = useState<ShellSite[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [lastSiteId, setLastSiteId] = useState<string | null>(null);
  const [example, setExample] = useState<ExampleSite | null | undefined>(undefined);
  const reload = useCallback(async () => {
    await ensureWorkspace();
    const r = await fetch("/api/sites", { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    setFailed(!Array.isArray(d?.sites));
    setSites(Array.isArray(d?.sites) ? d.sites : []);
  }, []);
  useEffect(() => {
    try {
      setLastSiteId(localStorage.getItem(LAST));
    } catch {}
    void reload();
    fetch("/api/example")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setExample(d?.ok && d.example ? (d.example as ExampleSite) : null))
      .catch(() => setExample(null));
  }, [reload]);
  const setLastSite = useCallback((id: string) => {
    setLastSiteId(id);
    try {
      localStorage.setItem(LAST, id);
    } catch {}
  }, []);
  const list = sites ?? [];
  return { sites, failed, yours: list.filter((s) => s.verified), following: list.filter((s) => !s.verified), lastSiteId, setLastSite, reload, example };
}

export function useSites(): SitesView {
  const v = useContext(SitesContext);
  if (!v) throw new Error("useSites outside the app shell");
  return v;
}
