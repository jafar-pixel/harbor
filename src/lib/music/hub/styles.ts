import type { HubSong } from "./library";

/**
 * The Music hub's styles (what listeners call a mood: Hip-Hop, R&B, Jazz…) and the radio
 * stations they make. Each style is a set of YouTube searches the hub plays straight away; a
 * listener's own station mixes up to three styles with the artists they pick.
 */

export type MusicStyle = {
  id: string;
  label: string;
  /** The daily mix: new songs in the style. */
  mix: string;
  /** Endless radio in the style. */
  radio: string;
  /** Music videos in the style. */
  videos: string;
  /** Card colour while artwork loads. */
  tint: string;
  /** The mix cover's sleeve: a two-colour gradient, bright but dark enough for cream type. */
  cover: string;
};

const year = new Date().getFullYear();

const style = (
  id: string,
  label: string,
  words: string,
  tint: string,
  cover: string,
): MusicStyle => ({
  id,
  label,
  cover,
  mix: `new ${words} songs ${year}`,
  radio: `best ${words} songs mix`,
  videos: `${words} official music video ${year}`,
  tint,
});

export const MUSIC_STYLES: MusicStyle[] = [
  style("hip-hop", "Hip-Hop", "hip hop", "#7c2d12", "linear-gradient(135deg, #b91c1c, #f97316)"),
  style("rnb", "R&B", "r&b", "#831843", "linear-gradient(135deg, #6d28d9, #ec4899)"),
  style("jazz", "Jazz", "jazz", "#1f2937", "linear-gradient(135deg, #78350f, #d97706)"),
  style("gospel", "Gospel", "gospel", "#1e3a5f", "linear-gradient(135deg, #3730a3, #06b6d4)"),
  style("soul", "Soul", "soul", "#4c1d95", "linear-gradient(135deg, #4c1d95, #a855f7)"),
  style("neo-soul", "Neo-Soul", "neo soul", "#5b2148", "linear-gradient(135deg, #86198f, #f472b6)"),
  style("reggae", "Reggae", "reggae", "#14532d", "linear-gradient(135deg, #14532d, #84cc16)"),
  style(
    "afrobeats",
    "Afrobeats",
    "afrobeats",
    "#713f12",
    "linear-gradient(135deg, #c2410c, #facc15)",
  ),
  style("blues", "Blues", "blues", "#1e40af", "linear-gradient(135deg, #1e3a8a, #3b82f6)"),
  style("funk", "Funk", "funk", "#7e22ce", "linear-gradient(135deg, #7e22ce, #f43f5e)"),
  style("latin", "Latin", "latin", "#9a3412", "linear-gradient(135deg, #be123c, #fb923c)"),
  style("rock", "Rock", "rock", "#3f3f46", "linear-gradient(135deg, #18181b, #71717a)"),
  style("pop", "Pop", "pop", "#be123c", "linear-gradient(135deg, #db2777, #fb7185)"),
  style("country", "Country", "country", "#78350f", "linear-gradient(135deg, #78350f, #f59e0b)"),
  style("house", "House", "house music", "#0e7490", "linear-gradient(135deg, #155e75, #22d3ee)"),
];

/** The rail's Search on the Music page asks the hub to put the keyboard on its own search box. */
export const MUSIC_SEARCH_EVENT = "harbor:music-search";

export const DEFAULT_STYLE = "hip-hop";
export const MAX_STATION_STYLES = 3;

export const styleById = (id: string): MusicStyle =>
  MUSIC_STYLES.find((s) => s.id === id) ?? MUSIC_STYLES[0];

const STYLE_KEY = "jl.music.style.v1";
const STATIONS_KEY = "jl.music.stations.v1";
const SIGNIN_SEEN_KEY = "jl.music.signin-seen.v1";

export function readMusicStyle(): string {
  try {
    const v = localStorage.getItem(STYLE_KEY);
    return v && MUSIC_STYLES.some((s) => s.id === v) ? v : DEFAULT_STYLE;
  } catch {
    return DEFAULT_STYLE;
  }
}

export function saveMusicStyle(id: string): void {
  try {
    localStorage.setItem(STYLE_KEY, id);
  } catch {
    /* private mode: the style lasts this visit */
  }
}

