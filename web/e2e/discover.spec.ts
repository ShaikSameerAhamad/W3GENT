import { test, expect, type Page } from "@playwright/test";
import { openImported, goHealth, openSection, switchTo } from "./site-nav";

const site = (port: number, name: string) => `http://127.0.0.1:${port}/${name}`;
const GOOD = site(8790, "fixture_good");
type Logged = { path: string; headers: Record<string, string> };
const logOf = async (page: Page, port: number): Promise<Logged[]> => (await page.request.get(`http://127.0.0.1:${port}/__log`)).json();

async function importSite(page: Page, address: string, decision: "Allow" | "Don't allow" = "Allow") {
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(address);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  if (/^http:\/\/example\.com/.test(address)) return;
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(new URL(address).origin);
  await dialog.getByRole("button", { name: decision, exact: true }).click();
  // Wait for the import to finish (saved, refused or failed) before the caller navigates away.
  // Inside main: Next's route announcer is also role=alert and would end the wait early.
  await page.locator('main [role="status"]:has-text("Imported"), main [role="alert"]').first().waitFor();
}

async function liveTest(page: Page, address: string) {
  await importSite(page, address);
  await openImported(page);
  await goHealth(page);
  await page.getByRole("button", { name: "Run the full test" }).click();
  // Allow every origin W3GENT asks about during the run (the tested site, then any partner it calls).
  const outcome = page.getByTestId("live-test-outcome");
  const deadline = Date.now() + 75_000;
  while (Date.now() < deadline && !(await outcome.isVisible())) {
    const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
    if (await allow.isVisible()) await allow.click();
    await page.waitForTimeout(250);
  }
  return outcome;
}

test("import a site by address after consent", async ({ page }) => {
  await importSite(page, GOOD);
  await expect(page.getByText("Imported fixture_good")).toBeVisible();
  await openImported(page);
  await goHealth(page);
  await expect(page.getByTestId("site-status")).toHaveText("declared");
});

test("denied consent sends nothing", async ({ page }) => {
  await importSite(page, site(8795, "fixture_loop"), "Don't allow");
  await expect(page.getByText("Nothing was sent.")).toBeVisible();
  expect(await logOf(page, 8795)).toEqual([]);
});

test("each import failure is distinct", async ({ page }) => {
  await importSite(page, site(8791, "fixture_nocors"));
  await expect(page.getByText("doesn't allow other sites to read them")).toBeVisible();
  await importSite(page, site(8792, "fixture_malformed"));
  await expect(page.getByText("The network file isn't valid")).toBeVisible();
  await importSite(page, site(8790, "fixture_goood"));
  await expect(page.getByText("This site has no network named fixture_goood")).toBeVisible();
  await expect(page.getByText("fixture_good", { exact: true })).toBeVisible();
  await importSite(page, "http://example.com/x");
  await expect(page.getByText("Only HTTPS addresses")).toBeVisible();
});

test("live test passes with a step trace", async ({ page }) => {
  const outcome = await liveTest(page, GOOD);
  await expect(outcome).toContainText("Live test passed");
  await expect(page.getByText("Fixture site reply.")).toBeVisible();
  await expect(page.getByTestId("test-trace")).toContainText("fixture_front");
  await expect(page.getByTestId("site-status")).toHaveText("tested");
});

test("partners never receive the cookie or a key", async ({ page }) => {
  await page.goto("/app");
  await page.evaluate(() => {
    const updatedAt = new Date().toISOString();
    const profile = { id: "e2e", name: "e2e", key: "sk-e2e-isolation-key-0001", router: "http://localhost:3100/api/llm/v1", model: "nvidia/nemotron-3.5-super-vl-120b-a12b", updatedAt };
    localStorage.setItem("nsweb-byok-profiles-v1", JSON.stringify({ version: 1, selectedId: "e2e", updatedAt, profiles: [profile] }));
  });
  const before = (await logOf(page, 8790)).length;
  const outcome = await liveTest(page, GOOD);
  await expect(outcome).toContainText("Live test passed");
  const received = (await logOf(page, 8790)).slice(before);
  expect(received.length).toBeGreaterThan(0);
  for (const r of received) {
    expect(r.headers.cookie).toBeUndefined();
    expect(r.headers.authorization).toBeUndefined();
    expect(JSON.stringify(r)).not.toContain("sk-e2e-isolation-key-0001");
  }
});

