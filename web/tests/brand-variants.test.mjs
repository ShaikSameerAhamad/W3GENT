import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL("../public/brand/" + f, import.meta.url), "utf8");
const points = (svg) => [...svg.matchAll(/points="([^"]*)"/g)].map((m) => m[1]);
const fillOf = (svg, id) => svg.match(new RegExp(`id="${id}"[^>]*fill="([^"]+)"`))?.[1];

test("the coloured horizontal logo keeps every polygon of the white one", () => {
  const white = read("horizontal-white.svg");
  const colour = read("horizontal-colour-on-dark.svg");
  assert.ok(points(white).length > 0);
  assert.deepEqual(points(colour), points(white));
});

test("the coloured horizontal logo uses the on-dark icon colours and a white wordmark", () => {
  const colour = read("horizontal-colour-on-dark.svg");
  for (const id of ["left_stroke", "middle_stroke", "angular_three"]) assert.equal(fillOf(colour, id), "#FFF3DF", id);
  assert.equal(fillOf(colour, "inverted_triangle"), "#EB4A2C");
  const glyphs = [...colour.matchAll(/id="glyph-[^"]+"[^>]*fill="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(glyphs.length >= 8);
  assert.ok(glyphs.every((f) => f === "#FFFFFF"));
});
