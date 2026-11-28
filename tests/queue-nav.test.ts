import assert from "node:assert/strict";
import test from "node:test";
import { queueNextFor } from "../src/views/player/hooks/use-queue-nav.ts";

const queue = ["S1E02 queued earlier", "Other show S2E04"];

test("queue nav: a series outside the queue goes to its own next episode", () => {
  assert.equal(queueNextFor(queue, -1, true), null);
});

test("queue nav: playing from the queue moves along it", () => {
  assert.equal(queueNextFor(queue, 0, true), "Other show S2E04");
  assert.equal(queueNextFor(queue, 1, true), null);
});

test("queue nav: with no next episode of its own, Next starts the queue", () => {
  assert.equal(queueNextFor(queue, -1, false), "S1E02 queued earlier");
  assert.equal(queueNextFor([], -1, false), null);
});
