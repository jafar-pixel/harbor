const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");

const { accountPlaylists, xtreamCredsOf, appleUrl, indexLibrary, providerEntryFor, tmdbImage } =
  load("src/catalog-core.ts");

const xt = {
  id: "pl-1",
  name: "Family TV",
  url: "http://p.example:8080/get.php?username=u&password=p&type=m3u_plus&output=ts",
  kind: "xtream",
  xtream: { server: "http://p.example:8080/", username: "u", password: "p" },
};
const m3u = { id: "pl-2", name: "Mine", url: "https://lists.example/mine.m3u", kind: "m3u" };
const epg = { id: "pl-3", name: "Guide only", url: "", epgUrl: "https://x/epg.xml", kind: "epg" };

test("playlists: the family's come first, the member's own beside them, never twice; guide-only entries are left out", () => {
  const lists = accountPlaylists(
    JSON.stringify([m3u, { ...xt, name: "Mine too" }, epg]),
    JSON.stringify([xt]),
  );
  assert.deepEqual(
    lists.map((p) => `${p.id}:${p.name}`),
    ["pl-1:Family TV", "pl-2:Mine"],
  );
});

test("playlists: missing, damaged or odd values give an empty list rather than an error", () => {
  assert.deepEqual(accountPlaylists(undefined, undefined), []);
  assert.deepEqual(accountPlaylists("{not json", "42"), []);
  assert.deepEqual(
    accountPlaylists(JSON.stringify([null, { id: 3 }, m3u]), undefined).map((p) => p.id),
    ["pl-2"],
  );
});

test("xtream login: from the stored server login, else read from a get.php address", () => {
  assert.deepEqual(
    { ...xtreamCredsOf(xt) },
    { base: "http://p.example:8080", username: "u", password: "p" },
  );
  assert.deepEqual(
    { ...xtreamCredsOf({ ...xt, xtream: undefined }) },
    { base: "http://p.example:8080", username: "u", password: "p" },
  );
  assert.equal(xtreamCredsOf(m3u), null);
});

test("apple player: HLS and MP4 play; an Xtream live .ts has an HLS twin; MKV does not play", () => {
  assert.deepEqual(
    { ...appleUrl("http://h/live/u/p/123.ts", true) },
    { url: "http://h/live/u/p/123.m3u8", native: true, container: "m3u8" },
  );
  assert.equal(appleUrl("http://h/movie/u/p/9.mp4", false).native, true);
  assert.equal(appleUrl("http://h/movie/u/p/9.mkv", false).native, false);
  assert.equal(appleUrl("http://h/some/feed.ts", true).native, false);
  assert.equal(appleUrl("http://h/stream/abc", true).native, true);
});

const movie = (id, title, year, tmdbId) => ({
  id,
  title,
  year,
  logo: null,
  group: "Movies",
  url: `http://h/movie/u/p/${id}.mp4`,
  playlistId: "pl-1",
  playlistName: "Family TV",
  ...(tmdbId ? { tmdbId } : {}),
});
const bc = (over) => ({
  id: 1,
  title: "Love & Basketball",
  release_year: 2000,
  media_type: "movie",
  tmdb_id: null,
  poster_path: "/p.jpg",
  backdrop_path: null,
  categories: [],
  networks: [],
  genres: [],
  streaming_providers: [],
  franchise: null,
  imdb_id: null,
  overview: null,
  release_date: null,
  popularity: 1,
  vote_average: null,
  ...over,
});

test("black cinema: a title plays from the provider entry with its TMDB id, else the same title within a year", () => {
  const index = indexLibrary({
    movies: [
      movie("a", "Love and Basketball", 2000),
      movie("b", "Friday", 1995, 10634),
      movie("c", "Friday", 2026),
    ],
    series: [],
  });
  assert.equal(providerEntryFor(bc({}), index)?.id, "a");
  assert.equal(
    providerEntryFor(bc({ title: "Friday", release_year: 1995, tmdb_id: 10634 }), index)?.id,
    "b",
  );
  // A same-named film from another year is not this one.
  assert.equal(
    providerEntryFor(bc({ title: "Love & Basketball", release_year: 2012 }), index),
    null,
  );
});

test("tmdb artwork: sized URLs, or nothing without a path", () => {
  assert.equal(tmdbImage("/x.jpg", "w342"), "https://image.tmdb.org/t/p/w342/x.jpg");
  assert.equal(tmdbImage(null, "w1280"), null);
});
