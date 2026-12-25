// A phone finishing a TV's YouTube QR sign in. The TV (signed in to JL) asked music-link for a
// pairing; its QR opens the web app on any phone, which signs in to Google with whoever's account
// that is and sends Google's code here with the pairing's id. The id is random, single use and
// lasts 15 minutes; it is the only thing this caller holds, so no JL sign in is needed. The
// refresh token is stored for the TV's owner and profile and never goes back to the phone.
import { createClient } from "jsr:@supabase/supabase-js@2";

const YOUTUBE_REDIRECT =
  /^https:\/\/([a-z0-9-]+\.)*(jl-stream\.com|jl-media-vision\.vercel\.app)\/music\/youtube-callback$/;
const GOOGLE_CLIENT_ID =
  Deno.env.get("JL_GOOGLE_CLIENT_ID") ||
  "920687425489-gkb74r1s7o7tg7ubl8fdpkq578jlu2dq.apps.googleusercontent.com";
const GOOGLE_CLIENT_SECRET = (Deno.env.get("JL_GOOGLE_CLIENT_SECRET") || "").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const action = str("action");
  const pairId = str("pair");
  if (!UUID.test(pairId)) return json({ error: "expired" }, 410);
  if (!GOOGLE_CLIENT_SECRET) return json({ error: "not_configured" }, 501);

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  ).schema("media");

  const { data: pair } = await db
    .from("music_pairings")
    .select("owner, profile, label, created_at, done_at")
    .eq("id", pairId)
    .maybeSingle();
  if (!pair || pair.done_at || Date.now() - Date.parse(pair.created_at) > 15 * 60_000)
    return json({ error: "expired" }, 410);
  if (action === "info") return json({ label: pair.label });
  if (action !== "finish") return json({ error: "Unknown action." }, 400);

  const fail = async (why: string, status = 502) => {
    await db.from("music_pairings").update({ error: why }).eq("id", pairId);
    return json({ error: why }, status);
  };
  const redirectUri = str("redirectUri");
  if (!YOUTUBE_REDIRECT.test(redirectUri)) return fail("Bad redirect.", 400);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      grant_type: "authorization_code",
      code: str("code"),
      redirect_uri: redirectUri,
    }).toString(),
  });
  const out = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof out.access_token !== "string") {
    console.error("music-pair: Google refused the code:", out.error);
    return fail(String(out.error_description || out.error || "Google sign in failed."));
  }
  // Asked with prompt=consent, so Google sends a refresh token; without one the TV can't stay on.
  if (typeof out.refresh_token !== "string" || !out.refresh_token) return fail("relink", 409);
  const { error } = await db.rpc("music_link_write", {
    p_owner: pair.owner,
    p_provider: "youtube",
    p_profile: pair.profile,
    p_refresh: out.refresh_token,
    p_access: out.access_token,
    p_expires: new Date(
      Date.now() + (typeof out.expires_in === "number" ? out.expires_in : 3600) * 1000,
    ).toISOString(),
    p_scope: typeof out.scope === "string" ? out.scope : "",
  });
  if (error) return fail(error.message);
  await db
    .from("music_pairings")
    .update({ done_at: new Date().toISOString(), error: null })
    .eq("id", pairId);
  return json({ ok: true, label: pair.label });
});
