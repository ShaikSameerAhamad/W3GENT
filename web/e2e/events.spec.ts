import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";

// W3GENT Events: an MCP client connects with OAuth approved by this browser's workspace, and the
// owner manages keys and connected apps in Settings.
const REDIRECT = "http://127.0.0.1:8790/oauth-callback";
const VERIFIER = "e2e-verifier-" + "a".repeat(40);
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");

async function registerClient(request: import("@playwright/test").APIRequestContext) {
  const r = await request.post("/oauth/register", { data: { client_name: "E2E Agent", redirect_uris: [REDIRECT] } });
  expect(r.status()).toBe(201);
  return (await r.json()).client_id as string;
}
const authorizeUrl = (clientId: string, state = "st-1") =>
  `/oauth/authorize?${new URLSearchParams({ client_id: clientId, redirect_uri: REDIRECT, response_type: "code", code_challenge: CHALLENGE, code_challenge_method: "S256", scope: "events", state })}`;

test("the metadata is served for MCP clients", async ({ request }) => {
  const pr = await (await request.get("/.well-known/oauth-protected-resource")).json();
  expect(pr.scopes_supported).toEqual(["events"]);
  const as = await (await request.get("/.well-known/oauth-authorization-server")).json();
  expect(as.code_challenge_methods_supported).toEqual(["S256"]);
});

test("Allow sends the app back with a code that becomes a token; Deny sends access_denied", async ({ page, request }) => {
  const clientId = await registerClient(request);
  await page.goto(authorizeUrl(clientId));
  await expect(page.getByTestId("oauth-client")).toHaveText("E2E Agent");
  await expect(page.getByText("It can't see your watches, sites or activity.")).toBeVisible();
  const back = page.waitForURL(/127\.0\.0\.1:8790\/oauth-callback\?/);
  await page.getByRole("button", { name: "Allow" }).click();
  await back;
  const url = new URL(page.url());
  expect(url.searchParams.get("state")).toBe("st-1");
  const code = url.searchParams.get("code")!;
  const token = await request.post("/oauth/token", { form: { grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: clientId, code_verifier: VERIFIER } });
  expect(token.status()).toBe(200);
  expect((await token.json()).scope).toBe("events");

  await page.goto(authorizeUrl(clientId, "st-2"));
  const denied = page.waitForURL(/error=access_denied/);
  await page.getByRole("button", { name: "Deny" }).click();
  await denied;
  expect(new URL(page.url()).searchParams.get("state")).toBe("st-2");
});

test("an unknown app is refused without a redirect", async ({ page }) => {
  await page.goto(authorizeUrl("occ_000000000000"));
  await expect(page.getByRole("alert").filter({ hasText: "doesn't know this app" })).toBeVisible();
  expect(page.url()).toContain("/oauth/authorize");
});

test("Settings: a key is shown once; a connected app can be disconnected", async ({ page, request }) => {
  await page.goto("/app/settings#developer-access");
  const box = page.getByTestId("developer-access");
  await box.getByLabel("Key name").fill("e2e bot");
  await box.getByRole("button", { name: "Create key" }).click();
  await expect(box.getByTestId("new-key-value")).toHaveText(/^w3k_/);
  await page.reload();
  await expect(page.getByTestId("new-key")).toHaveCount(0);
  await expect(page.getByTestId("key-row")).toHaveCount(1);

  // Connect an app in this same browser, then disconnect it.
  const clientId = await registerClient(request);
  await page.goto(authorizeUrl(clientId));
  const back = page.waitForURL(/oauth-callback\?/);
  await page.getByRole("button", { name: "Allow" }).click();
  await back;
  const code = new URL(page.url()).searchParams.get("code")!;
  await request.post("/oauth/token", { form: { grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: clientId, code_verifier: VERIFIER } });
  await page.goto("/app/settings#developer-access");
  await expect(page.getByTestId("app-row")).toHaveCount(1);
  page.once("dialog", (d) => void d.accept());
  await page.getByTestId("app-row").getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByTestId("app-row")).toHaveCount(0);
});
