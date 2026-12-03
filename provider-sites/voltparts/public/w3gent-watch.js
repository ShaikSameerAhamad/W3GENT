// <w3gent-watch>: a link that opens W3GENT, where the visitor checks and confirms a watch on a
// number your site publishes. Apache-2.0. Host this file yourself. It sends nothing on its own.
//
// <w3gent-watch provider="https://your-site.example" item="BAT-1" field="stock" op="gt" value="0">
//   Tell me when it's back
// </w3gent-watch>
//
// provider defaults to this page's origin, op to "gt", value to "0"; action names the watchable
// action when you declare more than one.
(() => {
  if (typeof customElements === "undefined" || customElements.get("w3gent-watch")) return;
  customElements.define(
    "w3gent-watch",
    class extends HTMLElement {
      connectedCallback() {
        // Loaded without defer, the element exists before its label has been read.
        if (document.readyState === "loading") return document.addEventListener("DOMContentLoaded", () => this.render(), { once: true });
        this.render();
      }
      render() {
        const get = (name, fallback) => this.getAttribute(name) ?? fallback;
        const query = new URLSearchParams({ provider: get("provider", location.origin), item: get("item", ""), field: get("field", ""), op: get("op", "gt"), value: get("value", "0") });
        if (get("action", null)) query.set("action", get("action", ""));
        const a = document.createElement("a");
        a.href = "https://w3gent.vercel.app/watch?" + query;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = this.textContent.trim() || "Watch with W3GENT";
        a.setAttribute?.("part", "link");
        const style = document.createElement("style");
        style.textContent = "a{display:inline-block;padding:.5em 1em;border:1px solid currentColor;border-radius:999px;color:inherit;font:inherit;text-decoration:none}a:focus-visible{outline:2px solid currentColor;outline-offset:2px}";
        (this.shadowRoot || this.attachShadow({ mode: "open" })).replaceChildren(style, a);
      }
    },
  );
})();
