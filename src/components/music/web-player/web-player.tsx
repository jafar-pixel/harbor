import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
} from "react";
import {
  AudioWaveform,
  ChevronDown,
  Disc3,
  GripVertical,
  ListMusic,
  MicVocal,
  MonitorPlay,
  ListPlus,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { pushBackHandler } from "@/lib/back-intercept";
import { useT } from "@/lib/i18n";
import { isStudioDrag, readStudioDrag, STUDIO_DRAG_TYPE } from "@/lib/music/studio/drag";
import { trackFromDrag } from "@/lib/music/song-drag";
import {
  addToQueue,
  attachPlayer,
  clearUpNext,
  closePlayer,
  cycleRepeat,
  jumpTo,
  moveTrack,
  next,
  playerState,
  playNow,
  previous,
  removeAt,
  seek,
  setAutomix,
  setCrossfade,
  setPlayerFullScreen,
  setPlayerView,
  PLAYER_THEATER_EVENT,
  setSleepTimer,
  setVolume,
  toggleMute,
  togglePlay,
  toggleQueue,
  toggleShuffle,
  usePlayer,
  WHO_SINGS_EVENT,
  type PlayerState,
} from "@/lib/music/player/store";
import {
  AUDIO_QUALITIES,
  audioQuality,
  audioQualityLabel,
  setAudioQuality,
  setVideoQuality,
  subscribeVideoQuality,
  VIDEO_QUALITIES,
  videoQuality,
  videoQualityLabel,
} from "@/lib/music/player/quality";
import { SongSave } from "./song-save";
import { WhoSingsButton, WhoSingsCard } from "./who-sings";
import { KaraokeMicControls } from "@/components/music/karaoke/karaoke-mic-controls";
import "./web-player.css";

const time = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

const SOURCE_LABEL: Record<string, string> = {
  youtube: "YouTube",
  spotify: "Spotify",
  file: "Your files",
  jellyfin: "Jellyfin",
  song: "",
};

/**
 * The shared web player: a glass bar at the bottom of every screen while music plays, and a
 * full-screen Now Playing with the video, the controls and the queue. The two video decks live
 * in one stage element that moves between the bar and the full view without reloading.
 */
export function WebPlayer() {
  const t = useT();
  const player = usePlayer();
  const stage = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const track = player.queue[player.index] ?? null;
  const full = player.view === "full";
  // The video over the whole screen; Back or Escape returns to Now Playing.
  const [theater, setTheater] = useState(false);
  useEffect(() => {
    const open = () => setTheater(true);
    window.addEventListener(PLAYER_THEATER_EVENT, open);
    return () => window.removeEventListener(PLAYER_THEATER_EVENT, open);
  }, []);
  const showTheater = theater && full && !!track;
  useStageOverSlot(full && !!track && !theater, stage, slot, main);
  useEffect(() => {
    setPlayerFullScreen(showTheater);
    return () => setPlayerFullScreen(false);
  }, [showTheater]);
  // Full screen fills the screen whatever the app's size setting: that setting zooms the page
  // (#root), which shrank the video to a box in the middle with the page showing around it.
  useLayoutEffect(() => {
    const el = stage.current;
    if (!showTheater || !el) return;
    const rootZoom = parseFloat(document.getElementById("root")?.style.zoom || "") || 1;
    const style = el.style as CSSStyleDeclaration & { zoom?: string };
    style.zoom = rootZoom !== 1 ? String(1 / rootZoom) : "";
    return () => {
      style.zoom = "";
    };
  }, [showTheater]);
  useEffect(() => {
    if (!full) setTheater(false);
  }, [full]);

  useEffect(() => {
    if (stage.current) return attachPlayer(stage.current);
  }, []);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !theater) setPlayerView("mini");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full, theater]);

  const shown = !!track;
  const left = useLeftGutter(shown);
  return (
    <div
      className="wp-root"
      data-view={player.view}
      data-shown={shown ? "true" : "false"}
      data-theater={showTheater ? "true" : "false"}
      style={{ "--wp-left": `${left}px` } as CSSProperties}
    >
      {full && track && (
        <div className="wp-full" role="dialog" aria-label={t("Now playing")}>
          {track.art && <img className="wp-full-glow" src={track.art} alt="" aria-hidden="true" />}
          <button
            type="button"
            className="wp-icon wp-full-close"
            aria-label={t("Close full screen")}
            onClick={() => setPlayerView("mini")}
          >
            <ChevronDown size={26} />
          </button>
          <div className="wp-full-main" ref={main}>
            {/* The video's place (useStageOverSlot draws it exactly here). The cover shows only
                until the song starts; once it plays, only the video is seen. */}
            <div className="wp-full-stage-slot" ref={slot} aria-hidden="true">
              {track.art && !player.playing && player.position <= 0 && (
                <img src={track.art} alt="" />
              )}
            </div>
            <div className="wp-full-info">
              <div className="wp-full-titles">
                <p className="wp-eyebrow">
                  {[SOURCE_LABEL[track.source], player.context].filter(Boolean).join(" · ")}
                </p>
                <h2>{track.title}</h2>
                <p className="wp-artist">{track.artist}</p>
              </div>
              <div className="wp-full-side">
                <Meta track={track} />
                <SongSave track={track} />
                <WhoSingsButton track={track} />
                <button
                  type="button"
                  className="wp-chip"
                  aria-label={t("Watch full screen")}
                  onClick={() => setTheater(true)}
                >
                  <Maximize2 size={18} /> {t("Full screen")}
                </button>
              </div>
            </div>
            <Progress player={player} large />
            <div className="wp-full-controls">
              <Transport player={player} large />
              <Extras player={player} />
            </div>
          </div>
          <QueuePanel player={player} docked />
        </div>
      )}

      <div
        ref={stage}
        className="wp-stage"
        onClick={() => (full ? setTheater(true) : setPlayerView("full"))}
        aria-hidden="true"
      />

      {showTheater && <Theater player={player} onExit={() => setTheater(false)} />}

      {shown && !full && (
        <div className="wp-bar" role="region" aria-label={t("Music player")}>
          <button
            type="button"
            className="wp-bar-art"
            aria-label={t("Open Now Playing")}
            onClick={() => setPlayerView("full")}
          >
            {track.art ? <img src={track.art} alt="" /> : <ListMusic size={22} />}
          </button>
          <div className="wp-bar-titles">
            <span className="wp-bar-title">{track.title}</span>
            <span className="wp-bar-artist">
              {track.artist}
              {player.loading ? ` · ${t("Loading…")}` : ""}
            </span>
          </div>
          <div className="wp-bar-center">
            <Transport player={player} />
            <Progress player={player} />
          </div>
          <div className="wp-bar-right">
            <SongSave track={track} compact />
            <Volume player={player} />
            <button
              type="button"
              className="wp-icon"
              data-on={player.queueOpen}
              aria-label={t("Queue")}
              aria-pressed={player.queueOpen}
              onClick={() => toggleQueue()}
            >
              <ListMusic size={20} />
            </button>
            <button
              type="button"
              className="wp-icon"
              aria-label={t("Full screen")}
              onClick={() => setPlayerView("full")}
            >
              <Maximize2 size={18} />
            </button>
            <button
              type="button"
              className="wp-icon"
              aria-label={t("Stop and close the player")}
              onClick={closePlayer}
            >
              <X size={18} />
            </button>
          </div>
          {player.error && <p className="wp-bar-error">{player.error}</p>}
        </div>
      )}
      {shown && !full && player.queueOpen && <QueuePanel player={player} />}
      {!full && <DropPads />}
    </div>
  );
}

