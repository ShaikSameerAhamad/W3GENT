// A caller site for browser tests only (Plan 7): it boots the pinned runtime, as the official
// pizza example's site.js does, with a network whose front agent can call W3GENT.
import { boot } from "./runtime/index.js";

const status = document.querySelector("#assistant-status");
const base = new URL("./", import.meta.url).href;
try {
  await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  status.textContent = "Assistant ready.";
} catch (error) {
  status.textContent = "Assistant unavailable: " + error.message;
}
