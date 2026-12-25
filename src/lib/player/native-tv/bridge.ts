import {
  emptySnapshot,
  type PlayerBridge,
  type PlayerSnapshot,
  type PlayerSource,
  type TrackInfo,
} from "../bridge";
import {
  nativeTvPlayer as native,
  type NativeAudioTrack,
  type NativeTvOptions,
  type NativeTvPlayer,
} from "./shell";

export { nativeTvAvailable } from "./shell";

/**
 * Plays through the Android TV app's native ExoPlayer (`window.JLNativePlayer`, see
 * android-tv/README.md) instead of the WebView's <video>. The native video is drawn over the
 * WebView: full screen in the full player, or inside the hero box when the player is docked.
 */

type NativeEvent = {
  type:
    | "ready"
    | "first-frame"
    | "playing"
    | "paused"
    | "buffering"
    | "ended"
    | "error"
    | "stopped"
    | "position"
    | "exit-full"
    | "panel"
    | "tracks"
    // Handled by useEnglishDub, which listens for it itself.
    | "english-dub"
    // A bar button the page carries out (next or previous episode): TV_CONTROL_EVENT.
    | "control"
    // The viewer changed the timing in the TV app's menu: the snapshot follows, and the page
    // saves the subtitle timing for this title (TV_CONTROL_EVENT "sub-delay").
    | "sync"
    // A setting changed in the TV app's player menu (skip intros…): TV_SETTING_EVENT.
    | "setting"
    // Identify song without a key of its own: the TV app asks the page for a JL sign-in.
    | "song-server";
  mode?: string;
  positionMs?: number;
  durationMs?: number;
  message?: string;
  audioTracks?: NativeAudioTrack[];
  id?: string;
  subDelaySec?: number;
  audioDelaySec?: number;
  key?: string;
  value?: unknown;
};

export function nativeAudioTrackInfo(tracks: unknown): TrackInfo[] {
  if (!Array.isArray(tracks)) return [];
  const out: TrackInfo[] = [];
  for (const raw of tracks as NativeAudioTrack[]) {
    if (!raw || typeof raw.id !== "string") continue;
    const lang = raw.language && raw.language !== "und" ? raw.language : undefined;
    out.push({
      id: raw.id,
      label: raw.label || (lang ? lang.toUpperCase() : `Audio ${out.length + 1}`),
      lang,
      title: raw.label || undefined,
      kind: "audio",
      selected: raw.selected === true,
      codec: raw.codec || undefined,
      channelCount: typeof raw.channels === "number" && raw.channels > 0 ? raw.channels : undefined,
    });
  }
  return out;
}

/** A setting changed in the TV app's player menu (detail: {key, value}); see player.tsx. */
export const TV_SETTING_EVENT = "harbor:tv-setting";

/** The settings the TV app's player menu may change. */
export const TV_MENU_SETTINGS = new Set([
  "autoSkipIntro",
  "autoSkipRecap",
  "autoSkipOutro",
  "showSkipButton",
]);

/** The TV app's bar asked the page for a control (detail: its id, e.g. "next-episode"). */
export const TV_CONTROL_EVENT = "harbor:tv-control";

/** Height of the web control bar kept under the native video in the hero. */
export const NATIVE_HERO_BAR_PX = 56;

/** The TV app's Change stream button: the player opens its channel list or stream switcher. */
export const TV_PANEL_EVENT = "harbor:tv-panel";
/** Set on <html> while that list is open: the video steps aside until it closes. */
const tvPanelOpen = () =>
  document.documentElement.dataset.tvPanel === "1" ||
  document.documentElement.dataset.tvGames === "1";

/** Marks the page see-through over the video (index.css `data-tv-video-under`). */
const setVideoUnder = (under: boolean) => {
  const root = document.documentElement;
  if (under) root.dataset.tvVideoUnder = "1";
  else delete root.dataset.tvVideoUnder;
};

