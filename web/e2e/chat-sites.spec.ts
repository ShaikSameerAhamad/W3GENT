// Open 1: the chat may ask a site the person chose ("Use in chat"), only after they allow it each time.
import { test, expect, type Page } from "@playwright/test";
import { openImported, openAsk } from "./site-nav";

const GOOD = "http://127.0.0.1:8790/fixture_good";
const ROUTER_LOG = "http://127.0.0.1:8789/log";
// What the site got from the browser. W3GENT's Worker also fetches the site's icon for the site page
// (marked cf-worker); that is not the chat.
type Logged = { path: string; headers: Record<string, string> };
const logOf = async (page: Page): Promise<Logged[]> => ((await (await page.request.get("http://127.0.0.1:8790/__log")).json()) as Logged[]).filter((r) => !r.headers["cf-worker"]);

async function importGood(page: Page) {
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(GOOD);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await page.locator('main [role="status"]:has-text("Imported")').first().waitFor();
  await openImported(page);
}

async function ask(page: Page, text: string) {
  await openAsk(page);
  const box = page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/);
  await box.waitFor({ timeout: 30_000 });
  await box.fill(text);
  await box.press("Enter");
}

test("a site turned on for the chat is asked only after Allow, and not once turned off", async ({ page }) => {
  await importGood(page);
  const toggle = page.getByRole("switch", { name: "Use in chat" });
  await expect(page.getByText("The chat may ask this site. You approve each time.")).toBeVisible();
  await toggle.check();
  await openAsk(page);
  await expect(page.getByTestId("chat-can-ask")).toContainText(/Chat can ask: VoltParts, Mendwell, .+/);
  await expect(page.getByTestId("chat-can-ask").getByRole("link", { name: "Add a site" })).toHaveAttribute("href", "/app/discover");

  const chat = page.locator('[data-ns-slot="chat"]');
  // Decline: the site is not contacted.
  let before = (await logOf(page)).length;
  await ask(page, "chat-site-test: what does the good site say?");
  let card = chat.locator(".ns-consent").filter({ hasText: "127.0.0.1:8790" }).last();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(card).toContainText("END-OF-REQUEST");
  await card.getByRole("button", { name: "Decline" }).click();
  await expect(chat).toContainText("so it was not contacted", { timeout: 30_000 });
  expect((await logOf(page)).slice(before)).toEqual([]);

  // Allow: the site answers.
  await ask(page, "chat-site-test: ask the good site again");
  card = chat.locator(".ns-consent").filter({ hasText: "127.0.0.1:8790" }).last();
  await expect(card.getByRole("button", { name: "Allow", exact: true })).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(chat).toContainText("Fixture site reply.", { timeout: 30_000 });

  // Turned off: it is not offered on the next message.
  await page.locator("[data-ask-close]").click();
  await toggle.uncheck();
  before = (await logOf(page)).length;
  const routerBefore = ((await (await page.request.get(ROUTER_LOG)).json()) as unknown[]).length;
  await ask(page, "chat-site-test: and once more");
  await expect(chat).toContainText("No chosen site was offered.", { timeout: 30_000 });
  const sent = ((await (await page.request.get(ROUTER_LOG)).json()) as { body: string }[]).slice(routerBefore);
  // Earlier turns are still in the history; what matters is that no request offers it as a tool.
  const offeredTools = sent.flatMap((r) => ((JSON.parse(r.body).tools || []) as { function?: { name?: string } }[]).map((t) => t.function?.name ?? ""));
  expect(offeredTools.length).toBeGreaterThan(0);
  expect(offeredTools.filter((n) => n.includes("fixture_good"))).toEqual([]);
  expect((await logOf(page)).slice(before)).toEqual([]);
  await expect(page.getByTestId("chat-can-ask")).not.toContainText("fixture");
});

test("the chat can use 3 sites; a fourth is refused with a plain message", async ({ page }) => {
  await page.goto("/app");
  await page.evaluate(() => localStorage.setItem("w3gent.chatSites", JSON.stringify([1, 2, 3].map((n) => ({ name: "s" + n, url: `https://s${n}.example/front` })))));
  await importGood(page);
  await page.getByRole("switch", { name: "Use in chat" }).click();
  await expect(page.getByText("The chat can use 3 sites. Turn one off first.")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Use in chat" })).not.toBeChecked();
});

test("a broken saved list is ignored and the chat starts", async ({ page }) => {
  await page.goto("/app");
  await page.evaluate(() => localStorage.setItem("w3gent.chatSites", "{not json"));
  await page.reload();
  await openAsk(page);
  await expect(page.getByTestId("chat-can-ask")).toHaveText(/Chat can ask: VoltParts, Mendwell\s*Add a site/);
  await expect(page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/)).toBeVisible({ timeout: 30_000 });
});
