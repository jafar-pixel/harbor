import { useSyncExternalStore } from "react";

/**
 * Channel memory is switched off. It used to learn, per device, which live channels failed or
 * buffered and send them to the back of Sports and Live TV for three days; a problem with the
 * device itself (a Shield's USB mic taking the sound, so every channel spun) then marked good
 * channels bad, and the app kept offering the wrong ones. Every channel now reads as "unknown",
 * nothing is recorded, and the old record is deleted from the device. The exports stay so the
 * screens that asked keep working unchanged.
 */

const KEY = "jl.iptv.health.v1";

export type ChannelHealthEntry = {
  ok: number;
  fail: number;
  lastOkAt: number;
  lastFailAt: number;
  choppyAt?: number;
};

export type ChannelHealth = "working" | "choppy" | "failing" | "unknown";

try {
  if (typeof localStorage !== "undefined") localStorage.removeItem(KEY);
} catch {
  /* storage blocked: nothing was kept either */
}

/** The channel's stream address without its per-session token query. */
export function healthKey(url: string): string {
  return url.split(/[?#]/)[0].trim();
}

/** No longer recorded. */
export function recordChannelResult(_url: string, _ok: boolean, _now?: number): void {}

/** No longer recorded. */
export function recordChannelChoppy(_url: string, _now?: number): void {}

/** Nothing is kept, so there is nothing to forget. */
export function forgetChannelProblems(): void {}

export function healthOf(_entry: ChannelHealthEntry | undefined, _now?: number): ChannelHealth {
  return "unknown";
}

export function channelHealth(_url: string, _now?: number): ChannelHealth {
  return "unknown";
}

export function channelHealthVersion(): number {
  return 0;
}

export function useChannelHealthVersion(): number {
  return useSyncExternalStore(
    () => () => undefined,
    () => 0,
  );
}

/** Test hook. */
export function resetChannelHealth(): void {}
