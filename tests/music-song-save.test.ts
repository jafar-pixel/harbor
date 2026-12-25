import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const player = readFileSync("src/components/music/web-player/web-player.tsx", "utf8");
const save = readFileSync("src/components/music/web-player/song-save.tsx", "utf8");
const pair = readFileSync("src/lib/music/youtube-web/pair.ts", "utf8");

test("Like and Add to playlist are on Now Playing, the mini player and full screen", () => {
  assert.equal(player.match(/<SongSave track=\{track\}/g)?.length, 3);
});

test("without a sign in that allows changes, they open Music's sign in", () => {
  assert.match(
    save,
    /if \(ready\) return false;\s+setPlayerView\("mini"\);\s+askYouTubeSignIn\(\);/,
  );
});

test("the phone sign in allows likes and playlist changes", () => {
  assert.match(pair, /const SCOPE = "https:\/\/www\.googleapis\.com\/auth\/youtube";/);
});
