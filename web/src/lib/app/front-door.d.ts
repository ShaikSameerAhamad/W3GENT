export type FrontDoorSite = { id: string; verified: boolean };
export type FrontDoor = { kind: "site"; siteId: string } | { kind: "inbox" } | { kind: "onboarding" };
export function frontDoor(input: { sites: FrontDoorSite[]; lastSiteId: string | null; hasWatches: boolean; hasReceipts?: boolean }): FrontDoor;
