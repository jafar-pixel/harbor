import { detectCountry, detectCountryFromGroup } from "@/lib/iptv/country-detect";
import { createEventChannelMatcher } from "./event-match";
import { yieldToBrowser } from "@/lib/yield-to-browser";
import { deviceMaxHeight } from "./device-height";
import { channelHealth, type ChannelHealth } from "@/lib/iptv/channel-health";
import { agentArea, agentEdit, agentLabel, channelAreaFit, networkKey } from "./agent/store";
import { hasArabic, normalizeArabic } from "@/lib/iptv/rtl";
import type { IptvChannel, EpgProgram } from "@/lib/iptv/types";
import type { LeagueDef, SportsGame, SportsSide } from "@/lib/sports/espn";
import { leagueByTag as sportsLeagueByTag } from "@/lib/sports/espn-leagues";
import {
  BLOC,
  BRACKET_PREFIX,
  COMMON_TEAM_WORDS,
  FLAG_RE,
  JUNK_RE,
  LABEL_SEP_RE,
  LEAGUE_ALIASES,
  MARKS_RE,
  NETWORKS,
  NET_BY_ID,
  NEUTRAL_PREFIX,
  PATH_REGION,
  QUALITY_RE,
  RAW_QUALITY_RE,
  SEP_PREFIX,
  SPORTY_RE,
  TEAM_STOP,
} from "./iptv-networks";

export type MatchReasonKind =
  | "attached"
  | "team"
  | "league"
  | "listing"
  | "network"
  | "region"
  | "event"
  | "broadcast";
export type MatchReason = { kind: MatchReasonKind; label: string };
export type MatchTier = "exact" | "likely" | "possible";

export type ChannelMatch = {
  channel: IptvChannel;
  label: string;
  score: number;
  confidence: number;
  tier: MatchTier;
  attached: boolean;
  reasons: MatchReason[];
  /** The picture height the channel's name claims (2160 for "4K"/"UHD"), or null. */
  quality: number | null;
  /** How well that quality suits this screen; higher is better. */
  fit: number;
  /** It failed to play here and hasn't worked since (channel-health.ts). */
  failing: boolean;
  /** The viewer pinned it in the Sports agent. */
  pinned?: boolean;
  /**
   * How steadily it is likely to play: 2 a regular channel in the viewer's language, 1 a
   * pop-up event feed (PPV, ESPN+, "Team vs Team"), 0 another language or a channel that kept
   * buffering here. Among the feeds carrying the game, steadier goes first.
   */
  steady?: number;
  /** The viewer's own local station for a game on ABC, CBS, FOX or NBC. */
  local?: boolean;
  /** Another region's copy of ABC, CBS, FOX or NBC: below feeds named after the game. */
  elsewhere?: boolean;
};

export type PreparedChannel = {
  channel: IptvChannel;
  label: string;
  norm: string;
  pad: string;
  compact: string;
  brand: string;
  tokens: Set<string>;
  groupPad: string;
  region: string | null;
  regionLabel: string;
  networks: string[];
  number: number | null;
  quality?: number | null;
};

export type SportsChannelIndex = {
  channels: PreparedChannel[];
  scanned: number;
  programs?: ReadonlyMap<string, EpgProgram[]>;
};

export type MatchOptions = {
  attachedIds?: readonly string[];
  broadcastNames?: readonly string[];
  limit?: number;
  /** The screen's tallest picture (deviceMaxHeight); picks 4K copies on a 4K TV, FHD on others. */
  maxHeight?: number;
  /** Whether each channel plays here; defaults to what this device has learnt. */
  health?: (url: string) => ChannelHealth;
  /** The viewer's language ("en", "es"); defaults to the page's. Other-language feeds go later. */
  language?: string;
};

/** The quality a channel name claims: "ESPN UHD" 2160, "ESPN FHD" 1080, "ESPN SD" 480. */
export function channelQuality(name: string): number | null {
  if (/\b(?:4k|uhd|2160p?)\b/i.test(name)) return 2160;
  if (/\b(?:fhd|1080[pi]?)\b/i.test(name)) return 1080;
  if (/\b(?:hd|lhd|720p?)\b/i.test(name)) return 720;
  if (/\b(?:sd|576[pi]?|480[pi]?)\b/i.test(name)) return 480;
  return null;
}

