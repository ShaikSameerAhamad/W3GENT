"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { chatSites } from "@/lib/app/chat-sites.js";
import { CHAT_SITES_CHANGED } from "@/components/site/ChatSiteSwitch";

// One line in the Ask panel: which sites the chat may ask, and where to add one.
export default function ChatCanAsk({ onAdd }: { onAdd?: () => void }) {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    const read = () => setNames(chatSites().map((s) => s.name));
    read();
    window.addEventListener(CHAT_SITES_CHANGED, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(CHAT_SITES_CHANGED, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return (
    <p data-testid="chat-can-ask" className="border-b border-line px-4 py-2 text-xs text-dim">
      Chat can ask: {["VoltParts", "Mendwell", ...names].join(", ")}{" "}
      <Link href="/app/discover" onClick={onAdd} className="underline">
        Add a site
      </Link>
    </p>
  );
}
