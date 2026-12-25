import { useEffect, useRef, useState, type ReactNode } from "react";
import { Play, Plus, Radio } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { HubSong } from "@/lib/music/hub/library";
import { useInViewport } from "@/lib/visibility";
import { cachedSearch, songArt } from "./yt-search";

/** Song, video and tile cards for the YouTube Music hub's rows. Focus previews, OK plays. */

export function Art({
  srcs,
  tint,
  alt = "",
}: {
  srcs: (string | null | undefined)[];
  tint: string;
  alt?: string;
}) {
  const list = srcs.filter((s): s is string => !!s);
  const [failed, setFailed] = useState(0);
  const src = list[failed];
  return (
    <span className="ym-art" style={{ background: tint }}>
      {src && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed((n) => n + 1)}
        />
      )}
    </span>
  );
}

export function SongCard({
  song,
  tint,
  onPreview,
  onSelect,
}: {
  song: HubSong;
  tint: string;
  onPreview?: () => void;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className="ym-card is-square"
      aria-label={`${song.title} · ${song.artist}`}
      onFocus={onPreview}
      onMouseEnter={onPreview}
      onClick={onSelect}
    >
      <Art srcs={[song.image]} tint={tint} />
      <span className="ym-card-title">{song.title}</span>
      <span className="ym-card-sub">{song.artist}</span>
    </button>
  );
}

export function VideoCard({
  song,
  tint,
  onPreview,
  onSelect,
}: {
  song: HubSong;
  tint: string;
  onPreview?: () => void;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className="ym-card is-wide"
      aria-label={`${song.title} · ${song.artist}`}
      onFocus={onPreview}
      onMouseEnter={onPreview}
      onClick={onSelect}
    >
      <Art
        srcs={
          song.videoId
            ? [`https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`, song.image]
            : [song.image]
        }
        tint={tint}
      />
      <span className="ym-play-badge" aria-hidden="true">
        <Play size={18} fill="currentColor" />
      </span>
      <span className="ym-card-title">{song.title}</span>
      <span className="ym-card-sub">{song.artist}</span>
    </button>
  );
}

// "R&B Daily Mix" sets as "R&B" over "Daily Mix", the way the sleeve design lays it out.
const coverLines = (title: string): ReactNode => {
  const m = /^(.+?)\s+(Daily Mix|Radio)$/.exec(title);
  return m ? (
    <>
      {m[1]} <br />
      {m[2]}
    </>
  ) : (
    title
  );
};

/**
 * A mix's sleeve when it has no artwork of its own: a solid colour, a record peeking out of the
 * top corner and the name in large type, like a vinyl cover.
 */
export function MixCover({
  title,
  color,
  kicker,
  label,
  disc = true,
}: {
  title?: string;
  /** The round photo; wide radio cards leave it out. */
  disc?: boolean;
  color: string;
  kicker?: ReactNode;
  /** Real artwork from the mix, sharpest first, shown in the round photo. */
  label?: string[];
}) {
  const [tried, setTried] = useState(0);
  const src = label?.[tried];
  return (
    <span className="ym-art ym-cover" style={{ background: color }} aria-hidden="true">
      {disc && (
        <span className="ym-vinyl">
          {src && (
            <img
              src={src}
              alt=""
              loading="lazy"
              decoding="async"
              // YouTube answers a missing large size with a grey 120px placeholder, not an error.
              onLoad={(e) => e.currentTarget.naturalWidth < 200 && setTried((n) => n + 1)}
              onError={() => setTried((n) => n + 1)}
            />
          )}
        </span>
      )}
      {kicker && <span className="ym-tile-kicker">{kicker}</span>}
      {title && <span className="ym-cover-title">{coverLines(title)}</span>}
    </span>
  );
}

/** A playlist, style or station: its picture, or a mix cover with the name on it. */
export function TileCard({
  title,
  sub,
  tint,
  image,
  kind = "tile",
  round = false,
  art,
  bare = false,
  wide = false,
  onPreview,
  onSelect,
}: {
  title: string;
  sub?: string;
  tint: string;
  image?: string | null;
  kind?: "tile" | "radio";
  round?: boolean;
  /** The search whose first song lends its artwork to the cover, fetched once the card is near. */
  art?: { key: string; query: string };
  /** Only the sleeve and its photo: the name stays under the card (your YouTube Music). */
  bare?: boolean;
  /** A wide radio card: the sleeve and its name, no photo (the home Radio stations row). */
  wide?: boolean;
  onPreview?: () => void;
  onSelect: () => void;
}) {
  const t = useT();
  const ref = useRef<HTMLButtonElement>(null);
  const near = useInViewport(ref);
  const [label, setLabel] = useState<string[]>([]);
  const artKey = art?.key;
  const artQuery = art?.query;
  useEffect(() => {
    if (image || wide || !near || !artKey || !artQuery) return;
    let live = true;
    cachedSearch(artKey, artQuery)
      .then((songs) => live && setLabel(songArt(songs[0])))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [image, wide, near, artKey, artQuery]);
  return (
    <button
      ref={ref}
      type="button"
      className={`ym-card ym-tile ${wide ? "is-station" : "is-square"}${round ? " is-round" : ""}`}
      aria-label={sub ? `${title} · ${sub}` : title}
      onFocus={onPreview}
      onMouseEnter={onPreview}
      onClick={onSelect}
    >
      <MixCover
        title={bare ? undefined : title}
        color={tint}
        disc={!wide}
        label={image ? [image] : label}
        kicker={
          kind === "radio" ? (
            <>
              <Radio size={14} /> {t("Radio")}
            </>
          ) : undefined
        }
      />
      {!wide && <span className="ym-card-title">{title}</span>}
      {!wide && sub && <span className="ym-card-sub">{sub}</span>}
    </button>
  );
}

/** The dashed "make one" card at the front of a row. */
export function AddCard({
  label,
  onSelect,
  icon,
  wide = false,
}: {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      className={`ym-card ym-add ${wide ? "is-station" : "is-square"}`}
      onClick={onSelect}
    >
      <span className="ym-art">
        {icon ?? <Plus size={34} aria-hidden="true" />}
        <span>{label}</span>
      </span>
    </button>
  );
}
