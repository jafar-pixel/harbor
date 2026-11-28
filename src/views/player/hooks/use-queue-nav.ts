import { useRef } from "react";
import type { Meta } from "@/lib/cinemeta";
import { queueIndexOf, useQueue } from "@/lib/queue";
import type { PlayEpisode, PlayerSrc } from "@/lib/view";

export function useQueueNav(params: {
  src: PlayerSrc;
  adjacent: { prev: PlayEpisode | null; next: PlayEpisode | null };
  canChangeEpisode: boolean;
  isLiveLike: boolean;
  queueDrivesNav: boolean;
  goToEpisode: (ep: PlayEpisode | null) => void;
  openPicker: (
    meta: Meta,
    episode?: PlayEpisode,
    opts?: { autoPlay?: boolean; attempt?: number; intent?: "play" | "download"; resume?: boolean },
  ) => void;
}) {
  const { src, adjacent, canChangeEpisode, isLiveLike, queueDrivesNav, goToEpisode, openPicker } =
    params;
  const queue = useQueue();
  const queueNav = queueDrivesNav && !isLiveLike && queue.length > 0;
  const currentQueueIdx = queueNav ? queueIndexOf(src.meta, src.episode) : -1;
  // The queue leads only while what's playing is in it. Outside it, a series' own next episode
  // comes first: starting the queue there jumped to whatever was queued (an earlier episode, the
  // same episode of another season or show) instead of the episode after this one.
  const queueNextItem = queueNextFor(
    queueNav ? queue : [],
    currentQueueIdx,
    canChangeEpisode && !!adjacent.next,
  );
  const queuePrevItem =
    queueNav && currentQueueIdx > 0 ? (queue[currentQueueIdx - 1] ?? null) : null;
  const hasNextEpisodeNow = (canChangeEpisode && !!adjacent.next) || !!queueNextItem;
  const hasPrevEpisodeNow = (canChangeEpisode && !!adjacent.prev) || !!queuePrevItem;
  const playNext = () => {
    if (queueNextItem) openPicker(queueNextItem.meta, queueNextItem.episode);
    else if (canChangeEpisode && adjacent.next) goToEpisode(adjacent.next);
  };
  const playPrev = () => {
    if (queuePrevItem) openPicker(queuePrevItem.meta, queuePrevItem.episode);
    else if (canChangeEpisode && adjacent.prev) goToEpisode(adjacent.prev);
  };
  const playNextRef = useRef(playNext);
  playNextRef.current = playNext;
  const playPrevRef = useRef(playPrev);
  playPrevRef.current = playPrev;
  return { hasNextEpisodeNow, hasPrevEpisodeNow, playNext, playPrev, playNextRef, playPrevRef };
}

/** The queued item Next plays: the one after what's playing, or the queue's first when what's
 *  playing isn't queued and has no next episode of its own. */
export function queueNextFor<T>(
  queue: readonly T[],
  currentIdx: number,
  seriesNext: boolean,
): T | null {
  if (queue.length === 0) return null;
  if (currentIdx >= 0) return queue[currentIdx + 1] ?? null;
  return seriesNext ? null : (queue[0] ?? null);
}