/**
 * Prefer the best copy the screen can show: on a 4K TV 4K, then FHD; elsewhere FHD first and
 * 4K last (it would only be scaled down, at four times the data).
 */
export function qualityFit(quality: number | null, maxHeight: number): number {
  const fourK = maxHeight >= 2000;
  switch (quality) {
    case 2160:
      return fourK ? 5 : 1;
    case 1080:
      return 4;
    case 720:
      return 3;
    case null:
      return 2;
    default:
      return 0;
  }
}

/** Networks whose channels are local stations with regional programming. */
const REGIONAL_KEYS = new Set(["abc", "cbs", "fox", "nbc"]);

/** "ESPN+" and "ESPN Plus" are their own services, not the ESPN channel. */
const PLUS_RE = /\+|\bplus\b/i;

/**
 * Pop-up feeds a provider opens for one event (PPV, ESPN+ and other streaming-service relays,
 * "Team vs Team" channels). They carry the game, but buffer far more often than a regular
 * channel, so a regular channel carrying the same game goes first.
 */
const EVENT_FEED_RE = /\+|\bplus\b|\bppv\b|\bevents?\b|\bvs\.?\s|\s@\s/i;

/** Spanish-language sports feeds, which sit under the English ones unless the viewer reads Spanish. */
const SPANISH_RE =
  /\b(?:spanish|espa[nñ]ol|deportes|tudn|univision|unimas|telemundo|latino|latam|en espa[nñ]ol|\(es\)|\[es\]|spa)\b/i;
const SPANISH_REGIONS = new Set([
  "ES",
  "MX",
  "AR",
  "CO",
  "CL",
  "PE",
  "VE",
  "EC",
  "UY",
  "PY",
  "BO",
  "CR",
  "DO",
  "GT",
  "HN",
  "NI",
  "PA",
  "SV",
  "PR",
  "CU",
]);

function pageLanguage(): string {
  return (globalThis.document?.documentElement.lang || "en").toLowerCase();
}

/** See ChannelMatch.steady. */
export function channelSteadiness(
  name: string,
  region: string | null,
  health: ChannelHealth,
  language = pageLanguage(),
): number {
  const spanish = SPANISH_RE.test(name) || (!!region && SPANISH_REGIONS.has(region));
  if (health === "choppy" || (spanish && !language.startsWith("es"))) return 0;
  return EVENT_FEED_RE.test(name) ? 1 : 2;
}

const W_TEAM_BOTH = 60;
const W_TEAM_ONE = 26;
const W_TEAM_WEAK = 16;
const W_LEAGUE = 34;
const W_LEAGUE_GROUP = 12;
const W_NET_LEAGUE = 30;
const W_NET_GROUP = 14;
const W_NET_ANY = 6;
const W_NET_REGION = 6;
const W_LISTING_EXACT = 34;
const W_LISTING_NUMBER = 26;
const W_LISTING_BRAND = 14;
const P_LISTING_NUMBER = 16;
const W_REGION = 5;
const SATURATION = 92;
const FLOOR = 20;
const LABEL_MAX = 24;
const DEGLUE_RE = /\b([\p{L}]{3,})(\d{1,2})\b/gu;

function stripPrefix(name: string): { region: string | null; rest: string } {
  const flags = FLAG_RE.exec(name);
  let rest = flags ? name.slice(flags[0].length).trim() : name.trim();
  let region = flags ? (detectCountryFromGroup(flags[0])?.code ?? null) : null;
  for (let i = 0; i < 2; i++) {
    const m = BRACKET_PREFIX.exec(rest) ?? SEP_PREFIX.exec(rest);
    if (!m || !m[1]) break;
    const country = detectCountryFromGroup(m[1]);
    if (!country && !NEUTRAL_PREFIX.has(m[1].toLowerCase())) break;
    const next = rest.slice(m[0].length).trim();
    if (!next) break;
    if (country) region = region ?? country.code;
    rest = next;
  }
  return { region, rest };
}

