type Store = Pick<Storage, "getItem" | "setItem"> | undefined;
export type ChatSite = { name: string; url: string };
export const CHAT_SITES_KEY: "w3gent.chatSites";
export const MAX_CHAT_SITES: 3;
export function chatSites(storage?: Store): ChatSite[];
export function setChatSite(site: ChatSite, on: boolean, storage?: Store): { ok: true } | { ok: false; reason: "full" | "invalid" };
export function isChatSite(address: string, storage?: Store): boolean;
