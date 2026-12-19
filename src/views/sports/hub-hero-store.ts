import { useSyncExternalStore } from "react";
import type { IptvChannel } from "@/lib/iptv/types";
import type { SportsGame } from "@/lib/sports/espn";

/**
 * What the Sports Hub's hero shows: the game (or channel) the remote is on in the rows below. The
 * rows publish it; the hero at the top of the page reads it.
 */
export type HubHeroItem =
  | { kind: "game"; game: SportsGame; channels: IptvChannel[] }
  | { kind: "channel"; key: string; title: string; live: boolean; channels: IptvChannel[] };

let current: HubHeroItem | null = null;
const listeners = new Set<() => void>();

export const hubHeroKey = (item: HubHeroItem | null): string =>
  !item ? "" : item.kind === "game" ? `game:${item.game.league}:${item.game.id}` : `ch:${item.key}`;

export function setHubHero(next: HubHeroItem | null): void {
  if (
    hubHeroKey(next) === hubHeroKey(current) &&
    next?.channels.length === current?.channels.length
  )
    return;
  current = next;
  for (const l of listeners) l();
}

export function useHubHero(): HubHeroItem | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
