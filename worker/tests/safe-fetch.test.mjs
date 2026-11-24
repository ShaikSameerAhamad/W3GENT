import { test } from "node:test";
import assert from "node:assert/strict";
import { safeFetchText } from "../src/safe-fetch.js";

const okFetch = (body = "hello", status = 200, headers = {}) => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(body, { status, headers });
  };
  return { calls, fetchImpl };
};

test("refuses unsafe URLs without contacting them", async () => {
  const { calls, fetchImpl } = okFetch();
  for (const url of [
    "http://example.com/x",
    "https://127.0.0.1/x",
    "https://10.0.0.1/x",
    "https://172.16.5.4/x",
    "https://192.168.1.1/x",
    "https://169.254.169.254/x",
    "https://100.64.0.1/x",
    "https://0.0.0.0/x",
    "https://[::1]/x",
    "https://[fd00::1]/x",
    "https://[fe80::1]/x",
    "https://[::ffff:127.0.0.1]/x",
    "https://localhost/x",
    "https://a.localhost/x",
    "https://2130706433/x",
    "ftp://example.com/x",
    "not a url",
  ]) {
    assert.deepEqual(await safeFetchText(url, { fetchImpl }), { ok: false, reason: "unsafe_url" }, url);
  }
  assert.equal(calls.length, 0);
});

test("a public https URL is fetched without credentials and without following redirects", async () => {
  const { calls, fetchImpl } = okFetch("code here");
  assert.deepEqual(await safeFetchText("https://site.example/.well-known/w3gent-verify.txt", { fetchImpl }), { ok: true, text: "code here" });
  assert.equal(calls[0].init.redirect, "manual");
});

test("allowLoopback allows http on 127.0.0.1 only", async () => {
  const { fetchImpl } = okFetch("x");
  assert.equal((await safeFetchText("http://127.0.0.1:8801/x", { fetchImpl, allowLoopback: true })).ok, true);
  assert.equal((await safeFetchText("http://10.0.0.1/x", { fetchImpl, allowLoopback: true })).reason, "unsafe_url");
  assert.equal((await safeFetchText("http://example.com/x", { fetchImpl, allowLoopback: true })).reason, "unsafe_url");
  assert.equal((await safeFetchText("http://127.0.0.1:8801/x", { fetchImpl })).reason, "unsafe_url");
});

test("a redirect is not followed", async () => {
  const { fetchImpl } = okFetch("", 302, { location: "https://elsewhere.example/" });
  assert.deepEqual(await safeFetchText("https://site.example/x", { fetchImpl }), { ok: false, reason: "redirects" });
});

test("not found, other errors, unreachable", async () => {
  assert.equal((await safeFetchText("https://site.example/x", { fetchImpl: okFetch("", 404).fetchImpl })).reason, "not_found");
  assert.equal((await safeFetchText("https://site.example/x", { fetchImpl: okFetch("", 500).fetchImpl })).reason, "http_error");
  assert.equal((await safeFetchText("https://site.example/x", { fetchImpl: async () => { throw new TypeError("network"); } })).reason, "unreachable");
});

test("too large and timeout", async () => {
  assert.equal((await safeFetchText("https://site.example/x", { fetchImpl: okFetch("x".repeat(5000)).fetchImpl })).reason, "too_large");
  const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
  assert.equal((await safeFetchText("https://site.example/x", { fetchImpl: hang, timeoutMs: 30 })).reason, "timeout");
});
