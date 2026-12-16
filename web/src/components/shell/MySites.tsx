"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteIcon from "@/components/shell/SiteIcon";
import Menu from "@/components/ui/Menu";
import { siteDisplayName } from "@/lib/app/site-name.js";
import { useSites, type ShellSite } from "@/components/shell/useSites";
import { IconChevrons, IconCheck, IconPlus } from "@/components/shell/icons";

const host = (s: ShellSite) => {
  try {
    return new URL(s.networkUrl).host;
  } catch {
    return s.origin;
  }
};

function SiteRow({ s, current, onPick }: { s: ShellSite; current: boolean; onPick: (id: string) => void }) {
  return (
    <button type="button" role="menuitemradio" aria-checked={current} onClick={() => onPick(s.id)} className="!h-auto py-1.5">
      <SiteIcon id={s.id} name={siteDisplayName(s)} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[13.5px] font-medium text-ink">{siteDisplayName(s)}</span>
        <span className="truncate text-xs text-faint">{host(s)}</span>
      </span>
      {current ? <IconCheck size={15} className="shrink-0 text-ember" /> : null}
    </button>
  );
}

export type Shown = { kind: "site"; site: ShellSite } | { kind: "example"; name: string } | { kind: "none" } | { kind: "loading" };

// The "My sites" switcher: the site whose pages sit under it, and a menu grouped into the sites this
// workspace verified, the ones it follows (public view), and "Add your site".
export default function MySites({ shown, compact }: { shown: Shown; compact?: boolean }) {
  const router = useRouter();
  const { yours, following, setLastSite } = useSites();
  const pick = (id: string) => {
    setLastSite(id);
    router.push(`/app/s/${id}`);
  };
  // Held in place while the site list loads, so the sidebar doesn't change shape when it arrives.
  if (shown.kind === "loading") return <div className={`u-skel w-full ${compact ? "h-9" : "h-11"}`} aria-hidden="true" />;
  const currentId = shown.kind === "site" ? shown.site.id : null;
  const name = shown.kind === "site" ? siteDisplayName(shown.site) : shown.kind === "example" ? shown.name : "No site yet";
  const sub = shown.kind === "site" ? (shown.site.verified ? "Verified owner" : "Following · public view") : shown.kind === "example" ? "Example · read-only" : "Add one you run";
  return (
    <Menu
      label={`My sites: ${name}. Switch site`}
      menuLabel="Switch site"
      className="w-full"
      float
      triggerClass={`flex w-full items-center gap-2.5 rounded-[9px] border border-line bg-panel px-1.5 text-left hover:border-line2 ${compact ? "h-9" : "h-11 tab:justify-center full:justify-start"}`}
      trigger={
        <>
          {shown.kind === "site" ? (
            <SiteIcon id={shown.site.id} name={name} />
          ) : (
            <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[9px] border border-line2 bg-raised text-xs font-semibold text-dim" aria-hidden="true">
              {shown.kind === "example" ? name.slice(0, 1) : <IconPlus size={14} />}
            </span>
          )}
          <span className={`min-w-0 flex-1 leading-tight ${compact ? "" : "tab:hidden full:block"}`}>
            <span className="block truncate text-[13.5px] font-medium text-ink">{name}</span>
            {compact ? null : <span className="block truncate text-xs text-faint">{sub}</span>}
          </span>
          <IconChevrons size={15} className={`shrink-0 text-faint ${compact ? "" : "tab:hidden full:block"}`} />
        </>
      }
    >
      <div className="max-h-[calc(100dvh-120px)] w-[280px] max-w-[calc(100vw-24px)] overflow-y-auto">
        {yours.length ? (
          <>
            <p className="u-mh">My sites</p>
            {yours.map((s) => (
              <SiteRow key={s.id} s={s} current={s.id === currentId} onPick={pick} />
            ))}
          </>
        ) : null}
        {following.length ? (
          <>
            <p className="u-mh">Following · public view</p>
            {following.map((s) => (
              <SiteRow key={s.id} s={s} current={s.id === currentId} onPick={pick} />
            ))}
          </>
        ) : null}
        {shown.kind === "example" ? (
          <>
            <p className="u-mh">Example · read-only</p>
            <Link href="/app/example" role="menuitem">
              <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[9px] border border-line2 bg-raised text-xs font-semibold text-dim" aria-hidden="true">
                {name.slice(0, 1)}
              </span>
              <span className="truncate">{name}</span>
            </Link>
          </>
        ) : null}
        <hr />
        <Link href="/app/add-site" role="menuitem" className="text-ember-ink">
          <IconPlus size={14} />
          Add your site
        </Link>
      </div>
    </Menu>
  );
}
