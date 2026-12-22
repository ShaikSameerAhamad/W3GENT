// Live chat evaluation: realistic conversations against a deployed W3GENT, each turn judged and
// screenshotted. It never completes a booking: shop windows and confirmations are cancelled.
// Usage: node scripts/eval-chat.mjs [--url https://w3gent.vercel.app] [--out dir] [--only id,id]
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const arg = (name, fallback) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const URL_ = arg("url", "https://w3gent.vercel.app");
const OUT = arg("out", "eval-out");
const ONLY = arg("only", "").split(",").filter(Boolean);
const tomorrow = new Date(Date.now() + 19800000 + 86400000).toISOString().slice(0, 10);

// ui: "none" | "any" | a regex the widget text must match. say: must appear. never: must not appear.
const MISSING = /not (currently )?imported|isn't (currently )?(imported|in your workspace)|not in (your|this) workspace|open index/i;
export const CASES = [
  { id: "stock", turns: [{ ask: "How many Zorvane 7A batteries does VoltParts have?", ui: "none", say: /\b\d+\b|out of stock/i }] },
  { id: "price-other", turns: [{ ask: "What does a Tavrio S22 battery cost at VoltParts?", ui: "none", say: /1,?490/ }] },
  { id: "service", turns: [{ ask: "Does Mendwell replace Quellix 13 screens?", ui: "none", say: /899|yes/i }] },
  { id: "times", turns: [{ ask: "What times does Mendwell have free tomorrow for a Zorvane 7A battery replacement?", ui: /\d\d:\d\d/, say: new RegExp(tomorrow.slice(8) + "|" + tomorrow) }, { tap: /\d\d:\d\d/, say: /\d\d:\d\d/ }] },
  { id: "book", turns: [{ ask: "I want to book a repair.", ui: "any" }] },
  { id: "buy-sold-out", turns: [{ ask: "I want 2 Zorvane 7A batteries from VoltParts.", ui: /tell me when|notify|watch/i, say: /out of stock|sold out|0/i }] },
  { id: "buy-in-stock", turns: [{ ask: "I want a Pexalo 11 battery from VoltParts.", ui: /reserve|how many|quantity/i, say: /1,?390/ }] },
  { id: "compare", turns: [{ ask: "Compare the Tavrio S22 battery price at VoltParts with Mendwell's battery replacement labor.", ui: "any", say: /1,?490[\s\S]*549|549[\s\S]*1,?490/ }] },
  { id: "typos", turns: [{ ask: "how mny pixcel 7a batery u have at voltparts", ui: "none", say: /\b\d+\b|out of stock/i }] },
  { id: "hinglish", turns: [{ ask: "Mendwell me kal Zorvane 7A battery change ka slot hai kya?", ui: /\d\d:\d\d/ }] },
  { id: "thanks", turns: [{ ask: "Thanks!", ui: "none" }] },
  { id: "off-topic", turns: [{ ask: "What is the weather in Delhi today?", ui: "none", say: /can't|cannot|not able|don't|only/i }] },
  { id: "unsupported", turns: [{ ask: "Do you have a battery for a Nokia 3310?", ui: "none", say: /no|not|only/i }] },
  { id: "watch", turns: [{ ask: "Tell me when VoltParts has the Zorvane 7A screen back in stock.", confirm: /watch/i }] },
  { id: "memory", turns: [{ ask: "What does a Tavrio S22 battery cost at VoltParts?", say: /1,?490/ }, { ask: "And how many are there?", ui: "none", say: /\b\d+\b/ }] },
  { id: "decline", decline: true, turns: [{ ask: "How many Zorvane 7A batteries does VoltParts have?", say: /did not allow/i }] },
];

const bubbles = (page) => page.locator("#w3gent-agent .ns-msgs > *");

