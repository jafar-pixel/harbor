/**
 * Everything the screens show, from the account's own IPTV playlists through Harbor's shared
 * modules (../src/lib): Xtream and M3U loading, the movie and series library, Black Cinema
 * matching and the Sports Hub's sports-channel sorting. The device talks to the providers itself;
 * the JL account only supplies the playlists (and the Black Cinema list).
 *
 * Loaded once per launch and kept in memory: live channels first (they are quick), the movie and
 * series catalogs on first use (they can be large).
 */
import type { IptvChannel, IptvPlaylist, IptvPlaylistSource } from "@/lib/iptv/types";
import { parseM3u } from "@/lib/iptv/m3u";
import { classifyChannel } from "@/lib/iptv/vod-classify";
import {
  buildVodLibrary,
  vodEpisodeFromChannel,
  type VodLibrary,
  type VodMovie,
  type VodSeries,
} from "@/lib/iptv/vod";
import {
  fetchXtreamLiveChannels,
  fetchXtreamShortEpg,
  fetchXtreamUserInfo,
  type XtreamCreds,
  type XtreamServerCaps,
} from "@/lib/iptv/xtream";
import {
  fetchXtreamSeries,
  fetchXtreamSeriesEpisodes,
  fetchXtreamVod,
} from "@/lib/iptv/xtream-vod";
import { blackCinemaSections, type BlackCinemaTitle } from "@/lib/black-cinema-core";
import {
  SPORT_LABELS,
  applyLiveState,
  collectSportsChannels,
  type SportCategory,
} from "@/lib/jl/sports/sports-channels";
import { JL } from "./config";
import { accountSecrets } from "./session";
import {
  PLAYLISTS_SECRET,
  accountPlaylists,
  appleUrl,
  indexLibrary,
  providerEntryFor,
  tmdbImage,
  xtreamCredsOf,
} from "./catalog-core";

export const PAGE = 60;
const M3U_UA = "VLC/3.0.20 LibVLC/3.0.20";

export interface Programme {
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
}
export interface Category {
  id: string;
  kind: "live" | "movie" | "series";
  name: string;
}
export interface Channel {
  id: string;
  name: string;
  number: number | null;
  logo_url: string | null;
  group: string | null;
  /** Set when the provider has a guide for the channel (Xtream short EPG). */
  epg_channel_id: string | null;
  now: Programme | null;
}
export interface Title {
  id: string;
  kind: "movie" | "series";
  name: string;
  year: number | null;
  poster_url: string | null;
  backdrop_url: string | null;
  description: string | null;
  rating: string | null;
  uhd: boolean;
  group: string | null;
}
export interface Episode {
  id: string;
  season: number;
  episode: number;
  title: string;
  still_url: string | null;
  duration_s: number | null;
  plot: string | null;
}
export type PlayItem = { itemType: "channel" | "movie" | "episode"; itemId: string };
export interface Playback {
  url: string;
  native: boolean;
  container: string;
  live: boolean;
}

type Source = {
  playlist: IptvPlaylistSource;
  creds: XtreamCreds | null;
  caps: XtreamServerCaps | null;
  m3u: IptvChannel[] | null;
};
type Live = {
  sources: Source[];
  raw: IptvChannel[];
  channels: Channel[];
  byId: Map<string, IptvChannel>;
  groups: Category[];
};

let livePromise: Promise<Live> | null = null;
let vodPromise: Promise<Vod> | null = null;

/** Forget everything loaded for the signed-in account (sign-out, or the playlists changed). */
export function resetCatalog() {
  livePromise = null;
  vodPromise = null;
  nowCache.clear();
  episodeUrls.clear();
}

async function loadSources(): Promise<Source[]> {
  const secrets = await accountSecrets();
  const playlists = accountPlaylists(
    secrets.own.get(PLAYLISTS_SECRET),
    secrets.family.get(PLAYLISTS_SECRET),
  );
  if (!playlists.length)
    throw new Error(
      "Your JL account has no TV playlists yet. Add one in the JL app or at watch.jl-stream.com (Settings → Live TV), then try again.",
    );
  return Promise.all(
    playlists.map(async (playlist): Promise<Source> => {
      const creds = xtreamCredsOf(playlist);
      if (creds) {
        const caps = await fetchXtreamUserInfo(creds).catch(() => null);
        return { playlist, creds, caps, m3u: null };
      }
      const res = await fetch(playlist.url, { headers: { "User-Agent": M3U_UA } });
      if (!res.ok) throw new Error(`${playlist.name}: the provider answered ${res.status}.`);
      return { playlist, creds: null, caps: null, m3u: parseM3u(await res.text(), playlist.id) };
    }),
  );
}

