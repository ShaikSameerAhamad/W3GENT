import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Look = { variant?: "default" | "primary" | "ghost" | "danger"; size?: "md" | "sm" };
const attrs = ({ variant = "default", size = "md" }: Look) => ({ "data-v": variant === "default" ? undefined : variant, "data-size": size === "sm" ? "sm" : undefined });

export function Button({ variant, size, className = "", ...rest }: Look & ComponentProps<"button">) {
  return <button type="button" {...rest} {...attrs({ variant, size })} className={`u-b ${className}`} />;
}

// A link that looks like a button. External links open in a new tab and say so to screen readers.
export function ButtonLink({ variant, size, className = "", href, external, children, ...rest }: Look & { href: string; external?: boolean; children: ReactNode } & Omit<ComponentProps<"a">, "href">) {
  const a = attrs({ variant, size });
  if (external)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" {...rest} {...a} className={`u-b ${className}`}>
        {children}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  return (
    <Link href={href} {...rest} {...a} className={`u-b ${className}`}>
      {children}
    </Link>
  );
}
