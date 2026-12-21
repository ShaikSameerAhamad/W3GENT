// The start_watch window's view, in W3GENT's own window (the bridge page, opened by the caller's
// runtime). renderStartWatch(spec, { onConfirm, onCancel }) → { showDone, showError }.
const el = (tag, props = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k.startsWith("data-")) n.setAttribute(k, v);
    else n[k] = v;
  }
  for (const c of children) if (c != null) n.append(c);
  return n;
};

const styles = () => {
  document.title = "Watch with W3GENT";
  if (!document.querySelector('link[href$="start-watch.css"]')) document.head.append(el("link", { rel: "stylesheet", href: new URL("./start-watch.css", import.meta.url).href }));
};

// Why W3GENT can't start this watch, shown before any form; resolves when the visitor closes it.
export function showStartWatchReason(message) {
  styles();
  return new Promise((resolve) => {
    const close = el("button", { type: "button", class: "sw-primary" }, "Close");
    close.addEventListener("click", () => resolve());
    const card = el("section", { class: "sw-card", "data-testid": "start-watch-reason", role: "alert" }, el("h1", { tabIndex: -1 }, "W3GENT can't start this watch"), el("p", {}, message), el("div", { class: "sw-actions" }, close));
    document.body.replaceChildren(el("main", { class: "sw" }, card));
    close.focus();
  });
}

export function renderStartWatch(spec, { onConfirm, onCancel, busy = () => false }) {
  styles();
  const status = el("p", { class: "sw-status", role: "status", "data-testid": "start-watch-status" });
  const heading = el("h1", { tabIndex: -1 }, spec.heading);
  const box = spec.alerts === "offer" ? el("input", { type: "checkbox", id: "sw-alert", checked: true }) : null;
  const alerts =
    spec.alerts === "offer"
      ? el("label", { class: "sw-alerts", htmlFor: "sw-alert" }, box, " Also alert me in this browser")
      : el("p", { class: "sw-alerts" }, spec.alerts === "on" ? "Alerts are on in this browser." : "Alerts will show on W3GENT's Watches page.");
  // Unticked: the visitor chooses whether the asking site hears about it.
  const tellBox = spec.tell ? el("input", { type: "checkbox", id: "sw-tell" }) : null;
  const tell = tellBox ? el("label", { class: "sw-alerts", htmlFor: "sw-tell" }, tellBox, ` Also tell ${spec.tell} when it happens`) : null;
  const start = el("button", { type: "submit", class: "sw-primary" }, "Start watch");
  const cancel = el("button", { type: "button", class: "sw-secondary" }, "Cancel");
  const form = el(
    "form",
    { class: "sw-card", "data-testid": "start-watch" },
    heading,
    el("p", { class: "sw-intro" }, spec.intro),
    el("p", { class: "sw-title" }, spec.title),
    el("p", {}, spec.current),
    spec.baseline ? el("p", { class: "sw-note" }, spec.baseline) : null,
    alerts,
    tell,
    el("div", { class: "sw-actions" }, start, cancel),
    status,
  );
  let final = false;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (final) return;
    // Cancel stays off while the start is in flight: the watch may be being created.
    start.disabled = cancel.disabled = true;
    status.textContent = "Starting the watch…";
    void Promise.resolve(onConfirm({ alertMe: box ? box.checked : false, tell: tellBox ? tellBox.checked : false })).finally(() => {
      if (!final) start.disabled = cancel.disabled = false;
    });
  });
  cancel.addEventListener("click", () => {
    if (final || busy()) return;
    final = true;
    status.textContent = "Cancelled. No watch was started.";
    start.disabled = cancel.disabled = true;
    onCancel();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !final && !busy()) cancel.click();
  });
  document.body.replaceChildren(el("main", { class: "sw" }, form));
  heading.focus();

  return {
    showError(message, { final: isFinal, onClose } = {}) {
      status.textContent = message;
      if (isFinal) {
        final = true;
        start.disabled = cancel.disabled = true;
        if (onClose) {
          const close = el("button", { type: "button", class: "sw-primary" }, "Close");
          close.addEventListener("click", onClose);
          form.append(el("div", { class: "sw-actions" }, close));
          close.focus();
        }
      }
    },
    showDone({ title, describe, manage, alertsOn, notTold }, onClose) {
      final = true;
      const close = el("button", { type: "button", class: "sw-primary" }, "Close");
      close.addEventListener("click", onClose);
      const done = el(
        "section",
        { class: "sw-card", "data-testid": "start-watch-done", role: "status" },
        el("h1", { tabIndex: -1 }, title),
        el("p", { class: "sw-title" }, describe.title),
        el("p", {}, alertsOn ? "You'll get one notification in this browser when it becomes true." : "When it becomes true, the alert shows on W3GENT's Watches page."),
        notTold ? el("p", { class: "sw-note" }, `${notTold} couldn't be set up to hear about this, so it won't be told.`) : null,
        el("p", {}, el("a", { href: manage, target: "_blank", rel: "noopener" }, "Manage on W3GENT")),
        el("p", { class: "sw-note" }, "This window closes by itself in a few seconds, and your chat carries on."),
        el("div", { class: "sw-actions" }, close),
      );
      document.body.replaceChildren(el("main", { class: "sw" }, done));
      done.querySelector("h1").focus();
    },
  };
}