function toChannel(ch: IptvChannel, number: number): Channel {
  return {
    id: ch.id,
    name: ch.name,
    number,
    logo_url: ch.logo,
    group: ch.group,
    epg_channel_id: ch.id.includes("::xt::") ? ch.id : null,
    now: currentFromCache(ch.id),
  };
}

function live(): Promise<Live> {
  livePromise ??= (async () => {
    const sources = await loadSources();
    const lists = await Promise.all(
      sources.map(async (s) => {
        // HLS, which Apple's player plays; Harbor's loader falls back to what the panel allows.
        if (s.creds)
          return fetchXtreamLiveChannels(s.creds, s.playlist.id, "m3u8", s.caps ?? undefined).catch(
            () => [],
          );
        return (s.m3u ?? []).filter((ch) => classifyChannel(ch) === "live");
      }),
    );
    const raw = lists.flat();
    const byId = new Map(raw.map((ch) => [ch.id, ch]));
    const names: string[] = [];
    const seen = new Set<string>();
    for (const ch of raw)
      if (ch.group && !seen.has(ch.group)) {
        seen.add(ch.group);
        names.push(ch.group);
      }
    return {
      sources,
      raw,
      byId,
      channels: raw.map((ch, i) => toChannel(ch, i + 1)),
      groups: names.map((name) => ({ id: name, kind: "live" as const, name })),
    };
  })().catch((e) => {
    livePromise = null;
    throw e;
  });
  return livePromise;
}

// ---------------------------------------------------------------------------------------------
// Guide: the provider's short EPG (now and the next few programmes) for each channel.

const nowCache = new Map<string, { at: number; items: Programme[] }>();
const GUIDE_TTL = 5 * 60_000;

function currentFromCache(id: string): Programme | null {
  const now = Date.now();
  return (
    nowCache
      .get(id)
      ?.items.find((p) => Date.parse(p.starts_at) <= now && Date.parse(p.ends_at) > now) ?? null
  );
}

/** The channel's programmes from now on. Empty when the provider has no guide for it. */
export async function schedule(channelId: string): Promise<Programme[]> {
  const hit = nowCache.get(channelId);
  if (hit && Date.now() - hit.at < GUIDE_TTL)
    return hit.items.filter((p) => Date.parse(p.ends_at) > Date.now());
  const { sources } = await live();
  const [baseId, streamId] = channelId.split("::xt::");
  const creds = sources.find((s) => s.playlist.id === baseId)?.creds;
  if (!creds || !streamId) return [];
  const items = (await fetchXtreamShortEpg(creds, streamId)).map((p) => ({
    title: p.title,
    description: p.description,
    starts_at: new Date(p.startMs).toISOString(),
    ends_at: new Date(p.endMs).toISOString(),
  }));
  nowCache.set(channelId, { at: Date.now(), items });
  return items.filter((p) => Date.parse(p.ends_at) > Date.now());
}

/** Fills in what's on for a page of channels, a few at a time, within a time limit. */
async function withNow(rows: Channel[], budgetMs = 3500): Promise<Channel[]> {
  const queue = rows.filter((r) => r.epg_channel_id && !r.now);
  const deadline = Date.now() + budgetMs;
  const worker = async () => {
    for (let r = queue.shift(); r && Date.now() < deadline; r = queue.shift())
      await schedule(r.id).catch(() => []);
  };
  await Promise.race([
    Promise.all(Array.from({ length: 6 }, worker)),
    new Promise((ok) => setTimeout(ok, budgetMs)),
  ]);
  return rows.map((r) => ({ ...r, now: r.now ?? currentFromCache(r.id) }));
}

// ---------------------------------------------------------------------------------------------
// Live TV

export async function categories(kind: "live" | "movie" | "series"): Promise<Category[]> {
  if (kind === "live") return (await live()).groups;
  const lib = await vod();
  return kind === "movie" ? lib.movieGroups : lib.seriesGroups;
}

export async function channels(group: string | null, page: number): Promise<Channel[]> {
  const all = (await live()).channels;
  const rows = (group ? all.filter((c) => c.group === group) : all).slice(
    page * PAGE,
    (page + 1) * PAGE,
  );
  return withNow(rows);
}

// ---------------------------------------------------------------------------------------------
// Movies and series

type Vod = {
  library: VodLibrary;
  movies: Map<string, VodMovie>;
  series: Map<string, VodSeries>;
  titles: Map<string, Title>;
  movieGroups: Category[];
  seriesGroups: Category[];
};

