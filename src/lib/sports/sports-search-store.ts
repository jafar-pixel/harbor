import { useSyncExternalStore } from "react";
import type { SportsGame } from "./espn-types";

/** The Sports Hub's games as last loaded (for its search), and whether the search is open. */
let games: SportsGame[] = [];
let open = false;
const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function publishHubGames(next: SportsGame[]): void {
  games = next;
}

export function hubGames(): SportsGame[] {
  return games;
}

let typed = "";

/** Opens the Sports search with text a keyboard already typed (a letter on the search button). */
export function openSportsSearchWith(text: string): void {
  typed = open ? typed : text;
  setSportsSearchOpen(true);
}

/** The text the search was opened with, once. */
export function takeSportsSearchTyped(): string {
  const text = typed;
  typed = "";
  return text;
}

export function setSportsSearchOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  notify();
}

export function useSportsSearchOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}
