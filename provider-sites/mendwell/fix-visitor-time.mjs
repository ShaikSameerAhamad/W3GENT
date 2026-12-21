// The visitor's time is not the agents': the pinned runtime stops a message's 90-second clock while a
// dialog is open, but not while the visitor is in a partner's window (a reservation, a booking, a W3GENT
// watch). A message whose visitor took a minute there ran out of time just after they finished. This
// holds the clock for both. Holds nest, so a dialog that closes inside a window doesn't restart it, and
// the deadline moves on once, by the time it was held. Self-contained: provider sites copy this file.
import fs from "node:fs";
import path from "node:path";

export const VISITOR_TIME = {
  "runner.js": [
    [
      "  resume() {\n    this.pause();\n    if (this.ended || this.signal.aborted) return;\n",
      "  resume() {\n    this.pause();\n    if (this.ended || this.held || this.signal.aborted) return;\n",
    ],
    [
      "  pause() {\n    clearTimeout(this.timer);\n    this.timer = null;\n  }\n",
      "  pause() {\n    clearTimeout(this.timer);\n    this.timer = null;\n  }\n\n" +
        "  // Hold the clock while the visitor has something open: a dialog or a partner's window. Holds nest.\n" +
        "  hold() {\n    if (!this.held) this.heldAt = Date.now();\n    this.held = (this.held || 0) + 1;\n    this.pause();\n  }\n\n" +
        "  // The last release moves the deadline on by the time held, and runs the clock again.\n" +
        "  release() {\n    if (!this.held) return;\n    this.held -= 1;\n    if (this.held) return;\n" +
        "    if (Number.isFinite(this.composition.deadline)) this.composition.deadline += Date.now() - this.heldAt;\n    this.resume();\n  }\n",
    ],
    [
      "    const receipts = await ctx.actions.execute(plan, confirm, crypto.randomUUID());\n",
      "    // A write, or a top-level read, waits for the visitor in a window: that time is theirs.\n" +
        '    const clock = registered.effect !== "read" || registered.availability === "top-level" ? ctx.composition?.clock : null;\n' +
        "    clock?.hold();\n    let receipts;\n" +
        "    try { receipts = await ctx.actions.execute(plan, confirm, crypto.randomUUID()); } finally { clock?.release(); }\n",
    ],
  ],
  "engine.js": [
    [
      "      const shownAt = Date.now();\n      composition?.clock?.pause();\n      try {\n        return await ask();\n      } finally {\n" +
        "        if (Number.isFinite(composition?.deadline)) composition.deadline += Date.now() - shownAt;\n        composition?.clock?.resume();\n      }\n",
      "      const shownAt = Date.now();\n      const clock = composition?.clock;\n      if (clock) clock.hold();\n      try {\n        return await ask();\n      } finally {\n" +
        "        if (clock) clock.release();\n        else if (Number.isFinite(composition?.deadline)) composition.deadline += Date.now() - shownAt;\n      }\n",
    ],
  ],
};

// Edits the runtime folder in place. Every needle is checked first; on any mismatch nothing is written.
export function applyVisitorTime(runtimeDir) {
  const out = [];
  for (const [name, edits] of Object.entries(VISITOR_TIME)) {
    const file = path.join(runtimeDir, name);
    const raw = fs.readFileSync(file, "utf8");
    let text = raw.replace(/\r\n/g, "\n");
    for (const [needle, to] of edits) {
      const count = text.split(needle).length - 1;
      if (count !== 1) throw Error(`visitor time: ${name} has ${count} matches for ${JSON.stringify(needle.slice(0, 50))}; nothing was changed`);
      text = text.replace(needle, () => to);
    }
    out.push([file, raw.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text]);
  }
  for (const [file, text] of out) fs.writeFileSync(file, text);
}
