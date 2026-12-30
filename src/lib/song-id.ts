import { invoke, isTauri } from "@tauri-apps/api/core";
import { t } from "@/lib/i18n";
import { identifyClipOnServer } from "@/lib/song-id-server";
import { captureVideoWav, NoVideoSoundError } from "@/lib/song-id-web-capture";

export type SongResult = {
  title: string;
  artist: string;
  album: string;
  artwork: string;
  link: string;
} | null;

export type SongIdToastMsg = {
  kind: "info" | "result" | "error";
  title: string;
  body?: string;
  art?: string;
  href?: string;
  song?: { title: string; artist: string; album: string; artwork: string };
};

const TOAST_EVENT = "harbor:song-id-toast";

/** Voice asks the open player to Identify song; the player's button cancels it when it takes it. */
export const SONG_ID_REQUEST_EVENT = "harbor:song-id-request";
export function requestIdentifySong(): boolean {
  const e = new Event(SONG_ID_REQUEST_EVENT, { cancelable: true });
  return !window.dispatchEvent(e);
}

function toast(msg: SongIdToastMsg): void {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: msg }));
}

export function onSongIdToast(cb: (msg: SongIdToastMsg) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent<SongIdToastMsg>).detail);
  window.addEventListener(TOAST_EVENT, h);
  return () => window.removeEventListener(TOAST_EVENT, h);
}

function youtubeSearchUrl(artist: string, title: string): string {
  const q = [artist, title].filter(Boolean).join(" ").trim();
  return "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
}

let busy = false;

export function isIdentifying(): boolean {
  return busy;
}

export type SongIdOptions = {
  provider: "audd" | "ai";
  auddKey: string;
  aiKey: string;
  aiModel: string;
};

function showResult(res: SongResult): void {
  const head = res ? res.title || res.artist : "";
  if (!res || !head) {
    toast({ kind: "error", title: t("Couldn't identify the song") });
    return;
  }
  const sub = res.title ? [res.artist, res.album].filter(Boolean).join(" · ") : res.album;
  toast({
    kind: "result",
    title: head,
    body: sub || undefined,
    art: res.artwork || undefined,
    href: youtubeSearchUrl(res.artist, res.title),
    song: { title: res.title, artist: res.artist, album: res.album, artwork: res.artwork },
  });
}

type NativePlayerBridge = { identifySong?: () => boolean };

export async function identifyNowPlaying(opts: SongIdOptions): Promise<void> {
  if (busy) return;
  // The TV app: its own player listens and shows the song itself.
  const native = (window as { JLNativePlayer?: NativePlayerBridge }).JLNativePlayer;
  if (!isTauri() && native?.identifySong?.()) return;
  const useAi = opts.provider === "ai";
  const key = ((useAi ? opts.aiKey : opts.auddKey) ?? "").trim();
  busy = true;
  toast({ kind: "info", title: t("Listening…") });
  try {
    // Outside the desktop app (the TV app's page player, the website) the page records the
    // video's sound itself and the JL server names it; the desktop app's recorder isn't there.
    const res = !isTauri()
      ? await captureVideoWav(7).then(identifyClipOnServer)
      : // No key of their own: the JL server's shared key names it.
        !key
        ? await invoke<string>("capture_now_playing_wav", { seconds: 7 }).then(identifyClipOnServer)
        : useAi
          ? await invoke<SongResult>("recognize_now_playing_ai", {
              apiKey: key,
              model: (opts.aiModel ?? "").trim() || null,
              seconds: 8,
            })
          : await invoke<SongResult>("recognize_now_playing", { apiToken: key, seconds: 7 });
    showResult(res);
  } catch (e) {
    console.error("song-id failed", e);
    if (e instanceof NoVideoSoundError) {
      toast({
        kind: "error",
        title: t("Couldn't hear this video"),
        body: t("Identify song needs the video's sound. Try it on another stream."),
      });
      return;
    }
    const detail = typeof e === "string" ? e : ((e as Error)?.message ?? String(e));
    toast({
      kind: "error",
      title: t("Song identification failed"),
      body: detail.trim().slice(0, 260) || undefined,
    });
  } finally {
    busy = false;
  }
}
