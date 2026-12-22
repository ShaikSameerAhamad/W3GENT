// Live test: runs another site's published agents in this browser, once, on the visitor's active
// router (W3GENT's free AI unless they set their own key), with a short probe question.
// It uses a fresh headless runtime Engine per run, allows only the tested origin, and turns the
// runtime's trace into plain steps that never carry prompts, payloads or keys.
export const PROBE = "In one sentence, what can you help with?";
// MVP §6: a private field the tested site receives must not reach its partners unless named in an
// allow rule. Nobody can name this one in advance, so it only crosses through a wildcard ("*").
export const PRIVATE_PROBE_KEY = "w3gent_private_probe";
const STEP_LIMIT = 12; // the runtime's default max_steps, which W3GENT's network also uses

export function classifyError(err) {
  const msg = String(err?.message ?? err ?? "");
  if (/allowed_peers|Policy:/.test(msg)) return "policy_refused";
  if (/cycle/i.test(msg)) return "cycle";
  if (/max(imum)? steps|step limit|budget|used all \d+ of its steps/i.test(msg)) return "over_budget";
  if (/No published network named/.test(msg)) return "network_not_found";
  if (/manifest fetch 404/.test(msg)) return "manifest_not_found";
  if (err instanceof TypeError || /Failed to fetch|NetworkError|Load failed/.test(msg)) return "blocked_by_cors";
  if (/LLM HTTP|model/i.test(msg)) return "model_error";
  if (/timed? ?out|deadline/i.test(msg)) return "timeout";
  return "unknown";
}

function toStep(d) {
  const step = { kind: String(d.kind || ""), phase: String(d.phase || "") };
  for (const k of ["origin", "peerOrigin", "network", "agent", "tool", "note"]) {
    if (typeof d[k] === "string" && d[k]) step[k] = d[k].slice(0, 300);
  }
  if (typeof d.durationMs === "number") step.ms = Math.round(d.durationMs);
  if (d.phase === "end") step.ok = d.status !== "error";
  if (typeof d.error === "string" && d.error) step.error = d.error.slice(0, 300);
  return step;
}

