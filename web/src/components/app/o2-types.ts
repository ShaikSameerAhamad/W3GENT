// The Worker's O2 shapes (owner analytics, the inbox and the receipts wallet), as the pages read them.
export type InboxAlert = {
  kind: "alert";
  id: string;
  watchId: string;
  title: string;
  provider: string;
  field: string;
  observed: number;
  startedFrom: string | null;
  createdAt: string;
  seen: boolean;
  waiting: boolean;
  url: string;
};
export type InboxReceipt = { kind: "receipt"; id: string; provider: string; summary: string | null; reference: string | null; status: "confirmed" | "unknown"; createdAt: string; url: string };
export type Inbox = { ok: true; unread: number; waiting: InboxAlert[]; latest: (InboxAlert | InboxReceipt)[] };

export type ReceiptCheck = { result: "valid" | "not_found" | "mismatch" | "unreachable"; providerStatus: string | null; checkedAt: string };
export type Receipt = {
  id: string;
  provider: string;
  origin: string;
  actionName: string;
  via: "share" | "watch" | "chat";
  startedFrom: string | null;
  // The watched field, for a receipt from an alert.
  field: string | null;
  status: "confirmed" | "unknown";
  reference: string | null;
  summary: string | null;
  verifyUrl: string | null;
  check: ReceiptCheck | null;
  createdAt: string;
  evidence: { value: number | string | null; revision: string | null; sourceTime: string | null; declarationHash: string | null } | null;
};

export type DemandItem = {
  actionName: string;
  item: string;
  watching: number;
  joinedToday: number | null;
  conditions: { field: string; op: string; value: number; watching: number }[];
  otherConditions: number | null;
  startedFrom: { host: string; watching: number }[];
};
export type Demand = { ok: true; origin: string; generatedAt: string; minGroup: number; items: DemandItem[]; hiddenItems: number; keyCreatedAt?: string | null };

export type CallerRow = {
  caller: string;
  label: string;
  source: "w3gent" | "hook";
  calls: number;
  lastSeen: string;
  channels: { embed: number; link: number; alert: number };
  actions: { actionName: string; calls: number; confirmed: number; cancelled: number; unknown: number }[];
};
export type SiteEvent = { kind: "waiting_milestone" | "new_caller" | "check_failing" | "files_changed"; detail: Record<string, unknown>; at: string };
export type Analytics = {
  ok: true;
  base: string;
  days: 1 | 7 | 30;
  countingSince: string | null;
  generatedAt: string;
  waiting: { rootOnly: boolean; watching: number | null; joinedToday: number | null; items: DemandItem[]; hiddenItems: number };
  calls: { total: number; previousTotal: number; callers: CallerRow[]; other: { calls: number; callers: number }; byDay: { day: string; parts: { caller: string; n: number }[] }[]; hook?: { installed: boolean; lastReportAt: string | null; droppedToday: boolean } };
  alerts: { alerts: number | null; receipts: number | null };
  events?: SiteEvent[];
};

// "12 min ago", "3 h ago", "Yesterday", "2 Dec".
export function ago(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return "";
  const s = Math.max(0, (nowMs - Date.parse(iso)) / 1000);
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 172800) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
