// When the assistant starts a W3GENT watch and the visitor ticks "also tell Mendwell", W3GENT
// answers with a random reference. This browser keeps it, asks Mendwell's server whether the watch
// has fired, and offers the booking. Nothing is booked here: that stays in Mendwell's confirmation.
const W3GENT = "https://w3gent.vercel.app";
const REF = /^cbr_[A-Za-z0-9_-]{43}$/;
const REFS = "mendwell.w3gentRefs";
const DONE = "mendwell.w3gentDismissed";

const hostOf = (u) => {
  try {
    return new URL(u).host;
  } catch {
    return "";
  }
};

export function createFollowup({ storage, fetchImpl, show }) {
  const read = (key) => {
    try {
      const v = JSON.parse(storage.getItem(key) || "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  const write = (key, v) => {
    try {
      storage.setItem(key, JSON.stringify(v));
    } catch {}
  };
  return {
    onResult({ bridge, name, result } = {}) {
      let origin;
      try {
        origin = new URL(bridge).origin;
      } catch {
        return;
      }
      const ref = result?.callbackRef;
      if (origin !== W3GENT || name !== "start_watch" || typeof ref !== "string" || !REF.test(ref)) return;
      write(REFS, [ref, ...read(REFS).filter((r) => r !== ref)].slice(0, 5));
    },
    async check() {
      const done = read(DONE);
      for (const ref of read(REFS).filter((r) => REF.test(r))) {
        let events;
        try {
          events = (await (await fetchImpl("/api/w3gent/events?ref=" + ref)).json()).events;
        } catch {
          continue;
        }
        const e = (events || []).find((x) => !done.includes(x.id));
        if (!e) continue;
        const detail = `${e.item} at ${hostOf(e.provider)}: ${e.field} is now ${e.observed}.`;
        show({
          id: e.id,
          title: "Your part is in, book the repair?",
          detail,
          request: `My part is in (${detail}) I'd like to book a repair.`,
          dismiss: () => write(DONE, [e.id, ...read(DONE)].slice(0, 40)),
        });
        return;
      }
    },
  };
}

// Opens the assistant on its chat tab with the request written, for the visitor to send.
export function fillChat(doc, request) {
  doc.getElementById("ask")?.click();
  doc.querySelector('[data-tab="chat"]')?.click();
  const input = doc.getElementById("ns-input");
  if (!input) return;
  input.value = request;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
}

// The card. Every text is set as text, never as markup.
function card(offer) {
  if (document.querySelector(".w3-followup")) return;
  const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || "" });
  const box = el("aside", "", "w3-followup");
  box.setAttribute("role", "status");
  const book = el("button", "Book a repair", "btn");
  const no = el("button", "Dismiss", "btn outline");
  book.type = no.type = "button";
  no.addEventListener("click", () => {
    offer.dismiss();
    box.remove();
  });
  book.addEventListener("click", () => {
    offer.dismiss();
    box.remove();
    fillChat(document, offer.request);
  });
  const actions = el("div", "", "w3-followup-actions");
  actions.append(book, no);
  box.append(el("strong", offer.title), el("p", offer.detail), el("small", "Heard from W3GENT, which you asked to tell Mendwell."), actions);
  document.body.append(box);
}

if (typeof document !== "undefined") {
  const followup = createFollowup({ storage: localStorage, fetchImpl: (u) => fetch(u, { cache: "no-store" }), show: card });
  addEventListener("w3-partner-result", (e) => followup.onResult(e.detail));
  void followup.check();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void followup.check();
  });
}