const groupsOf = (kind: "movie" | "series", items: { group: string | null }[]): Category[] => {
  const seen = new Set<string>();
  const out: Category[] = [];
  for (const x of items)
    if (x.group && !seen.has(x.group)) {
      seen.add(x.group);
      out.push({ id: x.group, kind, name: x.group });
    }
  return out;
};

const movieTitle = (m: VodMovie): Title => ({
  id: m.id,
  kind: "movie",
  name: m.title,
  year: m.year,
  poster_url: m.logo,
  backdrop_url: null,
  description: null,
  rating: null,
  uhd: m.quality === "4K",
  group: m.group,
});
const seriesTitle = (s: VodSeries): Title => ({
  id: s.id,
  kind: "series",
  name: s.title,
  year: s.year ?? null,
  poster_url: s.logo,
  backdrop_url: null,
  description: null,
  rating: null,
  uhd: false,
  group: s.group,
});

function vod(): Promise<Vod> {
  vodPromise ??= (async () => {
    const { sources } = await live();
    const playlists: IptvPlaylist[] = await Promise.all(
      sources.map(async (s) => {
        const channels = s.creds
          ? (
              await Promise.all([
                fetchXtreamVod(s.creds, s.playlist.id).catch(() => []),
                fetchXtreamSeries(s.creds, s.playlist.id).catch(() => []),
              ])
            ).flat()
          : (s.m3u ?? []).filter((ch) => classifyChannel(ch) !== "live");
        return {
          id: s.playlist.id,
          name: s.playlist.name,
          url: s.playlist.url,
          epgUrl: s.playlist.epgUrl ?? null,
          channels,
          fetchedAt: Date.now(),
          groups: [],
        };
      }),
    );
    const library = buildVodLibrary(
      playlists,
      new Map(sources.map((s) => [s.playlist.id, s.playlist.name])),
    );
    const titles = new Map<string, Title>();
    for (const m of library.movies) titles.set(m.id, movieTitle(m));
    for (const s of library.series) titles.set(s.id, seriesTitle(s));
    return {
      library,
      titles,
      movies: new Map(library.movies.map((m) => [m.id, m])),
      series: new Map(library.series.map((s) => [s.id, s])),
      movieGroups: groupsOf("movie", library.movies),
      seriesGroups: groupsOf("series", library.series),
    };
  })().catch((e) => {
    vodPromise = null;
    throw e;
  });
  return vodPromise;
}

/** A page of movies or series: a category in the provider's order, or everything newest first. */
export async function titles(
  kind: "movie" | "series",
  group: string | null,
  page: number,
): Promise<Title[]> {
  const lib = await vod();
  const items: Title[] =
    kind === "movie" ? lib.library.movies.map(movieTitle) : lib.library.series.map(seriesTitle);
  const list = group
    ? items.filter((x) => x.group === group)
    : [...items].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  return list.slice(page * PAGE, (page + 1) * PAGE);
}

const episodeUrls = new Map<string, string>();

/** A series' episodes: from the playlist, or asked of the Xtream panel when the series is opened. */
export async function episodes(titleId: string): Promise<Episode[]> {
  const lib = await vod();
  const series = lib.series.get(titleId);
  if (!series) return [];
  let list = series.episodes;
  if (series.xtreamSeriesId) {
    const { sources } = await live();
    const creds = sources.find((s) => s.playlist.id === series.playlistId)?.creds;
    if (creds) {
      const rows = await fetchXtreamSeriesEpisodes(creds, series.playlistId, {
        series_id: Number(series.xtreamSeriesId),
        name: series.title,
        cover: series.logo ?? undefined,
        category_id: undefined,
      });
      list = rows.map(vodEpisodeFromChannel);
    }
  }
  return [...list]
    .sort((a, b) => a.season - b.season || a.episode - b.episode)
    .map((e, i) => {
      const id = e.id ?? `${titleId}#${i}`;
      episodeUrls.set(id, e.url);
      return {
        id,
        season: e.season,
        episode: e.episode,
        title: e.title,
        still_url: e.logo,
        duration_s: e.durationSec ?? null,
        plot: e.plot ?? null,
      };
    });
}

// ---------------------------------------------------------------------------------------------
// Playback

export async function play(item: PlayItem): Promise<Playback> {
  let url: string | undefined;
  if (item.itemType === "channel") url = (await live()).byId.get(item.itemId)?.url;
  else if (item.itemType === "movie") url = (await vod()).movies.get(item.itemId)?.url;
  else url = episodeUrls.get(item.itemId);
  if (!url) throw new Error("This is no longer in your playlist. Go back and try again.");
  return { ...appleUrl(url, item.itemType === "channel"), live: item.itemType === "channel" };
}

// ---------------------------------------------------------------------------------------------
// Black Cinema: the JL Vision collection, showing what your own provider carries.

