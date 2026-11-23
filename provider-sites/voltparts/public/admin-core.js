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
