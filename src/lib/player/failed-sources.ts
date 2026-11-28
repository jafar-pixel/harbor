/**
 * The sources that failed to start for a title this session, so automatic failover moves on
 * to another server instead of working down the same broken one. A link that failed is never
 * picked again; a server is skipped once two of its links have failed for the title (an
 * add-on whose links all 404 for an episode, while other servers have the file).
 */

const SERVER_FAILURES = 2;

type Record = { urls: Set<string>; byHost: Map<string, number> };
const failures = new Map<string, Record>();

export function sourceTitleKey(
  metaId: string,
  episode?: { season?: number | null; episode?: number | null } | null,
): string {
  return episode ? `${metaId}:${episode.season ?? ""}:${episode.episode ?? ""}` : metaId;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).host || null;
  } catch {
    return null;
  }
}

export function noteFailedSource(titleKey: string, url: string | null | undefined): void {
  if (!url) return;
  const rec = failures.get(titleKey) ?? { urls: new Set<string>(), byHost: new Map() };
  failures.set(titleKey, rec);
  if (rec.urls.has(url)) return;
  rec.urls.add(url);
  const host = hostOf(url);
  if (host) rec.byHost.set(host, (rec.byHost.get(host) ?? 0) + 1);
}

/** Whether failover should pass over this link: it failed, or its server keeps failing. */
export function isFailedSource(titleKey: string, url: string | null | undefined): boolean {
  if (!url) return false;
  const rec = failures.get(titleKey);
  if (!rec) return false;
  if (rec.urls.has(url)) return true;
  const host = hostOf(url);
  return host != null && (rec.byHost.get(host) ?? 0) >= SERVER_FAILURES;
}

/** The candidate to try at `index`, or the next one after it that hasn't been ruled out. */
export function nextLiveIndex<T extends { url?: string | null }>(
  titleKey: string,
  candidates: readonly T[],
  index: number,
): number {
  for (let i = index; i < candidates.length; i += 1) {
    if (!isFailedSource(titleKey, candidates[i].url)) return i;
  }
  return index;
}

export function clearFailedSources(): void {
  failures.clear();
}