// `question` replaces the probe (Compare asks the visitor's own question); `replyMax` caps the reply kept.
export async function runLiveTest(networkUrl, { createEngine, deadlineMs = 60000, onStep, ask, question = PROBE, replyMax = 500 } = {}) {
  const startedAt = new Date().toISOString();
  const steps = [];
  let toolEnds = 0;
  let leaked = false;
  // Once a result is final (answer, failure or deadline), a run still going in the background
  // may not ask for consent, add steps or reach the page any more.
  let done = false;
  const finish = (outcome, reason, reply = null) => {
    done = true;
    return { outcome, reason, reply, steps: steps.slice(), startedAt, endedAt: new Date().toISOString() };
  };

  // The deadline is the site's time: it stops while the person decides on a consent card
  // (owner's test 8: Mendwell timed out in Compare while the person read the card).
  let timer;
  let left = deadlineMs;
  let since = Date.now();
  let fire;
  let deciding = 0;
  const deadline = new Promise((resolve) => {
    fire = () => resolve({ timeout: true });
    timer = setTimeout(fire, left);
  });
  const pause = () => {
    if (deciding++) return;
    clearTimeout(timer);
    left = Math.max(0, left - (Date.now() - since));
  };
  const resume = () => {
    if (--deciding) return;
    since = Date.now();
    timer = setTimeout(fire, left);
  };
  try {
    const run = (async () => {
      const engine = await createEngine();
      engine.trace.addEventListener("event", (e) => {
        const d = e.detail || {};
        if (done || d.phase === "update" || !d.kind) return;
        if (d.kind === "tool" && d.phase === "end") toolEnds++;
        // A hop with a parent is one the tested site made (W3GENT's own call to it has none).
        // The runtime redacts values in the trace but keeps the field names.
        if (d.kind === "remote_call" && d.phase === "start" && d.parent && d.requestPayload?.sly_data && PRIVATE_PROBE_KEY in d.requestPayload.sly_data) leaked = true;
        const step = toStep(d);
        if (steps.length < 200) steps.push(step);
        onStep?.(step);
      });
      // Every further hop (a partner the tested site calls) goes through W3GENT's consent card.
      // Without a hook the runtime would allow it silently.
      // The card names the partner, its host and what it will be asked (the runtime gives a host, no scheme).
      engine.onConsent = async (info) => {
        if (done || !ask) return "decline";
        const label = info.peerLabel && info.peerLabel !== info.peerOrigin ? `${String(info.peerLabel).slice(0, 80)} (${info.peerOrigin})` : info.peerOrigin;
        const asking = info.requestText ? ` It will be asked: "${String(info.requestText).slice(0, 200)}"` : "";
        pause();
        let ok;
        try {
          ok = await ask(info.peerOrigin, `let ${label} run its agents in your browser for this live test.${asking}`);
        } finally {
          if (!done) resume();
        }
        return ok && !done ? "allow" : "decline";
      };
      await engine.loadTop();
      engine.runtimeAllowedPeers.add(new URL(networkUrl).origin);
      const session = await engine.resolveRemote(networkUrl, [], null);
      const probe = { [PRIVATE_PROBE_KEY]: crypto.randomUUID() };
      const answer = await session.invoke({ user_message: { text: question }, sly_data: probe });
      // Runtime 295c757 wraps the reply as { result: { text }, slyData }; older ones returned it bare.
      return { result: answer && typeof answer === "object" && "slyData" in answer && answer.result ? answer.result : answer };
    })();
    const outcome = await Promise.race([run, deadline]);
    if (outcome.timeout) return finish("failed", "timeout");
    const { result } = outcome;
    // The runtime returns "Error from <host>: <message>" instead of throwing when a peer run fails.
    if (typeof result === "string") {
      const m = result.match(/^Error from [^:]+: ([\s\S]*)$/);
      return m ? finish("failed", classifyError(new Error(m[1]))) : result.trim() ? finish("passed", null, result.trim().slice(0, replyMax)) : finish("failed", "model_error");
    }
    const text = String(result?.text ?? "").trim();
    // A reply doesn't clear a run whose agents hit a denied origin or a loop on the way.
    // The runtime may also stop a cycle by skipping the looping tool, leaving only a composition_skip note.
    const blocked = leaked
      ? "private_context_leak"
      : steps.some((s) => s.kind === "composition_skip")
      ? "cycle"
      : steps.map((s) => s.error && classifyError(new Error(s.error))).find((r) => r === "policy_refused" || r === "cycle");
    if (text && blocked) return finish("failed", blocked, text.slice(0, replyMax));
    if (text) return finish("passed", null, text.slice(0, replyMax));
    // Exhausting the step limit yields an empty reply rather than an error (upstream issue #63).
    return finish("failed", toolEnds >= STEP_LIMIT ? "over_budget" : "model_error");
  } catch (err) {
    return finish("failed", classifyError(err));
  } finally {
    clearTimeout(timer);
  }
}

// Browser only: a fresh Engine configured like the runtime's own boot() (same BYOK setup).
export async function createBrowserEngine() {
  const [{ Engine }, { TraceBus }, byok] = await Promise.all([
    import(/* webpackIgnore: true */ "/runtime/engine.js"),
    import(/* webpackIgnore: true */ "/runtime/trace.js"),
    import(/* webpackIgnore: true */ "/runtime/byok.js"),
  ]);
  const setup = byok.loadTabByokSetup(byok.getSelectedByokProfile());
  return new Engine({
    originUrl: location.origin,
    trace: new TraceBus(),
    sandboxWorkerUrl: location.origin + "/runtime/sandbox-worker.js",
    byokKey: setup.key,
    routerOverride: setup.router,
    modelOverride: setup.model,
  });
}
