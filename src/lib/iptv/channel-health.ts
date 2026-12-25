import { useSyncExternalStore } from "react";

/**
 * Whether each live channel actually plays on this device, learnt from real plays: a channel
 * that failed and hasn't worked since is "failing", and Sports, Live TV and the player's lists
 * put it last instead of picking it again. Kept per channel URL, so a provider renaming a channel
 * keeps its record. Plain module with localStorage, no network.
 */

const KEY = "jl.iptv.health.v1";
const MAX_ENTRIES = 3000;
/** A failure this old no longer counts: providers fix feeds, and events come and go. */
const FAIL_TTL_MS = 3 * 24 * 60 * 60_000;

export type ChannelHealthEntry = {
  ok: number;
  fail: number;
  lastOkAt: number;
  lastFailAt: number;
  /** When a play last kept freezing to buffer (see recordChannelChoppy). */
  choppyAt?: number;
};

/** "choppy": plays, but the last time it kept stopping to buffer; offered after smooth feeds. */
export type ChannelHealth = "working" | "choppy" | "failing" | "unknown";

let cache: Record<string, ChannelHealthEntry> | null = null;
const listeners = new Set<() => void>();
let version = 0;

function load(): Record<string, ChannelHealthEntry> {
  if (cache) return cache;
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    cache =
      parsed && typeof parsed === "object" ? (parsed as Record<string, ChannelHealthEntry>) : {};
  } catch {
    cache = {};
  }
  return cache;
}

function save(map: Record<string, ChannelHealthEntry>): void {
  let next = map;
  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) {
    const latest = (e: ChannelHealthEntry) => Math.max(e.lastOkAt, e.lastFailAt);
    keys.sort((a, b) => latest(map[b]) - latest(map[a]));
    next = Object.fromEntries(keys.slice(0, MAX_ENTRIES).map((k) => [k, map[k]]));
  }
  cache = next;
  version += 1;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: the record lasts for this session */
  }
  for (const l of listeners) l();
}

/** The channel's stream address without its per-session token query, so a fresh token is the same channel. */
export function healthKey(url: string): string {
  return url.split(/[?#]/)[0].trim();
}

/**
 * Problems since the last channel that played, with each channel's record from before. When
 * several different channels fail in a row, the device was at fault (on a Shield, a USB mic took
 * the sound and every channel spun), not the channels: once one plays again, those marks are
 * undone, so the channels carrying a game aren't sent to the back for days.
 */
let streak: { key: string; at: number; before: ChannelHealthEntry | undefined }[] = [];
const STREAK_WINDOW_MS = 30 * 60_000;
const STREAK_CHANNELS = 3;

function noteProblem(key: string, before: ChannelHealthEntry | undefined, now: number): void {
  streak = streak.filter((e) => now - e.at < STREAK_WINDOW_MS);
  // The first record seen is the one to put back.
  if (!streak.some((e) => e.key === key)) streak.push({ key, at: now, before });
}

/** Records one real play: it started (ok) or failed before showing a picture. */
export function recordChannelResult(url: string, ok: boolean, now = Date.now()): void {
  if (!url) return;
  const map = { ...load() };
  const key = healthKey(url);
  const prev = map[key] ?? { ok: 0, fail: 0, lastOkAt: 0, lastFailAt: 0 };
  if (ok) {
    const recent = streak.filter((e) => now - e.at < STREAK_WINDOW_MS && e.key !== key);
    if (recent.length >= STREAK_CHANNELS)
      for (const e of recent) {
        if (e.before) map[e.key] = e.before;
        else delete map[e.key];
      }
    streak = [];
    map[key] = { ...prev, ok: prev.ok + 1, lastOkAt: now };
  } else {
    noteProblem(key, map[key], now);
    map[key] = { ...prev, fail: prev.fail + 1, lastFailAt: now };
  }
  save(map);
}

/** Records a play that kept stopping to buffer: the channel works, but other feeds go first. */
export function recordChannelChoppy(url: string, now = Date.now()): void {
  if (!url) return;
  const map = { ...load() };
  const key = healthKey(url);
  const prev = map[key] ?? { ok: 0, fail: 0, lastOkAt: 0, lastFailAt: 0 };
  noteProblem(key, map[key], now);
  map[key] = { ...prev, choppyAt: now };
  save(map);
}

/** Forgets every failure and buffering mark (Settings › Storage); what played stays known. */
export function forgetChannelProblems(): void {
  const map = { ...load() };
  for (const [key, e] of Object.entries(map)) {
    if (e.lastOkAt > 0) map[key] = { ok: e.ok, fail: 0, lastOkAt: e.lastOkAt, lastFailAt: 0 };
    else delete map[key];
  }
  streak = [];
  save(map);
}

export function healthOf(entry: ChannelHealthEntry | undefined, now = Date.now()): ChannelHealth {
  if (!entry) return "unknown";
  if (entry.lastFailAt > entry.lastOkAt && now - entry.lastFailAt < FAIL_TTL_MS) return "failing";
  if (entry.choppyAt && now - entry.choppyAt < FAIL_TTL_MS) return "choppy";
  if (entry.lastOkAt > 0) return "working";
  return "unknown";
}

export function channelHealth(url: string, now = Date.now()): ChannelHealth {
  return healthOf(load()[healthKey(url)], now);
}

/** Changes whenever any channel's record changes; game pickers key their caches on it. */
export function channelHealthVersion(): number {
  return version;
}

/** Re-renders when any channel's record changes. */
export function useChannelHealthVersion(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
}

/** Test hook: forget everything. */
export function resetChannelHealth(): void {
  cache = {};
  streak = [];
  version += 1;
}
