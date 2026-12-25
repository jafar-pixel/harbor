import { useEffect, useRef, useState } from "react";
import { Check, Heart, ListPlus, Plus, X } from "lucide-react";
import { pushBackHandler } from "@/lib/back-intercept";
import { useT } from "@/lib/i18n";
import { setPlayerView } from "@/lib/music/player/store";
import type { PlayerTrack } from "@/lib/music/player/types";
import { youtubePlaylists, type YouTubePlaylist } from "@/lib/music/youtube-web/api";
import { askYouTubeSignIn, useYouTubeWeb, youtubeCanEdit } from "@/lib/music/youtube-web/auth";
import {
  addYouTubeVideo,
  createYouTubePlaylist,
  rateYouTubeVideo,
  youtubeVideoLiked,
} from "@/lib/music/youtube-web/edit";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Likes the player has made or read, so moving between songs doesn't ask YouTube again. */
const liked = new Map<string, boolean>();

/**
 * Like and Add to playlist for whatever is playing, wherever it was started (Discover, Tiny
 * Desk, search, radio): both save to the listener's own YouTube, so they show on YouTube Music
 * too. Without a sign in that allows changes, either opens Music's sign in.
 */
export function SongSave({ track, compact = false }: { track: PlayerTrack; compact?: boolean }) {
  const t = useT();
  const youtube = useYouTubeWeb();
  const videoId = track.videoId ?? null;
  const ready = youtube.connected && youtubeCanEdit();
  const [isLiked, setLiked] = useState(() => (videoId ? (liked.get(videoId) ?? false) : false));
  const [picker, setPicker] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    setPicker(false);
    setNote(null);
    if (!videoId) return;
    const known = liked.get(videoId);
    setLiked(known ?? false);
    if (known !== undefined || !ready) return;
    let live = true;
    youtubeVideoLiked(videoId)
      .then((on) => {
        liked.set(videoId, on);
        if (live) setLiked(on);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [videoId, ready]);

  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), 3500);
    return () => window.clearTimeout(id);
  }, [note]);

  if (!videoId) return null;

  const needSignIn = () => {
    if (ready) return false;
    setPlayerView("mini");
    askYouTubeSignIn();
    return true;
  };

  const toggleLike = () => {
    if (needSignIn()) return;
    const next = !isLiked;
    setLiked(next);
    liked.set(videoId, next);
    rateYouTubeVideo(videoId, next)
      .then(() =>
        setNote(next ? t("Added to your Liked songs") : t("Removed from your Liked songs")),
      )
      .catch((e: unknown) => {
        setLiked(!next);
        liked.set(videoId, !next);
        setNote(message(e));
      });
  };

  const openPicker = () => {
    if (needSignIn()) return;
    setPicker(true);
  };

  return (
    <div className="wp-save" data-compact={compact}>
      <button
        type="button"
        className={compact ? "wp-icon" : "wp-chip"}
        data-on={isLiked}
        aria-pressed={isLiked}
        aria-label={isLiked ? t("Unlike") : t("Like")}
        onClick={toggleLike}
      >
        <Heart size={18} fill={isLiked ? "currentColor" : "none"} />
        {!compact && (isLiked ? t("Liked") : t("Like"))}
      </button>
      <button
        type="button"
        className={compact ? "wp-icon" : "wp-chip"}
        aria-label={t("Add to playlist")}
        aria-haspopup="dialog"
        onClick={openPicker}
      >
        <ListPlus size={18} />
        {!compact && t("Add to playlist")}
      </button>
      {note && (
        <p className="wp-save-note" role="status">
          {note}
        </p>
      )}
      {picker && (
        <PlaylistPicker
          videoId={videoId}
          onClose={() => setPicker(false)}
          onDone={(name) => {
            setPicker(false);
            setNote(t("Added to {name}", { name }));
          }}
        />
      )}
    </div>
  );
}

let playlists: Promise<YouTubePlaylist[]> | null = null;

function PlaylistPicker({
  videoId,
  onClose,
  onDone,
}: {
  videoId: string;
  onClose: () => void;
  onDone: (name: string) => void;
}) {
  const t = useT();
  const [list, setList] = useState<YouTubePlaylist[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    playlists ??= youtubePlaylists().catch((e: unknown) => {
      playlists = null;
      throw e;
    });
    playlists.then((l) => live && setList(l)).catch((e: unknown) => live && setError(message(e)));
    return () => {
      live = false;
    };
  }, []);

  // Focus the first choice once the list is there, for the remote.
  useEffect(() => {
    if (list) box.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [list]);

  // Back (remote) or Escape closes the picker, not the player behind it.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const removeBack = pushBackHandler(() => {
      close.current();
      return true;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      removeBack();
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  const add = (p: YouTubePlaylist) => {
    setBusy(p.id);
    setError(null);
    addYouTubeVideo(p.id, videoId)
      .then(() => {
        playlists = null;
        onDone(p.name);
      })
      .catch((e: unknown) => setError(message(e)))
      .finally(() => setBusy(null));
  };

  const create = () => {
    const title = name.trim();
    if (!title) return;
    setBusy("new");
    setError(null);
    createYouTubePlaylist(title)
      .then((p) => addYouTubeVideo(p.id, videoId).then(() => p))
      .then((p) => {
        playlists = null;
        onDone(p.name);
      })
      .catch((e: unknown) => setError(message(e)))
      .finally(() => setBusy(null));
  };

  return (
    <div className="wp-picker" role="dialog" aria-label={t("Add to playlist")} ref={box}>
      <div className="wp-picker-head">
        <strong>{t("Add to playlist")}</strong>
        <button type="button" className="wp-icon" aria-label={t("Close")} onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      {naming ? (
        <form
          className="wp-picker-new"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("Playlist name")}
            aria-label={t("Playlist name")}
            autoComplete="off"
          />
          <button type="submit" className="wp-chip" disabled={!name.trim() || busy === "new"}>
            <Check size={16} /> {t("Create")}
          </button>
        </form>
      ) : (
        <button type="button" className="wp-picker-row is-new" onClick={() => setNaming(true)}>
          <Plus size={18} /> {t("New playlist")}
        </button>
      )}
      {list === null && !error && <p className="wp-picker-muted">{t("Loading your playlists…")}</p>}
      <div className="wp-picker-list">
        {(list ?? []).map((p) => (
          <button
            key={p.id}
            type="button"
            className="wp-picker-row"
            disabled={busy !== null}
            onClick={() => add(p)}
          >
            {p.image ? <img src={p.image} alt="" /> : <ListPlus size={18} />}
            <span>{p.name}</span>
            <span className="wp-picker-muted">
              {busy === p.id ? t("Adding…") : t("{n} songs", { n: p.count })}
            </span>
          </button>
        ))}
      </div>
      {error && <p className="wp-picker-error">{error}</p>}
    </div>
  );
}