/** `options` goes to the app before every play; app builds without `setOptions` ignore it. */
export function createNativeTvBridge(
  options?: (src: PlayerSource) => NativeTvOptions,
): PlayerBridge {
  const listeners = new Set<(s: PlayerSnapshot) => void>();
  let snap: PlayerSnapshot = { ...emptySnapshot };
  let host: HTMLElement | null = null;
  let source: PlayerSource | null = null;
  let destroyed = false;
  let ro: ResizeObserver | null = null;
  let mo: MutationObserver | null = null;
  let panelObserver: MutationObserver | null = null;
  let frame = 0;

  const set = (patch: Partial<PlayerSnapshot>) => {
    snap = { ...snap, ...patch };
    for (const l of listeners) l(snap);
  };

  const docked = () => !!host?.closest("[data-hero-docked]");

  /** Whether the playing video may sit under the page (the TV app knows its format). */
  const mayGoUnder = (p: NativeTvPlayer): boolean => {
    // An app build that throws here must not take the page down: keep the video on top.
    try {
      return typeof p.canShowUnderPage === "function" && p.canShowUnderPage();
    } catch {
      return false;
    }
  };

  // Full player: the native view fills the screen. Docked: it takes the hero box above the
  // web control bar.
  const place = () => {
    frame = 0;
    const p = native();
    if (!p || !host || destroyed) return;
    if (tvPanelOpen()) {
      // Live TV's channel list or the stream picker is open. The picture carries on under the
      // page so the list shows over it (Live TV and most channels); HDR and Dolby Vision can't
      // go under the page, so they hide while the list is open and the sound carries on.
      const under = mayGoUnder(p);
      setVideoUnder(under);
      p.setMode(under ? "under" : "hidden");
      return;
    }
    setVideoUnder(false);
    if (docked()) {
      const r = host.getBoundingClientRect();
      p.setRect(
        r.left,
        r.top,
        r.width,
        Math.max(0, r.height - (host.closest("[data-pro-pip]") ? 0 : NATIVE_HERO_BAR_PX)),
      );
      p.setMode("hero");
    } else {
      // On the TV, Back from full screen moves the video into the hub hero, so the native side
      // needs a hero box to drop into; the docked player sends the real one a frame later.
      p.setRect(0, 80, window.innerWidth, Math.round(window.innerHeight * 0.4));
      // The video plays full size under the page, so the app's own player controls show over the
      // picture and take the remote, as on the desktop. The TV app says when that is ready (its
      // format known, after the first frames decode: "tracks", "first-frame"); until then the
      // video starts on top.
      if (mayGoUnder(p)) {
        setVideoUnder(true);
        p.setMode("under");
      } else {
        p.setMode("full");
      }
    }
  };
  const schedulePlace = () => {
    if (!frame) frame = window.requestAnimationFrame(place);
  };

  const onNative = (e: Event) => {
    const d = (e as CustomEvent<NativeEvent>).detail;
    if (!d || destroyed) return;
    const timing: Partial<PlayerSnapshot> = {};
    if (typeof d.positionMs === "number") timing.positionSec = d.positionMs / 1000;
    if (typeof d.durationMs === "number" && !source?.isLive)
      timing.durationSec = d.durationMs / 1000;
    switch (d.type) {
      case "ready":
        set({ ...timing, status: "ready", buffering: false, errorCode: null, errorMessage: null });
        break;
      case "first-frame":
        set({ ...timing, firstFrameReady: true });
        // The video's format is known now: it moves under the page (see place).
        schedulePlace();
        break;
      case "playing":
        set({ ...timing, status: "playing", buffering: false });
        break;
      case "paused":
        set({ ...timing, status: "paused" });
        break;
      case "buffering":
        set({ ...timing, buffering: true });
        break;
      case "position":
        set({ ...timing, bufferedSec: timing.positionSec ?? snap.bufferedSec });
        break;
      case "ended":
        set({ ...timing, status: "ended", buffering: false });
        break;
      case "error":
        set({
          status: "error",
          buffering: false,
          errorCode: "source",
          errorMessage: d.message ?? "Playback failed",
        });
        break;
      case "panel":
        window.dispatchEvent(new Event(TV_PANEL_EVENT));
        break;
      case "exit-full":
        // The remote's Back left full screen: let the player decide (back to the hero, or close).
        window.dispatchEvent(new CustomEvent("harbor:local-back", { cancelable: true }));
        break;
      case "stopped":
        if (d.message === "background") set({ status: "paused" });
        break;
      case "tracks":
        set({ audioTracks: nativeAudioTrackInfo(d.audioTracks) });
        schedulePlace();
        break;
      case "control":
        if (typeof d.id === "string")
          window.dispatchEvent(new CustomEvent(TV_CONTROL_EVENT, { detail: d.id }));
        break;
      case "setting":
        if (
          typeof d.key === "string" &&
          TV_MENU_SETTINGS.has(d.key) &&
          typeof d.value === "boolean"
        )
          window.dispatchEvent(
            new CustomEvent(TV_SETTING_EVENT, { detail: { key: d.key, value: d.value } }),
          );
        break;
      case "song-server":
        // Identify song without a key of their own: hand the TV app a fresh JL sign-in.
        void import("@/lib/song-id-server").then(async ({ songIdServerAccess }) => {
          const access = await songIdServerAccess();
          native()?.songIdServer?.(access?.token ?? "", access?.url ?? "", access?.anonKey ?? "");
        });
        break;
      case "sync": {
        const sub = typeof d.subDelaySec === "number" ? d.subDelaySec : 0;
        const changed = sub !== snap.subDelaySec;
        set({
          subDelaySec: sub,
          audioDelaySec: typeof d.audioDelaySec === "number" ? d.audioDelaySec : 0,
        });
        if (changed)
          window.dispatchEvent(new CustomEvent(TV_CONTROL_EVENT, { detail: "sub-delay" }));
        break;
      }
    }
  };

  // While a video plays, the TV app's crash report learns what the page underneath is doing:
  // how much memory its code holds, and any video or embedded player it is running.
  let pageNote = 0;
  const notePage = () => {
    const p = native();
    if (!p?.notePage) return;
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const videos = Array.from(document.querySelectorAll("video"));
    const playing = videos.filter((v) => !v.paused).length;
    const frames = document.querySelectorAll("iframe").length;
    p.notePage(
      [
        heap ? `heap ${Math.round(heap.usedJSHeapSize / 1048576)} MB` : null,
        `${videos.length} video (${playing} playing)`,
        `${frames} frames`,
        `${document.getElementsByTagName("*").length} elements`,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  };

  const detach = () => {
    setVideoUnder(false);
    window.clearInterval(pageNote);
    pageNote = 0;
    window.removeEventListener("jl-native-player", onNative);
    window.removeEventListener("resize", schedulePlace);
    window.removeEventListener("harbor:mpv-refresh-geom", schedulePlace);
    ro?.disconnect();
    mo?.disconnect();
    panelObserver?.disconnect();
    ro = null;
    mo = null;
    panelObserver = null;
    host = null;
  };

  return {
    attach(el) {
      host = el;
      window.clearInterval(pageNote);
      pageNote = window.setInterval(notePage, 5000);
      window.addEventListener("jl-native-player", onNative);
      window.addEventListener("resize", schedulePlace);
      window.addEventListener("harbor:mpv-refresh-geom", schedulePlace);
      ro = new ResizeObserver(schedulePlace);
      ro.observe(el);
      panelObserver = new MutationObserver(schedulePlace);
      panelObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-tv-panel", "data-tv-games"],
      });
      const stage = el.closest("[data-harbor-player]");
      if (stage) {
        mo = new MutationObserver(schedulePlace);
        mo.observe(stage, {
          attributes: true,
          attributeFilter: ["data-hero-docked", "style", "class"],
        });
      }
      schedulePlace();
    },
    detach,
    async load(src) {
      source = src;
      const p = native();
      if (!p) {
        set({
          status: "error",
          errorCode: "unknown",
          errorMessage: "The TV player isn't available.",
        });
        return;
      }
      set({ ...emptySnapshot, status: "loading", buffering: true });
      place();
      if (options && typeof p.setOptions === "function") {
        try {
          p.setOptions(JSON.stringify(options(src)));
        } catch {
          /* An app build that cannot take the options plays with its defaults. */
        }
      }
      const startMs = Math.max(0, Math.round((src.startAtSec ?? 0) * 1000));
      const ok = p.play(src.url, JSON.stringify(src.headers ?? {}), "", startMs);
      if (!ok)
        set({
          status: "error",
          buffering: false,
          errorCode: "source",
          errorMessage: "This stream can't be played.",
        });
    },
    async play() {
      native()?.resume();
    },
    pause() {
      native()?.pause();
    },
    seek(sec) {
      native()?.seek(Math.max(0, Math.round(sec * 1000)));
      set({ positionSec: sec });
    },
    // The page's volume and mute drive the TV app's player (absent from older app builds).
    setVolume(v) {
      set({ volume: v });
      native()?.setVolume?.(snap.muted ? 0 : v);
    },
    setMuted(m) {
      set({ muted: m });
      native()?.setVolume?.(m ? 0 : snap.volume);
    },
    setRate() {},
    // The app chooses audio by language, so of two tracks in one language it plays its own pick.
    setAudioTrack(id) {
      const p = native();
      const track = snap.audioTracks.find((t) => t.id === id);
      if (
        !p ||
        !track?.lang ||
        track.selected ||
        typeof p.setPreferredAudioLanguage !== "function"
      ) {
        return;
      }
      p.setPreferredAudioLanguage(track.lang);
    },
    setSubtitleTrack() {},
    setSecondarySubtitleTrack() {},
    setSubVisible() {},
    setSubDelay() {},
    setAudioDelay() {},
    setPanscan() {},
    setVideoZoom() {},
    setAspectOverride() {},
    setStretch() {},
    setVideoEq() {},
    setAnime4kShaders() {},
    async addSubtitle() {
      return false;
    },
    getSelectedTrackCues: () => null,
    getSelectedTrackUrl: () => null,
    setAudioNormalize() {},
    async screenshot() {
      return { ok: false, error: "Not available on the TV app" };
    },
    setAbLoop() {},
    async requestPiP() {},
    async exitPiP() {},
    async requestFullscreen() {},
    async exitFullscreen() {},
    capabilities: () => ({
      engine: "html5",
      pictureInPicture: false,
      airplay: false,
      chromecast: false,
      hdrPassthrough: true,
      hardwareDecode: true,
    }),
    subscribe(listener) {
      listeners.add(listener);
      listener(snap);
      return () => {
        listeners.delete(listener);
      };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (frame) window.cancelAnimationFrame(frame);
      native()?.stop();
      detach();
      listeners.clear();
    },
  };
}
