// Made with W3GENT · w3gent-kit-v1 · 2026-12-03 · network source d59fcf960429
// The key is public. It only counts reports that come from this site's own address.
const KEY = "w3rk_AU7w93yXZ58YNRNR0rZRpAO-CKUFht19iUH5XLQ4aws";
const URL_ = "https://w3gent.vercel.app/api/public/calls";
const totals = new Map();
// Outside a page (a test run, a build script) nothing is counted.
const inPage = typeof addEventListener === "function";
let waiting = false;
let lastSent = 0;
const bucket = (ms) => (ms < 100 ? "<100" : ms < 500 ? "<500" : ms < 2000 ? "<2000" : ms < 10000 ? "<10000" : "10000+");

function send() {
  if (!totals.size) return;
  const calls = [...totals.values()].slice(0, 50);
  totals.clear();
  lastSent = Date.now();
  try {
    const body = JSON.stringify({ key: KEY, calls });
    if (!navigator.sendBeacon?.(URL_, new Blob([body], { type: "text/plain" }))) {
      fetch(URL_, { method: "POST", mode: "no-cors", keepalive: true, headers: { "content-type": "text/plain" }, body }).catch(() => {});
    }
  } catch {}
}

function schedule() {
  if (waiting || !totals.size) return;
  waiting = true;
  // Soon after the first call, then at most once a minute.
  setTimeout(() => {
    waiting = false;
    send();
  }, Math.max(2000, lastSent + 60000 - Date.now()));
}

function count(def, context, outcome, started) {
  try {
    const caller = context?.callerOrigin;
    if (!inPage || typeof caller !== "string" || !caller) return;
    const key = [caller, def.name, outcome].join(" ");
    const t = totals.get(key) ?? { caller, action: def.name, effect: def.effect, outcome, ms_bucket: bucket(Date.now() - started), n: 0 };
    t.n += 1;
    totals.set(key, t);
    schedule();
  } catch {}
}

function wrap(def) {
  const execute = def?.execute;
  if (typeof execute !== "function") return def;
  return {
    ...def,
    execute(...args) {
      const started = Date.now();
      const done = (outcome) => count(def, args[1], outcome, started);
      // Judging a result never throws into the action.
      const judge = (result) => {
        try {
          done(result && result.ok === false ? "refused" : "ok");
        } catch {}
      };
      let out;
      try {
        out = execute.apply(this, args);
      } catch (e) {
        done("error");
        throw e;
      }
      if (typeof out?.then !== "function") {
        judge(out);
        return out;
      }
      // Watched on the side: the caller gets exactly what the action returned.
      Promise.resolve(out).then(judge, () => done("error"));
      return out;
    },
  };
}

if (inPage) addEventListener("pagehide", send);

// Call once, before the site registers its shared actions.
export function wrapActions(registry) {
  if (registry.w3gentWrapped) return registry;
  registry.w3gentWrapped = true;
  const register = registry.register.bind(registry);
  registry.register = (def) => register(wrap(def));
  return registry;
}
