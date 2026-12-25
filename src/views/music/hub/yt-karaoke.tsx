import { useEffect, useState, type FormEvent } from "react";
import { Mic2, Search } from "lucide-react";
import { Row } from "@/components/row";
import { KaraokeMicControls } from "@/components/music/karaoke/karaoke-mic-controls";
import { useT } from "@/lib/i18n";
import { playerTrack, type HubSong } from "@/lib/music/hub/library";
import type { MusicStyle } from "@/lib/music/hub/styles";
import { openPlayerTheater, playTracks } from "@/lib/music/player/store";
import { VideoCard } from "./yt-cards";
import { cachedSearch } from "./yt-search";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Karaoke versions first (lyrics on screen, no lead vocal); anything else only if none are. */
export function karaokeOnly(songs: HubSong[]): HubSong[] {
  const sing = songs.filter((s) =>
    /karaoke|instrumental|sing[\s-]?along|backing track|no vocals?|lyrics/i.test(s.title),
  );
  return sing.length ? sing : songs;
}

/**
 * Sing along with the singer: lyric videos of the original recording (the beat and the vocal, the
 * words on screen) and karaoke videos that keep a guide vocal. Beat-only versions are left out.
 */
export function withSingingOnly(songs: HubSong[]): HubSong[] {
  const guide = /with (?:lead |guide )?vocals?|guide vocals?|vocal guide/i;
  const sing = songs.filter((s) => {
    if (guide.test(s.title)) return true;
    if (/instrumental|no vocals?|without vocals|backing track|off[ -]?vocal|karaoke/i.test(s.title))
      return false;
    return /lyric|sing[\s-]?along/i.test(s.title);
  });
  return sing.length ? sing : songs;
}

/** Beat only (karaoke versions) or with singing (the singer stays in), kept on this device. */
export type KaraokeMode = "beat" | "vocals";
const MODE_KEY = "jl.music.karaoke-mode.v1";
const savedMode = (): KaraokeMode => {
  try {
    return localStorage.getItem(MODE_KEY) === "vocals" ? "vocals" : "beat";
  } catch {
    return "beat";
  }
};

const QUERIES: Record<KaraokeMode, { song: string; style: string; party: string; duets: string }> =
  {
    beat: {
      song: "{q} karaoke",
      style: "{style} karaoke songs with lyrics",
      party: "best karaoke party songs with lyrics",
      duets: "karaoke duets with lyrics",
    },
    vocals: {
      song: "{q} lyrics",
      style: "{style} songs lyrics video",
      party: "best sing along party songs lyrics",
      duets: "duet songs lyrics video",
    },
  };

function useKaraokeRow(active: boolean, key: string, query: string, mode: KaraokeMode) {
  const [songs, setSongs] = useState<HubSong[]>([]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const keep = mode === "vocals" ? withSingingOnly : karaokeOnly;
    cachedSearch(`${key}:${mode}`, query)
      .then((s) => live && setSongs(keep(s)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [active, key, query, mode]);
  return songs;
}

/**
 * Karaoke: find any song's karaoke version (the lyrics are in the video), or with "With singing"
 * its lyric video so the singer sings too, and sing along with the USB mic through the speakers. A song opens straight into the full-screen video, where the mic's
 * volume and mute stay in reach.
 */
export function YouTubeKaraoke({
  active,
  tint,
  style,
}: {
  active: boolean;
  tint: string;
  style: MusicStyle;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<HubSong[] | null>(null);
  const [asked, setAsked] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setModeState] = useState<KaraokeMode>(savedMode);
  const setMode = (m: KaraokeMode) => {
    setModeState(m);
    setResults(null);
    setError(null);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* Private mode: this visit only. */
    }
  };
  const words = QUERIES[mode];
  const styleRow = useKaraokeRow(
    active,
    `karaoke:style:${style.id}`,
    words.style.replace("{style}", style.label),
    mode,
  );
  const party = useKaraokeRow(active, "karaoke:party", words.party, mode);
  const duets = useKaraokeRow(active, "karaoke:duets", words.duets, mode);

  const sing = (songs: HubSong[], at: number, label: string) => {
    if (!songs.length) return;
    playTracks(songs.map(playerTrack), at, label);
    openPlayerTheater();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    setError(null);
    setAsked(q);
    cachedSearch(`karaoke:q:${mode}:${q.toLowerCase()}`, words.song.replace("{q}", q))
      .then((songs) => {
        const list = mode === "vocals" ? withSingingOnly(songs) : karaokeOnly(songs);
        setResults(list);
        if (!list.length) setError(t("No karaoke version was found. Try the artist's name too."));
      })
      .catch((err: unknown) => setError(message(err)))
      .finally(() => setBusy(false));
  };

  const row = (title: string, key: string, songs: HubSong[]) =>
    songs.length > 0 && (
      <Row
        titleScale={1.35}
        titleClassName="text-ink font-bold"
        title={title}
        shape="landscape"
        min={300}
        scrollKey={`music:karaoke:${key}`}
      >
        {songs.map((s, i) => (
          <VideoCard key={s.id} song={s} tint={tint} onSelect={() => sing(songs, i, title)} />
        ))}
      </Row>
    );

  return (
    <div className="ym-discover">
      <section className="ym-section" aria-label={t("Karaoke")}>
        <h2>
          <Mic2 size={22} aria-hidden="true" /> {t("Karaoke")}
        </h2>
        <KaraokeMicControls />
        <div className="ym-chips" role="group" aria-label={t("How to sing")}>
          <button
            type="button"
            className="ym-chip"
            aria-pressed={mode === "beat"}
            onClick={() => setMode("beat")}
          >
            {t("Beat only")}
          </button>
          <button
            type="button"
            className="ym-chip"
            aria-pressed={mode === "vocals"}
            onClick={() => setMode("vocals")}
          >
            {t("With singing")}
          </button>
        </div>
        <form className="ym-search ym-discover-search" role="search" onSubmit={submit}>
          <Search size={24} aria-hidden="true" />
          <label className="sr-only" htmlFor="ym-karaoke-input">
            {t("Search a song to sing")}
          </label>
          <input
            id="ym-karaoke-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search a song to sing")}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          <button type="submit" className="ym-say" disabled={busy || !query.trim()}>
            {busy ? t("Searching…") : t("Search")}
          </button>
        </form>
        {error && <p className="ym-muted">{error}</p>}
      </section>
      {results && row(t("Sing “{q}”", { q: asked }), `q:${asked}`, results)}
      {row(t("{style} karaoke", { style: style.label }), `style:${style.id}:${mode}`, styleRow)}
      {row(t("Party favorites"), `party:${mode}`, party)}
      {row(t("Duets"), `duets:${mode}`, duets)}
    </div>
  );
}
