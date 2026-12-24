// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test from "node:test";
import type { HubSong } from "../src/lib/music/hub/library.ts";
import {
  blendStation,
  stationName,
  stationQueries,
  toggleStationStyle,
  youtubeArt,
} from "../src/lib/music/hub/styles.ts";

const song = (id: string, artist = "Someone"): HubSong => ({
  id: `youtube:${id}`,
  service: "youtube",
  title: `Song ${id}`,
  artist,
  image: null,
  videoId: id,
});

test("a station takes three styles at most, and a picked style drops out when picked again", () => {
  let picked: string[] = [];
  for (const id of ["jazz", "soul", "rnb", "funk"]) picked = toggleStationStyle(picked, id);
  assert.deepEqual(picked, ["jazz", "soul", "rnb"]);
  assert.deepEqual(toggleStationStyle(picked, "soul"), ["jazz", "rnb"]);
});

test("an unnamed station is named after its styles and artists", () => {
  assert.equal(stationName(["jazz"], ["Miles Davis"]), "Jazz + Miles Davis Radio");
  assert.equal(stationName([], []), "My Radio");
});

test("a station searches each style's radio and each artist's songs", () => {
  const q = stationQueries({ styles: ["gospel"], artists: ["Kirk Franklin"] });
  assert.equal(q.length, 2);
  assert.match(q[0], /gospel/);
  assert.equal(q[1], "Kirk Franklin songs");
});

test("all new music: only songs the searches found, taken in turn, without repeats", () => {
  const out = blendStation(
    [
      [song("a"), song("b")],
      [song("c"), song("a")],
    ],
    [song("k", "Artist")],
    { artists: ["Artist"], fresh: 100 },
  );
  assert.deepEqual(
    out.map((s) => s.videoId),
    ["a", "c", "b"],
  );
});

test("songs I know: the listener's liked songs by the station's artists lead the mix", () => {
  const liked = [song("k1", "Jill Scott"), song("k2", "Jill Scott"), song("x", "Other")];
  const found = [[song("n1"), song("n2"), song("n3"), song("n4")]];
  const out = blendStation(found, liked, { artists: ["jill scott"], fresh: 50 });
  const known = out.filter((s) => s.artist === "Jill Scott").length;
  assert.equal(known, 2);
  assert.ok(!out.some((s) => s.artist === "Other"), "liked songs by other artists stay out");
  assert.equal(out.length, 6);
});

test("a video's artwork tries the widest picture first", () => {
  assert.deepEqual(youtubeArt("abc"), [
    "https://i.ytimg.com/vi/abc/maxresdefault.jpg",
    "https://i.ytimg.com/vi/abc/hqdefault.jpg",
  ]);
  assert.deepEqual(youtubeArt(undefined, "x.jpg"), ["x.jpg"]);
});
