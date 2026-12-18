import assert from "node:assert/strict";
import { test } from "node:test";
import { gamingStudioUrl, canShowGamingStudio } from "../src/lib/gaming/studio-link.ts";

test("disabled by default; accepts HTTPS and loopback HTTP", () => {
  assert.equal(gamingStudioUrl(undefined), null);
  assert.equal(gamingStudioUrl("https://games.example.test/"), "https://games.example.test");
  assert.equal(gamingStudioUrl("http://localhost:3104"), "http://localhost:3104");
});
test("rejects unsafe or credential-bearing URLs", () => {
  for (const url of ["javascript:alert(1)", "http://games.example.test", "https://x:y@example.test", "https://example.test/?token=123", "https://example.test/path", "not a url"]) {
    assert.equal(gamingStudioUrl(url), null, url);
  }
});
test("only active unrestricted adult profiles can see preview launcher", () => {
  const p = { active: true, kid: false, protected: false, locked: false };
  assert.equal(canShowGamingStudio(p), true);
  for (const field of ["kid", "protected", "locked"] as const) {
    assert.equal(canShowGamingStudio({ ...p, [field]: true }), false);
  }
  assert.equal(canShowGamingStudio({ ...p, active: false }), false);
});
