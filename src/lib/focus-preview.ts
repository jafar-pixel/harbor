import { useSyncExternalStore } from "react";
import type { Meta } from "@/lib/cinemeta";

/** The title card that last took focus, for the page's hero (prime/title-hero). */
export type FocusedCard = { el: HTMLElement; meta: Meta };

let current: FocusedCard | null = null;
const listeners = new Set<() => void>();

export function publishFocusedCard(el: HTMLElement, meta: Meta): void {
  if (current?.el === el && current.meta.id === meta.id) return;
  current = { el, meta };
  for (const l of listeners) l();
}

export function useFocusedCard(): FocusedCard | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
