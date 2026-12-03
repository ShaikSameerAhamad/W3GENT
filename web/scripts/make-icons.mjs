// Renders W3GENT's app icons once from the brand SVG with Playwright's Chromium (already a dev
// dependency). The PNGs are committed; run again only when the brand icon changes:
//   node scripts/make-icons.mjs
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL("../public/brand/" + p, import.meta.url));
const svg = readFileSync(at("icon-colour-on-dark.svg"), "utf8");
const src = "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
// size, file, how much of the square the mark fills (maskable icons keep the safe zone). The Apple
// touch icon is src/app/apple-icon.png (Next's file convention, which wins over metadata).
const ICONS = [
  [192, "icon-192.png", 0.86],
  [512, "icon-512.png", 0.86],
  [512, "icon-maskable-512.png", 0.64],
];

const browser = await chromium.launch();
try {
  for (const [size, file, fill] of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<html><body style="margin:0;width:${size}px;height:${size}px;background:#0a0d11;display:flex;align-items:center;justify-content:center"><img src="${src}" style="width:${Math.round(size * fill)}px;height:auto"></body></html>`,
    );
    await page.waitForFunction(() => document.images[0]?.complete);
    writeFileSync(at(file), await page.screenshot({ type: "png", omitBackground: false }));
    await page.close();
    console.log("wrote", file, size + "×" + size);
  }
} finally {
  await browser.close();
}