/** Whether the sign-in screen has been shown once; after that it opens only when asked. */
export function signInSeen(): boolean {
  try {
    return localStorage.getItem(SIGNIN_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markSignInSeen(): void {
  try {
    localStorage.setItem(SIGNIN_SEEN_KEY, "1");
  } catch {
    /* shown again next visit */
  }
}

/** A listener's own radio station. `fresh` is 0 (songs I know) to 100 (new music). */
export type Station = {
  id: string;
  name: string;
  styles: string[];
  artists: string[];
  fresh: number;
};

function isStation(v: unknown): v is Station {
  const s = v as Station;
  return (
    !!s &&
    typeof s.id === "string" &&
    typeof s.name === "string" &&
    Array.isArray(s.styles) &&
    Array.isArray(s.artists) &&
    typeof s.fresh === "number"
  );
}

export function readStations(): Station[] {
  try {
    const v = JSON.parse(localStorage.getItem(STATIONS_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter(isStation) : [];
  } catch {
    return [];
  }
}

function writeStations(list: Station[]): void {
  try {
    localStorage.setItem(STATIONS_KEY, JSON.stringify(list));
  } catch {
    /* not saved; it still plays now */
  }
}

/** Adds a station, or replaces the one with the same id; newest first. */
export function saveStation(station: Station): Station[] {
  const list = [station, ...readStations().filter((s) => s.id !== station.id)];
  writeStations(list);
  return list;
}

export function deleteStation(id: string): Station[] {
  const list = readStations().filter((s) => s.id !== id);
  writeStations(list);
  return list;
}

/** Picks or drops a style for a station, never more than three. */
export function toggleStationStyle(picked: string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((s) => s !== id);
  return picked.length >= MAX_STATION_STYLES ? picked : [...picked, id];
}

/** A name for a station the listener didn't name. */
export function stationName(styles: string[], artists: string[]): string {
  const parts = [...styles.map((id) => styleById(id).label), ...artists].slice(0, 3);
  return parts.length ? `${parts.join(" + ")} Radio` : "My Radio";
}

/** The searches a station plays from: each style's radio and each artist's songs. */
export function stationQueries(station: Pick<Station, "styles" | "artists">): string[] {
  return [
    ...station.styles.map((id) => styleById(id).radio),
    ...station.artists.map((a) => `${a} songs`),
  ];
}

const songKey = (s: HubSong) => s.videoId ?? `${s.artist}|${s.title}`.toLowerCase();

/**
 * One station queue: the searches' songs taken in turn, with the listener's own liked songs by
 * the station's artists mixed in by `fresh` (0 = mostly songs they know, 100 = all new).
 */
export function blendStation(
  found: HubSong[][],
  liked: HubSong[],
  station: Pick<Station, "artists" | "fresh">,
  max = 60,
): HubSong[] {
  const fresh: HubSong[] = [];
  for (let i = 0; i < Math.max(0, ...found.map((l) => l.length)); i++)
    for (const list of found) if (i < list.length) fresh.push(list[i]);
  const names = station.artists.map((a) => a.toLowerCase().trim()).filter(Boolean);
  const knownShare = Math.max(0, Math.min(100, 100 - station.fresh)) / 100;
  // All new music means none of the listener's own songs, even once the searches run out.
  const known = knownShare
    ? liked.filter((s) => names.some((n) => s.artist.toLowerCase().includes(n)))
    : [];
  const out: HubSong[] = [];
  const seen = new Set<string>();
  let k = 0;
  let f = 0;
  while (out.length < max && (k < known.length || f < fresh.length)) {
    // Keep the share of known songs at the slider's mark as the queue grows.
    const wantKnown = k < known.length && (f >= fresh.length || k < (out.length + 1) * knownShare);
    const song = wantKnown ? known[k++] : fresh[f++];
    const key = songKey(song);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(song);
  }
  return out;
}

/** A YouTube video's widest picture first, then the ones every video has. */
export function youtubeArt(videoId: string | undefined, fallback?: string | null): string[] {
  if (!videoId) return fallback ? [fallback] : [];
  return [
    `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    ...(fallback ? [fallback] : []),
  ];
}
