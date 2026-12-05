"use client";
import { useEffect, useState } from "react";

// Each icon is asked for once per tab session.
const asked = new Map<string, Promise<string | null>>();
function load(id: string) {
  let p = asked.get(id);
  if (!p) {
    p = fetch(`/api/sites/${id}/icon`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (typeof d?.icon === "string" && d.icon.startsWith("data:image/") ? (d.icon as string) : null))
      .catch(() => null);
    asked.set(id, p);
  }
  return p;
}

// A site's own icon, read by W3GENT's server; the site's first letter when it publishes none.
export default function SiteIcon({ id, name }: { id: string; name: string }) {
  const [icon, setIcon] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setIcon(null);
    load(id).then((i) => live && setIcon(i));
    return () => {
      live = false;
    };
  }, [id]);
  return (
    <span className="flex size-[30px] shrink-0 items-center justify-center overflow-hidden rounded-[9px] border border-white/10 bg-white/[0.06]" aria-hidden="true">
      {icon ? (
        <img src={icon} alt="" className="size-5 object-contain" />
      ) : (
        <span data-testid="site-letter" className="text-sm font-semibold text-ink">
          {name.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}
