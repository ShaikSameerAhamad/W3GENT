"use client";
import { useCallback, useEffect, useState } from "react";
import { ensureWorkspace } from "@/lib/app/ensure.js";

export type WorkspaceStatus = "loading" | "ready" | "no_cookie" | "backend_unavailable" | "limited";
export type Workspace = { id: string; createdAt: string };
export type WorkspaceView = {
  status: WorkspaceStatus;
  workspace?: Workspace;
  counts?: { activity: number; sites?: number; tests?: number; connections?: number };
  refresh: () => Promise<void>;
};

// Makes sure this browser has a workspace (the server sets the httpOnly cookie), then reads it.
// The same records the agents read through website_get_workspace_state.
export function useWorkspace(): WorkspaceView {
  const [state, setState] = useState<Omit<WorkspaceView, "refresh">>({ status: "loading" });

  const refresh = useCallback(async () => {
    try {
      // The page's one shared ensure (two at once could each set a different cookie). Still
      // "pending" after it means this browser didn't keep the cookie.
      const ensured = await ensureWorkspace();
      if (ensured.status === 0) return setState({ status: "backend_unavailable" });
      if (ensured.status === 429) return setState({ status: "limited" });
      if (ensured.status >= 500) return setState({ status: "backend_unavailable" });
      if (ensured.body?.pending) return setState({ status: "no_cookie" });
      const r = await fetch("/api/workspace/state", { cache: "no-store" });
      if (r.status === 401) return setState({ status: "no_cookie" });
      if (!r.ok) return setState({ status: "backend_unavailable" });
      const data = await r.json();
      setState({ status: "ready", workspace: data.workspace, counts: data.counts });
    } catch {
      setState({ status: "backend_unavailable" });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...state, refresh };
}

export const STATUS_MESSAGES: Record<Exclude<WorkspaceStatus, "ready">, string> = {
  loading: "Loading your workspace…",
  no_cookie: "W3GENT needs a first-party cookie to keep your workspace. Allow cookies for this site, then reload.",
  backend_unavailable: "Backend unavailable — W3GENT's public agent files still work, but your workspace can't be loaded right now.",
  limited: "Too many new workspaces were created from your network today. Try again tomorrow, or use the browser where you already have one.",
};
