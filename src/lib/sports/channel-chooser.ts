import { useSyncExternalStore } from "react";
import type { IptvChannel } from "@/lib/iptv/types";

/**
 * The viewer picks the channel for a game. Watch on a game opens this list of the channels that
 * may carry it instead of playing the first one, so the app never decides for them.
 */
export type ChannelChoice = {
  title: string;
  channels: readonly IptvChannel[];
  play: (channel: IptvChannel) => void;
};

let open: ChannelChoice | null = null;
const listeners = new Set<() => void>();

function changed() {
  for (const l of listeners) l();
}

export function chooseChannel(choice: ChannelChoice): void {
  open = choice;
  changed();
}

export function closeChannelChooser(): void {
  if (!open) return;
  open = null;
  changed();
}

export function useChannelChoice(): ChannelChoice | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => null,
  );
}
