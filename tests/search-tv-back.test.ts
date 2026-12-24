// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import { readFileSync } from "node:fs";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test from "node:test";

const overlay = readFileSync(
  new URL("../src/components/search/search-overlay.tsx", import.meta.url),
  "utf8",
);

test("the TV app's Back closes the search, so the next OK on Search opens it and its keyboard again", () => {
  assert.match(overlay, /addEventListener\("harbor:local-back", onBack\)/);
  assert.match(overlay, /removeEventListener\("harbor:local-back", onBack\)/);
  assert.match(
    overlay,
    /const onBack = \(e: Event\) => \{\s*e\.preventDefault\(\);\s*handleModalClose\(\);/,
  );
});
