import type { Analytics, SiteEvent } from "@/components/app/o2-types";
export const PALETTE: string[];
export type Tile = { value: string; delta: string | null; line: string; next: { label: string; href: string } | null };
export function deltaLine(total: number, previous: number, days: number): string | null;
export function tileValues(a: Analytics): { waiting: Tile; calls: Tile; conversion: Tile };
export type ChartPart = { caller: string; label: string; color: string; n: number };
export function chartSeries(a: Analytics, palette?: string[]): { days: { day: string; label: string; parts: ChartPart[]; total: number }[]; legend: { caller: string; label: string; color: string }[]; max: number };
export function evidenceLine(r: { field?: string | null; evidence: { value: number | string | null; revision: string | null; sourceTime: string | null; declarationHash: string | null } | null }): string | null;
export function sinceLines(events: SiteEvent[] | undefined, seenAt: string | null): string[];
