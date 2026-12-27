import type { SportsGame } from "./espn-types";

const normalized = new Map<string, string>();
/** Lower case, no accents or punctuation. Remembered: every game checks every channel name. */
const normalize = (value: string) => {
  let out = normalized.get(value);
  if (out === undefined) {
    if (normalized.size >= 200_000) normalized.clear();
    out = value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
    normalized.set(value, out);
  }
  return out;
};
const words = (value: string) =>
  normalize(value)
    .split(/\s+/)
    .filter(
      (word) => !["jr", "sr", "ii", "iii", "vs", "v", "fc", "cf", "sc", "the"].includes(word),
    );
const paddedNames = new Map<string, string>();
/** normalize() with a space each side, so " name " matches a whole word or phrase. */
const padded = (value: string) => {
  let out = paddedNames.get(value);
  if (out === undefined) {
    if (paddedNames.size >= 200_000) paddedNames.clear();
    out = ` ${normalize(value)} `;
    paddedNames.set(value, out);
  }
  return out;
};
const common = new Set(["united", "city", "club", "sporting", "athletic", "state", "university"]);

type NameParts = {
  /** The game a multi-game feed says it carries, in brackets after the list. */
  carried: string | undefined;
  listings: string[];
  number: string | undefined;
  dayMs: number | null;
  replay: boolean;
};

const nameCache = new Map<string, NameParts>();

/** What a channel's name says, which is the same for every game: worked out once per name. */
function nameParts(channelName: string): NameParts {
  let parts = nameCache.get(channelName);
  if (parts) return parts;
  if (nameCache.size >= 200_000) nameCache.clear();
  // A feed that lists the night's games names the one it carries in brackets after them:
  // "ESPN+ 133 | ...: FLA vs. FSU • MSU vs. DUKE (FLA vs. FSU) (2026-11-10 19:05)". That game
  // decides the match, and a feed carrying another game is not this one.
  const carried = [...channelName.matchAll(/\(([^()]*)\)/g)]
    .map((m) => m[1])
    .filter((inner) => /\b(?:vs?\.?|versus)\s|\s@\s/i.test(inner))
    .at(-1);
  const date = /\b(20\d{2})[-/.](\d{2})[-/.](\d{2})\b/.exec(channelName);
  parts = {
    carried,
    listings: carried === undefined ? channelName.split(/\s[•|·]\s/) : [],
    number: /\bufc\s*(\d{3,4})\b/i.exec(channelName)?.[1],
    dayMs: date ? Date.UTC(+date[1], +date[2] - 1, +date[3]) : null,
    replay: /\b(?:ended|replay|rerun|highlights|classic)\b/i.test(channelName),
  };
  nameCache.set(channelName, parts);
  return parts;
}

/** Match event identity independently of network popularity. Short surnames such as Van
 * count only together with the opponent; a lone city/name never establishes a fixture. */
export function createEventChannelMatcher(game: SportsGame) {
  const title = game.context?.name || "";
  const pair = title.split(/\b(?:vs?\.?|versus)\s+/i);
  const titlePair =
    pair.length === 2
      ? [
          words(pair[0].split(":").at(-1) || "")
            .filter((w) => !/^\d+$/.test(w))
            .at(-1),
          words(pair[1])
            .filter((w) => !/^\d+$/.test(w))
            .at(-1),
        ]
      : [];
  const sides = [game.home, game.away].map((side) => words(side.name));
  // Channels write teams the short way: the school or city ("Duke", "Michigan State") or the
  // scoreboard code ("DUKE", "MSU"), as well as the full name ("Duke Blue Devils").
  const aliases = [game.home, game.away].map((side) => {
    const out: string[] = [];
    const location = words(side.location ?? "").join(" ");
    if (location && !(location.split(" ").length === 1 && common.has(location))) out.push(location);
    const abbr = normalize(side.abbr ?? "");
    if (abbr.length >= 3 && !/^\d+$/.test(abbr)) out.push(abbr);
    return out;
  });
  const eventNumber = /\bufc\s*(\d{3,4})\b/i.exec(title)?.[1];
  const eventDay = new Date(game.startMs);
  const eventDayMs = Date.UTC(
    eventDay.getUTCFullYear(),
    eventDay.getUTCMonth(),
    eventDay.getUTCDate(),
  );
  // The game's names, padded once here; each channel's name is padded once (padded()). This runs
  // for every game against every channel name, so building those strings per check added up.
  const pad = (phrase: string) => (phrase.length >= 3 ? ` ${phrase} ` : null);
  const sideNeedles = sides.map((tokens, index) => {
    const last = tokens.at(-1);
    return [
      pad(tokens.join(" ")),
      last && !common.has(last) && last !== sides[1 - index].at(-1) ? pad(last) : null,
      ...aliases[index].map(pad),
    ].filter((n): n is string => n !== null);
  });
  const pairNeedles =
    titlePair.length === 2 ? titlePair.map((token) => (token ? pad(token) : null)) : [];
  const sidesIn = (text: string) => {
    const channel = padded(text);
    const sideHits = sideNeedles.map((needles) => needles.some((n) => channel.includes(n)));
    const pairHit =
      pairNeedles.length === 2 && pairNeedles.every((n) => n !== null && channel.includes(n));
    return { both: pairHit || sideHits.every(Boolean), any: sideHits.some(Boolean) };
  };
  return (channelName: string) => {
    const name = nameParts(channelName);
    let both: boolean;
    let otherGame = false;
    if (name.carried !== undefined) {
      const hit = sidesIn(name.carried);
      both = hit.both;
      otherGame = !hit.any;
    } else {
      // Otherwise both teams must be named in the same listing, not across two games.
      both = name.listings.some((part) => sidesIn(part).both);
    }
    const channelNumber = name.number;
    const numberMatch = !!eventNumber && eventNumber === channelNumber;
    const numberConflict = !!eventNumber && !!channelNumber && eventNumber !== channelNumber;
    const dayMs = name.dayMs;
    const dateConflict = dayMs !== null && Math.abs(dayMs - eventDayMs) > 86400_000;
    const replay = name.replay;
    return {
      both,
      numberMatch,
      conflict: numberConflict || dateConflict || replay || otherGame,
      score: both ? 120 : numberMatch ? 95 : 0,
    };
  };
}

export function eventChannelEvidence(game: SportsGame, channelName: string) {
  return createEventChannelMatcher(game)(channelName);
}
