// Otari moved its app sign-in from otari.ai to one API host per region (Dec 2026): the old address
// answers 404 wrong_host, so "Connect with Otari" stopped on an error page. The whole sign-in is run here
// against a stand-in for each region: where it sends the visitor, whose reply it accepts, where it swaps the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyOtariSignIn } from "./otari-sign-in.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const RUNTIME = "skills/agentify-website/runtime";
const source = ["web/.official", "provider-sites/.build/voltparts/.official"].map((d) => path.join(ROOT, d, RUNTIME)).find((p) => fs.existsSync(path.join(p, "otari-connect.js")));
const skip = source ? false : "no local copy of the pinned runtime";
const US = "https://api.otari.ai", EU = "https://eu.api.otari.ai";

function fixed() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "otari-sign-in-"));
  fs.cpSync(source, dir, { recursive: true });
  applyOtariSignIn(dir);
  return dir;
}

function store() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k) };
}

// Runs a sign-in from the click to the reply, as a browser tab would.
async function signIn(OtariConnect, region, { issuer, key }) {
  const calls = [];
  let sentTo = null;
  const page = { origin: "https://site.example", pathname: "/", search: "", hash: "", assign: (u) => (sentTo = new URL(u)) };
  const given = { location: page, sessionStorage: store(), localStorage: store(), history: { replaceState() {} }, fetch: async (url, init) => {
    calls.push({ url: String(url), body: init.body });
    return new Response(JSON.stringify({ access_token: key }), { status: 200, headers: { "content-type": "application/json" } });
  } };
  const saved = Object.fromEntries(Object.keys(given).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, value] of Object.entries(given)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  try {
    await OtariConnect.start(region);
    page.search = "?" + new URLSearchParams({ code: "one-time", state: sentTo.searchParams.get("state"), iss: issuer });
    const result = await OtariConnect.finish();
    return { sentTo, calls, result };
  } finally {
    for (const [k, d] of Object.entries(saved)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  }
}

const load = async () => (await import(pathToFileURL(path.join(fixed(), "otari-connect.js")).href)).OtariConnect;

for (const [region, host, key] of [["us", US, "otk_test"], ["eu", EU, "otk_v1_eu_test"]]) {
  test(`the ${region} sign-in opens, checks and finishes on ${host}`, { skip }, async () => {
    const r = await signIn(await load(), region, { issuer: host, key });
    assert.equal(r.sentTo.origin + r.sentTo.pathname, `${host}/api/v1/oauth/apps/authorize`);
    assert.equal(r.result.status, "connected", r.result.message);
    assert.deepEqual(r.calls.map((c) => c.url), [`${host}/api/v1/oauth/apps/token`]);
    assert.equal(r.calls[0].body.get("code"), "one-time");
  });
}

test("a reply from the other region, or from the old address, is refused and no code is swapped", { skip }, async () => {
  for (const [region, issuer] of [["us", EU], ["eu", US], ["us", "https://otari.ai"]]) {
    const r = await signIn(await load(), region, { issuer, key: "otk_test" });
    assert.equal(r.result.status, "failed", `${region} accepted ${issuer}`);
    assert.equal(r.calls.length, 0);
  }
});

test("the settings panel has a button for each region, each wired to its own", { skip }, () => {
  const ui = fs.readFileSync(path.join(fixed(), "ui.js"), "utf8");
  assert.ok(/id="ns-connect-otari" type="button">Connect with Otari \(US\)</.test(ui));
  assert.ok(/id="ns-connect-otari-eu" type="button">Connect with Otari \(EU\)</.test(ui));
  assert.ok(/"#ns-connect-otari"\)\?\.addEventListener\(\s*"click",\s*OtariConnect\.connect\.bind\(OtariConnect, setProfileHint, "us"\)/.test(ui));
  assert.ok(/"#ns-connect-otari-eu"\)\?\.addEventListener\(\s*"click",\s*OtariConnect\.connect\.bind\(OtariConnect, setProfileHint, "eu"\)/.test(ui));
});
