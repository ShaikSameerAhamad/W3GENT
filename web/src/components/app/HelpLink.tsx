import Link from "next/link";
import { IconHelp } from "@/components/shell/icons";

// The one "?" each page offers: a link to the matching Docs section.
export default function HelpLink({ anchor }: { anchor: string }) {
  return (
    <Link href={`/app/docs#${anchor}`} aria-label="Help" title="How this works" className="inline-flex align-middle text-faint transition-colors hover:text-ink">
      <IconHelp size={15} />
    </Link>
  );
}
