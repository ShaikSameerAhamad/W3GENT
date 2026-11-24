export function preflightLiveTest(
  site: { base: string; networkName: string; networkHash: string },
  deps: { inspect: (input: { base: string; networkName: string }) => Promise<{ ok: boolean; networkHash?: string; reason?: string; detail?: string }> },
): Promise<{ ok: true } | { ok: false; reason: string; detail?: string }>;
