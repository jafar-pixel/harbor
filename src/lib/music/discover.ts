import { jlFunction } from "@/lib/jl/account/client";
import { activeProfileId } from "@/lib/active-profile-id";
import { newHotArtists } from "./hot-artists";

import type { HotArtist } from "./hot-artists";

export type { HotArtist } from "./hot-artists";

export type SimilarSong = { artist: string; title: string; why: string };

/** A notice that new artists are hot, kept per profile on this device. */
export type HotNotice = {
  id: string;
  artists: string[];
  createdAt: number;
  read: boolean;
};

/** The notification center asks Music to open on Discover. */
export const MUSIC_DISCOVER_EVENT = "harbor:music-discover";

async function discover<T>(body: Record<string, unknown>): Promise<T> {
  const res = await jlFunction("music-discover", { method: "POST", body: JSON.stringify(body) });
  const out = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(out.error || `Discover failed (${res.status})`);
  return out;
}

let hot: Promise<HotArtist[]> | null = null;
let hotAt = 0;

/** Today's hot list; the server builds it once a day for everyone. */
export function fetchHotArtists(): Promise<HotArtist[]> {
  if (!hot || Date.now() - hotAt > 3 * 3600_000) {
    hotAt = Date.now();
    hot = discover<{ artists?: HotArtist[] }>({ action: "hot" })
      .then((r) => {
        const list = r.artists ?? [];
        noteHotArtists(list);
        return list;
      })
      .catch((e: unknown) => {
        hot = null;
        throw e;
      });
  }
  return hot;
}

const similar = new Map<string, Promise<SimilarSong[]>>();

/** Songs like a song, artist or sound the listener named, leaning to newer artists. */
export function fetchSimilar(q: string): Promise<SimilarSong[]> {
  const key = q.trim().toLowerCase();
  let hit = similar.get(key);
  if (!hit) {
    hit = discover<{ songs?: SimilarSong[] }>({ action: "similar", q: q.trim() })
      .then((r) => r.songs ?? [])
      .catch((e: unknown) => {
        similar.delete(key);
        throw e;
      });
    similar.set(key, hit);
  }
  return hit;
}

// Notices: the first time a profile sees the list only marks those artists as known; after
// that, artists who weren't on any earlier list become one notice ("3 new artists are hot").
const seenKey = () => `jl.music.hot.seen.v1:${activeProfileId()}`;
const noticesKey = () => `jl.music.hot.notices.v1:${activeProfileId()}`;
const listeners = new Set<() => void>();

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: notices are a nicety.
  }
  for (const fn of listeners) fn();
}

export function hotNotices(): HotNotice[] {
  return readJson<HotNotice[]>(noticesKey(), []);
}

export function subscribeHotNotices(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function markHotNoticesRead() {
  const list = hotNotices();
  if (list.some((n) => !n.read))
    writeJson(
      noticesKey(),
      list.map((n) => ({ ...n, read: true })),
    );
}

function noteHotArtists(list: HotArtist[]) {
  if (!list.length) return;
  const seen = readJson<string[] | null>(seenKey(), null);
  const fresh = newHotArtists(list, seen);
  writeJson(
    seenKey(),
    [...(seen ?? []), ...fresh, ...(seen ? [] : list.map((a) => a.artist))].slice(-400),
  );
  if (!fresh.length) return;
  const notice: HotNotice = {
    id: `music-hot:${Date.now()}`,
    artists: fresh.slice(0, 6),
    createdAt: Date.now(),
    read: false,
  };
  writeJson(noticesKey(), [notice, ...hotNotices()].slice(0, 20));
}

/** Check today's list in the background so the bell can say who's new. */
export function checkHotArtists() {
  void fetchHotArtists().catch(() => {});
}

let discoverAsked = false;

/** Open Music on Discover (from a notice). Music may not be mounted yet, so it's remembered. */
export function requestDiscover() {
  discoverAsked = true;
  window.dispatchEvent(new Event(MUSIC_DISCOVER_EVENT));
}

export function takeDiscoverRequest(): boolean {
  const asked = discoverAsked;
  discoverAsked = false;
  return asked;
}