function queueIndexOfKey(key: string): number {
  return playerState().queue.findIndex((q) => q.key === key);
}

/**
 * While a song is dragged anywhere in Music, two pads drop in at the top of the screen: drop on
 * Play now to hear it at once, or on Add to queue to line it up (song-drag.ts).
 */
function DropPads() {
  const t = useT();
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState<"now" | "queue" | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 1400);
    return () => window.clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    let depth = 0;
    const enter = (e: globalThis.DragEvent) => {
      if (!e.dataTransfer?.types.includes(STUDIO_DRAG_TYPE)) return;
      depth += 1;
      setDragging(true);
    };
    const leave = (e: globalThis.DragEvent) => {
      if (!e.dataTransfer?.types.includes(STUDIO_DRAG_TYPE)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const end = () => {
      depth = 0;
      setDragging(false);
      setOver(null);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragend", end);
      window.removeEventListener("drop", end);
    };
  }, []);

  if (flash && !dragging)
    return (
      <div className="wp-drops" role="status">
        <div className="wp-drop wp-drop-done">{flash}</div>
      </div>
    );
  if (!dragging) return null;
  const pad = (id: "now" | "queue", label: string, icon: ReactNode) => (
    <div
      className="wp-drop"
      data-over={over === id}
      onDragOver={(e) => {
        if (!isStudioDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setOver(id);
      }}
      onDragLeave={() => setOver((o) => (o === id ? null : o))}
      onDrop={(e) => {
        if (!isStudioDrag(e)) return;
        e.preventDefault();
        const drag = readStudioDrag(e);
        const track = drag ? trackFromDrag(drag) : null;
        if (!track) return;
        if (id === "now") playNow(track);
        else addToQueue([track]);
        setFlash(id === "now" ? `${t("Playing now")} ✓` : `${t("Added to queue")} ✓`);
      }}
    >
      {icon}
      <span>{label}</span>
    </div>
  );
  return (
    <div className="wp-drops" role="group" aria-label={t("Drop a song")}>
      {pad("now", t("Play now"), <Play size={22} />)}
      {pad("queue", t("Add to queue"), <ListPlus size={22} />)}
    </div>
  );
}

