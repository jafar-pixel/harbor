import { JL_GOOGLE_CLIENT_ID, YOUTUBE_CONNECT_PATH, YOUTUBE_WEB_CALLBACK_PATH } from "./auth";

/**
 * The phone's half of a TV's YouTube QR sign in (supabase/functions/music-pair). Whoever scans
 * the QR signs in to Google with their own account; no JL sign in is needed on the phone, and the
 * sign in goes to the TV's profile, never this phone.
 */

const PENDING_KEY = "jl.youtube.pair.pending.v1";
// Full YouTube access so likes and playlist changes work wherever a song plays.
const SCOPE = "https://www.googleapis.com/auth/youtube";

type Pending = { pair: string; state: string; at: number };

function readPending(): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
    return p && Date.now() - p.at < 15 * 60_000 ? p : null;
  } catch {
    return null;
  }
}

/** This page load is a phone finishing a TV's pairing (read before the router rewrites it). */
export function isYouTubePairPage(): boolean {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname.replace(/\/+$/, "");
  if (path === YOUTUBE_CONNECT_PATH)
    return !!new URLSearchParams(window.location.search).get("pair");
  return path === YOUTUBE_WEB_CALLBACK_PATH && !!readPending();
}

async function pairCall<T>(body: Record<string, string>): Promise<T> {
  const base = (import.meta.env.VITE_JL_SUPABASE_URL as string | undefined)?.replace(/\/+$/, "");
  const key = (import.meta.env.VITE_JL_SUPABASE_ANON_KEY as string | undefined) ?? "";
  if (!base) throw new Error("This page isn't set up to connect YouTube.");
  const res = await fetch(`${base}/functions/v1/music-pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { apikey: key } : {}) },
    body: JSON.stringify(body),
  });
  const out = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(pairMessage(out.error));
  return out;
}

function pairMessage(code: string | undefined): string {
  if (code === "expired")
    return "This QR code ran out. Open the sign in on the TV again for a new one.";
  if (code === "not_configured") return "YouTube sign in isn't available right now.";
  if (code === "relink")
    return "Google didn't keep the sign in. Remove JL Media Vision at myaccount.google.com/permissions, then scan again.";
  return code || "Connecting YouTube failed.";
}

/** Which TV profile the QR is for, or why it can't be used. */
export function pairInfo(pair: string): Promise<{ label: string }> {
  return pairCall({ action: "info", pair });
}

/** Off to Google: the person picks their own account. */
export function startPairSignIn(pair: string): void {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const state = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(PENDING_KEY, JSON.stringify({ pair, state, at: Date.now() }));
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: JL_GOOGLE_CLIENT_ID,
    redirect_uri: `${window.location.origin}${YOUTUBE_WEB_CALLBACK_PATH}`,
    response_type: "code",
    scope: SCOPE,
    state,
    // A refresh token comes only with offline access and consent; select_account lets a second
    // person on a shared phone pick their own Google account.
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "true",
  }).toString();
  window.location.assign(url.toString());
}

/** Back from Google: send the code to the TV's pairing. */
export async function finishPairSignIn(): Promise<{ label: string }> {
  const pending = readPending();
  localStorage.removeItem(PENDING_KEY);
  const query = new URLSearchParams(window.location.search);
  window.history.replaceState(null, "", "/");
  const error = query.get("error");
  if (error)
    throw new Error(
      error === "access_denied" ? "Google sign in was cancelled." : `Google said: ${error}`,
    );
  if (!pending || pending.state !== query.get("state") || !query.get("code"))
    throw new Error("That Google sign in expired. Scan the QR on the TV again.");
  return pairCall({
    action: "finish",
    pair: pending.pair,
    code: query.get("code") ?? "",
    redirectUri: `${window.location.origin}${YOUTUBE_WEB_CALLBACK_PATH}`,
  });
}
