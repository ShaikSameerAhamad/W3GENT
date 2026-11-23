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
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

// spec: {siteName, title, intro, lines[], confirmLabel}; handlers: {onConfirm(details), onCancel()}.
export function renderForm(spec, handlers) {
  document.title = `${spec.title} · ${spec.siteName}`;
  const sheet = document.createElement("link");
  sheet.rel = "stylesheet";
  sheet.href = new URL("../styles.css", import.meta.url).href;
  document.head.append(sheet);
  const header = el("header", "", "write-head");
  header.append(el("strong", spec.siteName, "brand"));
  const main = el("main", "", "write-window");
  const intro = el("section", "", "intro");
  intro.append(el("h1", spec.title), el("p", spec.intro));
  const summary = el("section", "", "panel");
  summary.setAttribute("aria-label", "What you are confirming");
  for (const line of spec.lines) summary.append(el("p", line));
  const form = el("form", "", "panel");
  form.noValidate = true;
  const requestError = el("p", "", "field-error");
  requestError.setAttribute("role", "alert");
  requestError.hidden = true;
  const fieldset = el("fieldset");
  fieldset.append(el("legend", "Your details"));
  const messages = {};
  for (const f of FIELDS) {
    const wrap = el("div", "", "field");
    const label = el("label", f.label);
    label.htmlFor = "write-" + f.name;
    const input = document.createElement("input");
    Object.assign(input, { id: "write-" + f.name, name: f.name, type: f.type, autocomplete: f.autocomplete, maxLength: f.maxLength, required: true });
    messages[f.name] = el("p", "", "field-error");
    messages[f.name].hidden = true;
    wrap.append(label, input, messages[f.name]);
    fieldset.append(wrap);
  }
  const confirm = el("button", spec.confirmLabel);
  confirm.type = "submit";
  const cancel = el("button", "Cancel", "secondary");
  cancel.type = "button";
  const actions = el("div", "", "actions");
  actions.append(confirm, cancel);
  form.append(requestError, fieldset, actions);
  main.append(intro, summary, form);
  document.body.append(header, main);
  form.elements.contactName.focus();

  const showErrors = (errors) => {
    requestError.textContent = errors.request || "";
    requestError.hidden = !errors.request;
    for (const f of FIELDS) {
      messages[f.name].textContent = errors[f.name] || "";
      messages[f.name].hidden = !errors[f.name];
      form.elements[f.name].setAttribute("aria-invalid", errors[f.name] ? "true" : "false");
    }
  };
  const finish = (heading, lines, link, onClose) => {
    const box = el("section", "", "panel confirmation");
    box.append(el("h2", heading));
    for (const line of lines) box.append(el("p", line));
    if (link) {
      const a = el("a", "View your receipt");
      a.href = link;
      a.target = "_blank";
      a.rel = "noopener";
      box.append(a);
    }
    if (onClose) {
      const close = el("button", "Close");
      close.type = "button";
      close.addEventListener("click", onClose);
      window.addEventListener("pagehide", onClose, { once: true });
      box.append(el("p", "Save the receipt link if you want to check it later. This window closes in a few seconds."), close);
    }
    main.replaceChildren(box);
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const details = { contactName: form.elements.contactName.value.trim(), contactEmail: form.elements.contactEmail.value.trim() };
    const errors = validDetails(details);
    showErrors(errors);
    if (Object.keys(errors).length) return;
    confirm.disabled = cancel.disabled = true;
    const r = await handlers.onConfirm(details);
    if (r.ok) return finish("Done", r.doneLines, r.receiptUrl, r.close);
    if (r.final) return finish("We could not confirm this", [r.message]);
    confirm.disabled = cancel.disabled = false;
    showErrors(r.errors || {});
  });
  cancel.addEventListener("click", () => {
    handlers.onCancel();
    finish("Cancelled", ["Nothing was done. This window closes now, and the chat carries on."]);
  });
}