/**
 * Full screen keeps the video decks in their own fixed element (moving an embed reloads it), so
 * it is placed over its slot in the Now Playing column by measuring the slot: the column scrolls,
 * and the app's size setting zooms the page, so fixed numbers in CSS drift off it and the video
 * covered the title. Rects are converted to the stage's own CSS pixels through its current box,
 * which holds under zoom and transforms alike.
 */
function useStageOverSlot(
  active: boolean,
  stageRef: { current: HTMLDivElement | null },
  slotRef: { current: HTMLDivElement | null },
  mainRef: { current: HTMLDivElement | null },
) {
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const slot = slotRef.current;
    const main = mainRef.current;
    if (!active || !stage || !slot) return;
    // The app's size setting zooms the page (#root). Some engines (iPhone, older Android
    // WebViews) enlarge an embed's box but not the page inside it, so YouTube's player filled 90%
    // of its box, in the top-left corner. Full screen cancels the zoom on the stage itself, so the
    // box and the page inside it always agree; the placement below is measured, so it still lands
    // exactly on the slot.
    const rootZoom = parseFloat(document.getElementById("root")?.style.zoom || "") || 1;
    const stageStyle = stage.style as CSSStyleDeclaration & { zoom?: string };
    if (rootZoom !== 1) stageStyle.zoom = String(1 / rootZoom);
    let frame = 0;
    let tries = 0;
    const place = () => {
      frame = 0;
      const box = stage.getBoundingClientRect();
      const to = slot.getBoundingClientRect();
      const style = stage.style;
      const setW = parseFloat(style.getPropertyValue("--wp-full-w"));
      const moving = typeof stage.getAnimations === "function" && stage.getAnimations().length > 0;
      // Screen pixels per CSS pixel of the stage. Under the app's size setting (CSS zoom on the
      // page) Chrome and Safari report sizes differently, so once the stage has been placed this
      // is measured from where it actually landed rather than worked out; on an iPhone the
      // worked-out value drew the video at 80% of its place, in its top-left corner.
      let k: number;
      let x: number;
      let y: number;
      if (setW > 0 && box.width > 0 && !moving) {
        k = box.width / setW;
        x = parseFloat(style.getPropertyValue("--wp-full-x")) + (to.left - box.left) / k;
        y = parseFloat(style.getPropertyValue("--wp-full-y")) + (to.top - box.top) / k;
      } else {
        const css = getComputedStyle(stage);
        const width = parseFloat(css.width);
        k = width > 0 && box.width > 0 ? box.width / width : 1;
        const originX = box.left - (parseFloat(css.left) || 0) * k;
        const originY = box.top - (parseFloat(css.top) || 0) * k;
        x = (to.left - originX) / k;
        y = (to.top - originY) / k;
      }
      if (!Number.isFinite(x) || !Number.isFinite(y) || !(k > 0)) return;
      style.setProperty("--wp-full-x", `${x}px`);
      style.setProperty("--wp-full-y", `${y}px`);
      style.setProperty("--wp-full-w", `${to.width / k}px`);
      style.setProperty("--wp-full-h", `${to.height / k}px`);
      // The column scrolls inside its own box (below the close button): the video is cut at
      // the box's edges, exactly where the cover under it is cut.
      const area = main?.getBoundingClientRect();
      const top = area ? Math.max(0, area.top - to.top) / k : 0;
      const bottom = area ? Math.max(0, to.bottom - area.bottom) / k : 0;
      style.clipPath = top > 0 || bottom > 0 ? `inset(${top}px 0 ${bottom}px 0)` : "";
      // Check where it landed and correct, a few times at most.
      const off =
        Math.abs(to.left - box.left) > 1 ||
        Math.abs(to.top - box.top) > 1 ||
        Math.abs(to.width - box.width) > 1;
      if (off && !moving && tries < 3) {
        tries += 1;
        schedule();
      } else if (!off) tries = 0;
    };
    function schedule() {
      if (!frame) frame = requestAnimationFrame(place);
    }
    const reschedule = () => {
      tries = 0;
      schedule();
    };
    place();
    const ro = new ResizeObserver(reschedule);
    ro.observe(slot);
    main?.addEventListener("scroll", reschedule, { passive: true });
    window.addEventListener("resize", reschedule);
    // The stage slides in from the bar; measure again once it has arrived.
    stage.addEventListener("transitionend", reschedule);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      main?.removeEventListener("scroll", reschedule);
      window.removeEventListener("resize", reschedule);
      stage.removeEventListener("transitionend", reschedule);
      for (const name of ["--wp-full-x", "--wp-full-y", "--wp-full-w", "--wp-full-h"])
        stage.style.removeProperty(name);
      stage.style.clipPath = "";
      stageStyle.zoom = "";
    };
  }, [active, stageRef, slotRef, mainRef]);
}

