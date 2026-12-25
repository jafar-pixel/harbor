// Song ID for every JL account, with one shared key instead of each viewer's own.
//
// "identify": a short WAV clip of what the player is playing (the app's own sound, no mic) goes to
// AudD (AUDD_API_TOKEN), or to Gemini (GEMINI_API_KEY) when AudD isn't set up or finds nothing.
// Each account gets DAILY_LIMIT tries a day (media.song_id_usage) so the shared key's bill stays
// predictable.
//
// "about": who sings a song the Music player already knows by name (YouTube titles name the song
// but rarely every singer): artist, singers, featured artists and a one-line note, from the AI
// (OPENAI_API_KEY), cached for everyone in media.music_search_cache.
// Callers must be signed in to JL (the platform verifies the JWT before this runs).
import { createClient } from "jsr:@supabase/supabase-js@2";

// The shared AudD key, under whichever of the usual names it was saved as.
const AUDD_API_TOKEN =
  ["AUDD_API_TOKEN", "AUDD_API_KEY", "AUDD_API", "AUDD_TOKEN", "AUDD_KEY", "AUDD"]
    .map((name) => Deno.env.get(name) ?? "")
    .find((v) => v.trim())
    ?.trim() ?? "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const OPENAI_MODEL = Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini";
const GEMINI_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite"];
const DAILY_LIMIT = Number(Deno.env.get("SONG_ID_DAILY_LIMIT") || "40");
const MAX_WAV_BYTES = 4 * 1024 * 1024;
const ABOUT_TTL_MS = 30 * 24 * 3600_000;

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

function userId(req: Request): string | null {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4)));
    return claims.role === "authenticated" && typeof claims.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

type Song = { title: string; artist: string; album: string; artwork: string; link: string };

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function audd(wav: Uint8Array): Promise<Song | null> {
  const form = new FormData();
  form.append("api_token", AUDD_API_TOKEN);
  form.append("return", "apple_music,spotify");
  form.append("file", new Blob([wav], { type: "audio/wav" }), "clip.wav");
  const res = await fetch("https://api.audd.io/", { method: "POST", body: form });
  if (!res.ok) throw new Error(`AudD ${res.status}`);
  const data = (await res.json()) as {
    status?: string;
    error?: { error_message?: string };
    result?: Record<string, unknown> | null;
  };
  if (data.status !== "success") throw new Error(`AudD: ${data.error?.error_message ?? "error"}`);
  const r = data.result;
  if (!r) return null;
  const apple = r.apple_music as { artwork?: { url?: string } } | undefined;
  const spotify = r.spotify as { album?: { images?: { url?: string }[] } } | undefined;
  return {
    title: text(r.title, 200),
    artist: text(r.artist, 200),
    album: text(r.album, 200),
    artwork:
      spotify?.album?.images?.[0]?.url ??
      apple?.artwork?.url?.replace("{w}", "600").replace("{h}", "600") ??
      "",
    link: text(r.song_link, 500),
  };
}

const GEMINI_PROMPT =
  "You identify music like Shazam. The audio is a short capture from a movie, show, live TV or " +
  "sports broadcast, so a song may sit under dialogue, effects or crowd noise. Ignore speech and " +
  "noise and name the music. Give your single best guess for artist and title even if the audio " +
  "is imperfect. Use an empty string for any field you cannot name, and empty strings for both " +
  "artist and title only when there is no music at all. Reply with only a JSON object using the " +
  "keys artist, title and album. No prose, no code fence.";

async function gemini(wavB64: string): Promise<Song | null> {
  let lastError = "Gemini failed";
  for (const model of GEMINI_MODELS) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: GEMINI_PROMPT },
                { inline_data: { mime_type: "audio/wav", data: wavB64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        }),
      },
    );
    if (!res.ok) {
      lastError = `Gemini ${res.status}`;
      // A missing or retired model: try the next one. Anything else won't get better.
      if (res.status === 404 || res.status === 400) continue;
      throw new Error(lastError);
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    const parsed = JSON.parse(raw.replace(/^```(json)?|```$/g, "").trim() || "{}");
    const title = text(parsed.title, 200);
    const artist = text(parsed.artist, 200);
    if (!title && !artist) return null;
    return { title, artist, album: text(parsed.album, 200), artwork: "", link: "" };
  }
  throw new Error(lastError);
}

