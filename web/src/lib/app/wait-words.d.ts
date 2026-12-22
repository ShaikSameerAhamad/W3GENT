import type { WaitExample } from "./wait.js";
type Op = "gt" | "gte" | "equals" | "lte" | "lt";
export type PairSide = { capabilityId: string; itemValue: string; field: string; op: string; value: string };
export const OP_WORDS: Record<Op, string>;
export function fieldWords(field: string): string;
export function itemWords(key: string): string;
export function waitTitle(w: { itemValue: string; field: string; op: string; value: number }): string;
export function nowWords(field: string, value: number): string;
export function pairStart(caps: { id: string; bridgeUrl: string; watch: Record<string, unknown> | null }[], examples: WaitExample[]): [PairSide, PairSide] | null;
