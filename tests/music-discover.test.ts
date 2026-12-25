import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { newHotArtists } from "../src/lib/music/hot-artists.ts";

const hot = (artist: string) => ({
  artist,
  why: "",
  styles: [],
  rising: true,
  tinyDesk: false,
  video: { id: "x", title: "", channel: "" },
});

test("the first list a profile sees makes no notice; later only new names do", () => {
  const list = [hot("Doechii"), hot("Leon Thomas")];
  assert.deepEqual(newHotArtists(list, null), []);
  assert.deepEqual(newHotArtists(list, ["doechii"]), ["Leon Thomas"]);
  assert.deepEqual(newHotArtists(list, ["Doechii", "Leon Thomas"]), []);
});

test("who's hot names only videos from the lists it read", () => {
  const fn = readFileSync("supabase/functions/music-discover/index.ts", "utf8");
  assert.match(fn, /const video = videos\[Number\(o\.video\)\];/);
  assert.match(fn, /forHandle: "nprmusic"/);
  assert.match(fn, /chart: "mostPopular"/);
});
