// W3GENT's own "check before it happens" card, in place of the runtime's raw review box
// (JSON, "irreversible", "Confirm actionsCancel"; owner's test 6, 21 Dec 2026).
const SIGN = { gt: ">", gte: "≥", equals: "=", lte: "≤", lt: "<" };
const ACTIONS = {
  watch_provider: { title: "Start a watch", confirm: "Start watch" },
  activate_watch: { title: "Start this watch", confirm: "Start watch" },
  pause_watch: { title: "Pause this watch", confirm: "Pause watch" },
  publish_share: { title: "Publish a share link", confirm: "Publish" },
  revoke_share: { title: "Turn off a share link", confirm: "Turn off" },
  save_connection: { title: "Save this connection", confirm: "Save" },
};
const words = (name) => {
  const s = String(name).replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const shown = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

// What the card says, without the DOM: { title, rows: [[label, value]], note, confirm }.
export function describe(items) {
  const first = items[0] || {};
  const known = ACTIONS[first.action];
  const args = first.arguments || {};
  if (first.action === "watch_provider" && items.length === 1) {
    return {
      ...known,
      rows: [["Shop", shown(args.provider)], ["Item", shown(args.item)], ["Tell you when", `${shown(args.field)} ${SIGN[args.op] || shown(args.op)} ${shown(args.value)}`]],
      note: "W3GENT's server checks it, even with W3GENT closed, and alerts you once. Nothing is reserved, and you can pause it any time.",
    };
  }
  const rows = items.flatMap((i) => Object.entries(i.arguments || {}).map(([k, v]) => [words(k), shown(v)]));
  return {
    title: known?.title || (items.length > 1 ? "Check these steps" : words(first.action || "this step")),
    rows,
    note: "Nothing happens until you confirm.",
    confirm: known?.confirm || "Confirm",
  };
}

export function review(items) {
  const d = describe(items);
  return new Promise((resolve) => {
    const el = (tag, css, text) => {
      const n = document.createElement(tag);
      if (css) n.style.cssText = css;
      if (text !== undefined) n.textContent = text;
      return n;
    };
    const dialog = el("dialog", "margin:auto;inset:0;height:fit-content;max-width:420px;width:calc(100vw - 32px);border:1px solid #2a2f36;border-radius:14px;padding:22px;background:#14181d;color:#e8eaed;font:15px/1.5 system-ui,sans-serif");
    const heading = el("h2", "margin:0 0 12px;font-size:19px;outline:none", d.title);
    heading.tabIndex = -1;
    heading.autofocus = true;
    const list = el("dl", "margin:0 0 12px;display:grid;grid-template-columns:auto 1fr;gap:6px 14px");
    for (const [label, value] of d.rows) list.append(el("dt", "color:#9aa3ad", label), el("dd", "margin:0;font-weight:600;overflow-wrap:anywhere", value));
    const note = el("p", "margin:0 0 16px;color:#9aa3ad;font-size:13px", d.note);
    const yes = el("button", "font:600 14px system-ui;padding:10px 16px;border-radius:10px;border:0;background:#e8562a;color:#111;cursor:pointer", d.confirm);
    const no = el("button", "font:600 14px system-ui;padding:10px 16px;border-radius:10px;border:1px solid #2a2f36;background:transparent;color:#e8eaed;cursor:pointer", "Cancel");
    yes.type = no.type = "button";
    const row = el("div", "display:flex;gap:10px;justify-content:flex-end");
    row.append(no, yes);
    // close() returns focus to where the visitor was, such as the chat input.
    const finish = (value) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    yes.onclick = () => finish(true);
    no.onclick = () => finish(false);
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish(false);
    });
    const dim = el("style", "", "dialog.w3-review::backdrop{background:#000a}");
    dialog.className = "w3-review";
    dialog.append(dim, heading, list, note, row);
    document.body.append(dialog);
    dialog.showModal();
  });
}
