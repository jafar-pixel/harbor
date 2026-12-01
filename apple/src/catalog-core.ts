/**
 * The pure parts of the app's catalog: which playlists the account has, which provider URLs
 * Apple's player can open, and which provider entry plays a Black Cinema title. No I/O, no React
 * Native, so tests run it under Node.
 */
import type { IptvPlaylistSource } from "@/lib/iptv/types";
import type { VodLibrary, VodMovie, VodSeries } from "@/lib/iptv/vod";
import { matchVodMovies, matchVodSeries, vodTitleKey } from "@/lib/iptv/vod-lookup";
import { credsFromServer, parseXtreamUrl, type XtreamCreds } from "@/lib/iptv/xtream";
import type { BlackCinemaTitle } from "@/lib/black-cinema-core";

/** The account setting Harbor syncs playlists under (keys.ts: secretName("iptvPlaylists")). */
export const PLAYLISTS_SECRET = "setting:iptvPlaylists";

function parseLists(value: string | undefined): IptvPlaylistSource[] {
  if (!value) return [];
  let list: unknown;
  try {
    list = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.filter(
    (p): p is IptvPlaylistSource =>
      !!p &&
      typeof p === "object" &&
      typeof (p as IptvPlaylistSource).id === "string" &&
      typeof (p as IptvPlaylistSource).name === "string" &&
      typeof (p as IptvPlaylistSource).url === "string",
  );
}

/**
 * The account's playlists the way Harbor's key sync combines them (keys-sync.ts): the family's
 * shared playlists first, then the member's own beside them (not replacing them).
 */
export function accountPlaylists(
  own: string | undefined,
  family: string | undefined,
): IptvPlaylistSource[] {
  const familyLists = parseLists(family);
  const ids = new Set(familyLists.map((p) => p.id));
  return [...familyLists, ...parseLists(own).filter((p) => !ids.has(p.id))].filter(
    (p) => p.kind !== "epg",
  );
}

/** An Xtream login for a playlist: the stored server login, else one read from a get.php URL. */
export function xtreamCredsOf(p: IptvPlaylistSource): XtreamCreds | null {
  if (p.xtream) return credsFromServer(p.xtream.server, p.xtream.username, p.xtream.password);
  return parseXtreamUrl(p.url);
}

const extOf = (url: string) => {
  try {
    return (new URL(url).pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? "").toLowerCase();
  } catch {
    return "";
  }
};

/**
 * What Apple's player (AVPlayer) can open: HLS and MP4-family files. Raw MPEG-TS, MKV and AVI it
 * can't; an Xtream live URL ending .ts has an HLS twin at the same path ending .m3u8.
 */
export function appleUrl(
  url: string,
  live: boolean,
): { url: string; native: boolean; container: string } {
  const ext = extOf(url);
  if (live && ext === "ts" && /\/live\/[^/]+\/[^/]+\/[^/]+\.ts$/i.test(url.split(/[?#]/)[0]!)) {
    return { url: url.replace(/\.ts(?=$|[?#])/i, ".m3u8"), native: true, container: "m3u8" };
  }
  const native = ext === "" || ["m3u8", "mp4", "m4v", "mov", "mp3", "aac", "m4a"].includes(ext);
  return { url, native, container: ext || "stream" };
}

export const TMDB_IMAGE = "https://image.tmdb.org/t/p";
export const tmdbImage = (path: string | null, size: "w342" | "w1280") =>
  path ? `${TMDB_IMAGE}/${size}${path}` : null;

type Buckets<T> = { byTmdb: Map<number, T[]>; byKey: Map<string, T[]> };
export type VodIndex = { movies: Buckets<VodMovie>; series: Buckets<VodSeries> };

function buckets<T extends { title: string; tmdbId?: number }>(items: readonly T[]): Buckets<T> {
  const byTmdb = new Map<number, T[]>();
  const byKey = new Map<string, T[]>();
  for (const item of items) {
    if (item.tmdbId != null) byTmdb.set(item.tmdbId, [...(byTmdb.get(item.tmdbId) ?? []), item]);
    const key = vodTitleKey(item.title);
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), item]);
  }
  return { byTmdb, byKey };
}

export const indexLibrary = (library: VodLibrary): VodIndex => ({
  movies: buckets(library.movies),
  series: buckets(library.series),
});

/**
 * The provider entry that plays a Black Cinema title: the same TMDB id, or the same title within
 * a year (Harbor's picker rule, the one black-cinema-core's onYourIptv uses).
 */
export function providerEntryFor(
  title: BlackCinemaTitle,
  index: VodIndex,
): VodMovie | VodSeries | null {
  const query = {
    type: title.media_type,
    title: title.title,
    year: title.release_year,
    tmdbId: title.tmdb_id,
  } as const;
  const key = vodTitleKey(title.title);
  if (title.media_type === "movie") {
    const near = [
      ...(index.movies.byTmdb.get(title.tmdb_id ?? -1) ?? []),
      ...(index.movies.byKey.get(key) ?? []),
    ];
    return near.length ? (matchVodMovies(near, query)[0] ?? null) : null;
  }
  const near = [
    ...(index.series.byTmdb.get(title.tmdb_id ?? -1) ?? []),
    ...(index.series.byKey.get(key) ?? []),
  ];
  return near.length ? (matchVodSeries(near, query)[0] ?? null) : null;
}
