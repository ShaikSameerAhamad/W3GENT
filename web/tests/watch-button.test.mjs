// The <w3gent-watch> button is a plain link to W3GENT's /watch page; W3GENT reads it strictly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { parseWatchLink } from "../src/lib/agentic/watch-link.js";

const norm = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("every served copy of the button equals the community source", () => {
  for (const p of ["../public/watch-button.js", "../../provider-sites/voltparts/public/w3gent-watch.js"]) assert.equal(norm(p), norm("../../community/button/w3gent-watch.js"), p);
});

function render(attrs, text = "") {
  let Tag;
  const links = [];
  class HTMLElement {
    getAttribute(n) {
      return attrs[n] ?? null;
    }
    get textContent() {
      return text;
    }
    attachShadow() {
      return { replaceChildren: (...n) => links.push(...n) };
    }
  }
  vm.runInNewContext(norm("../../community/button/w3gent-watch.js"), {
    HTMLElement,
    URLSearchParams,
    location: { origin: "https://shop.example" },
    customElements: { get: () => undefined, define: (name, c) => name === "w3gent-watch" && (Tag = c) },
    document: { createElement: (t) => ({ tag: t }) },
  });
  new Tag().connectedCallback();
  return links.find((n) => n.tag === "a");
}

test("the button builds a link W3GENT accepts, with the page's origin by default", () => {
  const a = render({ item: "BAT-1", field: "stock" });
  const url = new URL(a.href);
  assert.equal(url.origin + url.pathname, "https://w3gent.vercel.app/watch");
  assert.equal(a.target, "_blank");
  assert.equal(a.rel, "noopener");
  assert.equal(a.textContent, "Watch with W3GENT");
  assert.deepEqual(parseWatchLink(url.search), { provider: "https://shop.example", item: "BAT-1", field: "stock", op: "gt", value: 0, cadence: 300 });
  const b = render({ provider: "https://other.example", action: "get_slots", item: "x y", field: "days", op: "lte", value: "2" }, "Tell me");
  assert.equal(b.textContent, "Tell me");
  assert.deepEqual(parseWatchLink(new URL(b.href).search), { provider: "https://other.example", actionName: "get_slots", item: "x y", field: "days", op: "lte", value: 2, cadence: 300 });
});

test("a missing or crafted link is refused", () => {
  const good = { provider: "https://shop.example", item: "A", field: "stock", op: "gt", value: "0" };
  const q = (over) => "?" + new URLSearchParams(Object.entries({ ...good, ...over }).filter(([, v]) => v !== undefined));
  assert.ok(parseWatchLink(q({})));
  for (const over of [{ provider: undefined }, { provider: "javascript:alert(1)" }, { provider: "https://shop.example/x" }, { item: "" }, { item: "a".repeat(101) }, { field: "a b" }, { op: "ne" }, { value: "" }, { value: "x" }, { value: "Infinity" }, { action: "Bad Name" }, { value: undefined }]) assert.equal(parseWatchLink(q(over)), null, JSON.stringify(over));
});

test("review: loaded before the page is parsed, the button waits for its label", () => {
  let Tag;
  let ready;
  const links = [];
  let text = "";
  class HTMLElement {
    getAttribute() {
      return null;
    }
    get textContent() {
      return text;
    }
    attachShadow() {
      return { replaceChildren: (...n) => links.push(...n) };
    }
  }
  vm.runInNewContext(norm("../../community/button/w3gent-watch.js"), {
    HTMLElement,
    URLSearchParams,
    location: { origin: "https://shop.example" },
    customElements: { get: () => undefined, define: (_, c) => (Tag = c) },
    document: { readyState: "loading", addEventListener: (_, f) => (ready = f), createElement: (t) => ({ tag: t }) },
  });
  new Tag().connectedCallback();
  assert.equal(links.length, 0);
  text = "Tell me";
  ready();
  assert.equal(links.find((n) => n.tag === "a").textContent, "Tell me");
});
