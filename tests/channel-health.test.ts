import assert from "node:assert/strict";
import test from "node:test";
import { healthKey, healthOf } from "../src/lib/iptv/channel-health.ts";
import type { IptvChannel } from "../src/lib/iptv/types.ts";
import { nextFeed } from "../src/views/player/hooks/use-live-failover.ts";

const day = 24 * 60 * 60_000;

test("a channel that failed and hasn't worked since is failing, for three days", () => {
  const now = 10 * day;
  assert.equal(healthOf(undefined, now), "unknown");
  assert.equal(healthOf({ ok: 0, fail: 1, lastOkAt: 0, lastFailAt: now - 1000 }, now), "failing");
  assert.equal(
    healthOf({ ok: 3, fail: 1, lastOkAt: now - 500, lastFailAt: now - 1000 }, now),
    "working",
  );
  // An old failure no longer counts.
  assert.equal(
    healthOf({ ok: 0, fail: 4, lastOkAt: 0, lastFailAt: now - 4 * day }, now),
    "unknown",
  );
});

test("a fresh token on the same stream is the same channel", () => {
  assert.equal(
    healthKey("http://p.test/live/u/p/123.m3u8?token=abc"),
    healthKey("http://p.test/live/u/p/123.m3u8?token=xyz"),
  );
});

const ch = (id: string): IptvChannel => ({
  id,
  tvgId: null,
  name: id,
  logo: null,
  group: null,
  url: `http://p.test/${id}`,
  catchupSource: null,
  durationSec: null,
  attrs: {},
});

test("a failed feed moves on to the next one for the game, skipping known failures", () => {
  const feeds = [ch("a"), ch("b"), ch("c")];
  assert.equal(nextFeed(feeds, "a", () => false)?.id, "b");
  assert.equal(nextFeed(feeds, "a", (u) => u.endsWith("/b"))?.id, "c");
  assert.equal(
    nextFeed(feeds, "c", () => false),
    null,
  );
  assert.equal(
    nextFeed(feeds, "zzz", () => false),
    null,
  );
});

test("live failover: a channel that shows a frame and then nothing has stalled", async () => {
  const { startProgress, stepProgress, isStalled, LIVE_STALL_MS } =
    await import("../src/views/player/hooks/use-live-failover.ts");
  let p = startProgress(0, 0);
  // The first frame arrives, then the position never moves again.
  p = stepProgress(p, 0.1, 1000, false);
  p = stepProgress(p, 0.1, LIVE_STALL_MS - 1, false);
  assert.equal(isStalled(p, LIVE_STALL_MS - 1), false);
  p = stepProgress(p, 0.1, LIVE_STALL_MS + 1000, false);
  assert.equal(isStalled(p, LIVE_STALL_MS + 1000), true);
});

test("live failover: steady playback, pausing and a new stream are not stalls", async () => {
  const { startProgress, stepProgress, isStalled, LIVE_STALL_MS } =
    await import("../src/views/player/hooks/use-live-failover.ts");
  let p = startProgress(0, 0);
  for (let s = 1; s <= 60; s += 1) p = stepProgress(p, s, s * 1000, false);
  assert.equal(isStalled(p, 60_000), false);
  assert.ok(p.playedSec >= 3);
  // Paused for a long time: never a stall.
  for (let s = 61; s <= 120; s += 1) p = stepProgress(p, 60, s * 1000, true);
  assert.equal(isStalled(p, 120_000), false);
  // A new stream starts back at 0 and plays on.
  p = stepProgress(p, 0, 121_000, false);
  p = stepProgress(p, 1, 122_000, false);
  assert.equal(isStalled(p, 122_000 + LIVE_STALL_MS - 1), false);
});

test("live failover: a picture that freezes mid-game stalls too", async () => {
  const { startProgress, stepProgress, isStalled, LIVE_STALL_MS } =
    await import("../src/views/player/hooks/use-live-failover.ts");
  let p = startProgress(0, 0);
  for (let s = 1; s <= 30; s += 1) p = stepProgress(p, s, s * 1000, false);
  for (let s = 31; s <= 55; s += 1) p = stepProgress(p, 30, s * 1000, false);
  assert.equal(isStalled(p, 30_000 + LIVE_STALL_MS), true);
});
