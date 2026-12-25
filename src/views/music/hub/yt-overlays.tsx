import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Mic, Plus, X } from "lucide-react";
import { pushBackHandler } from "@/lib/back-intercept";
import { useT } from "@/lib/i18n";
import { startTyping, usingPointer, VOICE_SEARCH_EVENT } from "@/lib/keyboard-navigation";
import {
  MAX_STATION_STYLES,
  MUSIC_STYLES,
  stationName,
  toggleStationStyle,
  type Station,
} from "@/lib/music/hub/styles";
import { startTvVoiceSearch, tvVoiceSearchAvailable } from "@/lib/tv-keyboard";
import { QR_DARK, QR_LIGHT, buildHandoffQr } from "@/lib/tv-handoff/handoff-qr";
import { cachedSearch, songArt } from "./yt-search";

/**
 * A full-screen layer of the Music hub: the remote stays inside it, and Back or Escape closes
 * it before anything behind it.
 */
function Layer({
  label,
  onClose,
  className,
  children,
}: {
  label: string;
  onClose: () => void;
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const removeBack = pushBackHandler(() => {
      close.current();
      return true;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener("keydown", onKey, true);
    const prev = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() =>
      ref.current?.querySelector<HTMLElement>("[data-ym-first]")?.focus({ preventScroll: true }),
    );
    return () => {
      removeBack();
      window.removeEventListener("keydown", onKey, true);
      if (prev?.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div
      ref={ref}
      className={`ym-layer ${className}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-tv-focus-scope="true"
    >
      {/* The app's glass style covers every dialog's own background; this one stays solid. */}
      <div className="ym-layer-bg" aria-hidden="true" />
      {children}
    </div>,
    document.body,
  );
}

/**
 * The sign-in screen for YouTube Music subscribers: their music behind a wall of album art.
 * Optional: browsing without signing in plays charts, styles and radio all the same.
 */
/** Literal black on white: a phone camera reads contrast, not the theme. */
function PairQr({ url }: { url: string }) {
  const qr = useMemo(() => buildHandoffQr(url), [url]);
  if (!qr) return null;
  return (
    <svg viewBox={qr.viewBox} shapeRendering="crispEdges" role="img" aria-hidden="true">
      <rect width={qr.extent} height={qr.extent} rx={1.5} fill={QR_LIGHT} />
      <path d={qr.path} fill={QR_DARK} />
    </svg>
  );
}

export function YouTubeSignIn({
  art,
  error,
  pairing,
  pairError,
  profileName,
  onSignIn,
  onClose,
}: {
  art: string[];
  error: string | null;
  /** The QR for signing in on a phone, when the account can keep the sign in. */
  pairing: { url: string } | null;
  pairError: string | null;
  profileName: string;
  onSignIn: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const wall = art.length ? Array.from({ length: 40 }, (_, i) => art[(i * 7) % art.length]) : [];
  return (
    <Layer label={t("Sign in to YouTube Music")} onClose={onClose} className="ym-signin">
      <div className="ym-wall" aria-hidden="true">
        {wall.map((src, i) => (
          <span key={i} style={{ backgroundImage: `url("${src}")` }} />
        ))}
      </div>
      <div className="ym-signin-card">
        <p className="ym-kicker">
          <span className="ym-yt-dot" aria-hidden="true" />
          {t("For YouTube Music subscribers")}
        </p>
        <h2>{t("Bring your music to JL Media Vision")}</h2>
        <p className="ym-signin-copy">
          {t(
            "Your playlists, liked songs, saved albums and the artists you follow, ready to play here.",
          )}
        </p>
        {error && <p className="ym-error">{error}</p>}
        <div className="ym-signin-actions">
          <button type="button" className="ym-primary" data-ym-first onClick={onSignIn}>
            {t("Sign in with Google")}
          </button>
          <button type="button" className="ym-secondary" onClick={onClose}>
            {t("Browse without signing in")}
          </button>
        </div>
        <p className="ym-signin-note">
          {t("No subscription? You can still search, browse styles and play radio.")}
        </p>
        {pairing && (
          <div className="ym-pair">
            <div className="ym-pair-qr">
              <PairQr url={pairing.url} />
            </div>
            <div className="ym-pair-copy">
              <h3>{t("Sign in on your phone")}</h3>
              <p>
                {profileName
                  ? t(
                      "Scan with your phone's camera and choose your own Google account. It connects {name}'s profile.",
                      { name: profileName },
                    )
                  : t("Scan with your phone's camera and choose your own Google account.")}
              </p>
              {pairError ? (
                <p className="ym-error">{pairError}</p>
              ) : (
                <p className="ym-pair-wait">{t("Waiting for your phone…")}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </Layer>
  );
}

// Jazz, R&B, Soul, Reggae, Gospel, Afrobeats: neighbours never share a colour while photos load.
const FACE_COLORS = [2, 1, 4, 6, 3, 7];

/** A chosen artist as a round photo from their music; selecting it takes them off the station. */
function ArtistFace({
  name,
  index,
  label,
  onRemove,
}: {
  name: string;
  index: number;
  label: string;
  onRemove: () => void;
}) {
  const [srcs, setSrcs] = useState<string[]>([]);
  const [tried, setTried] = useState(0);
  useEffect(() => {
    let live = true;
    cachedSearch(`artist:${name.toLowerCase()}`, `${name} official music video`)
      .then((songs) => live && setSrcs(songArt(songs[0])))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [name]);
  const src = srcs[tried];
  return (
    <button type="button" className="ym-face" aria-label={label} onClick={onRemove}>
      <span
        className="ym-face-ring"
        style={{ background: MUSIC_STYLES[FACE_COLORS[index % FACE_COLORS.length]].cover }}
        aria-hidden="true"
      >
        {src ? (
          <img
            src={src}
            alt=""
            decoding="async"
            onLoad={(e) => e.currentTarget.naturalWidth < 200 && setTried((n) => n + 1)}
            onError={() => setTried((n) => n + 1)}
          />
        ) : (
          name.slice(0, 1).toUpperCase()
        )}
        <span className="ym-face-x">
          <X size={16} />
        </span>
      </span>
      <span className="ym-face-name">{name}</span>
    </button>
  );
}

/** Make my station: up to three styles, a few artists, and how much new music to mix in. */
export function StationBuilder({
  initial,
  onSave,
  onClose,
}: {
  initial?: Station;
  onSave: (station: Station) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [styles, setStyles] = useState<string[]>(initial?.styles ?? []);
  const [artists, setArtists] = useState<string[]>(initial?.artists ?? []);
  const [artist, setArtist] = useState("");
  const [fresh, setFresh] = useState(initial?.fresh ?? 60);
  const [name, setName] = useState(initial?.name ?? "");
  const artistInput = useRef<HTMLInputElement>(null);
  const voice = tvVoiceSearchAvailable();
  const listening = useRef(false);

  // Said a name: it joins the artists instead of opening a search.
  useEffect(() => {
    const onVoice = (e: Event) => {
      if (!listening.current) return;
      listening.current = false;
      const text = (e as CustomEvent<{ text?: string }>).detail?.text?.trim();
      if (text) setArtists((a) => (a.includes(text) ? a : [...a, text]));
      e.stopImmediatePropagation();
    };
    window.addEventListener(VOICE_SEARCH_EVENT, onVoice, true);
    return () => window.removeEventListener(VOICE_SEARCH_EVENT, onVoice, true);
  }, []);

  const addArtist = (e?: FormEvent) => {
    e?.preventDefault();
    const v = artist.trim();
    if (v && !artists.includes(v)) setArtists([...artists, v]);
    setArtist("");
  };
  const canSave = styles.length > 0 || artists.length > 0;
  const save = () => {
    if (!canSave) return;
    onSave({
      id: initial?.id ?? `st-${Date.now().toString(36)}`,
      name: name.trim() || stationName(styles, artists),
      styles,
      artists,
      fresh,
    });
  };

  return (
    <Layer label={t("Make my station")} onClose={onClose} className="ym-builder">
      <div className="ym-builder-inner">
        <header>
          <p className="ym-kicker">{t("Radio")}</p>
          <h2>{t("Make my station")}</h2>
          <p>{t("Pick what you like. Your station keeps finding new songs that fit.")}</p>
        </header>

        <section aria-labelledby="ym-st-styles">
          <h3 id="ym-st-styles">
            {t("1. Styles")} <span>{t("(up to {n})", { n: MAX_STATION_STYLES })}</span>
          </h3>
          <div className="ym-chips is-wrap">
            {MUSIC_STYLES.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className="ym-chip"
                aria-pressed={styles.includes(s.id)}
                data-ym-first={i === 0 ? true : undefined}
                onClick={() => setStyles((p) => toggleStationStyle(p, s.id))}
              >
                {s.label}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="ym-st-artists">
          <h3 id="ym-st-artists">
            {t("2. Artists")} <span>{t("(search or say a name)")}</span>
          </h3>
          <form className="ym-artist-add" onSubmit={addArtist}>
            <label className="sr-only" htmlFor="ym-st-artist">
              {t("Artist name")}
            </label>
            <input
              id="ym-st-artist"
              ref={artistInput}
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder={t("Artist name")}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" className="ym-secondary" disabled={!artist.trim()}>
              <Plus size={18} /> {t("Add")}
            </button>
            {voice && (
              <button
                type="button"
                className="ym-secondary"
                aria-label={t("Say an artist")}
                onClick={() => {
                  listening.current = true;
                  startTvVoiceSearch();
                }}
              >
                <Mic size={18} />
              </button>
            )}
          </form>
          <div className="ym-faces">
            <button
              type="button"
              className="ym-face is-add"
              onClick={() => {
                if (voice) {
                  listening.current = true;
                  startTvVoiceSearch();
                } else typeInto(artistInput.current);
              }}
            >
              <span className="ym-face-ring" aria-hidden="true">
                {voice ? <Mic size={28} /> : <Plus size={28} />}
              </span>
              <span className="ym-face-name">{t("Add artist")}</span>
            </button>
            {artists.map((a, i) => (
              <ArtistFace
                key={a}
                name={a}
                index={i}
                label={t("Remove {name}", { name: a })}
                onRemove={() => setArtists(artists.filter((x) => x !== a))}
              />
            ))}
          </div>
        </section>

        <section aria-labelledby="ym-st-mix" className="ym-builder-mix">
          <h3 id="ym-st-mix">{t("3. Mix")}</h3>
          <div className="ym-range-labels" aria-hidden="true">
            <span>{t("Songs I know")}</span>
            <span>{t("New music")}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={10}
            value={fresh}
            onChange={(e) => setFresh(Number(e.target.value))}
            aria-labelledby="ym-st-mix"
            aria-valuetext={t("{n}% new music", { n: fresh })}
          />
          <label htmlFor="ym-st-name">{t("Name (optional)")}</label>
          <input
            id="ym-st-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={stationName(styles, artists)}
            autoComplete="off"
          />
        </section>

        <div className="ym-builder-actions">
          <button type="button" className="ym-primary" disabled={!canSave} onClick={save}>
            {t("Save and play")}
          </button>
          <button type="button" className="ym-secondary" onClick={onClose}>
            {t("Cancel")}
          </button>
        </div>
      </div>
    </Layer>
  );
}

/** Puts the remote's keyboard on an input, or just focuses it under a mouse. */
export function typeInto(el: HTMLInputElement | null): void {
  if (!el) return;
  if (usingPointer()) el.focus();
  else startTyping(el);
}
