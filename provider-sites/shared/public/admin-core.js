// Owner admin shell shared by both sites: sign-in, sign-out and a small API client.
// The session is an HttpOnly cookie set by /api/admin/session; this script never sees it.
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function createApi(fetchImpl = (...args) => fetch(...args)) {
  return async function call(path, { method = "GET", body } = {}) {
    const response = await fetchImpl("/api/admin/" + path, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = {};
    try { data = await response.json(); } catch {}
    return { status: response.status, ...data };
  };
}

const OPS = { gt: ">", gte: "≥", equals: "=", lte: "≤", lt: "<" };
const few = (n) => (n === null || n === undefined ? "fewer than 3" : String(n));
// "Who's waiting on W3GENT": the same counts the owner sees on W3GENT, under the same floor of 3.
export function renderDemand(r) {
  const head = "<h2>Who's waiting on W3GENT</h2>";
  if (r?.ok && r.configured === false) return `<section class="panel">${head}<p>Not connected. On W3GENT, verify this site, open it and create a demand key, then set it as this backend's W3GENT_DEMAND_KEY secret.</p></section>`;
  if (!r?.ok) return `<section class="panel">${head}<p class="admin-msg">${escapeHtml(r?.reason || "W3GENT is unavailable. Try again later.")}</p></section>`;
  const d = r.demand;
  if (!d.items.length) return `<section class="panel">${head}<p>${d.hiddenItems ? "No item has 3 or more watchers yet." : "No one watches this site's items on W3GENT yet."}</p></section>`;
  const items = d.items.map((i) => {
    const conditions = i.conditions.map((c) => `<li>${escapeHtml(c.field)} ${escapeHtml(OPS[c.op] ?? c.op)} ${escapeHtml(c.value)} · ${escapeHtml(c.watching)}</li>`).join("");
    const other = i.otherConditions !== 0 ? `<li>Other conditions · ${escapeHtml(few(i.otherConditions))}</li>` : "";
    const from = i.startedFrom.length ? `<p>Started from: ${i.startedFrom.map((s) => `${escapeHtml(s.host === "w3gent.vercel.app" ? "W3GENT" : s.host)} ${escapeHtml(s.watching)}`).join(" · ")}</p>` : "";
    return `<li><strong>${escapeHtml(i.item)} · ${escapeHtml(i.watching)} watching · ${escapeHtml(few(i.joinedToday))} joined today</strong><ul>${conditions}${other}</ul>${from}</li>`;
  }).join("");
  return `<section class="panel">${head}<p>Counts only: a number under 3 shows as "fewer than 3", and no one's identity or data is shared.</p><ul class="demand">${items}</ul></section>`;
}

// Loads and draws the panel into a node of its own, after the site's own sections.
export async function mountDemand(api, root) {
  const box = document.createElement("div");
  root.append(box);
  box.innerHTML = renderDemand(await api("demand"));
}

export const login = (api, password) => api("session", { method: "POST", body: { password } });
export const logout = (api) => api("session", { method: "DELETE" });

// Wires the page: shows the sign-in form until render() can load data (render returns false on 401).
export function mountAdmin({ title, render }) {
  const root = document.querySelector("#admin");
  const bar = document.querySelector("#admin-bar");
  const api = createApi();

  async function show() {
    bar.hidden = false;
    const ok = await render(api, root);
    if (ok === false) showLogin();
  }

  function showLogin(message = "") {
    bar.hidden = true;
    root.innerHTML = `<form class="admin-login panel" id="admin-login">
      <h1>${escapeHtml(title)}</h1>
      <label for="admin-password">Admin password</label>
      <input id="admin-password" type="password" autocomplete="current-password" required>
      <p class="admin-msg" role="alert">${escapeHtml(message)}</p>
      <button type="submit">Sign in</button></form>`;
    const form = root.querySelector("#admin-login");
    form.querySelector("input").focus();
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const r = await login(api, form.querySelector("input").value);
      if (r.ok) show();
      else showLogin(r.reason || "Sign-in failed.");
    });
  }

  document.querySelector("#admin-logout").addEventListener("click", async () => {
    await logout(api);
    showLogin("Signed out.");
  });
  show();
}
