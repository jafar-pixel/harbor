// Music Discover: who's hot, and new music like a song or artist.
//
// "hot": once a day for everyone, NPR Music's newest uploads (Tiny Desk and friends) and
// YouTube's US music chart go to the AI, which picks the artists breaking through right now
// and says why in a line. Reading an uploads list or a chart costs 1 YouTube quota unit (a
// search costs 100), and the answer is cached in media.music_search_cache, so this spends about
// three units a day. Every video the answer names comes from those lists, never the AI's memory.
//
// "similar": artists and songs like what the listener named, leaning to newer and lesser-known
// artists. Only the AI is asked; the app finds each song's video when its card comes into view.
// Callers must be signed in to JL (the platform verifies the JWT before this runs).
import { createClient } from "jsr:@supabase/supabase-js@2";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const MODEL = Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini";
const YOUTUBE_API_KEY = Deno.env.get("YOUTUBE_API_KEY") ?? "";
const HOT_KEY = "discover:hot:v1";
const HOT_TTL_MS = 20 * 3600_000;
const SIMILAR_TTL_MS = 7 * 24 * 3600_000;
const STYLES = [
  "hip-hop",
  "rnb",
  "jazz",
  "gospel",
  "soul",
  "neo-soul",
  "reggae",
  "afrobeats",
  "blues",
  "funk",
  "latin",
  "rock",
  "pop",
  "country",
  "house",
];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

function signedIn(req: Request): boolean {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4)));
    return claims.role === "authenticated" && typeof claims.sub === "string";
  } catch {
    return false;
  }
}

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

type Video = { id: string; title: string; channel: string; publishedAt: string; from: string };

async function yt(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", YOUTUBE_API_KEY);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`YouTube ${path} ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

type Item = {
  id?: string | { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    videoOwnerChannelTitle?: string;
    publishedAt?: string;
    resourceId?: { videoId?: string };
  };
};

/** NPR Music's newest uploads: Tiny Desk concerts, Tiny Desk at home, and new-artist sessions. */
async function nprUploads(): Promise<Video[]> {
  const ch = await yt("channels", { part: "contentDetails", forHandle: "nprmusic" });
  const uploads = (
    ch.items as { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] | undefined
  )?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) return [];
  const list = await yt("playlistItems", {
    part: "snippet",
    playlistId: uploads,
    maxResults: "50",
  });
  return ((list.items as Item[] | undefined) ?? [])
    .map((i) => ({
      id: i.snippet?.resourceId?.videoId ?? "",
      title: decode(i.snippet?.title ?? ""),
      channel: "NPR Music",
      publishedAt: i.snippet?.publishedAt ?? "",
      from: "npr",
    }))
    .filter((v) => v.id && v.title && !/^(private|deleted) video$/i.test(v.title));
}

/** What the US is watching in music today. */
async function chart(): Promise<Video[]> {
  const out = await yt("videos", {
    part: "snippet",
    chart: "mostPopular",
    videoCategoryId: "10",
    regionCode: "US",
    maxResults: "50",
  });
  return ((out.items as Item[] | undefined) ?? [])
    .map((i) => ({
      id: typeof i.id === "string" ? i.id : "",
      title: decode(i.snippet?.title ?? ""),
      channel: decode(i.snippet?.channelTitle ?? ""),
      publishedAt: i.snippet?.publishedAt ?? "",
      from: "chart",
    }))
    .filter((v) => v.id && v.title);
}

async function ask(
  system: string,
  user: string,
  temperature: number,
): Promise<Record<string, unknown>> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      temperature,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return JSON.parse(data.choices?.[0]?.message?.content ?? "{}");
}

const HOT = `You are a music editor finding who's hot right now. You get two numbered lists of real
YouTube videos: NPR Music's newest uploads (Tiny Desk concerts and sessions) and today's US music
chart. Pick up to 16 artists who are breaking through or having a moment right now. Favour rising
and newer artists and anyone who just played a Tiny Desk; include at most 4 established superstars.
Use only artists who appear in the lists, and for each give the number of one of their videos from
the lists. Answer JSON: {"artists":[{"artist":"name as fans write it","video":12,"why":"one short
line, at most 80 characters, on why they're hot now (no hype words like 'sensation')","styles":
["one to three of: ${STYLES.join(", ")}"],"rising":true when they are new or not yet famous}]}.`;

