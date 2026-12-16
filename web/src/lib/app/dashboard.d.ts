import type { Inbox, InboxAlert, SiteEvent } from "@/components/app/o2-types";
export type SinceItem = { kind: "alert" | "receipt" | "site"; title: string; detail: string; at: string; href: string; isNew: boolean };
export type DashboardModel = {
  empty: boolean;
  counts: { waitsRunning: number; needsYou: number; receipts: number; mySites: number };
  callout: InboxAlert | null;
  since: SinceItem[];
  getStarted: { items: { key: "wait" | "confirm" | "tour" | "site"; done: boolean }[]; show: boolean };
};
export declare function dashboardModel(input: {
  inbox: Inbox | null;
  watches: { status: string }[] | null;
  receipts: unknown[] | null;
  sites: { id: string; verified: boolean }[] | null;
  siteEvents?: { siteId: string; siteName: string; events: SiteEvent[] | undefined }[];
  lastVisit?: string | null;
  tourDone?: boolean;
  dismissedGetStarted?: boolean;
}): DashboardModel;
