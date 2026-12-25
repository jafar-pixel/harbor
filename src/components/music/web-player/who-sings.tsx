import { useEffect, useState } from "react";
import { MicVocal, X } from "lucide-react";
import { pushBackHandler } from "@/lib/back-intercept";
import { useT } from "@/lib/i18n";
import { WHO_SINGS_EVENT } from "@/lib/music/player/store";
import type { PlayerTrack } from "@/lib/music/player/types";
import { songAbout, type SongAbout } from "@/lib/song-id-server";

type State = { status: "loading" } | { status: "done"; about: SongAbout } | { status: "error" };

function useSongAbout(track: PlayerTrack): State {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    let live = true;
    setState({ status: "loading" });
    songAbout(track.title, track.artist)
      .then((about) => live && setState({ status: "done", about }))
      .catch(() => live && setState({ status: "error" }));
    return () => {
      live = false;
    };
  }, [track.title, track.artist]);
  return state;
}

/** Who sings the song playing now: artist, singers, featured artists and a line about it. */
export function WhoSingsCard({ track, onClose }: { track: PlayerTrack; onClose: () => void }) {
  const t = useT();
  const state = useSongAbout(track);
  const about = state.status === "done" ? state.about : null;
  const known = !!about && about.sure && (about.artist || about.singers.length > 0);
  const others = about ? about.singers.filter((s) => s !== about.artist) : [];
  return (
    <div className="wp-who" role="dialog" aria-label={t("Who's singing?")}>
      <div className="wp-picker-head">
        <strong>{t("Who's singing?")}</strong>
        <button type="button" className="wp-icon" aria-label={t("Close")} onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      {state.status === "loading" && <p className="wp-who-note">{t("Looking it up…")}</p>}
      {state.status === "error" && (
        <p className="wp-who-note">{t("Couldn't look that up. Try again in a moment.")}</p>
      )}
      {about && !known && <p className="wp-who-note">{t("Not sure who sings this one.")}</p>}
      {about && known && (
        <>
          <p className="wp-who-artist">{about.artist || about.singers[0]}</p>
          {about.title && <p className="wp-who-song">{about.title}</p>}
          {others.length > 0 && (
            <p className="wp-who-line">
              <span>{t("Also singing")}</span> {others.join(", ")}
            </p>
          )}
          {about.featured.length > 0 && (
            <p className="wp-who-line">
              <span>{t("Featuring")}</span> {about.featured.join(", ")}
            </p>
          )}
          {about.note && <p className="wp-who-note">{about.note}</p>}
        </>
      )}
    </div>
  );
}

/**
 * The "Who's singing?" chip in Now Playing, with its card above it. Back or Escape closes the
 * card, not the player behind it. In full screen the card is one of the theater's panels instead.
 */
export function WhoSingsButton({ track }: { track: PlayerTrack }) {
  const t = useT();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // In full screen the theater shows the card instead.
    const ask = () => {
      if (!document.querySelector(".wp-theater")) setOpen(true);
    };
    window.addEventListener(WHO_SINGS_EVENT, ask);
    return () => window.removeEventListener(WHO_SINGS_EVENT, ask);
  }, []);

  useEffect(() => {
    if (!open) return;
    const removeBack = pushBackHandler(() => {
      setOpen(false);
      return true;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      removeBack();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div className="wp-save">
      <button
        type="button"
        className="wp-chip"
        data-on={open}
        aria-pressed={open}
        aria-label={t("Who's singing?")}
        onClick={() => setOpen((o) => !o)}
      >
        <MicVocal size={18} /> {t("Who's singing?")}
      </button>
      {open && (
        <div className="wp-who-pop">
          <WhoSingsCard track={track} onClose={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
