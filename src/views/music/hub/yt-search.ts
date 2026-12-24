import { categorySongs, type HubSong } from "@/lib/music/hub/library";

// A style's songs, videos and radio stay for the visit: going back to one is instant, and a
// cover's artwork and the mix it plays come from the same search.
const cache = new Map<string, Promise<HubSong[]>>();

export function cachedSearch(key: string, query: string): Promise<HubSong[]> {
  let hit = cache.get(key);
  if (!hit) {
    hit = categorySongs({ id: key, label: key, query }).catch((e: unknown) => {
      cache.delete(key);
      throw e;
    });
    cache.set(key, hit);
  }
  return hit;
}

/** A song's picture without the letterbox bars YouTube's square-ish thumbnails carry. */
export const songArt = (s: HubSong | undefined): string | null =>
  s ? (s.videoId ? `https://i.ytimg.com/vi/${s.videoId}/mqdefault.jpg` : s.image) : null;
