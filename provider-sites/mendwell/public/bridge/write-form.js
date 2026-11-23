// The visitor-facing form for a shared write, shown in this site's own window
// (pattern from the agentify-website skill's templates/bridge/write-window.js).
// The visitor types their details here; the calling assistant never sees them.
const FIELDS = [
  { name: "contactName", label: "Full name", type: "text", autocomplete: "name", maxLength: 80 },
  { name: "contactEmail", label: "Email", type: "email", autocomplete: "email", maxLength: 120 },
];

export function validDetails(details) {
  const errors = {};
  const name = String(details.contactName || "").trim();
  const email = String(details.contactEmail || "").trim();
  if (name.length < 2 || name.length > 80) errors.contactName = "Enter your full name (2 to 80 characters).";
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.contactEmail = "Enter a valid email address.";
  return errors;
}

function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function stylesheet(href) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL(href, import.meta.url).href;
  document.head.append(link);
}

// "Label: value" lines become a label/value list, like the page's own booking dialog.
function summaryList(lines) {
  const box = el("div", "", "ww-summary");
  const list = el("dl");
  const notes = [];
  for (const line of lines) {
    const at = line.indexOf(": ");
    if (at < 0) {
      notes.push(el("p", line, "ww-summary-note"));
      continue;
    }
    const row = el("div", "", "ww-row");
    row.append(el("dt", line.slice(0, at)), el("dd", line.slice(at + 2)));
    list.append(row);
  }
  box.append(list, ...notes);
  return box;
}

// spec: {siteName, theme, requestedBy, title, intro, lines[], confirmLabel, privacyNote, doneTitle};
// handlers: {onConfirm(details), onCancel()}.
export function renderForm(spec, handlers) {
  document.title = `${spec.title} · ${spec.siteName}`;
  document.documentElement.lang = "en";
  if (spec.theme) document.body.classList.add(spec.theme);
  document.body.classList.add("ww-body");
  stylesheet("../styles.css");
  stylesheet("./write-window.css");

  const header = el("header", "", "ww-head");
  const brand = el("span", "", "ww-brand");
  brand.append(el("i", spec.siteName.slice(0, 1)), document.createTextNode(spec.siteName));
  header.append(brand, el("span", `Requested by ${spec.requestedBy || "another site"}`, "ww-origin"));

  const main = el("main", "", "ww-card");
  main.setAttribute("aria-labelledby", "ww-title");
  const title = el("h1", spec.title);
  title.id = "ww-title";

  const form = el("form", "", "ww-form");
  form.noValidate = true;
  const requestError = el("p", "", "ww-error ww-request-error");
  requestError.setAttribute("role", "alert");
  requestError.hidden = true;
  const messages = {};
  const fields = el("div", "", "ww-fields");
  for (const f of FIELDS) {
    const label = el("label", "", "ww-field");
    const input = document.createElement("input");
    Object.assign(input, { id: "ww-" + f.name, name: f.name, type: f.type, autocomplete: f.autocomplete, maxLength: f.maxLength, required: true });
    messages[f.name] = el("span", "", "ww-error");
    messages[f.name].id = `ww-${f.name}-error`;
    messages[f.name].hidden = true;
    input.setAttribute("aria-describedby", messages[f.name].id);
    label.append(el("span", f.label), input, messages[f.name]);
    fields.append(label);
  }
  const confirm = el("button", spec.confirmLabel, "ww-primary");
  confirm.type = "submit";
  const cancel = el("button", "Cancel", "ww-secondary");
  cancel.type = "button";
  const actions = el("div", "", "ww-actions");
  actions.append(cancel, confirm);
  form.append(fields, el("p", spec.privacyNote || "", "ww-note"), requestError, actions);

  main.append(title, el("p", spec.intro, "ww-intro"), summaryList(spec.lines), form);
  document.body.append(header, main);
  form.elements.contactName.focus();

  const showErrors = (errors) => {
    requestError.textContent = errors.request || "";
    requestError.hidden = !errors.request;
    let first = null;
    for (const f of FIELDS) {
      const text = errors[f.name] || "";
      messages[f.name].textContent = text;
      messages[f.name].hidden = !text;
      form.elements[f.name].setAttribute("aria-invalid", text ? "true" : "false");
      if (text && !first) first = form.elements[f.name];
    }
    first?.focus();
  };

  const finish = (heading, lines, extra) => {
    const box = el("section", "", "ww-done");
    box.setAttribute("role", "status");
    const h = el("h1", heading);
    h.id = "ww-title";
    h.tabIndex = -1;
    box.append(h, ...(extra?.before || []), ...lines.map((line) => el("p", line, "ww-intro")), ...(extra?.after || []));
    main.replaceChildren(box);
    h.focus();
  };

  const receipt = (r) => {
    const stub = el("div", "", "ww-stub");
    stub.append(el("span", "Reference", "ww-stub-label"), el("strong", r.reference, "ww-stub-code"));
    const link = el("a", "View receipt", "ww-secondary ww-link");
    link.href = r.receiptUrl;
    link.target = "_blank";
    link.rel = "noopener";
    const close = el("button", "Close", "ww-primary");
    close.type = "button";
    close.addEventListener("click", r.close);
    window.addEventListener("pagehide", r.close, { once: true });
    const countdown = el("p", "", "ww-note");
    let left = Math.max(1, Math.round((r.holdMs ?? 15000) / 1000));
    const tick = () => {
      countdown.textContent = `This window closes in ${left} second${left === 1 ? "" : "s"}. The chat on ${spec.requestedBy || "the other site"} shows the same reference.`;
      left = Math.max(0, left - 1);
    };
    tick();
    setInterval(tick, 1000);
    const buttons = el("div", "", "ww-actions");
    buttons.append(link, close);
    return { before: [stub], after: [countdown, buttons] };
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const details = { contactName: form.elements.contactName.value.trim(), contactEmail: form.elements.contactEmail.value.trim() };
    const errors = validDetails(details);
    showErrors(errors);
    if (Object.keys(errors).length) return;
    confirm.disabled = cancel.disabled = true;
    confirm.setAttribute("aria-busy", "true");
    const r = await handlers.onConfirm(details);
    confirm.removeAttribute("aria-busy");
    if (r.ok) return finish(spec.doneTitle || "Done", r.doneLines, receipt(r));
    if (r.final) return finish("We could not confirm this", [r.message]);
    confirm.disabled = cancel.disabled = false;
    showErrors(r.errors || {});
  });
  cancel.addEventListener("click", () => {
    handlers.onCancel();
    finish("Nothing was booked", ["You cancelled, so nothing was saved. This window closes now and the chat carries on."]);
  });
}
