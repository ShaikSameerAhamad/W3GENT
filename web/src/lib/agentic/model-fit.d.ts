import type { Snapshot } from "./snapshot.js";
export function modelFit(policy: Snapshot["modelPolicy"] | undefined, activeModel: string): { fit: "no_policy" | "ok" | "outside"; tested: string[] };
export const FREE_MODEL: string;
export function activeModel(): Promise<string>;
