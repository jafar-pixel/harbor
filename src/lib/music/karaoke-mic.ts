/**
 * Karaoke microphone: the singer's voice through the speakers, with volume and echo. Runs in the
 * page's Web Audio, so it works the same on the TV app (USB mic), the Windows app and the web.
 *
 * Echo cancellation, noise suppression and auto gain stay off: with them on, the browser treats
 * the song coming out of the speakers as noise and cuts the singer with it.
 */

export type Echo = "off" | "room" | "hall";

export type KaraokeMicState = {
  on: boolean;
  starting: boolean;
  error: string | null;
  /** 0–1, the singer's level for the meter. */
  level: number;
  volume: number;
  echo: Echo;
  muted: boolean;
  /** The chosen input; "" is the system's default (a plugged-in USB mic usually becomes it). */
  deviceId: string;
  devices: { id: string; label: string }[];
};

const SETTINGS_KEY = "jl.karaoke.mic.v1";

function savedSettings(): Pick<KaraokeMicState, "volume" | "echo" | "deviceId"> {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<KaraokeMicState>;
    return {
      volume: typeof raw.volume === "number" ? Math.min(1.5, Math.max(0, raw.volume)) : 0.9,
      echo: raw.echo === "off" || raw.echo === "hall" ? raw.echo : "room",
      deviceId: typeof raw.deviceId === "string" ? raw.deviceId : "",
    };
  } catch {
    return { volume: 0.9, echo: "room", deviceId: "" };
  }
}

let state: KaraokeMicState = {
  on: false,
  starting: false,
  error: null,
  level: 0,
  muted: false,
  devices: [],
  ...savedSettings(),
};
const listeners = new Set<() => void>();

function set(patch: Partial<KaraokeMicState>) {
  state = { ...state, ...patch };
  if ("volume" in patch || "echo" in patch || "deviceId" in patch) {
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ volume: state.volume, echo: state.echo, deviceId: state.deviceId }),
      );
    } catch {
      // Settings are a nicety.
    }
  }
  for (const fn of listeners) fn();
}

export const karaokeMicState = () => state;
export function subscribeKaraokeMic(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

type Graph = {
  ctx: AudioContext;
  stream: MediaStream;
  voice: GainNode;
  wet: GainNode;
  delay: DelayNode;
  feedback: GainNode;
  meter: AnalyserNode;
  raf: number;
};
let graph: Graph | null = null;

/** A short, decaying noise burst: a small room's reverb without loading a file. */
function impulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  }
  return buf;
}

const ECHO: Record<Echo, { wet: number; delay: number; feedback: number }> = {
  off: { wet: 0, delay: 0.12, feedback: 0 },
  room: { wet: 0.35, delay: 0.09, feedback: 0.18 },
  hall: { wet: 0.6, delay: 0.22, feedback: 0.38 },
};

function apply() {
  if (!graph) return;
  const now = graph.ctx.currentTime;
  const e = ECHO[state.echo];
  graph.voice.gain.setTargetAtTime(state.muted ? 0 : state.volume, now, 0.03);
  graph.wet.gain.setTargetAtTime(e.wet, now, 0.05);
  graph.delay.delayTime.setTargetAtTime(e.delay, now, 0.05);
  graph.feedback.gain.setTargetAtTime(e.feedback, now, 0.05);
}

async function listDevices() {
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    const devices = all
      .filter(
        (d) =>
          d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications",
      )
      .map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
    set({ devices });
  } catch {
    // The list is optional; the default mic still works.
  }
}

function message(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "The microphone isn't allowed. Allow it for JL Media Vision (on the TV: Settings > Apps > JL Media Vision > Permissions).";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No microphone was found. Plug in the USB mic and try again.";
  if (name === "NotReadableError") return "The microphone is busy in another app.";
  return e instanceof Error ? e.message : String(e);
}

export async function startKaraokeMic(): Promise<void> {
  if (graph || state.starting) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    set({ error: "This device can't use a microphone here." });
    return;
  }
  set({ starting: true, error: null });
  try {
    const audio: MediaTrackConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      ...(state.deviceId ? { deviceId: { exact: state.deviceId } } : {}),
    };
    const stream = await navigator.mediaDevices.getUserMedia({ audio }).catch((e: unknown) => {
      // A saved mic that was unplugged: fall back to the default one.
      if (state.deviceId && e instanceof DOMException && e.name === "OverconstrainedError") {
        set({ deviceId: "" });
        return navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
      }
      throw e;
    });
    const ctx = new AudioContext({ latencyHint: "interactive" });
    await ctx.resume();
    const source = ctx.createMediaStreamSource(stream);
    const voice = ctx.createGain();
    const meter = ctx.createAnalyser();
    meter.fftSize = 512;
    const wet = ctx.createGain();
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 1.6);
    const delay = ctx.createDelay(1);
    const feedback = ctx.createGain();
    // voice -> speakers (dry), voice -> reverb + echo (wet) -> speakers.
    source.connect(meter);
    source.connect(voice);
    voice.connect(ctx.destination);
    voice.connect(reverb);
    voice.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    reverb.connect(wet);
    delay.connect(wet);
    wet.connect(ctx.destination);

    const samples = new Uint8Array(meter.fftSize);
    const tick = () => {
      if (!graph) return;
      meter.getByteTimeDomainData(samples);
      let peak = 0;
      for (const v of samples) peak = Math.max(peak, Math.abs(v - 128) / 128);
      const level = Math.min(1, peak * 1.4);
      if (Math.abs(level - state.level) > 0.03) set({ level });
      graph.raf = requestAnimationFrame(tick);
    };
    graph = { ctx, stream, voice, wet, delay, feedback, meter, raf: 0 };
    apply();
    set({ on: true, starting: false });
    graph.raf = requestAnimationFrame(tick);
    // Labels are only given once the mic is allowed.
    void listDevices();
    for (const track of stream.getAudioTracks())
      track.addEventListener("ended", () => {
        stopKaraokeMic();
        set({ error: "The microphone was unplugged." });
      });
  } catch (e) {
    set({ starting: false, error: message(e) });
  }
}

export function stopKaraokeMic(): void {
  const g = graph;
  graph = null;
  if (g) {
    cancelAnimationFrame(g.raf);
    for (const track of g.stream.getTracks()) track.stop();
    void g.ctx.close().catch(() => undefined);
  }
  set({ on: false, starting: false, level: 0 });
}

export function setKaraokeVolume(volume: number) {
  set({ volume: Math.min(1.5, Math.max(0, volume)) });
  apply();
}

export function setKaraokeEcho(echo: Echo) {
  set({ echo });
  apply();
}

export function setKaraokeMuted(muted: boolean) {
  set({ muted });
  apply();
}

/** Switch microphones; restarts the mic if it's on. */
export async function setKaraokeDevice(deviceId: string) {
  const wasOn = state.on;
  set({ deviceId });
  if (wasOn) {
    stopKaraokeMic();
    await startKaraokeMic();
  }
}
