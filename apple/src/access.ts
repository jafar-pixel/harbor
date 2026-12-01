/**
 * Cloudflare Access for the TV apps, if the JL Media Vision site is put behind it: a service token
 * (two headers) lets the app through without a browser login. It only opens the door: every
 * request still needs the member's own JL sign-in. Unset by default.
 *
 * Plain module (no React Native imports) so it is unit-tested with node.
 */
export interface AccessSettings {
  serverUrl: string;
  clientId: string;
  clientSecret: string;
  /** Extra hostnames behind the same Access policy. */
  extraHosts: string[];
}

/** Normalises the build settings; throws a readable error when the server URL is unusable. */
export function readAccessSettings(env: Record<string, string | undefined>): AccessSettings {
  const raw = (env.EXPO_PUBLIC_JL_WEB_URL ?? "https://watch.jl-stream.com")
    .trim()
    .replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("This build has an invalid site address (EXPO_PUBLIC_JL_WEB_URL).");
  }
  if (url.protocol !== "https:") throw new Error("The server address must start with https://");
  return {
    serverUrl: url.origin,
    clientId: (env.EXPO_PUBLIC_CF_ACCESS_CLIENT_ID ?? "").trim(),
    clientSecret: (env.EXPO_PUBLIC_CF_ACCESS_CLIENT_SECRET ?? "").trim(),
    extraHosts: (env.EXPO_PUBLIC_CF_ACCESS_HOSTS ?? "")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  };
}

/**
 * The Access headers for a URL, or {} when the URL isn't ours. The service token must never be
 * sent anywhere else (a channel logo or TMDB poster host would receive it otherwise).
 */
export function accessHeadersFor(target: string, settings: AccessSettings): Record<string, string> {
  if (!settings.clientId || !settings.clientSecret) return {};
  let url: URL;
  try {
    url = new URL(target, settings.serverUrl);
  } catch {
    return {};
  }
  if (url.protocol !== "https:") return {};
  const host = url.hostname.toLowerCase();
  const ours =
    host === new URL(settings.serverUrl).hostname.toLowerCase() ||
    settings.extraHosts.includes(host);
  return ours
    ? { "CF-Access-Client-Id": settings.clientId, "CF-Access-Client-Secret": settings.clientSecret }
    : {};
}

/** Resolves a server-relative path ("/api/stream/…") against the server. */
export const absoluteUrl = (path: string, settings: AccessSettings) =>
  new URL(path, settings.serverUrl).href;

/**
 * Cloudflare answers a request without a valid service token with a redirect to its login page
 * (or a 403). Recognise that so the app can say "Access token rejected" instead of a JSON error.
 */
export function isAccessBlock(
  status: number,
  finalUrl: string,
  contentType: string | null,
): boolean {
  if (/cloudflareaccess\.com/i.test(finalUrl)) return true;
  return status === 403 && !/json/i.test(contentType ?? "");
}
