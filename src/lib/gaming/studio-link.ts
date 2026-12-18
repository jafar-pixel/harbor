/** Preview only: allow an explicitly configured origin, never credentials or arbitrary protocols. */
export function gamingStudioUrl(raw: string | undefined): string | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function canShowGamingStudio(profile: {
  active: boolean;
  kid: boolean;
  protected: boolean;
  locked: boolean;
}): boolean {
  return profile.active && !profile.kid && !profile.protected && !profile.locked;
}
