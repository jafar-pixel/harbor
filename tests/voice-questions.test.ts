import { test } from "node:test";
import assert from "node:assert/strict";

// The pattern alone: importing the module pulls in the app's stores.
const src = await import("node:fs").then((fs) =>
  fs.readFileSync(new URL("../src/lib/voice-questions.ts", import.meta.url), "utf8"),
);
const re = new RegExp(src.match(/const WHO_SINGS =\s*\/(.+)\/i;/)![1], "i");

test("who's singing questions are recognised", () => {
  for (const q of [
    "who's singing this",
    "Who is singing",
    "who sings this",
    "what's the name of this song",
    "what song is this",
    "what is this song",
    "who's the artist",
    "identify this song",
    "what am I listening to",
  ])
    assert.ok(re.test(q), q);
});

test("ordinary searches are left alone", () => {
  for (const q of ["Denzel Washington", "the singing detective", "Whitney Houston songs", "Sing 2"])
    assert.ok(!re.test(q), q);
});
