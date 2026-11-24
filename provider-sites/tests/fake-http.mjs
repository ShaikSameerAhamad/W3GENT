// Minimal stand-ins for Vercel's Node req/res, enough for the API functions.
import { EventEmitter } from "node:events";

export function fakeReq({ method = "GET", query = {}, headers = {}, body } = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  if (body !== undefined && lower["content-length"] === undefined) lower["content-length"] = String(Buffer.byteLength(JSON.stringify(body)));
  return { method, query, headers: { host: "voltparts-agentic.vercel.app", ...lower }, body };
}

export class FakeRes extends EventEmitter {
  constructor() {
    super();
    this.statusCode = 200;
    this.headers = {};
    this.chunks = [];
    this.writableEnded = false;
    this.headersSent = false;
    this.destroyed = false;
  }
  setHeader(k, v) { this.headers[k.toLowerCase()] = v; return this; }
  getHeader(k) { return this.headers[k.toLowerCase()]; }
  status(code) { this.statusCode = code; return this; }
  flushHeaders() { this.headersSent = true; }
  write(chunk) { this.headersSent = true; this.chunks.push(Buffer.from(chunk)); return true; }
  destroy() { this.destroyed = true; this.emit("close"); return this; }
  end(chunk) { if (chunk !== undefined) this.write(chunk); this.writableEnded = true; this.emit("finish"); return this; }
  send(body) { return this.end(typeof body === "string" ? body : JSON.stringify(body)); }
  json(obj) { this.setHeader("content-type", "application/json; charset=utf-8"); return this.end(JSON.stringify(obj)); }
  get text() { return Buffer.concat(this.chunks).toString("utf8"); }
  get body() { try { return JSON.parse(this.text); } catch { return null; } }
}

// Replaces global fetch for one test and records calls.
export function stubFetch(responder) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return responder(String(url), init, calls.length);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

export function streamOf(parts, { failAfter } = {}) {
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (failAfter !== undefined && i === failAfter) { controller.error(new Error("upstream reset")); return; }
      if (i < parts.length) controller.enqueue(new TextEncoder().encode(parts[i++]));
      else controller.close();
    },
  });
}
