"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Only sections that work today.
const ITEMS = [
  { href: "/app", label: "Overview" },
  { href: "/app/discover", label: "Discover" },
  { href: "/app/list", label: "List your site" },
  { href: "/app/compare", label: "Compare" },
  { href: "/app/sites", label: "Sites" },
  { href: "/app/capabilities", label: "Capabilities" },
  { href: "/app/watches", label: "Watches" },
  { href: "/app/activity", label: "Activity" },
  { href: "/app/settings", label: "Settings" },
  { href: "/app/docs", label: "Docs" },
];

export default function AppNav() {
  const path = usePathname();
  // Watch alerts not seen yet, shown on the Watches entry (in-app notifications always work).
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    fetch("/api/watches", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUnread(Number(d?.unread ?? 0)))
      .catch(() => null);
  }, [path]);
  return (
    <nav aria-label="W3GENT" className="flex flex-wrap gap-1 lg:flex-col">
      {ITEMS.map((item) => {
        const current = item.href === "/app" ? path === "/app" : path === item.href || path.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`rounded-md px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-vermilion ${
              current ? "bg-surface text-ivory" : "text-muted hover:text-ivory"
            }`}
          >
            {item.label}
            {item.href === "/app/watches" && unread ? (
              <span data-testid="nav-unread" className="ml-2 rounded-full bg-vermilion px-1.5 text-xs font-medium text-charcoal" aria-label={`${unread} new alerts`}>
                {unread}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
