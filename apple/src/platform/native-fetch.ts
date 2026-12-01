/**
 * Apple version of Harbor's src/lib/native-fetch.ts (swapped in by metro.config.js). On iPad and
 * Apple TV the app talks to the IPTV provider directly, like Harbor's Android TV app does: there is
 * no browser here to block plain-http providers. expo/fetch (Expo's global fetch) streams response
 * bodies, which Harbor's bounded playlist reader needs.
 */
export function nativeFetchAvailable(): boolean {
  return true;
}

export function nativeFetchCanSend(_url: string, _init?: RequestInit): boolean {
  return true;
}

export function nativeFetch(
  url: string,
  init?: RequestInit,
  _timeoutMs?: number,
): Promise<Response> {
  return fetch(url, init);
}

/** An IPTV provider request with the player User-Agent providers expect (as on Android TV). */
export function nativeProviderFetch(
  url: string,
  userAgent: string,
  init?: RequestInit,
): Promise<Response> | null {
  const headers = new Headers(init?.headers as HeadersInit | undefined);
  headers.set("User-Agent", userAgent);
  return fetch(url, { ...init, headers });
}

export function browserBlocksProviderUrl(_url: string): boolean {
  return false;
}

export const BROWSER_BLOCKED_ERROR =
  "Blocked by the browser: this provider only uses a plain http link, which a secure web page can't load.";