/**
 * The width of a side menu along the left edge (the desktop layout's sidebar), so the bar
 * centres in the space beside it instead of covering it.
 */
function useLeftGutter(active: boolean): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!active) return;
    const measure = () => {
      let edge = 0;
      for (const el of document.elementsFromPoint(24, window.innerHeight - 60)) {
        if (el.closest(".wp-root")) continue;
        const r = el.getBoundingClientRect();
        if (
          r.left <= 24 &&
          r.width < window.innerWidth * 0.4 &&
          r.height > window.innerHeight * 0.6
        )
          edge = Math.max(edge, r.right);
      }
      setLeft(Math.round(edge));
    };
    measure();
    const id = window.setInterval(measure, 2000);
    window.addEventListener("resize", measure);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("resize", measure);
    };
  }, [active]);
  return left;
}

/**
 * The video over the whole screen. The controls show on any key, click or move and fade after a
 * few quiet seconds, like the movie player; Back or Escape returns to Now Playing.
 */
function Theater({ player, onExit }: { player: PlayerState; onExit: () => void }) {
  const t = useT();
  const [awake, setAwake] = useState(true);
  // The drop-down under the top bar: Up next, or Who's singing?
  const [panel, setPanel] = useState<"queue" | "who" | null>(null);
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const togglePanel = (p: "queue" | "who") => setPanel((cur) => (cur === p ? null : p));
  // Back or Escape closes the drop-down first, then the full screen. One press reaches this up to
  // three times (this view's Escape listener, the app's Back key, and the app's Back again about
  // 0.4 s later), so the press that closed the drop-down mustn't also leave the full screen.
  const closedAt = useRef(0);
  const exit = useRef(onExit);
  exit.current = () => {
    if (panelRef.current) {
      panelRef.current = null;
      closedAt.current = performance.now();
      setPanel(null);
      return;
    }
    if (performance.now() - closedAt.current < 800) return;
    onExit();
  };
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ask = () => setPanel("who");
    window.addEventListener(WHO_SINGS_EVENT, ask);
    return () => window.removeEventListener(WHO_SINGS_EVENT, ask);
  }, []);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setAwake(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAwake(false), 3500);
    };
    const removeBack = pushBackHandler(() => {
      exit.current();
      return true;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        exit.current();
        return;
      }
      wake();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    wake();
    requestAnimationFrame(() =>
      ref.current?.querySelector<HTMLElement>(".wp-play")?.focus({ preventScroll: true }),
    );
    // The browser's own full screen too, where the app runs in a tab.
    const web = !("__TAURI_INTERNALS__" in window) && !document.fullscreenElement;
    if (web) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    return () => {
      window.clearTimeout(timer);
      removeBack();
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      if (web && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);
  const track = player.queue[player.index];
  return (
    <div
      ref={ref}
      className="wp-theater"
      data-awake={awake || panel ? "true" : "false"}
      role="dialog"
      aria-label={t("Full screen video")}
    >
      <div className="wp-theater-top">
        <div className="wp-theater-titles">
          <p className="wp-theater-title">{track?.title}</p>
          <p className="wp-theater-artist">{track?.artist}</p>
        </div>
        <div className="wp-theater-actions">
          <button
            type="button"
            className="wp-chip"
            data-on={panel === "who"}
            aria-pressed={panel === "who"}
            aria-label={t("Who's singing?")}
            onClick={() => togglePanel("who")}
          >
            <MicVocal size={18} /> {t("Who's singing?")}
          </button>
          <button
            type="button"
            className="wp-chip"
            data-on={panel === "queue"}
            aria-pressed={panel === "queue"}
            aria-label={t("Up next")}
            onClick={() => togglePanel("queue")}
          >
            <ListMusic size={18} /> {t("Up next")}
          </button>
          <TheaterQuality />
          <button
            type="button"
            className="wp-icon"
            aria-label={t("Exit full screen")}
            onClick={onExit}
          >
            <Minimize2 size={24} />
          </button>
        </div>
      </div>
      <div className="wp-theater-bottom">
        <Progress player={player} large />
        <div className="wp-theater-row">
          <div>
            <KaraokeMicControls compact />
          </div>
          <Transport player={player} large />
          {track ? <SongSave track={track} compact /> : <span />}
        </div>
      </div>
      {panel === "queue" && (
        <div className="wp-theater-queue">
          <QueuePanel player={player} docked />
        </div>
      )}
      {panel === "who" && track && (
        <div className="wp-theater-queue wp-theater-who">
          <WhoSingsCard track={track} onClose={() => setPanel(null)} />
        </div>
      )}
    </div>
  );
}

function Meta({ track }: { track: NonNullable<PlayerState["queue"][number]> }) {
  const t = useT();
  if (!track.bpm && !track.camelot) return null;
  return (
    <dl className="wp-meta">
      {track.bpm ? (
        <div>
          <dt>{t("BPM")}</dt>
          <dd>{Math.round(track.bpm)}</dd>
        </div>
      ) : null}
      {track.camelot ? (
        <div>
          <dt>{t("Key")}</dt>
          <dd>{track.camelot}</dd>
        </div>
      ) : null}
    </dl>
  );
}

function Transport({ player, large = false }: { player: PlayerState; large?: boolean }) {
  const t = useT();
  const size = large ? 26 : 18;
  return (
    <div className="wp-transport" data-large={large}>
      <button
        type="button"
        className="wp-icon"
        data-on={player.shuffle}
        aria-pressed={player.shuffle}
        aria-label={t("Shuffle")}
        onClick={toggleShuffle}
      >
        <Shuffle size={size - 2} />
      </button>
      <button type="button" className="wp-icon" aria-label={t("Previous")} onClick={previous}>
        <SkipBack size={size} />
      </button>
      <button
        type="button"
        className="wp-play"
        aria-label={player.playing ? t("Pause") : t("Play")}
        onClick={togglePlay}
      >
        {player.playing ? <Pause size={size + 2} /> : <Play size={size + 2} />}
      </button>
      <button type="button" className="wp-icon" aria-label={t("Next")} onClick={next}>
        <SkipForward size={size} />
      </button>
      <button
        type="button"
        className="wp-icon"
        data-on={player.repeat !== "off"}
        aria-label={
          player.repeat === "one"
            ? t("Repeat this song")
            : player.repeat === "all"
              ? t("Repeat all")
              : t("Repeat off")
        }
        onClick={cycleRepeat}
      >
        {player.repeat === "one" ? <Repeat1 size={size - 2} /> : <Repeat size={size - 2} />}
      </button>
    </div>
  );
}

function Progress({ player, large = false }: { player: PlayerState; large?: boolean }) {
  const t = useT();
  const [drag, setDrag] = useState<number | null>(null);
  const value = drag ?? player.position;
  const max = Math.max(1, player.duration);
  return (
    <div className="wp-progress" data-large={large}>
      <span>{time(value)}</span>
      <input
        type="range"
        min={0}
        max={max}
        step={0.5}
        value={Math.min(value, max)}
        aria-label={t("Seek")}
        style={{ "--fill": `${(Math.min(value, max) / max) * 100}%` } as CSSProperties}
        onChange={(e) => setDrag(Number(e.target.value))}
        onPointerUp={() => {
          if (drag !== null) seek(drag);
          setDrag(null);
        }}
        onKeyUp={() => {
          if (drag !== null) seek(drag);
          setDrag(null);
        }}
      />
      <span>{player.duration ? `-${time(player.duration - value)}` : "--:--"}</span>
    </div>
  );
}

function Volume({ player }: { player: PlayerState }) {
  const t = useT();
  const v = player.muted ? 0 : player.volume;
  return (
    <div className="wp-volume">
      <button
        type="button"
        className="wp-icon"
        aria-label={player.muted ? t("Unmute") : t("Mute")}
        onClick={toggleMute}
      >
        {v === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        value={v}
        aria-label={t("Volume")}
        style={{ "--fill": `${v}%` } as CSSProperties}
        onChange={(e) => setVolume(Number(e.target.value))}
      />
    </div>
  );
}

const SLEEP_CHOICES: { label: string; value: number | "song" | null }[] = [
  { label: "Off", value: null },
  { label: "15 min", value: 15 },
  { label: "30 min", value: 30 },
  { label: "45 min", value: 45 },
  { label: "1 hour", value: 60 },
  { label: "End of song", value: "song" },
];

function useMusicQuality() {
  const [quality, setQuality] = useState(() => ({ video: videoQuality(), audio: audioQuality() }));
  useEffect(
    () => subscribeVideoQuality(() => setQuality({ video: videoQuality(), audio: audioQuality() })),
    [],
  );
  return quality;
}

/** Full screen's quality button: each press moves to the next choice (Auto, 1080p, 4K). */
function TheaterQuality() {
  const t = useT();
  const { video } = useMusicQuality();
  const next = VIDEO_QUALITIES[(VIDEO_QUALITIES.indexOf(video) + 1) % VIDEO_QUALITIES.length];
  return (
    <button
      type="button"
      className="wp-chip"
      data-on={video !== "auto"}
      aria-label={`${t("Quality")}: ${t(videoQualityLabel(video))}`}
      title={t("Change video quality")}
      onClick={() => setVideoQuality(next)}
    >
      <MonitorPlay size={18} /> {t(videoQualityLabel(video))}
    </button>
  );
}

function Extras({ player }: { player: PlayerState }) {
  const t = useT();
  const [menu, setMenu] = useState<"sleep" | "fade" | "quality" | null>(null);
  const quality = useMusicQuality();
  const sleeping = player.sleepAt !== null || player.sleepAfterSong;
  const left = player.sleepAt ? Math.max(0, Math.ceil((player.sleepAt - Date.now()) / 60_000)) : 0;
  return (
    <div className="wp-extras">
      <Volume player={player} />
      <div className="wp-menu-wrap">
        <button
          type="button"
          className="wp-chip"
          data-on={player.crossfade > 0}
          aria-expanded={menu === "fade"}
          onClick={() => setMenu(menu === "fade" ? null : "fade")}
        >
          <AudioWaveform size={16} />
          {player.crossfade > 0 ? `${t("Crossfade")} ${player.crossfade}s` : t("No crossfade")}
        </button>
        {menu === "fade" && (
          <div className="wp-menu" role="group" aria-label={t("Crossfade")}>
            <label className="wp-menu-range">
              <span>
                {t("Crossfade")}: {player.crossfade}s
              </span>
              <input
                type="range"
                min={0}
                max={12}
                value={player.crossfade}
                style={{ "--fill": `${(player.crossfade / 12) * 100}%` } as CSSProperties}
                onChange={(e) => setCrossfade(Number(e.target.value))}
              />
            </label>
          </div>
        )}
      </div>
      <div className="wp-menu-wrap">
        <button
          type="button"
          className="wp-chip"
          data-on={quality.video !== "auto"}
          aria-expanded={menu === "quality"}
          onClick={() => setMenu(menu === "quality" ? null : "quality")}
        >
          <MonitorPlay size={16} />
          {t("Quality")} {videoQualityLabel(quality.video)}
        </button>
        {menu === "quality" && (
          <div className="wp-menu" role="group" aria-label={t("Quality")}>
            <p className="wp-menu-head">{t("Video in full screen")}</p>
            {VIDEO_QUALITIES.map((q) => (
              <button
                key={q}
                type="button"
                role="menuitemradio"
                aria-checked={quality.video === q}
                data-on={quality.video === q}
                onClick={() => setVideoQuality(q)}
              >
                {t(videoQualityLabel(q))}
              </button>
            ))}
            <p className="wp-menu-head">{t("Sound from Jellyfin")}</p>
            {AUDIO_QUALITIES.map((q) => (
              <button
                key={q}
                type="button"
                role="menuitemradio"
                aria-checked={quality.audio === q}
                data-on={quality.audio === q}
                onClick={() => setAudioQuality(q)}
              >
                {t(audioQualityLabel(q))}
              </button>
            ))}
            <p className="wp-menu-note">
              {t("4K plays when the video has it. YouTube's sound follows the video quality.")}
            </p>
          </div>
        )}
      </div>
      {/* DJ mixing: each change on a phrase, in the style that suits the two songs (blend, cut,
          beat chop, fade down), with what's coming ordered so keys and tempos flow. */}
      <button
        type="button"
        className="wp-chip"
        data-on={player.automix}
        aria-pressed={player.automix}
        title={t("Mix like a DJ: changes on the phrase, matched keys and tempos")}
        onClick={() => setAutomix(!player.automix)}
      >
        <Disc3 size={16} />
        {player.automix ? t("DJ mix on") : t("DJ mix")}
      </button>
      <div className="wp-menu-wrap">
        <button
          type="button"
          className="wp-chip"
          data-on={sleeping}
          aria-expanded={menu === "sleep"}
          onClick={() => setMenu(menu === "sleep" ? null : "sleep")}
        >
          <Moon size={16} />
          {player.sleepAfterSong
            ? t("Stops after this song")
            : player.sleepAt
              ? `${t("Sleep in")} ${left} min`
              : t("Sleep timer")}
        </button>
        {menu === "sleep" && (
          <div className="wp-menu" role="menu" aria-label={t("Sleep timer")}>
            {SLEEP_CHOICES.map((c) => (
              <button
                key={c.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setSleepTimer(c.value);
                  setMenu(null);
                }}
              >
                {t(c.label)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function QueuePanel({ player, docked = false }: { player: PlayerState; docked?: boolean }) {
  const t = useT();
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const upNext = player.queue.length - player.index - 1;
  // A row dragged within the queue moves; a song dragged in from elsewhere in Music lands here.
  const drop = (e: DragEvent, to: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragFrom !== null) moveTrack(dragFrom, to);
    else if (isStudioDrag(e)) {
      const drag = readStudioDrag(e);
      const track = drag ? trackFromDrag(drag) : null;
      if (track) {
        const at = player.queue.length;
        addToQueue([track]);
        if (to < at) moveTrack(at, to);
      }
    }
    setDragFrom(null);
  };
  // The row slides out before it goes.
  const remove = (key: string) => {
    setLeaving(key);
    window.setTimeout(() => {
      const i = queueIndexOfKey(key);
      if (i >= 0) removeAt(i);
      setLeaving(null);
    }, 180);
  };
  return (
    <aside className="wp-queue" data-docked={docked} aria-label={t("Queue")}>
      <header>
        <div>
          <h3>{t("Up next")}</h3>
          <span>
            {upNext > 0 ? `${upNext} ${upNext === 1 ? t("song") : t("songs")}` : t("Nothing next")}
            {player.context ? ` · ${player.context}` : ""}
          </span>
        </div>
        <div className="wp-queue-actions">
          {upNext > 0 && (
            <button type="button" className="wp-chip" onClick={clearUpNext}>
              {t("Clear")}
            </button>
          )}
          {!docked && (
            <button
              type="button"
              className="wp-icon"
              aria-label={t("Close queue")}
              onClick={() => toggleQueue(false)}
            >
              <X size={18} />
            </button>
          )}
        </div>
      </header>
      <ol
        onDragOver={(e) => {
          if (dragFrom !== null || isStudioDrag(e)) e.preventDefault();
        }}
        onDrop={(e) => drop(e, player.queue.length)}
      >
        {player.queue.map((item, i) => (
          <li
            key={item.key}
            data-current={i === player.index}
            data-played={i < player.index}
            data-leaving={leaving === item.key || undefined}
            draggable
            onDragStart={() => setDragFrom(i)}
            onDragEnd={() => setDragFrom(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => drop(e, i)}
          >
            <GripVertical size={16} className="wp-grip" aria-hidden="true" />
            <button type="button" className="wp-queue-song" onClick={() => jumpTo(i)}>
              {item.art ? <img src={item.art} alt="" /> : <span className="wp-queue-noart" />}
              <span className="wp-queue-text">
                <span className="wp-queue-title">{item.title}</span>
                <span className="wp-queue-artist">
                  {item.artist}
                  {SOURCE_LABEL[item.source] ? ` · ${SOURCE_LABEL[item.source]}` : ""}
                </span>
              </span>
              {item.bpm ? <span className="wp-queue-bpm">{Math.round(item.bpm)} BPM</span> : null}
            </button>
            <button
              type="button"
              className="wp-icon"
              aria-label={`${t("Remove")} ${item.title}`}
              onClick={() => remove(item.key)}
            >
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}
