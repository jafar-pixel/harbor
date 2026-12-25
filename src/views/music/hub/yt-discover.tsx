import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Play, Sparkles } from "lucide-react";
import { Row } from "@/components/row";
import { useT } from "@/lib/i18n";
import type { HubSong } from "@/lib/music/hub/library";
import {
  fetchHotArtists,
  fetchSimilar,
  markHotNoticesRead,
  type HotArtist,
  type SimilarSong,
} from "@/lib/music/discover";
import { Art, TileCard } from "./yt-cards";
import { cachedSearch } from "./yt-search";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const hotSong = (a: HotArtist): HubSong => ({
  id: `hot:${a.video.id}`,
  service: "youtube",
  title: a.video.title,
  artist: a.artist,
  image: null,
  videoId: a.video.id,
});

/** A hot artist: their video, why they're hot, and Tiny Desk / Rising tags. */
function HotCard({ a, tint, onSelect }: { a: HotArtist; tint: string; onSelect: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      className="ym-card is-wide ym-hot"
      aria-label={`${a.artist} · ${a.why}`}
      onClick={onSelect}
    >
      <Art srcs={[`https://i.ytimg.com/vi/${a.video.id}/mqdefault.jpg`]} tint={tint} />
      <span className="ym-play-badge" aria-hidden="true">
        <Play size={18} fill="currentColor" />
      </span>
      <span className="ym-hot-tags">
        {a.tinyDesk && <span className="is-desk">{t("Tiny Desk")}</span>}
        {a.rising && <span>{t("Rising")}</span>}
      </span>
      <span className="ym-card-title">{a.artist}</span>
      <span className="ym-hot-why">{a.why}</span>
    </button>
  );
}

/**
 * Discover: who's hot right now (the AI reads NPR Music's Tiny Desk uploads and the US music
 * chart once a day) and "find music like…", where the AI suggests newer artists who sound like
 * the song or artist the listener names.
 */
export function YouTubeDiscover({
  active,
  tint,
  play,
}: {
  active: boolean;
  tint: string;
  play: (songs: HubSong[], at: number, label: string, video?: boolean) => void;
}) {
  const t = useT();
  const [hot, setHot] = useState<HotArtist[] | null>(null);
  const [hotError, setHotError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [songs, setSongs] = useState<SimilarSong[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let live = true;
    markHotNoticesRead();
    fetchHotArtists()
      .then((list) => live && setHot(list))
      .catch((e: unknown) => live && setHotError(message(e)));
    return () => {
      live = false;
    };
  }, [active]);

  const ask = (q: string) => {
    const name = q.trim();
    if (!name) return;
    setQuery(name);
    setAsked(name);
    setBusy(true);
    setError(null);
    fetchSimilar(name)
      .then((list) => {
        setSongs(list);
        if (!list.length) setError(t("The AI couldn't find music like that. Try another name."));
      })
      .catch((e: unknown) => setError(message(e)))
      .finally(() => setBusy(false));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(query);
  };

  const hotSongs = useMemo(() => (hot ?? []).map(hotSong), [hot]);
  const deskArtists = (hot ?? []).filter((a) => a.tinyDesk);

  // A suggestion is a name and a title; its video is found when it's played.
  const playSimilar = (at: number) => {
    if (!songs) return;
    const label = t("Like {name}", { name: asked });
    void Promise.all(
      songs.map((s) =>
        cachedSearch(`q:${s.artist} ${s.title}`, `${s.artist} ${s.title}`)
          .then((found) => found[0] ?? null)
          .catch(() => null),
      ),
    ).then((found) => {
      const picked = found[at];
      const list = found.filter((s): s is HubSong => !!s);
      if (!list.length) return setError(t("Those songs couldn't be found on YouTube."));
      play(list, picked ? list.indexOf(picked) : 0, label);
    });
  };

  return (
    <div className="ym-discover">
      <section className="ym-section" aria-label={t("Find new music")}>
        <h2>
          <Sparkles size={22} aria-hidden="true" /> {t("Find music like…")}
        </h2>
        <p className="ym-muted">
          {t("Name a song, an artist or a sound. The AI finds newer artists who sound like it.")}
        </p>
        <form className="ym-search ym-discover-search" role="search" onSubmit={submit}>
          <label className="sr-only" htmlFor="ym-discover-input">
            {t("A song, artist or sound")}
          </label>
          <input
            id="ym-discover-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("e.g. Anderson .Paak, 90s neo soul, Lucky Daye – Roll Some Mo")}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          <button type="submit" className="ym-say" disabled={busy || !query.trim()}>
            <Sparkles size={18} /> {busy ? t("Finding…") : t("Find")}
          </button>
        </form>
        {hot && hot.length > 0 && (
          <div className="ym-chips" role="group" aria-label={t("Try one of today's hot artists")}>
            {hot.slice(0, 6).map((a) => (
              <button
                key={a.artist}
                type="button"
                className="ym-chip"
                onClick={() => ask(a.artist)}
              >
                {t("Like {name}", { name: a.artist })}
              </button>
            ))}
          </div>
        )}
        {error && <p className="ym-muted">{error}</p>}
      </section>

      {songs && songs.length > 0 && (
        <Row
          titleScale={1.35}
          titleClassName="text-ink font-bold"
          title={t("Like {name}", { name: asked })}
          shape="square"
          min={200}
          scrollKey={`music:discover:${asked}`}
        >
          {songs.map((s, i) => (
            <TileCard
              key={`${s.artist}-${s.title}`}
              title={s.title}
              sub={`${s.artist}${s.why ? ` · ${s.why}` : ""}`}
              tint={tint}
              art={{ key: `q:${s.artist} ${s.title}`, query: `${s.artist} ${s.title}` }}
              bare
              onSelect={() => playSimilar(i)}
            />
          ))}
        </Row>
      )}

      {hot && hot.length > 0 ? (
        <>
          <Row
            titleScale={1.35}
            titleClassName="text-ink font-bold"
            title={t("Who's hot right now")}
            shape="landscape"
            min={300}
            scrollKey="music:discover:hot"
          >
            {hot.map((a, i) => (
              <HotCard
                key={a.artist}
                a={a}
                tint={tint}
                onSelect={() => play(hotSongs, i, t("Who's hot"), true)}
              />
            ))}
          </Row>
          {deskArtists.length > 0 && (
            <Row
              titleScale={1.35}
              titleClassName="text-ink font-bold"
              title={t("New from the Tiny Desk")}
              shape="landscape"
              min={300}
              scrollKey="music:discover:desk"
            >
              {deskArtists.map((a) => (
                <HotCard
                  key={a.artist}
                  a={a}
                  tint={tint}
                  onSelect={() => play([hotSong(a)], 0, t("Tiny Desk"), true)}
                />
              ))}
            </Row>
          )}
        </>
      ) : (
        <p className="ym-muted">{hotError ?? t("Finding who's hot…")}</p>
      )}
    </div>
  );
}