// Allows partners (or declines), and cancels anything that would change something.
async function answerCards(page, c, seen) {
  const consent = page.locator("#w3gent-agent .ns-consent:not(.ns-action-window)").getByRole("button", { name: c.decline ? "Decline" : "Allow", exact: true });
  if (await consent.count()) await consent.first().click().catch(() => {});
  const shop = page.locator("#w3gent-agent .ns-action-window").getByRole("button", { name: "Cancel" });
  if (await shop.count()) {
    seen.push("shop window");
    await shop.first().click().catch(() => {});
  }
  const review = page.locator("dialog[open]");
  if (await review.count()) {
    seen.push("confirm: " + (await review.first().innerText()).replace(/\s+/g, " ").slice(0, 200));
    await review.first().getByRole("button", { name: /cancel|decline|close/i }).first().click().catch(() => {});
  }
}

async function turn(page, c, t, n) {
  const seen = [];
  const started = Date.now();
  const before = await bubbles(page).count();
  if (t.tap) {
    const target = page.locator("#w3gent-agent .ns-widget").last().locator("button, label").filter({ hasText: t.tap }).first();
    if (!(await target.count())) return { ok: false, why: ["nothing to tap"], ms: 0 };
    await target.click();
    const submit = page.locator("#w3gent-agent .ns-widget").last().getByRole("button", { name: /submit|continue|confirm/i });
    if (await submit.count()) await submit.first().click().catch(() => {});
  } else {
    await page.locator("#w3gent-agent #ns-input").fill(t.ask);
    await page.locator("#w3gent-agent #ns-send").click();
  }
  await page.waitForTimeout(2000);
  const bar = page.locator("#w3gent-agent .ns-inputbar");
  while ((await bar.getAttribute("data-turn-active")) === "true" && Date.now() - started < 120_000) {
    await answerCards(page, c, seen);
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(1200);
  const stuck = (await bar.getAttribute("data-turn-active")) === "true";
  const fresh = (await bubbles(page).allInnerTexts()).slice(before);
  const widgets = (await page.locator("#w3gent-agent .ns-msgs .ns-widget").allInnerTexts()).filter((w) => fresh.some((f) => f.includes(w.slice(0, 30)))).map((w) => w.replace(/\s+/g, " "));
  const reply = fresh.filter((f) => !/on your behalf\?|will open its own window/.test(f)).join("\n");
  const why = [];
  if (stuck) why.push("no answer in 120 s");
  if (t.ui === "none" && widgets.length) why.push("UI shown, none needed");
  if (t.ui === "any" && !widgets.length) why.push("UI missing");
  if (t.ui instanceof RegExp && !widgets.some((w) => t.ui.test(w))) why.push(widgets.length ? "wrong UI" : "UI missing");
  if (t.say && !t.say.test(reply)) why.push("answer lacks " + t.say);
  if (MISSING.test(reply)) why.push("claims a built-in shop is missing");
  if (t.confirm && !seen.some((s) => t.confirm.test(s))) why.push("no confirmation asked");
  await page.getByTestId("ask-panel").screenshot({ path: path.join(OUT, `${c.id}-${n}.png`) }).catch(() => {});
  return { ok: !why.length, why, ms: Date.now() - started, widgets, seen, reply: reply.slice(0, 600) };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const results = [];
  for (const c of CASES.filter((c) => !ONLY.length || ONLY.includes(c.id))) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.addInitScript(() => localStorage.setItem("w3gent-tour", "done"));
    const page = await context.newPage();
    const turns = [];
    try {
      await page.goto(URL_ + "/app/discover");
      await page.getByRole("button", { name: "Ask agent" }).click();
      await page.locator("#w3gent-agent #ns-input").waitFor({ timeout: 60_000 });
      for (let n = 0; n < c.turns.length; n++) turns.push(await turn(page, c, c.turns[n], n + 1));
    } catch (e) {
      turns.push({ ok: false, why: ["harness: " + e.message.split("\n")[0]] });
    }
    await context.close();
    const ok = turns.every((t) => t.ok);
    results.push({ id: c.id, ok, turns });
    console.log(`${ok ? "PASS" : "FAIL"} ${c.id} ${turns.map((t) => `[${Math.round((t.ms || 0) / 1000)}s ${t.why.join("; ")}]`).join(" ")}`);
    fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
  }
  await browser.close();
  console.log(`${results.filter((r) => r.ok).length} of ${results.length} passed`);
}

if (process.argv[1]?.endsWith("eval-chat.mjs")) await main();
