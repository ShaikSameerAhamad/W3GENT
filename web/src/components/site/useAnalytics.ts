"use client";
import { useCallback, useEffect, useState } from "react";
import { apiJson } from "@/components/app/reuse";
import type { Analytics } from "@/components/app/o2-types";

// One verified site's analytics for a period (1, 7 or 30 days), from the Worker's single answer.
export function useAnalytics(siteId: string, days: 1 | 7 | 30, enabled = true) {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!enabled) return;
    setError(null);
    const r = await apiJson(`/api/sites/${siteId}/analytics?days=${days}`);
    if (r.ok && r.data) setData(r.data as unknown as Analytics);
    else setError(r.status === 403 ? "not_verified" : "W3GENT couldn't load this site's numbers. Try again in a moment.");
  }, [siteId, days, enabled]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, reload };
}
