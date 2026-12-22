// start_watch, in W3GENT's own window (Plan 7). Another site's agent asked; the visitor sees who,
// what W3GENT would check (read fresh from the provider), and confirms or cancels here. The caller
// gets only the watch id and a summary. Served to the window from /w3gent/start-watch.js.
import { pushState, subscribe } from "./push-client.js";
import { reasonSentence } from "./reasons.js";

export const HOLD_MS = 5000;
export const CANCELLED = "The visitor cancelled in W3GENT's window. No watch was started.";
export const UNKNOWN = "We couldn't confirm whether the watch started. Don't retry; open W3GENT's Watches page to check.";
const CADENCE_WORDS = { 60: "every minute", 300: "every 5 minutes", 900: "every 15 minutes", 3600: "every hour" };

const hostOf = (origin) => {
  try {
    return new URL(origin).host;
  } catch {
    return "another site";
  }
};

async function call(fetchImpl, url, body) {
  const r = await fetchImpl(url, { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, ok: r.ok, data: await r.json().catch(() => null) };
}

// The two ensure calls useWorkspace makes: the first sets the cookie, the second creates the workspace.
async function ensure(fetchImpl) {
  let r = await call(fetchImpl, "/api/workspace/ensure");
  if (r.data?.pending) r = await call(fetchImpl, "/api/workspace/ensure");
  if (r.data?.pending) return "no_cookie";
  return r.ok ? "ok" : r.data?.reason || "backend_unavailable";
}

export function startSpec(draft, callerHost, alerts, viaHost = null) {
  const every = CADENCE_WORDS[draft.cadence] || `every ${draft.cadence} seconds`;
  const when = draft.current.sourceTime ? ` (provider's update time ${new Date(draft.current.sourceTime).toLocaleString()})` : "";
  return {
    heading: "Watch with W3GENT",
    intro: `${viaHost ? `A live widget on ${viaHost}` : `The assistant on ${callerHost}`} asked W3GENT to watch this for you. W3GENT's server checks ${draft.provider.name}'s public feed ${every}, even when every tab is closed, and alerts you once when it becomes true. Nothing is reserved.`,
    title: draft.describe.title,
    current: `Now: ${draft.field} is ${draft.current.value}${when}.`,
    baseline: draft.trueNow ? `This is already true now (${draft.field} is ${draft.current.value}). You'll be alerted the next time it becomes true after being false.` : null,
    alerts,
    every,
    // The caller declared where it hears about this; the visitor still has to tick it.
    tell: draft.tell?.host ?? null,
  };
}

const ALERTS = { on: "on", off: "offer", unsupported: "page", denied: "page" };

export const StartWatch = {
  // args are already checked by bridge-actions.js (startArgs); context.callerOrigin is the runtime's.
  async start(args, context, { fetchImpl = (...a) => fetch(...a), render, showReason, win = globalThis, holdMs = HOLD_MS, origin = globalThis.location?.origin, host = globalThis.location?.host, push } = {}) {
    // A refusal before the form is shown in W3GENT's window too, until closed or held, so the
    // visitor reads it from W3GENT itself, not only through the caller's agents.
    const refuse = async (code, reason) => {
      if (showReason) {
        let timer;
        await Promise.race([showReason(reason), new Promise((r) => (timer = setTimeout(r, holdMs)))]);
        clearTimeout(timer);
      }
      return { ok: false, code, reason };
    };
    const p = push || { state: () => pushState(win, { fetchImpl }), subscribe: () => subscribe({ win, fetchImpl }) };
    const ws = await ensure(fetchImpl).catch(() => "backend_unavailable");
    if (ws === "no_cookie") return refuse("workspace_unavailable", `W3GENT needs a first-party cookie to keep your watch. Allow cookies for ${host || "this site"}, then try again.`);
    if (ws !== "ok") return refuse(ws, reasonSentence(ws));
    const body = { provider: args.provider, ...(args.actionName ? { actionName: args.actionName } : {}), item: args.item, field: args.field, op: args.op, value: args.value, cadence: args.cadence, requestedBy: context.callerOrigin };
    const drafted = await call(fetchImpl, "/api/watches/external/draft", body).catch(() => null);
    if (!drafted?.ok || !drafted.data?.draft) {
      const code = drafted?.data?.reason || "backend_unavailable";
      return refuse(code, reasonSentence(code));
    }
    const draft = drafted.data.draft;
    const state = await p.state().catch(() => "unsupported");
    const spec = startSpec(draft, hostOf(context.callerOrigin), ALERTS[state] || "page", args.via ? hostOf(args.via) : null);

    return new Promise((resolve) => {
      let busy = false;
      let settled = false;
      const finish = (result) => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };
      const view = render(spec, {
        // Called from the visitor's click, so the notification prompt comes from their gesture.
        async onConfirm({ alertMe, tell } = {}) {
          if (busy || settled) return;
          busy = true;
          let alertsOn = state === "on";
          if (!alertsOn && alertMe && state === "off") alertsOn = (await p.subscribe().catch(() => ({ ok: false }))).ok === true;
          let r;
          try {
            r = await call(fetchImpl, "/api/watches/external", tell && spec.tell ? { ...body, tell: true } : body);
          } catch {
            // Settled now (no second submit), answered once the visitor has read it.
            settled = true;
            busy = false;
            const result = { ok: false, outcome: "unknown", reason: UNKNOWN };
            let answered = false;
            const answer = () => {
              if (!answered) {
                answered = true;
                clearTimeout(timer);
                resolve(result);
              }
            };
            const timer = setTimeout(answer, holdMs);
            view.showError(UNKNOWN, { final: true, onClose: answer });
            return;
          }
          busy = false;
          if (!r.ok || !r.data?.watch) return view.showError(reasonSentence(r.data?.reason || "backend_unavailable"));
          settled = true;
          const w = r.data.watch;
          const manage = `${origin}/app/waits/${w.id}`;
          const result = {
            ok: true,
            watchId: w.id,
            summary: `W3GENT is watching ${w.describe.title}, ${CADENCE_WORDS[w.cadence] || spec.every}. Nothing is reserved; the visitor gets one alert when it becomes true.`,
            alertsInThisBrowser: alertsOn,
            manage,
            // W3GENT's random reference: the caller's page keeps it to match the callback.
            ...(r.data.callbackRef ? { callbackRef: r.data.callbackRef } : {}),
          };
          let answered = false;
          const answer = () => {
            if (!answered) {
              answered = true;
              clearTimeout(timer);
              resolve(result);
            }
          };
          const timer = setTimeout(answer, holdMs);
          view.showDone({ title: r.data.resumed ? "You already had this watch, paused. It's active again." : r.data.existing ? "You already watch this." : "Watch started", describe: w.describe, manage, alertsOn, ...(tell && spec.tell && !r.data.callbackRef ? { notTold: spec.tell } : {}) }, answer);
        },
        onCancel() {
          if (!busy) finish({ ok: false, reason: CANCELLED });
        },
        // The view keeps Cancel off while a start is in flight.
        busy: () => busy,
      });
    });
  },
};
