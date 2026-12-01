/**
 * Apple version of Harbor's src/lib/iptv/home-relay.ts. The app fetches providers itself, so
 * Harbor's shared code never asks for the relay (browserBlocksProviderUrl is false here); the
 * player uses relayUrl() when the provider refuses the device, the same ticket the web app asks for.
 */
import { absoluteUrl, accessHeadersFor } from "../access";
import { settings } from "../config";
import { currentSession } from "../session";

/** The relay path ends in a file name; keep the original one so players can tell HLS from TS. */
export function relaySuffix(url: string): string {
  try {
    const last = new URL(url).pathname.split("/").pop() ?? "";
    const clean = last.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 80);
    return clean || "media";
  } catch {
    return "media";
  }
}

export async function viaHomeRelay(_url: string): Promise<string | null> {
  return null;
}

/**
 * A short-lived relay address on the JL site for a provider URL, or null when the relay isn't set
 * up or this account isn't allowed (PLAYBACK_RELAY_USERS on the server).
 */
export async function relayUrl(url: string): Promise<string | null> {
  const session = await currentSession().catch(() => null);
  if (!session) return null;
  const s = settings();
  const endpoint = absoluteUrl("/api/relay-ticket", s);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      ...accessHeadersFor(endpoint, s),
    },
    body: JSON.stringify({ urls: [url] }),
  }).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as { base?: string; tickets?: string[] } | null;
  const ticket = body?.tickets?.[0];
  if (!body?.base || !ticket) return null;
  return absoluteUrl(`${body.base.replace(/\/+$/, "")}/${ticket}/${relaySuffix(url)}`, s);
}
