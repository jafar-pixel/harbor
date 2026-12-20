import { useEffect, useRef } from "react";
import { emitListToast } from "@/components/lists/list-toast";
import { channelHealth, recordChannelChoppy, recordChannelResult } from "@/lib/iptv/channel-health";
import type { IptvChannel } from "@/lib/iptv/types";
import { getPlaybackPosition } from "@/lib/player/playback-clock";
import { showNativeTvMessage } from "@/lib/player/native-tv/shell";
import { useGameFeeds } from "@/lib/sports/game-feeds";
import type { PlayerSrc } from "@/lib/view";

/** A live channel whose picture hasn't moved for this long has stalled, at the start or later. */
export const LIVE_STALL_MS = 20_000;
/** Seconds of picture that has to actually play before a channel counts as working here. */
const WORKING_AFTER_SEC = 3;
/** Seconds frozen to buffer, after it started, before a channel counts as choppy here. */
const CHOPPY_AFTER_SEC = 12;

/** The next feed of the same game to try after `currentId`, skipping ones known to fail. */
export function nextFeed(
  channels: readonly IptvChannel[],
  currentId: string,
  failing: (url: string) => boolean,
): IptvChannel | null {
  const at = channels.findIndex((c) => c.id === currentId);
  if (at < 0) return null;
  return channels.slice(at + 1).find((c) => !failing(c.url)) ?? null;
}

/** How far a live channel's picture has got: where it was, when it last moved, how much played. */
export type LiveProgress = { pos: number; movedAt: number; playedSec: number };

export function startProgress(pos: number, now: number): LiveProgress {
  return { pos, movedAt: now, playedSec: 0 };
}

/**
 * One look at the playing position. A picture counts as moving only when its position goes
 * forward: a channel that sends its first frame and then nothing (an IPTV panel that has stopped
 * serving this player) knows its size but never moves. Pausing isn't a stall; a position that
 * jumps back (a new stream, a reconnect) starts over from there.
 */
export function stepProgress(
  p: LiveProgress,
  pos: number,
  now: number,
  paused: boolean,
): LiveProgress {
  if (paused) return { ...p, pos, movedAt: now };
  if (pos < p.pos - 1) return { ...p, pos };
  if (pos > p.pos + 0.25) {
    const step = pos - p.pos;
    return { pos, movedAt: now, playedSec: p.playedSec + (step < 5 ? step : 0) };
  }
  return p;
}

export function isStalled(p: LiveProgress, now: number): boolean {
  return now - p.movedAt >= LIVE_STALL_MS;
}

function say(text: string) {
  showNativeTvMessage(text);
  emitListToast(text);
}

/**
 * Live channels from the viewer's playlists: records whether each one actually plays here
 * (channel-health.ts), and when a channel stops sending picture (none at the start, or frozen
 * later) moves a game on to the next feed found for it (game-feeds.ts), saying so on screen; with
 * no other feed it says the channel isn't sending video instead of buffering without end.
 */
export function useLiveFailover({
  src,
  status,
  channelId,
  switchChannel,
}: {
  src: PlayerSrc;
  status: string;
  channelId: string | null;
  switchChannel: (channel: IptvChannel, program?: string) => void;
}) {
  const feeds = useGameFeeds();
  const live = !!channelId && !!src.url;
  const failed = useRef<string | null>(null);
  const working = useRef<string | null>(null);
  const latest = useRef({ feeds, channelId, switchChannel, status });
  latest.current = { feeds, channelId, switchChannel, status };

  const fail = (url: string) => {
    if (failed.current === url) return;
    failed.current = url;
    recordChannelResult(url, false);
    const { feeds: now, channelId: id, switchChannel: go } = latest.current;
    const next =
      now && id ? nextFeed(now.channels, id, (u) => channelHealth(u) === "failing") : null;
    if (!next || !now) {
      say("This channel isn't sending video. Try another channel, or check with your provider.");
      return;
    }
    say(`That feed isn't working. Trying ${next.name}…`);
    go(next, now.label);
  };

  useEffect(() => {
    if (live && status === "error" && working.current !== src.url) fail(src.url);
  }, [live, status, src.url]);

  // Once a second: is the picture moving? Records the channel as working after a few seconds
  // of real playback, and fails it over after LIVE_STALL_MS with nothing new on screen.
  useEffect(() => {
    if (!live) return;
    const url = src.url;
    let progress = startProgress(getPlaybackPosition(), Date.now());
    let frozenSec = 0;
    let choppy = false;
    const timer = window.setInterval(() => {
      if (failed.current === url) return;
      const now = Date.now();
      const before = progress.pos;
      progress = stepProgress(
        progress,
        getPlaybackPosition(),
        now,
        latest.current.status === "paused",
      );
      if (working.current !== url && progress.playedSec >= WORKING_AFTER_SEC) {
        working.current = url;
        recordChannelResult(url, true);
      }
      // Once it has played, every second the picture sits still is buffering; enough of it and
      // the game's other feeds go ahead of this one next time.
      if (
        working.current === url &&
        latest.current.status !== "paused" &&
        progress.pos === before &&
        ++frozenSec >= CHOPPY_AFTER_SEC &&
        !choppy
      ) {
        choppy = true;
        recordChannelChoppy(url);
      }
      if (isStalled(progress, now)) fail(url);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [live, src.url]);
}
