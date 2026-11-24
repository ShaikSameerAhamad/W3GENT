import type { Snapshot } from "./snapshot.js";
export function modelFit(policy: Snapshot["modelPolicy"] | undefined, activeModel: string): { fit: "no_policy" | "ok" | "outside"; tested: string[] };
