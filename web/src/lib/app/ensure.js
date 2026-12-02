// Ensuring this browser's workspace, once at a time per page. The first ensure only sets the cookie
// and the second, sent with it, creates the workspace; two chains running at once would each get a
// new cookie, and the later one could replace the cookie of the workspace just made.
export function createEnsure(fetchImpl = (...a) => fetch(...a)) {
  let inFlight = null;
  const once = async () => {
    try {
      const r = await fetchImpl("/api/workspace/ensure", { method: "POST", cache: "no-store" });
      return { status: r.status, body: await r.json().catch(() => null) };
    } catch {
      return { status: 0, body: null };
    }
  };
  return function ensure() {
    inFlight ??= (async () => {
      const first = await once();
      return first.body?.pending ? once() : first;
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };
}

// The page's one shared ensure.
export const ensureWorkspace = createEnsure();
