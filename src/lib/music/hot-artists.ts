/** One artist the AI found breaking through today, with a real video from the lists it read. */
export type HotArtist = {
  artist: string;
  why: string;
  styles: string[];
  rising: boolean;
  tinyDesk: boolean;
  video: { id: string; title: string; channel: string };
};

/** New artists on today's list, compared with every list this profile has seen. */
export function newHotArtists(list: HotArtist[], seen: string[] | null): string[] {
  if (!seen) return [];
  const known = new Set(seen.map((s) => s.toLowerCase()));
  return list.map((a) => a.artist).filter((name) => !known.has(name.toLowerCase()));
}
