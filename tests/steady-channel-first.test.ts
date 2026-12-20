// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test from "node:test";
import {
  buildSportsChannelIndex,
  channelSteadiness,
  matchChannelsForGame,
} from "../src/lib/sports/iptv-match.ts";
import type { IptvChannel } from "../src/lib/iptv/types.ts";
import type { SportsGame } from "../src/lib/sports/espn-types.ts";

const game: SportsGame = {
  id: "cfb",
  league: "NCAAF",
  state: "in",
  detail: "Second quarter",
  home: { id: "1", name: "Alabama Crimson Tide", abbr: "ALA", logo: "", score: "7", winner: false },
  away: { id: "2", name: "Auburn Tigers", abbr: "AUB", logo: "", score: "3", winner: false },
  startMs: 0,
  broadcasts: ["ESPN"],
};

const ch = (id: string, name: string): IptvChannel => ({
  id,
  name,
  group: "USA Sports",
  url: `https://playlist.example.invalid/${id}.m3u8`,
  tvgId: null,
  logo: null,
  catchupSource: null,
  durationSec: null,
  attrs: {},
});

test("a regular network channel carrying the game goes ahead of PPV, ESPN+ and Spanish feeds", () => {
  const channels = [
    ch("ppv", "PPV 04: Auburn Tigers vs Alabama Crimson Tide"),
    ch("plus", "ESPN+ 12: Auburn Tigers vs Alabama Crimson Tide"),
    ch("dep", "ESPN Deportes"),
    ch("espn", "US: ESPN HD"),
  ];
  const matches = matchChannelsForGame(game, buildSportsChannelIndex(channels), {
    health: () => "unknown",
    language: "en",
  });
  assert.equal(matches[0]?.channel.id, "espn");
  const order = matches.map((m) => m.channel.id);
  assert.ok(order.indexOf("dep") > order.indexOf("plus"));
});

test("a channel that kept buffering waits behind a steady one", () => {
  assert.equal(channelSteadiness("US: ESPN HD", "US", "choppy", "en"), 0);
  assert.equal(channelSteadiness("US: ESPN HD", "US", "working", "en"), 2);
  assert.equal(channelSteadiness("PPV 04: A vs B", null, "unknown", "en"), 1);
  assert.equal(channelSteadiness("ESPN Deportes", null, "unknown", "en"), 0);
  assert.equal(channelSteadiness("ESPN Deportes", null, "unknown", "es"), 2);
});
