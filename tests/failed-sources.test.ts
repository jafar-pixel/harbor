import assert from "node:assert/strict";
import test from "node:test";
import {
  clearFailedSources,
  isFailedSource,
  nextLiveIndex,
  noteFailedSource,
  sourceTitleKey,
} from "../src/lib/player/failed-sources.ts";

const key = sourceTitleKey("tt1", { season: 1, episode: 3 });
const dead = (n: number) => `https://cinema.debrid.in/config/resolve/${n}`;
const good = "https://10-cdn2.energycdn.com/file.mkv";

test("failed sources: a failed link is never picked again", () => {
  clearFailedSources();
  noteFailedSource(key, dead(1));
  assert.equal(isFailedSource(key, dead(1)), true);
  assert.equal(isFailedSource(key, dead(2)), false);
  assert.equal(isFailedSource(sourceTitleKey("tt1", { season: 1, episode: 4 }), dead(1)), false);
});

test("failed sources: a server is skipped after two failed links for the title", () => {
  clearFailedSources();
  noteFailedSource(key, dead(1));
  noteFailedSource(key, dead(2));
  const candidates = [{ url: dead(1) }, { url: dead(2) }, { url: dead(3) }, { url: good }];
  assert.equal(nextLiveIndex(key, candidates, 2), 3);
  assert.equal(nextLiveIndex(key, candidates, 0), 3);
});

test("failed sources: nothing to skip leaves the order alone", () => {
  clearFailedSources();
  const candidates = [{ url: dead(1) }, { url: null }, { url: good }];
  assert.equal(nextLiveIndex(key, candidates, 0), 0);
  noteFailedSource(key, dead(1));
  assert.equal(nextLiveIndex(key, candidates, 0), 1);
});