async function buildHot() {
  const [npr, top] = await Promise.all([
    nprUploads().catch(() => [] as Video[]),
    chart().catch(() => [] as Video[]),
  ]);
  const videos = [...npr.slice(0, 40), ...top.slice(0, 40)];
  if (!videos.length) throw new Error("No lists to read.");
  const answer = await ask(
    HOT,
    videos
      .map((v, i) => `${i}. [${v.from === "npr" ? "NPR" : "chart"}] ${v.title} — ${v.channel}`)
      .join("\n"),
    0.3,
  );
  const seen = new Set<string>();
  const artists = (Array.isArray(answer.artists) ? answer.artists : [])
    .map((a) => {
      const o = (a ?? {}) as Record<string, unknown>;
      const video = videos[Number(o.video)];
      const artist = text(o.artist, 60);
      if (!video || !artist || seen.has(artist.toLowerCase())) return null;
      seen.add(artist.toLowerCase());
      return {
        artist,
        why: text(o.why, 100),
        styles: (Array.isArray(o.styles) ? o.styles : []).filter(
          (s): s is string => typeof s === "string" && STYLES.includes(s),
        ),
        rising: o.rising === true,
        tinyDesk: video.from === "npr" && /tiny\s*desk/i.test(video.title),
        video: { id: video.id, title: video.title, channel: video.channel },
      };
    })
    .filter(Boolean)
    .slice(0, 16);
  return { artists, builtAt: new Date().toISOString() };
}

const SIMILAR = `You recommend new music. The listener names a song, artist or sound. Suggest 12 songs
that sound like it, by 12 different artists, mostly newer or lesser-known artists (from the last
few years) with a few that inspired it. Never suggest the artist they named. Only real songs you
are sure exist. Answer JSON: {"songs":[{"artist":"...","title":"song title","why":"at most 60
characters on what it shares with their pick"}]}.`;

async function buildSimilar(q: string) {
  const answer = await ask(SIMILAR, q, 0.7);
  const seen = new Set<string>();
  const songs = (Array.isArray(answer.songs) ? answer.songs : [])
    .map((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      const artist = text(o.artist, 60);
      const title = text(o.title, 100);
      if (!artist || !title || seen.has(artist.toLowerCase())) return null;
      seen.add(artist.toLowerCase());
      return { artist, title, why: text(o.why, 80) };
    })
    .filter(Boolean)
    .slice(0, 12);
  return { songs };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (!signedIn(req)) return json({ error: "Sign in to your JL Media Vision account." }, 401);
  if (!OPENAI_API_KEY) return json({ error: "Discover isn't set up yet." }, 503);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    {
      db: { schema: "media" },
    },
  );
  const cached = async (key: string, ttl: number, build: () => Promise<unknown>) => {
    const { data: hit } = await db
      .from("music_search_cache")
      .select("results, fetched_at")
      .eq("q", key)
      .maybeSingle();
    if (hit && Date.now() - Date.parse(hit.fetched_at) < ttl) return json(hit.results);
    try {
      const fresh = await build();
      await db
        .from("music_search_cache")
        .upsert({ q: key, results: fresh, fetched_at: new Date().toISOString() });
      return json(fresh);
    } catch (error) {
      console.error("music-discover:", error instanceof Error ? error.message : error);
      // Yesterday's list beats nothing.
      if (hit) return json(hit.results);
      return json({ error: "Discover couldn't find music right now." }, 502);
    }
  };

  if (body.action === "hot") {
    if (!YOUTUBE_API_KEY) return json({ error: "Discover isn't set up yet." }, 503);
    return cached(HOT_KEY, HOT_TTL_MS, buildHot);
  }
  if (body.action === "similar") {
    const q = text(body.q, 120);
    if (!q) return json({ error: "Name a song or artist." }, 400);
    return cached(`discover:similar:${q.toLowerCase()}`, SIMILAR_TTL_MS, () => buildSimilar(q));
  }
  return json({ error: "Unknown action." }, 400);
});
