/**
 * The music video quality for full screen, kept on this device.
 *
 * YouTube's embed no longer takes a quality request; it picks the quality from the size of its
 * player on screen. "1080p" and "4K" draw the player at that many screen pixels across and shrink
 * it back into place (engine.ts), so YouTube streams that quality when the video has it and the
 * connection allows. "Auto" leaves YouTube to choose. YouTube's sound comes with the video, so
 * there is no separate audio choice for it.
 */
export type VideoQuality = "auto" | "1080" | "4k";

const KEY = "jl.music.video-quality.v1";
export const VIDEO_QUALITIES: readonly VideoQuality[] = ["auto", "1080", "4k"];
export const VIDEO_QUALITY_EVENT = "harbor:music-video-quality";

export function videoQuality(): VideoQuality {
  try {
    const v = localStorage.getItem(KEY);
    return v === "1080" || v === "4k" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function setVideoQuality(q: VideoQuality): void {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    /* Private mode: this session only. */
  }
  window.dispatchEvent(new Event(VIDEO_QUALITY_EVENT));
}

export function subscribeVideoQuality(cb: () => void): () => void {
  window.addEventListener(VIDEO_QUALITY_EVENT, cb);
  return () => window.removeEventListener(VIDEO_QUALITY_EVENT, cb);
}

export const videoQualityLabel = (q: VideoQuality) =>
  q === "4k" ? "4K" : q === "1080" ? "1080p" : "Auto";

/** Screen pixels across a quality asks YouTube's player to fill (0: leave it to YouTube). */
export function videoTargetWidth(q: VideoQuality): number {
  return q === "4k" ? 3840 : q === "1080" ? 1920 : 0;
}

/**
 * How much larger to draw a player `cssWidth` CSS pixels wide so it covers `target` screen
 * pixels: 1 when it already does, capped so a small window can't ask for an enormous frame.
 */
export function videoUpscale(cssWidth: number, dpr: number, target: number): number {
  if (!target || cssWidth < 2) return 1;
  const k = target / (cssWidth * Math.max(dpr, 0.5));
  return k <= 1.02 ? 1 : Math.min(k, 4);
}

/**
 * Sound quality for music from the viewer's own Jellyfin server, where the app picks the stream:
 * the original file (lossless when it is FLAC or ALAC), MP3 at 320 kb/s, or MP3 at 128 kb/s.
 */
export type AudioQuality = "lossless" | "high" | "saver";

const AUDIO_KEY = "jl.music.audio-quality.v1";
export const AUDIO_QUALITIES: readonly AudioQuality[] = ["lossless", "high", "saver"];

export function audioQuality(): AudioQuality {
  try {
    const v = localStorage.getItem(AUDIO_KEY);
    return v === "lossless" || v === "saver" ? v : "high";
  } catch {
    return "high";
  }
}

export function setAudioQuality(q: AudioQuality): void {
  try {
    localStorage.setItem(AUDIO_KEY, q);
  } catch {
    /* Private mode: this session only. */
  }
  window.dispatchEvent(new Event(VIDEO_QUALITY_EVENT));
}

export const audioQualityLabel = (q: AudioQuality) =>
  q === "lossless" ? "Lossless" : q === "saver" ? "Data saver" : "High";

/** Jellyfin stream settings for a sound quality (the next song picks it up). */
export function jellyfinAudioParams(q: AudioQuality): Record<string, string> {
  if (q === "lossless")
    return {
      Container: "flac,alac,wav,aiff,mp3,aac,m4a|aac,m4a|alac,ogg,opus,webm|opus",
      MaxStreamingBitrate: "140000000",
    };
  if (q === "saver")
    return { Container: "mp3", MaxStreamingBitrate: "128000", AudioBitRate: "128000" };
  return { Container: "mp3,aac,m4a|aac,flac,wav,ogg", MaxStreamingBitrate: "320000" };
}
