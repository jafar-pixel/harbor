/**
 * Records the sound of the video playing in the page, for Identify song where the desktop app's
 * own recorder isn't there (the TV app's page player, the website). Returns a mono 16-bit WAV
 * clip in base64, the shape the song ID server takes.
 */

/** The video the viewer is watching: playing, with sound, the largest on screen. */
function playingVideo(): HTMLVideoElement | null {
  const videos = [...document.querySelectorAll("video")].filter(
    (v) => !v.paused && !v.ended && v.readyState >= 2,
  );
  const area = (v: HTMLVideoElement) => {
    const r = v.getBoundingClientRect();
    return r.width * r.height;
  };
  return videos.sort((a, b) => area(b) - area(a))[0] ?? null;
}

type CapturableVideo = HTMLVideoElement & { captureStream?: () => MediaStream };

export class NoVideoSoundError extends Error {}

export async function captureVideoWav(seconds: number): Promise<string> {
  const video = playingVideo() as CapturableVideo | null;
  if (!video || typeof video.captureStream !== "function") {
    throw new NoVideoSoundError("no playing video");
  }
  // A copy of the video's sound: what the viewer hears keeps playing as it was.
  const stream = video.captureStream();
  if (!stream.getAudioTracks().length) throw new NoVideoSoundError("no sound track");

  const ctx = new AudioContext();
  try {
    const source = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    const recorder = ctx.createScriptProcessor(4096, 2, 1);
    const silent = ctx.createGain();
    silent.gain.value = 0;
    const chunks: Float32Array[] = [];
    recorder.onaudioprocess = (e) => {
      const input = e.inputBuffer;
      const left = input.getChannelData(0);
      const right = input.numberOfChannels > 1 ? input.getChannelData(1) : left;
      const mono = new Float32Array(left.length);
      for (let i = 0; i < left.length; i++) mono[i] = (left[i] + right[i]) / 2;
      chunks.push(mono);
    };
    source.connect(recorder);
    // The recorder only runs while connected to the output; through a muted gain, so nothing
    // is heard twice.
    recorder.connect(silent);
    silent.connect(ctx.destination);
    if (ctx.state === "suspended") await ctx.resume().catch(() => undefined);
    await new Promise((r) => window.setTimeout(r, seconds * 1000));
    recorder.disconnect();
    source.disconnect();

    const length = chunks.reduce((n, c) => n + c.length, 0);
    let loud = 0;
    for (const c of chunks)
      for (let i = 0; i < c.length; i++) loud = Math.max(loud, Math.abs(c[i]));
    // Silence: a video from a server that doesn't let pages hear it, or the sound is muted.
    if (!length || loud < 1e-4) throw new NoVideoSoundError("silent");
    return wavBase64(chunks, length, ctx.sampleRate);
  } finally {
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close().catch(() => undefined);
  }
}

function wavBase64(chunks: Float32Array[], length: number, rate: number): string {
  const bytes = new Uint8Array(44 + length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, length * 2, true);
  let at = 44;
  for (const c of chunks) {
    for (let i = 0; i < c.length; i++, at += 2) {
      const s = Math.max(-1, Math.min(1, c[i]));
      view.setInt16(at, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