const ABOUT = `You know music credits. You get a song the listener is playing: its title as shown
(often a YouTube video title, which may add words like "Official Video", "Live", "Tiny Desk" or
"Karaoke") and the channel or artist it came from. Say who sings it. Answer JSON:
{"title":"the song's real title","artist":"the main artist as fans write it","singers":["every
lead vocalist, main artist first"],"featured":["featured artists, or []"],"note":"one short line,
at most 120 characters, about the singer or the song (no hype words)","sure":true or false}. For a
karaoke or cover video, name the original artist and say in the note that it's a karaoke or cover
version. When you don't know the song, use empty strings and lists and "sure":false; never guess a
name you don't know.`;

async function about(title: string, artist: string): Promise<Record<string, unknown>> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: ABOUT },
        { role: "user", content: `Title: ${title}\nChannel or artist: ${artist || "unknown"}` },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const r = JSON.parse(data.choices?.[0]?.message?.content ?? "{}");
  const list = (v: unknown) =>
    Array.isArray(v)
      ? v
          .map((x) => text(x, 80))
          .filter(Boolean)
          .slice(0, 8)
      : [];
  return {
    title: text(r.title, 200),
    artist: text(r.artist, 200),
    singers: list(r.singers),
    featured: list(r.featured),
    note: text(r.note, 160),
    sure: r.sure === true,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const uid = userId(req);
  if (!uid) return json({ error: "Sign in to JL first" }, 401);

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

  if (body.action === "about") {
    const title = text(body.title, 200);
    const artist = text(body.artist, 120);
    if (!title) return json({ error: "No title" }, 400);
    if (!OPENAI_API_KEY) return json({ error: "Not set up" }, 503);
    const key = `songabout:v1:${title.toLowerCase()}|${artist.toLowerCase()}`;
    const { data: hit } = await db
      .from("music_search_cache")
      .select("results, fetched_at")
      .eq("q", key)
      .maybeSingle();
    if (hit && Date.now() - Date.parse(hit.fetched_at) < ABOUT_TTL_MS) return json(hit.results);
    try {
      const fresh = await about(title, artist);
      await db
        .from("music_search_cache")
        .upsert({ q: key, results: fresh, fetched_at: new Date().toISOString() });
      return json(fresh);
    } catch (error) {
      console.error("song-id about:", error instanceof Error ? error.message : error);
      return json({ error: "Couldn't look that up" }, 502);
    }
  }

  if (body.action === "identify") {
    if (!AUDD_API_TOKEN && !GEMINI_API_KEY) {
      return json({ error: "Song ID isn't set up on the server yet" }, 503);
    }
    const wavB64 = typeof body.wav === "string" ? body.wav : "";
    if (!wavB64) return json({ error: "No audio" }, 400);
    let wav: Uint8Array;
    try {
      wav = fromBase64(wavB64);
    } catch {
      return json({ error: "Bad audio" }, 400);
    }
    if (wav.length < 1000 || wav.length > MAX_WAV_BYTES)
      return json({ error: "Bad audio size" }, 400);

    const { data: allowed, error: limitError } = await db.rpc("song_id_take", {
      p_user: uid,
      p_limit: DAILY_LIMIT,
    });
    if (limitError) console.error("song-id limit:", limitError.message);
    if (allowed === false) {
      return json({ error: `That's ${DAILY_LIMIT} songs today. Try again tomorrow.` }, 429);
    }

    try {
      let song: Song | null = null;
      if (AUDD_API_TOKEN) {
        try {
          song = await audd(wav);
        } catch (error) {
          // AudD down or out of credit: Gemini still gets a go.
          if (!GEMINI_API_KEY) throw error;
          console.error("song-id audd:", error instanceof Error ? error.message : error);
        }
      }
      if (!song && GEMINI_API_KEY) song = await gemini(wavB64);
      return json({ song });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("song-id identify:", message);
      return json({ error: "Song identification failed" }, 502);
    }
  }

  return json({ error: "Unknown action" }, 400);
});