export function normalizeChannelName(name: string): string {
  const { rest } = stripPrefix(name);
  let s = hasArabic(rest) ? normalizeArabic(rest) : rest;
  s = s.toLowerCase().normalize("NFKD").replace(MARKS_RE, "");
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ");
  s = s.replace(DEGLUE_RE, "$1 $2");
  s = s.replace(QUALITY_RE, " ");
  return s.replace(/\s+/g, " ").trim();
}

export function channelChipLabel(name: string): string {
  const { rest } = stripPrefix(name);
  const cleaned = rest
    .replace(RAW_QUALITY_RE, " ")
    .replace(LABEL_SEP_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
  const out = cleaned || name.trim();
  if (out.length <= LABEL_MAX) return out;
  const cut = out.slice(0, LABEL_MAX);
  const space = cut.lastIndexOf(" ");
  return `${(space >= 12 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

function numberOf(norm: string): number | null {
  const parts = norm.split(" ");
  for (let i = parts.length - 1; i >= 0; i--) {
    if (/^\d{1,2}$/.test(parts[i])) return Number(parts[i]);
    const glued = /^[\p{L}]{2,}(\d{1,2})$/u.exec(parts[i]);
    if (glued) return Number(glued[1]);
  }
  return null;
}

export function leagueForTag(tag: string): LeagueDef | undefined {
  return sportsLeagueByTag(tag);
}

function pushPhrase(out: Set<string>, raw: string | undefined): void {
  if (!raw) return;
  const s = normalizeChannelName(raw);
  if (s.length >= 3 || /\d/.test(s)) out.add(s);
}

export function leagueKeywords(leagueTag: string): string[] {
  const out = new Set<string>();
  const def = leagueForTag(leagueTag);
  if (def) {
    pushPhrase(out, def.labelEn);
    pushPhrase(out, def.label);
    pushPhrase(out, def.key);
  }
  pushPhrase(out, leagueTag);
  for (const alias of (LEAGUE_ALIASES[leagueTag] ?? "").split("|")) pushPhrase(out, alias);
  out.delete("");
  return [...out];
}

function regionForLeague(def: LeagueDef | undefined): string | null {
  if (!def) return null;
  const seg = def.path.split("/")[1] ?? "";
  return PATH_REGION[seg.split(".")[0]] ?? PATH_REGION[seg] ?? null;
}

function regionStrength(a: string | null, b: string | null): number {
  if (!a || !b) return 0;
  if (a === b) return 2;
  const ba = BLOC[a] ?? a;
  const bb = BLOC[b] ?? b;
  return ba === b || a === bb || ba === bb ? 1 : 0;
}

type TeamProfile = {
  name: string;
  phrase: string;
  words: string[];
  abbr: string | null;
};

function teamProfile(side: SportsSide): TeamProfile {
  const phrase = normalizeChannelName(side.name);
  const words = phrase.split(" ").filter((w) => w.length >= 4 && !TEAM_STOP.has(w));
  const abbr = side.abbr && side.abbr.length >= 3 ? side.abbr.toLowerCase() : null;
  return { name: side.name || side.abbr, phrase, words, abbr };
}

function prepare(channel: IptvChannel): PreparedChannel {
  const { region: prefixRegion, rest } = stripPrefix(channel.name);
  const norm = normalizeChannelName(channel.name);
  const rawGroup = channel.group ?? "";
  const groupNorm = hasArabic(rawGroup) ? normalizeArabic(rawGroup) : rawGroup.toLowerCase();
  const compact = norm.replace(/[^\p{L}\p{N}]/gu, "");
  const country = detectCountry(channel);
  const networks: string[] = [];
  for (const n of NETWORKS) if (n.re.test(norm)) networks.push(n.id);
  return {
    channel,
    label: channelChipLabel(rest || channel.name),
    norm,
    pad: ` ${norm} `,
    compact,
    brand: compact.replace(/\d+/g, ""),
    tokens: new Set(norm.split(" ").filter(Boolean)),
    groupPad: ` ${groupNorm} `,
    region: country?.code ?? prefixRegion,
    regionLabel: country?.name ?? prefixRegion ?? "",
    networks,
    number: numberOf(norm),
    quality: channelQuality(channel.name),
  };
}

const INDEX_CACHE = new WeakMap<readonly IptvChannel[], SportsChannelIndex>();

export function buildSportsChannelIndex(channels: readonly IptvChannel[]): SportsChannelIndex {
  const cached = INDEX_CACHE.get(channels);
  if (cached) return cached;
  const out: PreparedChannel[] = [];
  for (const channel of channels) {
    if (!channel.url || !channel.name) continue;
    const p = prepare(channel);
    if (p.norm.length < 2 || JUNK_RE.test(p.norm)) continue;
    const sporty =
      p.networks.length > 0 ||
      SPORTY_RE.test(p.norm) ||
      SPORTY_RE.test(p.groupPad) ||
      SPORTY_RE.test(channel.name.toLowerCase());
    // Local stations and networks the Sports agent knows are kept too (a game on NBC can be on
    // the viewer's own NBC station, whose name has nothing sporty in it).
    const known = agentLabel(channel.name);
    if (
      !sporty &&
      !/\b(?:vs?\.?|versus)\s/i.test(channel.name) &&
      !(known && known.kind !== "other" && known.kind !== "event")
    )
      continue;
    out.push(p);
  }
  const index: SportsChannelIndex = { channels: out, scanned: channels.length };
  INDEX_CACHE.set(channels, index);
  return index;
}

type Listing = { norm: string; brand: string; number: number | null; plus: boolean };

function listingsOf(names: readonly string[]): Listing[] {
  const out: Listing[] = [];
  for (const raw of names) {
    const norm = normalizeChannelName(raw);
    if (norm.length < 2) continue;
    const compact = norm.replace(/[^\p{L}\p{N}]/gu, "");
    out.push({
      norm,
      brand: compact.replace(/\d+/g, ""),
      number: numberOf(norm),
      plus: PLUS_RE.test(raw),
    });
  }
  return out;
}

function scoreTeams(p: PreparedChannel, teams: TeamProfile[], reasons: MatchReason[]): number {
  let hits = 0;
  let weak = 0;
  for (const team of teams) {
    if (team.phrase.length >= 4 && p.pad.includes(` ${team.phrase} `)) {
      hits += 1;
      reasons.push({ kind: "team", label: team.name });
      continue;
    }
    const matched = team.words.filter((w) => p.tokens.has(w));
    const strong =
      matched.length >= 2 ||
      (matched.length === 1 && matched[0].length >= 5 && !COMMON_TEAM_WORDS.has(matched[0]));
    if (strong) {
      hits += 1;
      reasons.push({ kind: "team", label: team.name });
    } else if (team.abbr && p.tokens.has(team.abbr)) {
      weak += 1;
    }
  }
  return hits >= 2 ? W_TEAM_BOTH : hits === 1 ? W_TEAM_ONE : weak >= 2 ? W_TEAM_WEAK : 0;
}

function scoreNetworks(
  p: PreparedChannel,
  tag: string,
  group: string,
  leagueRegion: string | null,
  reasons: MatchReason[],
): number {
  let best = 0;
  let bestBase = 0;
  let bestLabel = "";
  for (const id of p.networks) {
    const n = NET_BY_ID.get(id);
    if (!n) continue;
    const base = n.leagues.includes(tag)
      ? W_NET_LEAGUE
      : group && n.groups.includes(group)
        ? W_NET_GROUP
        : W_NET_ANY;
    const total = base + regionStrength(n.region, leagueRegion) * W_NET_REGION;
    if (total > best) {
      best = total;
      bestBase = base;
      bestLabel = n.label;
    }
  }
  if (bestBase >= W_NET_GROUP) reasons.push({ kind: "network", label: bestLabel });
  return best;
}

function scoreListings(p: PreparedChannel, listings: Listing[], reasons: MatchReason[]): number {
  for (const listing of listings) {
    if (p.pad.includes(` ${listing.norm} `)) {
      reasons.push({ kind: "listing", label: listing.norm });
      return W_LISTING_EXACT;
    }
    const brandHit =
      listing.brand.length >= 4 &&
      p.brand.length >= 4 &&
      (listing.brand.startsWith(p.brand) || p.brand.startsWith(listing.brand));
    if (!brandHit) continue;
    if (listing.number == null || p.number == null) return W_LISTING_BRAND;
    if (listing.number !== p.number) return -P_LISTING_NUMBER;
    reasons.push({ kind: "listing", label: listing.norm });
    return W_LISTING_NUMBER;
  }
  return 0;
}

/**
 * The channel is the network carrying the game ("US: ESPN FHD" for an ESPN game), not a feed
 * that only names the game. ESPN+ and other "plus" services never count as their network.
 */
const compactCores = new WeakMap<PreparedChannel, string | null>();
const listingNames = new WeakMap<Listing, string[]>();

function broadcastOf(p: PreparedChannel, listings: Listing[]): Listing | null {
  // The channel's side depends only on its name: worked out once per channel, not per game.
  let compact = compactCores.get(p);
  if (compact === undefined) {
    compact = PLUS_RE.test(stripPrefix(p.channel.name).rest)
      ? null
      : channelCore(p.norm).replace(/ /g, "");
    compactCores.set(p, compact);
  }
  if (compact === null) return null;
  for (const listing of listings) {
    if (listing.plus) continue;
    let names = listingNames.get(listing);
    if (!names) {
      names = [
        listing.norm.replace(/ /g, ""),
        ...(NETWORK_ALIASES[listing.brand + (listing.number ?? "")] ?? []),
      ];
      listingNames.set(listing, names);
    }
    // "ESPN 1" is ESPN itself; "ESPN 2" is not.
    if (names.some((n) => n === compact || (listing.number == null && `${n}1` === compact)))
      return listing;
  }
  return null;
}

/**
 * A channel's name without what providers add around the network: a country written without a
 * separator ("USA ESPN UHD"), a category tag ("SP - ESPN 1 HD", "NFL - NFL NETWORK HD") and feed
 * tags ("(backup)", "LQ", "East").
 */
export function channelCore(norm: string): string {
  let core = norm;
  for (let i = 0; i < 3; i++) core = core.replace(LEAD_TAG_RE, "").replace(REPEATED_TAG_RE, "$1 ");
  for (let i = 0; i < 3; i++) core = core.replace(TAIL_TAG_RE, "");
  return core.trim();
}

const LEAD_TAG_RE = /^(?:usa|us|uk|ca|can|au|mx|ie|na|sp)\s+/;
/** A league tag in front of a network named after it: "nfl nfl network" is "nfl network". */
const REPEATED_TAG_RE = /^(nfl|nba|nhl|mlb|mls|sec|acc)\s+\1\s+/;
const TAIL_TAG_RE = /\s+(?:east|west|lhd|lq|backup|main|alt|usa|us)$/;

/** The schedule's short network names and how channels spell them out (compact, no spaces). */
const NETWORK_ALIASES: Record<string, string[]> = {
  fs1: ["foxsports1"],
  fs2: ["foxsports2"],
  cbssn: ["cbssportsnetwork", "cbssports"],
  btn: ["bigtennetwork", "b1g"],
  secn: ["secnetwork", "espnsecnetwork"],
  accn: ["accnetwork", "espnaccn"],
  espnu: ["espnu"],
  nfln: ["nflnetwork"],
  nbatv: ["nbatv"],
  nhln: ["nhlnetwork"],
  mlbn: ["mlbnetwork"],
  golf: ["golfchannel", "nbcgolf"],
  tennis: ["tennischannel", "tennis"],
};

function tierOf(confidence: number, attached: boolean): MatchTier {
  if (attached || confidence >= 0.85) return "exact";
  return confidence >= 0.5 ? "likely" : "possible";
}

export function matchChannelsForGame(
  game: SportsGame,
  index: SportsChannelIndex,
  opts: MatchOptions = {},
): ChannelMatch[] {
  const out = createGameMatcher(game, index, opts)(index.channels);
  out.sort(compareChannelMatches);
  return out.slice(0, opts.limit ?? 8);
}

/** The game's setup worked out once; the returned function scores any run of the index's channels. */
function createGameMatcher(
  game: SportsGame,
  index: SportsChannelIndex,
  opts: MatchOptions,
): (channels: readonly PreparedChannel[]) => ChannelMatch[] {
  const attachedIds = new Set(opts.attachedIds ?? []);
  const def = leagueForTag(game.league);
  const keywords = leagueKeywords(game.league);
  const leagueLabel = def?.labelEn ?? game.league;
  const leagueRegion = regionForLeague(def);
  const group = def?.group ?? "";
  const teams = [teamProfile(game.home), teamProfile(game.away)];
  const listings = listingsOf(opts.broadcastNames ?? game.broadcasts ?? []);
  const evidenceFor = createEventChannelMatcher(game);
  const maxHeight = opts.maxHeight ?? deviceMaxHeight();
  const health = opts.health ?? channelHealth;

  const gameNets = new Set(listings.filter((l) => !l.plus).map((l) => networkKey(l.norm)));
  const regionalGame = [...gameNets].some((k) => REGIONAL_KEYS.has(k));
  return (channels) => {
    const out: ChannelMatch[] = [];
    for (const p of channels) {
      // Channels the viewer hid in the Sports agent are never offered.
      if (agentEdit(p.channel.name) === "hide") continue;
      const attached = attachedIds.has(p.channel.id);
      const guide = (index.programs?.get(p.channel.id) ?? []).find(
        (program) =>
          program.startMs <= game.startMs + 30 * 60_000 &&
          program.endMs > game.startMs &&
          (() => {
            const evidence = evidenceFor(program.title);
            return !evidence.conflict && (evidence.both || evidence.numberMatch);
          })(),
      );
      const event = evidenceFor(guide?.title ?? p.channel.name);
      if (event.conflict && !attached) continue;
      const reasons: MatchReason[] = [];
      let score = scoreTeams(p, teams, reasons) + event.score;
      if (event.both || event.numberMatch)
        reasons.push({
          kind: "event",
          label: guide ? "TV guide matchup" : event.both ? "Event matchup" : "Event number",
        });

      for (const kw of keywords) {
        if (p.pad.includes(` ${kw} `)) {
          score += W_LEAGUE;
          reasons.push({ kind: "league", label: leagueLabel });
          break;
        }
        if (p.groupPad.includes(` ${kw} `)) {
          score += W_LEAGUE_GROUP;
          reasons.push({ kind: "league", label: leagueLabel });
          break;
        }
      }

      score += scoreNetworks(p, game.league, group, leagueRegion, reasons);
      const listingScore = scoreListings(p, listings, reasons);
      // The network by name, or as the Sports agent knows it (rules or Claude), or the viewer's own
      // local station when the game is on ABC, CBS, FOX or NBC.
      const label = agentLabel(p.channel.name);
      const agentNet = label?.network ? networkKey(label.network) : "";
      // A local station the Sports agent hasn't labelled, known by its name ("FOX 12 (KPTV)
      // PORTLAND"): without this the game's own network on the viewer's FOX went behind a PPV
      // feed that only named the game.
      const stationLabel = label?.kind === "local" || label?.kind === "team";
      const affiliate = !regionalGame
        ? null
        : label
          ? stationLabel
            ? agentNet
            : null
          : affiliateNetwork(p.channel.name);
      const affiliateNet = affiliate && gameNets.has(affiliate) ? affiliate : null;
      const affiliateFit = !affiliateNet
        ? null
        : !agentArea().city.trim() && !agentArea().state.trim()
          ? -1
          : label
            ? channelAreaFit(p.channel.name) > 0
              ? 1
              : 0
            : affiliateAreaFit(p.channel.name);
      const yours = (affiliateFit ?? 0) > 0;
      const netOf = (key: string) => listings.find((l) => networkKey(l.norm) === key) ?? null;
      const broadcast =
        broadcastOf(p, listings) ??
        (label?.kind === "network" && gameNets.has(agentNet) ? netOf(agentNet) : null) ??
        (affiliateNet ? netOf(affiliateNet) : null);
      if (broadcast) reasons.push({ kind: "broadcast", label: broadcast.norm });
      if (yours) reasons.push({ kind: "region", label: "Your area" });
      // With no area set, any copy of the network counts as the viewer's: it isn't known to be
      // another region's.
      const elsewhere = regionalGame && !!broadcast && !yours && affiliateFit !== -1;
      // The game's own network always counts in full, however the provider spells it.
      score += broadcast ? Math.max(listingScore, W_LISTING_EXACT) : listingScore;

      const regionFit = regionStrength(p.region, leagueRegion);
      if (regionFit > 0) {
        score += regionFit * W_REGION;
        if (p.regionLabel) reasons.push({ kind: "region", label: p.regionLabel });
      }

      if (!attached && score < FLOOR) continue;
      const confidence = attached ? 1 : Math.max(0, Math.min(1, score / SATURATION));
      // A channel that failed here and hasn't worked since is never picked for the viewer.
      const state = health(p.channel.url);
      const failing = state === "failing";
      out.push({
        channel: p.channel,
        label: p.label,
        score,
        confidence: Math.round(confidence * 100) / 100,
        tier: failing
          ? "possible"
          : attached || (broadcast && !elsewhere) || event.both || event.numberMatch
            ? "exact"
            : tierOf(Math.min(confidence, 0.84), false),
        attached,
        reasons: attached ? [{ kind: "attached", label: leagueLabel }, ...reasons] : reasons,
        quality: p.quality ?? channelQuality(p.channel.name),
        fit: qualityFit(p.quality ?? channelQuality(p.channel.name), maxHeight),
        failing,
        pinned: agentEdit(p.channel.name) === "pin",
        local: yours,
        // Some other copy of ABC, CBS, FOX or NBC: often another region's programming.
        elsewhere,
        steady: channelSteadiness(p.channel.name, p.region, state, opts.language),
      });
    }
    return out;
  };
}

export function compareChannelMatches(a: ChannelMatch, b: ChannelMatch): number {
  if (a.failing !== b.failing) return a.failing ? 1 : -1;
  if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
  if (a.attached !== b.attached) return a.attached ? -1 : 1;
  // The network carrying the game first, then a guide or channel name that names the game.
  const specificity = (match: ChannelMatch) =>
    match.reasons.some((r) => r.kind === "broadcast")
      ? match.elsewhere
        ? 1
        : 4
      : match.reasons.some((r) => r.kind === "event" && r.label === "TV guide matchup")
        ? 3
        : match.reasons.some((r) => r.kind === "event" && r.label === "Event matchup")
          ? 2
          : match.reasons.some((r) => r.kind === "event")
            ? 1
            : 0;
  // Among feeds that carry the game (its network, or a guide or name naming it), the steadiest
  // first: a buffering PPV or ESPN+ relay, or a Spanish feed, waits behind a regular channel.
  const steadyA = a.steady ?? 2;
  const steadyB = b.steady ?? 2;
  if (specificity(a) >= 2 && specificity(b) >= 2 && steadyA !== steadyB) return steadyB - steadyA;
  if (specificity(a) !== specificity(b)) return specificity(b) - specificity(a);
  if (!!a.local !== !!b.local) return a.local ? -1 : 1;
  if (steadyA !== steadyB) return steadyB - steadyA;
  if (a.fit !== b.fit) return b.fit - a.fit;
  if (b.score !== a.score) return b.score - a.score;
  return a.label.localeCompare(b.label);
}

/** Yield between bounded batches so large channel libraries never monopolize input. */
export async function matchChannelsForGameAsync(
  game: SportsGame,
  index: SportsChannelIndex,
  opts: MatchOptions = {},
  signal?: AbortSignal,
): Promise<ChannelMatch[]> {
  const limit = opts.limit ?? 8;
  const match = createGameMatcher(game, index, opts);
  const found: ChannelMatch[] = [];
  for (let offset = 0; offset < index.channels.length; offset += 512) {
    signal?.throwIfAborted();
    found.push(...match(index.channels.slice(offset, offset + 512)));
    if (offset + 512 < index.channels.length) await yieldToBrowser();
  }
  signal?.throwIfAborted();
  return found.sort(compareChannelMatches).slice(0, limit);
}

export function bestChannelForGame(
  game: SportsGame,
  index: SportsChannelIndex,
  opts: MatchOptions = {},
): ChannelMatch | null {
  return matchChannelsForGame(game, index, { ...opts, limit: 1 })[0] ?? null;
}

export function searchSportsChannels(
  index: SportsChannelIndex,
  query: string,
  limit = 40,
): PreparedChannel[] {
  const q = normalizeChannelName(query);
  if (!q) return index.channels.slice(0, limit);
  const compact = q.replace(/\s+/g, "");
  const out: PreparedChannel[] = [];
  for (const p of index.channels) {
    if (p.norm.includes(q) || p.compact.includes(compact)) out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}