const BC_COLUMNS =
  "id,title,release_year,media_type,categories,networks,franchise,genres,tmdb_id,imdb_id,poster_path,backdrop_path,overview,release_date,popularity,vote_average,streaming_providers";

async function blackCinemaTitles(): Promise<BlackCinemaTitle[]> {
  // The same public read as Harbor's black-cinema.ts (the table is readable by everyone).
  const query = `select=${BC_COLUMNS}&lookup_status=eq.found&order=popularity.desc.nullslast&limit=5000`;
  const res = await fetch(`${JL.supabaseUrl}/rest/v1/black_cinema_titles?${query}`, {
    headers: { apikey: JL.supabaseKey, Authorization: `Bearer ${JL.supabaseKey}` },
  });
  if (!res.ok) throw new Error("Black Cinema could not be loaded. Try again shortly.");
  return (await res.json()) as BlackCinemaTitle[];
}

export interface BlackCinema {
  hero: Title | null;
  rows: { category: string; items: Title[] }[];
  playable: number;
  curated: number;
}

export async function blackCinema(): Promise<BlackCinema> {
  const [all, lib] = await Promise.all([blackCinemaTitles(), vod()]);
  const index = indexLibrary(lib.library);
  // Each collection title becomes the provider's entry, shown with the collection's artwork.
  const playable = new Map<number, Title>();
  for (const bc of all) {
    const entry = providerEntryFor(bc, index);
    const base = entry && lib.titles.get(entry.id);
    if (!base) continue;
    playable.set(bc.id, {
      ...base,
      name: bc.title,
      year: bc.release_year || base.year,
      poster_url: tmdbImage(bc.poster_path, "w342") ?? base.poster_url,
      backdrop_url: tmdbImage(bc.backdrop_path, "w1280"),
      description: bc.overview,
      rating: bc.vote_average ? `★ ${bc.vote_average.toFixed(1)}` : null,
    });
  }
  const mine = (list: BlackCinemaTitle[]) => list.flatMap((t) => playable.get(t.id) ?? []);
  const sections = blackCinemaSections(all, "all", new Date());
  const rows = [
    { category: "On your TV", items: mine(all.filter((t) => playable.has(t.id))).slice(0, 40) },
    { category: "Top 10", items: mine(sections.topTen) },
    { category: "Trending", items: mine(sections.trending) },
    { category: "New movies", items: mine(sections.newMovies) },
    { category: "New shows", items: mine(sections.newShows) },
    { category: "Classics", items: mine(sections.classics) },
    ...sections.rows.map((r) => ({ category: r.title, items: mine(r.items) })),
  ].filter((r) => r.items.length > 0);
  const hero =
    mine(sections.featured).find((t) => t.backdrop_url) ??
    [...playable.values()].find((t) => t.backdrop_url) ??
    null;
  return { hero, rows, playable: playable.size, curated: all.length };
}

// ---------------------------------------------------------------------------------------------
// Sports: the Sports Hub's sorting of your sports channels (Harbor's sports-channels.ts).

export interface SportsCard {
  key: string;
  title: string;
  sport: string;
  start: number | null;
  live: boolean;
  event: boolean;
  channel: Channel;
}
export interface SportsData {
  live: SportsCard[];
  rows: { sport: string; items: SportsCard[] }[];
}

export async function sports(): Promise<SportsData> {
  const { raw } = await live();
  const now = Date.now();
  const entries = applyLiveState(collectSportsChannels(raw, { now: new Date(now) }), {
    now,
    currentTitle: (ch) => currentFromCache(ch.id)?.title ?? null,
  }).filter((e) => !e.idle && e.channels[0]);
  const card = (e: (typeof entries)[number]): SportsCard => {
    const ch = e.channels[0]!;
    return {
      key: e.key,
      title: e.title,
      sport: SPORT_LABELS[e.sport],
      start: e.start,
      live: e.liveNow,
      event: e.event,
      channel: toChannel(ch, 0),
    };
  };
  const bySport = new Map<SportCategory, SportsCard[]>();
  for (const e of entries) bySport.set(e.sport, [...(bySport.get(e.sport) ?? []), card(e)]);
  return {
    live: entries.filter((e) => e.liveNow).map(card),
    rows: [...bySport.entries()].map(([sport, items]) => ({
      sport: SPORT_LABELS[sport],
      items: items.slice(0, 60),
    })),
  };
}

/** How many playlists the account has (Account screen). */
export async function playlistSummary(): Promise<{ names: string[]; channels: number }> {
  const l = await live();
  return { names: l.sources.map((s) => s.playlist.name), channels: l.channels.length };
}
