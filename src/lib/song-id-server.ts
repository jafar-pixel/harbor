import { freshJlSession, jlFunction } from "@/lib/jl/account/client";

/** A song the JL server named, in the shape Identify song already shows. */
export type ServerSong = {
  title: string;
  artist: string;
  album: string;
  artwork: string;
  link: string;
};

/** Who sings a song the Music player already knows by name. */
export type SongAbout = {
  title: string;
  artist: string;
  singers: string[];
  featured: string[];
  note: string;
  sure: boolean;
};

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const res = await jlFunction("song-id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Song ID failed (${res.status})`);
  return data;
}

/** Names the song in a WAV clip (base64) with the JL server's shared key. Null: no match. */
export async function identifyClipOnServer(wavBase64: string): Promise<ServerSong | null> {
  const { song } = await call<{ song: ServerSong | null }>({ action: "identify", wav: wavBase64 });
  return song && (song.title || song.artist) ? song : null;
}

const aboutCache = new Map<string, Promise<SongAbout>>();

/** Artist, singers and featured artists for a song title, cached for this session. */
export function songAbout(title: string, artist: string): Promise<SongAbout> {
  const key = `${title}|${artist}`.toLowerCase();
  let hit = aboutCache.get(key);
  if (!hit) {
    hit = call<SongAbout>({ action: "about", title, artist });
    hit.catch(() => aboutCache.delete(key));
    aboutCache.set(key, hit);
  }
  return hit;
}

/**
 * What the TV app needs to reach the song ID server itself: a fresh sign-in token, the server
 * address and its public key. Null when not signed in to JL.
 */
export async function songIdServerAccess(): Promise<{
  token: string;
  url: string;
  anonKey: string;
} | null> {
  const url = import.meta.env.VITE_JL_SUPABASE_URL || "";
  const session = await freshJlSession().catch(() => null);
  if (!url || !session?.accessToken) return null;
  return {
    token: session.accessToken,
    url: `${url.replace(/\/$/, "")}/functions/v1/song-id`,
    anonKey: import.meta.env.VITE_JL_SUPABASE_ANON_KEY || "",
  };
}
