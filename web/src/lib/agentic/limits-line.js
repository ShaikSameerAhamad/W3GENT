// What a run may use at most, from the pinned runtime's own per-message limits (runtime/engine.js,
// the composition budget in runTurn). A test reads them from the runtime, so a runtime change fails
// the build instead of leaving this line wrong (Plan 7b, design §7.14).
export const RUNTIME_LIMITS = { agentCalls: 24, partnerCalls: 4, perPartner: 1, seconds: 90 };

export function limitsLine() {
  const l = RUNTIME_LIMITS;
  return `At most ${l.agentCalls} agent calls, ${l.partnerCalls} partner calls (${l.perPartner} per partner site) and ${l.seconds} seconds per message, the pinned runtime's limits.`;
}