test("a composition cycle fails visibly", async ({ page }) => {
  const outcome = await liveTest(page, site(8793, "fixture_cycle_a"));
  await expect(outcome).toContainText("cycle");
  await expect(page.getByTestId("site-status")).toHaveText("failed");
});

test("an over-budget run fails visibly", async ({ page }) => {
  const outcome = await liveTest(page, site(8795, "fixture_loop"));
  await expect(outcome).toContainText("over_budget");
});

test("a denied origin fails visibly", async ({ page }) => {
  const outcome = await liveTest(page, site(8796, "fixture_outbound"));
  await expect(outcome).toContainText("policy_refused");
  expect(await logOf(page, 8797)).toEqual([]);
});

test("connections export the partner settings", async ({ page }) => {
  await importSite(page, GOOD);
  await expect(page.getByText("Imported fixture_good")).toBeVisible();
  await importSite(page, site(8794, "fixture_cycle_b"));
  await expect(page.getByText("Imported fixture_cycle_b")).toBeVisible();
  await switchTo(page, "Fixture good");
  await goHealth(page);
  await openSection(page, "Files, connections and changes");
  await page.getByLabel("Connect to").selectOption({ label: "fixture_cycle_b" });
  await page.getByRole("button", { name: "Prepare connection" }).click();
  await expect(page.getByTestId("connection-export")).toContainText("allowed_peers");
  await expect(page.getByTestId("connection-export")).toContainText("http://127.0.0.1:8794");
  await page.getByRole("button", { name: "Save connection" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("saved-connections")).toContainText("fixture_cycle_b");
  await page.goto("/app/settings");
  await expect(page.getByTestId("count-connections")).toHaveText("1");
});

test("names render as text", async ({ page }) => {
  await importSite(page, GOOD);
  await openImported(page);
  await goHealth(page);
  await expect(page.getByText("<img src=x onerror=alert(1)>", { exact: false }).first()).toBeVisible();
  expect(await page.locator('img[src="x"]').count()).toBe(0);
});

test("index and NANDA failures are honest", async ({ page }) => {
  await page.route("**/api/index", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"reason":"index_unavailable"}' }));
  await page.route("**/api/nanda/search**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"reason":"nanda_unavailable"}' }));
  await page.goto("/app/discover");
  await expect(page.getByText("The open index couldn't be loaded right now.")).toBeVisible();
  await page.getByLabel("Search NANDA Index").fill("travel");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("NANDA Index search is unavailable right now.")).toBeVisible();
});

test("a site hosted under a path imports from its address with a trailing slash", async ({ page }) => {
  await importSite(page, "http://127.0.0.1:8798/sub/");
  await expect(page.getByText("Imported fixture_nested")).toBeVisible();
  const log = await logOf(page, 8798);
  expect(log.some((r) => r.path === "/sub/agent-manifest.json")).toBe(true);
  expect(log.some((r) => r.path === "/agent-manifest.json")).toBe(false);
});

test("a network file on another origin is read only after that origin is allowed too", async ({ page }) => {
  const fileFetches = async () => (await logOf(page, 8790)).filter((r) => r.path === "/fixture_good.network.json").length;
  const before = await fileFetches();
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(site(8799, "fixture_split"));
  await page.getByRole("button", { name: "Import", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("http://127.0.0.1:8799");
  await dialog.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(dialog).toContainText("http://127.0.0.1:8790");
  await expect(dialog).toContainText("network file");
  await dialog.getByRole("button", { name: "Don't allow", exact: true }).click();
  await expect(page.getByText("Nothing was sent there.", { exact: false })).toBeVisible();
  expect(await fileFetches()).toBe(before);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.getByText("Imported fixture_split")).toBeVisible();
});

test("a changed site is reviewed before it is saved", async ({ page }) => {
  await page.request.get("http://127.0.0.1:8800/__reset");
  const CHANGING = site(8800, "fixture_changing");
  await importSite(page, CHANGING);
  await expect(page.getByText("Imported fixture_changing")).toBeVisible();
  await page.request.get("http://127.0.0.1:8800/__flip");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("This site changed");
  await expect(dialog).toContainText("Added partner http://127.0.0.1:8790/fixture_good");
  await dialog.getByRole("button", { name: "Keep the old version" }).click();
  await expect(page.getByText("Nothing was changed. W3GENT keeps the version you reviewed before.")).toBeVisible();
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save the new version" }).click();
  await expect(page.getByText("Imported fixture_changing")).toBeVisible();
});

test("a pasted manifest address imports its site", async ({ page }) => {
  await importSite(page, "http://127.0.0.1:8790/agent-manifest.json");
  await expect(page.getByText("Imported fixture_good")).toBeVisible();
});

test("a site owner proves control and the trust card says so", async ({ page }) => {
  const outcome = await (async () => {
    await importSite(page, site(8801, "fixture_verified"));
    await openImported(page);
    await goHealth(page);
    const card = (await openSection(page, "Trust card and agent package")).getByTestId("trust-card");
    await expect(page.getByTestId("owner-badge")).toHaveText("Not verified");
    await expect(card).toContainText("from its files");
    await expect(card).toContainText("http://127.0.0.1:8790/fixture_good");
    await expect(page.getByTestId("tested-models")).toContainText("fixture-model");
    const ownership = await openSection(page, "Ownership");
    await ownership.getByRole("button", { name: "Get my code" }).click();
    const code = (await page.getByTestId("verify-code").textContent())!.trim();
    expect(code).toMatch(/^w3gent-verify=[0-9a-f]{32}$/);
    await expect(page.getByTestId("verify-url")).toHaveText("http://127.0.0.1:8801/.well-known/w3gent-verify.txt");
    // A plain guide: download the file, where it goes on your kind of host, and a link to see it live.
    const download = page.waitForEvent("download");
    await ownership.getByRole("button", { name: "Download the file" }).click();
    expect((await download).suggestedFilename()).toBe("w3gent-verify.txt");
    await ownership.getByLabel("Where is your site hosted?").selectOption("github-pages");
    await expect(ownership).toContainText(".nojekyll");
    await ownership.getByLabel("Where is your site hosted?").selectOption("vercel");
    await expect(page.getByTestId("verify-where")).toHaveText("public/.well-known/w3gent-verify.txt");
    await expect(ownership.getByRole("link", { name: "Open the link" })).toHaveAttribute("href", "http://127.0.0.1:8801/.well-known/w3gent-verify.txt");
    await ownership.getByRole("button", { name: "I've published it" }).click();
    // Another test may have left a file with a different code: either way an unpublished code isn't accepted.
    await expect(ownership).toContainText(/No verification file at that address yet\.|The file is there, but this code isn't in it\./);
    await page.request.put("http://127.0.0.1:8801/.well-known/w3gent-verify.txt", { data: code + "\n" });
    await ownership.getByRole("button", { name: "I've published it" }).click();
    await expect(page.getByTestId("owner-badge")).toHaveText("Verified");
    // The next step is offered right there: list it so agents can find it.
    await ownership.getByRole("button", { name: /^(Next: list it publicly|See the public listing)$/ }).click();
    await expect(page.getByRole("button", { name: /^(List publicly|Check and list again)$/ })).toBeVisible();
    await expect(page.getByTestId("owner-status")).toContainText("verified owner (this workspace");
    await expect(page.getByTestId("check-run")).toHaveText("not run yet");
    await page.getByRole("button", { name: "Run the full test" }).click();
    const result = page.getByTestId("live-test-outcome");
    const deadline = Date.now() + 75_000;
    while (Date.now() < deadline && !(await result.isVisible())) {
      const dialog = page.getByRole("dialog");
      const allow = dialog.getByRole("button", { name: /^(Allow|Run anyway)$/ });
      if (await allow.isVisible()) await allow.click();
      await page.waitForTimeout(250);
    }
    return result;
  })();
  await expect(outcome).toContainText("Live test passed");
  await expect(page.getByTestId("check-second_origin")).toHaveText("passed");
  await expect(page.getByTestId("check-key_isolation")).toHaveText("the caller's job");
  await expect(page.getByTestId("check-failures")).toHaveText("not observable from outside");
});

test("a shared report opens in a fresh browser and stops when sharing stops", async ({ page, browser }) => {
  const outcome = await liveTest(page, GOOD);
  await expect(outcome).toContainText("Live test passed");
  await page.getByRole("button", { name: "Share report" }).click();
  const link = (await page.getByTestId("share-link").textContent())!.trim();
  expect(link).toMatch(/\/report\/[A-Za-z0-9_-]{43}$/);
  const stranger = await browser.newContext();
  const other = await stranger.newPage();
  await other.goto(link);
  await expect(other.getByTestId("conformance-report").locator("[data-check]")).toHaveCount(7);
  await expect(other.getByText("fixture_good").first()).toBeVisible();
  await expect(other.getByTestId("check-second_origin")).toHaveText("passed");
  // Final review #5: a stranger is never told they saw or approved anything.
  await expect(other.getByTestId("conformance-report")).not.toContainText("Seen in this browser");
  await expect(other.getByTestId("conformance-report")).toContainText("Reported by the sharer's browser");
  await expect(other.getByText("W3GENT's server checked only the owner verification")).toBeVisible();
  // Final review #4: after a reload the page still knows the test is shared and can stop it.
  await page.reload();
  await openSection(page, "Network and the full test");
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByText("Sharing stopped. The old link no longer works.")).toBeVisible();
  await other.reload();
  await expect(other.getByText("This report link no longer works.")).toBeVisible();
  await stranger.close();
});

// Found in Plan 3 Task 5: the /api route exported only GET and POST, so every DELETE failed with 405.
test("removing a site in the browser really removes it", async ({ page }) => {
  await importSite(page, site(8798, "sub/fixture_nested").replace("/sub/fixture_nested", "/sub/"));
  await openImported(page);
  await goHealth(page);
  await page.getByRole("button", { name: "Remove site from this workspace" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  await page.waitForURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "What are you waiting for?" })).toBeVisible();
  const api = await page.request.get("/api/sites");
  expect(((await api.json()).sites as { networkName: string }[]).some((s) => s.networkName === "fixture_nested")).toBe(false);
});

test("a site tested on other models warns before running", async ({ page }) => {
  await importSite(page, site(8801, "fixture_verified"));
  await openImported(page);
  await goHealth(page);
  await page.getByRole("button", { name: "Run the full test" }).click();
  const warn = page.getByRole("dialog");
  await expect(warn).toContainText("This site says it was tested with fixture-model. You're using nvidia/nemotron-3.5-super-vl-120b-a12b. Results may differ.");
  await warn.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("live-test-outcome")).toContainText("You chose not to run it on this model.");
  // Final review #2: a run that never started doesn't turn the report into failures.
  await expect(page.getByTestId("check-run")).toHaveText("not run yet");
  await expect(page.getByTestId("check-second_origin")).toHaveText("not run yet");
  await page.getByRole("button", { name: "Run the full test" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Run anyway" }).click();
  const outcome = page.getByTestId("live-test-outcome");
  const deadline = Date.now() + 75_000;
  const finished = async () => (await outcome.isVisible()) && /Live test (passed|failed)/.test((await outcome.textContent()) || "") && !/You chose/.test((await outcome.textContent()) || "");
  while (Date.now() < deadline && !(await finished())) {
    const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
    if (await allow.isVisible()) await allow.click();
    await page.waitForTimeout(250);
  }
  await expect(outcome).toContainText("Live test passed");
});

// Final review #6 (Review Focus 5): files that changed in nothing W3GENT reads save without review.
test("a cosmetic change saves without a review and says so", async ({ page }) => {
  await page.request.get("http://127.0.0.1:8800/__reset");
  await importSite(page, site(8800, "fixture_changing"));
  await expect(page.getByText("Imported fixture_changing")).toBeVisible();
  await page.request.get("http://127.0.0.1:8800/__cosmetic");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByText("Its files changed, but nothing W3GENT reads did.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.request.get("http://127.0.0.1:8800/__reset");
});

// Plan 4 Task 4: no ranking — a per-visitor shuffle that survives reloads; filters only hide.
const indexEntry = (i: number, listed = false) => ({
  name: `Index site ${i}`,
  url: `https://index${i}.example`,
  networkUrls: [`https://index${i}.example/net`],
  description: `Index description ${i}`,
  sources: listed ? ["listed"] : ["directory"],
  ownerVerified: listed,
  verifiedAt: listed ? "2026-11-25T10:00:00.000Z" : null,
  filesCheckedAt: listed ? "2026-11-25T11:00:00.000Z" : null,
  filesCheck: listed ? "passed" : null,
  nanda: { listed: i === 2, domainVerified: i === 2 },
});
const stubIndex = { version: 1, license: "CC0-1.0", generatedAt: "2026-11-25T00:00:00.000Z", rules: "x", entries: [0, 1, 2, 3, 4, 5].map((i) => indexEntry(i, i % 2 === 0)) };

test("the open index is shuffled per visitor and filters keep its order", async ({ page }) => {
  await page.route("**/api/index", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(stubIndex) }));
  await page.goto("/app/discover");
  const order = () => page.getByTestId("index-entry").evaluateAll((els) => els.map((el) => el.getAttribute("data-url")));
  await expect(page.getByTestId("index-entry")).toHaveCount(6);
  const first = await order();
  await page.reload();
  await expect(page.getByTestId("index-entry")).toHaveCount(6);
  expect(await order()).toEqual(first);
  const seedBefore = await page.evaluate(() => localStorage.getItem("w3g_order_seed_v1"));
  await page.getByRole("button", { name: "Shuffle again" }).click();
  expect(await page.evaluate(() => localStorage.getItem("w3g_order_seed_v1"))).not.toBe(seedBefore);
  const shuffled = await order();
  await page.getByLabel("Show").selectOption("listed");
  await expect(page.getByTestId("index-entry")).toHaveCount(3);
  expect(await order()).toEqual(shuffled.filter((u) => ["https://index0.example", "https://index2.example", "https://index4.example"].includes(u!)));
  const two = page.locator('[data-url="https://index2.example"]');
  await expect(two).toContainText("Listed by its verified owner (25 Nov 2026)");
  await expect(two).toContainText("Files checked by W3GENT's server (25 Nov 2026)");
  await expect(two).toContainText("Also in NANDA Index (domain verified)");
  await page.getByLabel("Show").selectOption("all");
  await expect(page.locator('[data-url="https://index1.example"]')).toContainText("In the official directory");
});

// Plan 4 Task 5 (O1: through onboarding and Health): a business adds its site, proves it runs it,
// lists it and unlists it.
test("a business lists its site after proving ownership", async ({ page }) => {
  await page.goto("/app?add=1");
  await page.getByLabel("Your site's address").fill(site(8801, "fixture_verified"));
  await page.getByRole("button", { name: "Add site" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await page.waitForURL(/\/app\/s\/site_[0-9a-f]{12}$/);
  await expect(page.getByTestId("health-pill")).toHaveText(/Healthy · 9\/9 checks/);
  await goHealth(page);
  await expect(page.getByTestId("owner-badge")).toHaveText("Not verified");
  const listing = await openSection(page, "Open index listing");
  await expect(listing.getByRole("button", { name: "List publicly" })).toBeDisabled();
  const ownership = await openSection(page, "Ownership");
  await ownership.getByRole("button", { name: "Get my code" }).click();
  const code = (await page.getByTestId("verify-code").textContent())!.trim();
  await page.request.put("http://127.0.0.1:8801/.well-known/w3gent-verify.txt", { data: code + "\n" });
  await ownership.getByRole("button", { name: "I've published it" }).click();
  await expect(page.getByTestId("owner-badge")).toHaveText("Verified");
  await listing.getByRole("button", { name: "List publicly" }).click();
  await expect(page.getByTestId("listing-status")).toHaveText("Listed");
  await expect(page.getByTestId("files-check")).toContainText("passed · The network file is valid JSON");
  const listed = (await (await page.request.get("/api/index")).json()).entries.filter((e: { url: string }) => e.url === "http://127.0.0.1:8801");
  expect(listed.length).toBe(1);
  expect(listed[0].sources).toEqual(["listed"]);
  expect(listed[0].ownerVerified).toBe(true);
  await page.getByRole("button", { name: "Unlist" }).click();
  await expect(page.getByTestId("listing-status")).toHaveText("Not listed");
  const after = (await (await page.request.get("/api/index")).json()).entries.filter((e: { url: string }) => e.url === "http://127.0.0.1:8801");
  expect(after.length).toBe(0);
});

// Plan 4 Task 6: one question to two sites; the visitor allows one and declines the other.
test("compare asks two sites and shows both answers; a declined one is marked", async ({ page }) => {
  await importSite(page, GOOD);
  await importSite(page, "http://127.0.0.1:8798/sub/");
  // Approvals are remembered per origin for the session; start this run fresh so each one is asked.
  await page.evaluate(() => sessionStorage.removeItem("w3g_consent_v1"));
  await page.goto("/app/compare");
  await page.getByRole("checkbox", { name: /fixture_good/ }).check();
  await page.getByRole("checkbox", { name: /fixture_nested/ }).check();
  await page.getByLabel("Your question").fill("What can you help with?");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("http://127.0.0.1:8790");
  await expect(dialog).toContainText("ask its agents your question in your browser");
  await dialog.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("http://127.0.0.1:8798", { timeout: 75_000 });
  await page.getByRole("dialog").getByRole("button", { name: "Don't allow", exact: true }).click();
  const answers = page.getByTestId("compare-answer");
  await expect(answers).toHaveCount(2);
  await expect(answers.nth(0)).toContainText("Fixture site reply.");
  await expect(answers.nth(0)).toContainText("Answer from fixture_good's own agents, run in your browser");
  await expect(answers.nth(1)).toContainText("You chose not to contact it.");
  const kinds = (await (await page.request.get("/api/activity")).json()).items.map((i: { kind: string }) => i.kind);
  expect(kinds).toContain("compare.run");
});

// Plan 4 Task 7: a site that's also in NANDA Index says so on its trust card.
test("the trust card shows a NANDA Index flag from the open index", async ({ page }) => {
  await page.route("**/api/index", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, license: "CC0-1.0", entries: [{ name: "Good", url: "http://127.0.0.1:8790", networkUrls: [GOOD], description: "", sources: ["directory"], ownerVerified: false, verifiedAt: null, filesCheckedAt: null, filesCheck: null, nanda: { listed: true, domainVerified: true } }] }) }),
  );
  await importSite(page, GOOD);
  await openImported(page);
  await goHealth(page);
  await openSection(page, "Trust card and agent package");
  await expect(page.getByTestId("nanda-flag")).toHaveText("Also in NANDA Index (domain verified by NANDA)");
});


// Plan 7b: before a run, the site page says at most what the pinned runtime allows.
test("the site page shows the at-most line before Run live test", async ({ page }) => {
  await importSite(page, "http://127.0.0.1:8790/fixture_good");
  await openImported(page);
  await goHealth(page);
  await expect(page.getByTestId("limits-line")).toHaveText("At most 24 agent calls, 4 partner calls (1 per partner site) and 90 seconds per message, the pinned runtime's limits.");
});
