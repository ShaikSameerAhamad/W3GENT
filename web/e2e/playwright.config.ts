import { defineConfig } from "@playwright/test";

// Local stack for browser tests: stub model, local Worker + D1, built site on :4100,
// and a second site on :4101 whose backend is unreachable (for the "backend down" case).
export default defineConfig({
  testDir: ".",
  timeout: 90_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4100",
    // PW_BROWSER=firefox|webkit runs the same specs in another engine (cross-browser layout checks).
    browserName: (process.env.PW_BROWSER as "chromium" | "firefox" | "webkit" | undefined) ?? "chromium",
    // The tutorial shows once per browser; every test but its own starts as having seen it.
    storageState: { cookies: [], origins: [{ origin: "http://localhost:4100", localStorage: [{ name: "w3gent-tour", value: "done" }] }] },
  },
  webServer: [
    { command: "node e2e/fixture-sites.mjs", url: "http://127.0.0.1:7790/agent-manifest.json", cwd: "..", reuseExistingServer: false },
    { command: "node e2e/stub-router.mjs", url: "http://127.0.0.1:7789/health", cwd: "..", reuseExistingServer: false },
    { command: "node e2e/start-worker.mjs", url: "http://127.0.0.1:7788/health", cwd: "..", timeout: 180_000, reuseExistingServer: false },
    { command: "node e2e/start-web.mjs 4100 http://127.0.0.1:7788", url: "http://localhost:4100/agent-manifest.json", cwd: "..", timeout: 600_000, reuseExistingServer: false },
    { command: "node e2e/start-web.mjs 4101 http://127.0.0.1:9 --no-build", url: "http://localhost:4101/agent-manifest.json", cwd: "..", timeout: 120_000, reuseExistingServer: false },
  ],
});
