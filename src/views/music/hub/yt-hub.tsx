import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Mic, Play, Radio, Search, Settings2, Sparkles, Tv, X } from "lucide-react";
import { PrimeHero } from "@/components/prime/prime-hero";
import { useSettled } from "@/components/prime/use-settled";
import { Row } from "@/components/row";
import { useT } from "@/lib/i18n";
import { useProfiles } from "@/lib/profiles";
import { SEARCH_TYPE_EVENT, VOICE_SEARCH_EVENT } from "@/lib/keyboard-navigation";
import {
  hubPlaylistSongs,
  loadHubLibrary,
  playerTrack,
  searchHub,
  type HubLibrary,
  type HubPlaylist,
  type HubSong,
} from "@/lib/music/hub/library";
import {
  blendStation,
  deleteStation,
  markSignInSeen,
  MUSIC_SEARCH_EVENT,
  MUSIC_STYLES,
  readMusicStyle,
  readStations,
  saveMusicStyle,
  saveStation,
  signInSeen,
  stationQueries,
  styleById,
  youtubeArt,
  type MusicStyle,
  type Station,
} from "@/lib/music/hub/styles";
import { playTracks, setPlayerView } from "@/lib/music/player/store";
import {
  connectYouTubeWeb,
  disconnectYouTubeWeb,
  takeYouTubeConnectAsk,
  takeYouTubeEditAsk,
  youtubeCanEdit,
  YOUTUBE_SIGNIN_EVENT,
  useYouTubeWeb,
} from "@/lib/music/youtube-web/auth";
import { startTvVoiceSearch, tvVoiceSearchAvailable } from "@/lib/tv-keyboard";
import { AddCard, MixCover, SongCard, TileCard, VideoCard } from "./yt-cards";
import { cachedSearch } from "./yt-search";
import { MusicHubSettings } from "./hub-settings";
import { StationBuilder, typeInto, YouTubeSignIn } from "./yt-overlays";
import { useYouTubePairing } from "./yt-pairing";
import { YouTubeDiscover } from "./yt-discover";
import { YouTubeKaraoke } from "./yt-karaoke";
import {
  checkHotArtists,
  hotNotices,
  MUSIC_DISCOVER_EVENT,
  subscribeHotNotices,
  takeDiscoverRequest,
} from "@/lib/music/discover";
import "./yt-hub.css";

type Tab = "home" | "discover" | "karaoke" | "styles" | "radio" | "videos" | "library";
const TABS: { id: Tab; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "discover", label: "Discover" },
  { id: "karaoke", label: "Karaoke" },
  { id: "styles", label: "Styles" },
  { id: "radio", label: "Radio" },
  { id: "videos", label: "Videos" },
  { id: "library", label: "Library" },
];

type HeroItem = {
  key: string;
  eyebrow: string;
  title: string;
  overview?: string;
  images: string[];
  play: () => void;
  radio?: () => void;
};

const message = (e: unknown) => {
  const text = e instanceof Error ? e.message : String(e);
  // The shared music search asks for the JL account in the AI DJ's words; say it for music here.
  return /JL Media Vision account/.test(text)
    ? "Sign in to your JL Media Vision account to search and play music."
    : text;
};
const shuffled = <T,>(list: T[]) => [...list].sort(() => Math.random() - 0.5);

function useStyleSongs(active: boolean, key: string, query: string) {
  const [songs, setSongs] = useState<HubSong[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    setError(null);
    cachedSearch(key, query)
      .then((s) => live && setSongs(s))
      .catch((e: unknown) => live && setError(message(e)));
    return () => {
      live = false;
    };
  }, [active, key, query]);
  return { songs, error };
}

/**
 * The Music hub, built on the listener's YouTube Music: browse by style, search by keyboard,
 * remote or voice, play radio (ready-made or their own station) and music videos. Signed in,
 * their own playlists, liked songs and followed artists lead it; signed out, it still plays.
 */
export function YouTubeMusicHub({ active, files }: { active: boolean; files: ReactNode }) {
  const t = useT();
  const youtube = useYouTubeWeb();
  const [tab, setTab] = useState<Tab>("home");
  const [styleId, setStyleId] = useState(readMusicStyle);
  const style = styleById(styleId);
  const [notices, setNotices] = useState(hotNotices);
  useEffect(() => subscribeHotNotices(() => setNotices(hotNotices())), []);
  const hotUnread = notices.some((n) => !n.read);
  const latestHot = notices.find((n) => !n.read);
  useEffect(() => {
    if (active) checkHotArtists();
  }, [active]);
  useEffect(() => {
    const open = () => {
      if (takeDiscoverRequest()) setTab("discover");
    };
    open();
    window.addEventListener(MUSIC_DISCOVER_EVENT, open);
    return () => window.removeEventListener(MUSIC_DISCOVER_EVENT, open);
  }, []);
  const mix = useStyleSongs(active, `mix:${style.id}`, style.mix);
  const videos = useStyleSongs(active, `videos:${style.id}`, style.videos);
  // NPR's Tiny Desk concerts in this style, on the Videos tab.
  const tinyDeskAll = useStyleSongs(
    active && tab === "videos",
    `tinydesk:${style.id}`,
    `NPR Music Tiny Desk Concert ${style.label}`,
  );
  const tinyDesk = useMemo(
    () => tinyDeskAll.songs.filter((s) => /tiny\s*desk/i.test(s.title)),
    [tinyDeskAll.songs],
  );
  const [library, setLibrary] = useState<HubLibrary | null>(null);
  const [stations, setStations] = useState<Station[]>(readStations);
  const [building, setBuilding] = useState<Station | "new" | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ q: string; songs: HubSong[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchRun = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const voice = useMemo(tvVoiceSearchAvailable, []);
  const profileName = useProfiles().activeProfile?.name ?? "";
  const pairing = useYouTubePairing(signIn, youtube.profile, profileName);

  // The web app's /music/connect link (without a TV's pairing) opens the sign in here.
  // The player's Like or Add to playlist asks for a sign in that allows changes.
  const [forEdit, setForEdit] = useState(false);
  useEffect(() => {
    if (!active) return;
    const open = () => {
      if (!takeYouTubeConnectAsk()) return;
      setForEdit(takeYouTubeEditAsk());
      setSignIn(true);
    };
    open();
    window.addEventListener(YOUTUBE_SIGNIN_EVENT, open);
    return () => window.removeEventListener(YOUTUBE_SIGNIN_EVENT, open);
  }, [active]);

  // First visit without YouTube: offer the sign-in once. It never blocks the music.
  useEffect(() => {
    if (active && !youtube.connected && !signInSeen()) {
      markSignInSeen();
      setSignIn(true);
    }
  }, [active, youtube.connected]);
  const canEdit = youtube.connected && youtubeCanEdit();
  useEffect(() => {
    if (youtube.connected && (!forEdit || canEdit)) setSignIn(false);
  }, [youtube.connected, forEdit, canEdit]);

  useEffect(() => {
    if (!active || !youtube.connected) {
      if (!youtube.connected) setLibrary(null);
      return;
    }
    let live = true;
    void loadHubLibrary({ youtube: true, spotify: false }, "youtube").then(
      (lib) => live && setLibrary(lib),
    );
    return () => {
      live = false;
    };
  }, [active, youtube.connected, youtube.profile]);

  const pickStyle = (s: MusicStyle) => {
    setStyleId(s.id);
    saveMusicStyle(s.id);
  };

  const play = useCallback((songs: HubSong[], at: number, label: string, video = false) => {
    if (!songs.length) return;
    playTracks(songs.map(playerTrack), at, label);
    if (video) setPlayerView("full");
  }, []);

  const playQuery = (key: string, q: string, label: string) =>
    void cachedSearch(key, q)
      .then((songs) => play(shuffled(songs), 0, label))
      .catch((e: unknown) => setError(message(e)));

  const playMix = (s: MusicStyle) =>
    void cachedSearch(`mix:${s.id}`, s.mix)
      .then((songs) => play(songs, 0, t("{style} Daily Mix", { style: s.label })))
      .catch((e: unknown) => setError(message(e)));

  const playStyleRadio = (s: MusicStyle) =>
    playQuery(`radio:${s.id}`, s.radio, `${s.label} ${t("Radio")}`);

  const playStation = (st: Station) =>
    void Promise.all(
      stationQueries(st).map((q) => cachedSearch(`q:${q}`, q).catch((): HubSong[] => [])),
    ).then((found) => {
      const songs = blendStation(found.map(shuffled), library?.recent ?? [], st);
      if (songs.length) play(songs, 0, st.name);
      else setError(t("That station found no songs. Try another style or artist."));
    });

  const playPlaylist = (p: HubPlaylist) =>
    void hubPlaylistSongs(p)
      .then((songs) => {
        if (!songs.length) throw new Error(t("That playlist is empty."));
        play(songs, 0, p.name);
      })
      .catch((e: unknown) => setError(message(e)));

  const runSearch = useCallback(async (q: string) => {
    const text = q.trim();
    if (!text) return;
    const run = ++searchRun.current;
    setTab("home");
    setSearching(true);
    setError(null);
    try {
      const out = await searchHub(text, false);
      if (run !== searchRun.current) return;
      if (out.error) setError(message(out.error));
      setResults({ q: text, songs: out.songs });
    } finally {
      if (run === searchRun.current) setSearching(false);
    }
  }, []);

  // Voice search from the remote, the menu or this page's own mic lands in this search.
  useEffect(() => {
    if (!active) return;
    const onVoice = (e: Event) => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text;
      if (!text) return;
      setQuery(text);
      void runSearch(text);
    };
    const onSearch = () => typeInto(input.current);
    // A letter typed on a keyboard while the menu's Search was highlighted starts the search.
    const onType = (e: Event) => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text;
      if (!text) return;
      setQuery((q) => (document.activeElement === input.current ? q : text));
      typeInto(input.current);
    };
    window.addEventListener(VOICE_SEARCH_EVENT, onVoice);
    window.addEventListener(MUSIC_SEARCH_EVENT, onSearch);
    window.addEventListener(SEARCH_TYPE_EVENT, onType);
    return () => {
      window.removeEventListener(SEARCH_TYPE_EVENT, onType);
      window.removeEventListener(VOICE_SEARCH_EVENT, onVoice);
      window.removeEventListener(MUSIC_SEARCH_EVENT, onSearch);
    };
  }, [active, runSearch]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  // The hero is the style's daily mix until the remote rests on a card; then that card.
  const mixHero = useMemo<HeroItem>(() => {
    const first = mix.songs[0];
    return {
      key: `mix:${style.id}`,
      eyebrow: t("Fresh mix · updated today"),
      title: t("{style} Daily Mix", { style: style.label }),
      overview: youtube.connected
        ? t("New {style} every day, next to the music you love on YouTube Music.", {
            style: style.label,
          })
        : t("New {style} every day, fresh picks updated daily.", {
            style: style.label,
          }),
      images: youtubeArt(first?.videoId, first?.image),
      play: () => play(mix.songs, 0, t("{style} Daily Mix", { style: style.label })),
      radio: () => playStyleRadio(style),
    };
  }, [mix.songs, style, youtube.connected, t]);
  const [focused, setFocused] = useState<HeroItem | null>(null);
  useEffect(() => setFocused(null), [style.id, tab]);
  const hero = useSettled(focused ?? mixHero, 320) ?? mixHero;

  const songHero =
    (song: HubSong, list: HubSong[], i: number, label: string, video = false) =>
    () =>
      setFocused({
        key: song.id,
        eyebrow: video ? t("Music video") : label,
        title: song.title,
        overview: song.artist,
        images: youtubeArt(song.videoId, song.image),
        play: () => play(list, i, label, video),
      });

  const tint = style.tint;
  const playlists = library?.playlists ?? [];
  const liked = library?.recent ?? [];
  const otherStyles = MUSIC_STYLES.filter((s) => s.id !== style.id);
  const signInArt = [...mix.songs, ...videos.songs]
    .map((s) => (s.videoId ? `https://i.ytimg.com/vi/${s.videoId}/hqdefault.jpg` : s.image))
    .filter((s): s is string => !!s);

  const styleChips = (
    <div className="ym-chips" role="group" aria-label={t("Pick a style")}>
      <span className="ym-chips-label">{t("Pick a style")}</span>
      {MUSIC_STYLES.map((s) => (
        <button
          key={s.id}
          type="button"
          className="ym-chip"
          aria-pressed={s.id === style.id}
          onClick={() => pickStyle(s)}
        >
          {s.label}
        </button>
      ))}
    </div>
  );

  // A flat list, not a fragment: the row gives each card its own cell.
  const radioCards = (all: boolean, wide = false) => [
    <AddCard
      key="add"
      label={t("Make my station")}
      wide={wide}
      onSelect={() => setBuilding("new")}
    />,
    ...stations.map((st) => {
      const first = styleById(st.styles[0] ?? "soul");
      return (
        <TileCard
          key={st.id}
          kind="radio"
          wide={wide}
          title={st.name}
          sub={t("Your station")}
          tint={first.cover}
          art={{ key: `mix:${first.id}`, query: first.mix }}
          onSelect={() => playStation(st)}
        />
      );
    }),
    ...(all ? MUSIC_STYLES : [style, ...otherStyles.slice(0, 7)]).map((s) => (
      <TileCard
        key={s.id}
        kind="radio"
        wide={wide}
        title={`${s.label} ${t("Radio")}`}
        tint={s.cover}
        art={{ key: `mix:${s.id}`, query: s.mix }}
        onSelect={() => playStyleRadio(s)}
      />
    )),
  ];

  const yourMusicRow = youtube.connected && (playlists.length > 0 || liked.length > 0) && (
    <Row
      titleScale={1.35}
      titleClassName="text-ink font-bold"
      title={t("Your music")}
      headerDescription={t("Playlists, liked songs and artists you follow")}
      shape="square"
      min={180}
      scrollKey="music:yours"
    >
      {liked.length > 0 && (
        <TileCard
          title={t("Liked songs")}
          sub={t("{n} songs", { n: liked.length })}
          tint={styleById("soul").cover}
          bare
          image={liked[0]?.image}
          onPreview={songHero(liked[0], liked, 0, t("Liked songs"))}
          onSelect={() => play(liked, 0, t("Liked songs"))}
        />
      )}
      {playlists.map((p, i) => (
        <TileCard
          key={p.id}
          title={p.name}
          sub={t("{n} songs", { n: p.count })}
          // Each playlist gets its own sleeve colour, so the row reads like a shelf of records.
          tint={MUSIC_STYLES[(i + 3) % MUSIC_STYLES.length].cover}
          bare
          image={p.image}
          onSelect={() => playPlaylist(p)}
        />
      ))}
    </Row>
  );

  const songsRow = (title: string, list: HubSong[], key: string, label: string) =>
    list.length > 0 && (
      <Row
        titleScale={1.35}
        titleClassName="text-ink font-bold"
        title={title}
        shape="square"
        min={180}
        scrollKey={`music:${key}`}
      >
        {list.map((s, i) => (
          <SongCard
            key={s.id}
            song={s}
            tint={tint}
            onPreview={songHero(s, list, i, label)}
            onSelect={() => play(list, i, label)}
          />
        ))}
      </Row>
    );

  const videosRow = (title: string) =>
    videos.songs.length > 0 && (
      <Row
        titleScale={1.35}
        titleClassName="text-ink font-bold"
        title={title}
        shape="landscape"
        min={300}
        scrollKey={`music:videos:${style.id}`}
      >
        {videos.songs.map((s, i) => (
          <VideoCard
            key={s.id}
            song={s}
            tint={tint}
            onPreview={songHero(s, videos.songs, i, t("Music videos"), true)}
            onSelect={() =>
              play(videos.songs, i, t("{style} videos", { style: style.label }), true)
            }
          />
        ))}
      </Row>
    );

  return (
    <div className="ym-hub">
      <form className="ym-search" role="search" onSubmit={submit}>
        <Search size={24} aria-hidden="true" />
        <label className="sr-only" htmlFor="ym-search-input">
          {t("Search songs, artists, albums, videos or radio")}
        </label>
        <input
          id="ym-search-input"
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Search songs, artists, albums, videos or radio")}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {query && (
          <button
            type="button"
            className="ym-icon-btn"
            aria-label={t("Clear search")}
            onClick={() => {
              setQuery("");
              setResults(null);
            }}
          >
            <X size={20} />
          </button>
        )}
        {voice && (
          <button type="button" className="ym-say" onClick={startTvVoiceSearch}>
            <Mic size={20} /> {t("Say it")}
          </button>
        )}
      </form>

      <div className="ym-tabs" role="tablist" aria-label={t("Music")}>
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={tab === x.id}
            className="ym-tab"
            onClick={() => setTab(x.id)}
          >
            {t(x.label)}
            {x.id === "discover" && hotUnread && tab !== "discover" && (
              <span className="ym-tab-new">{t("New")}</span>
            )}
          </button>
        ))}
      </div>

      {(tab === "home" || tab === "videos") && (
        <PrimeHero
          itemKey={hero.key}
          label={hero.title}
          image={hero.images}
          art={
            <div className="ym-sleeve-stage" style={{ ["--ym-glow" as string]: style.tint }}>
              <span className="ym-sleeve-glow" style={{ background: style.cover }} />
              <span className="ym-sleeve-disc">
                <span style={{ background: style.cover }} />
              </span>
              <span className="ym-sleeve">
                <MixCover title={hero.title} color={style.cover} label={hero.images} />
              </span>
            </div>
          }
          eyebrow={hero.eyebrow}
          title={hero.title}
          overview={hero.overview}
          className="ym-hero"
          actions={
            <>
              <button type="button" className="prime-watch" onClick={hero.play}>
                <Play size={18} /> {t("Play")}
              </button>
              <button
                type="button"
                className="prime-secondary"
                onClick={hero.radio ?? (() => playStyleRadio(style))}
              >
                <Radio size={18} /> {t("Start radio")}
              </button>
              {tab === "home" && (
                <button
                  type="button"
                  className="prime-secondary"
                  onClick={() =>
                    play(videos.songs, 0, t("{style} videos", { style: style.label }), true)
                  }
                >
                  <Tv size={18} /> {t("Watch videos")}
                </button>
              )}
            </>
          }
        />
      )}

      <div className="ym-rows">
        {/* Only what the viewer asked for fails out loud; a mix that cannot load just stays empty. */}
        {error && <p className="ym-error">{error}</p>}

        {tab === "home" && (
          <>
            {hotUnread && latestHot && (
              <button type="button" className="ym-hot-notice" onClick={() => setTab("discover")}>
                <Sparkles size={20} aria-hidden="true" />
                <span>
                  <strong>{t("New artists are hot")}</strong> {latestHot.artists.join(", ")}
                </span>
                <span className="ym-hot-notice-go">{t("See who's hot")}</span>
              </button>
            )}
            {styleChips}
            {(results || searching) && (
              <section className="ym-results" aria-live="polite">
                {searching && !results?.songs.length ? (
                  <p className="ym-muted">{t("Searching…")}</p>
                ) : results && results.songs.length === 0 ? (
                  <p className="ym-muted">{t("Nothing found for “{q}”.", { q: results.q })}</p>
                ) : (
                  results &&
                  songsRow(
                    t("Results for “{q}”", { q: results.q }),
                    results.songs,
                    `search`,
                    results.q,
                  )
                )}
              </section>
            )}
            {songsRow(
              t("Fresh {style}", { style: style.label }),
              mix.songs,
              `mix:${style.id}`,
              t("{style} Daily Mix", { style: style.label }),
            )}
            {videosRow(t("{style} music videos", { style: style.label }))}
            {yourMusicRow}
            {!yourMusicRow && (
              <>
                <Row
                  titleScale={1.35}
                  titleClassName="text-ink font-bold"
                  title={t("Your daily mixes")}
                  shape="square"
                  min={180}
                  scrollKey="music:mixes"
                >
                  {[style, ...otherStyles].map((s) => (
                    <TileCard
                      key={s.id}
                      title={t("{style} Daily Mix", { style: s.label })}
                      sub={t("Updated today")}
                      tint={s.cover}
                      art={{ key: `mix:${s.id}`, query: s.mix }}
                      onSelect={() => playMix(s)}
                    />
                  ))}
                </Row>
              </>
            )}
            <Row
              titleScale={1.35}
              titleClassName="text-ink font-bold"
              title={t("Radio stations")}
              shape="landscape"
              min={260}
              scrollKey="music:radio"
            >
              {radioCards(false, true)}
            </Row>
          </>
        )}

        {tab === "styles" && (
          <div className="ym-grid">
            {MUSIC_STYLES.map((s) => (
              <TileCard
                key={s.id}
                title={s.label}
                tint={s.cover}
                art={{ key: `mix:${s.id}`, query: s.mix }}
                onSelect={() => {
                  pickStyle(s);
                  setTab("home");
                }}
              />
            ))}
          </div>
        )}

        {tab === "discover" && <YouTubeDiscover active={active} tint={tint} play={play} />}
        {tab === "karaoke" && (
          <>
            {styleChips}
            <YouTubeKaraoke active={active} tint={tint} style={style} />
          </>
        )}

        {tab === "radio" && <div className="ym-grid">{radioCards(true)}</div>}

        {tab === "videos" && (
          <>
            {styleChips}
            {tinyDesk.length > 0 && (
              <Row
                titleScale={1.35}
                titleClassName="text-ink font-bold"
                title={t("Tiny Desk Concerts")}
                shape="landscape"
                min={300}
                scrollKey={`music:tinydesk:${style.id}`}
              >
                {tinyDesk.map((s, i) => (
                  <VideoCard
                    key={s.id}
                    song={s}
                    tint={tint}
                    onPreview={songHero(s, tinyDesk, i, t("Tiny Desk Concerts"), true)}
                    onSelect={() => play(tinyDesk, i, t("Tiny Desk Concerts"), true)}
                  />
                ))}
              </Row>
            )}
            {videos.songs.length > 0 ? (
              <section className="ym-section" aria-label={t("Music videos")}>
                <h2>{t("{style} music videos", { style: style.label })}</h2>
                <div className="ym-grid is-wide">
                  {videos.songs.map((s, i) => (
                    <VideoCard
                      key={s.id}
                      song={s}
                      tint={tint}
                      onPreview={songHero(s, videos.songs, i, t("Music videos"), true)}
                      onSelect={() =>
                        play(videos.songs, i, t("{style} videos", { style: style.label }), true)
                      }
                    />
                  ))}
                </div>
              </section>
            ) : (
              <p className="ym-muted">{videos.error ?? t("Loading videos…")}</p>
            )}
          </>
        )}

        {tab === "library" && (
          <>
            {youtube.connected && (
              <div className="ym-grid">
                {liked.length > 0 && (
                  <TileCard
                    title={t("Liked songs")}
                    sub={t("{n} songs", { n: liked.length })}
                    tint="#4c1d95"
                    image={liked[0]?.image}
                    onSelect={() => play(liked, 0, t("Liked songs"))}
                  />
                )}
                {playlists.map((p) => (
                  <TileCard
                    key={p.id}
                    title={p.name}
                    sub={t("{n} songs", { n: p.count })}
                    tint={tint}
                    image={p.image}
                    onSelect={() => playPlaylist(p)}
                  />
                ))}
                {!library && <p className="ym-muted">{t("Loading your YouTube Music…")}</p>}
              </div>
            )}
            {stations.length > 0 && (
              <section className="ym-section" aria-label={t("Your stations")}>
                <h2>{t("Your stations")}</h2>
                <ul className="ym-list">
                  {stations.map((st) => (
                    <li key={st.id}>
                      <button
                        type="button"
                        className="ym-secondary"
                        onClick={() => playStation(st)}
                      >
                        <Play size={16} /> {st.name}
                      </button>
                      <button
                        type="button"
                        className="ym-secondary"
                        onClick={() => setBuilding(st)}
                      >
                        {t("Edit")}
                      </button>
                      <button
                        type="button"
                        className="ym-secondary"
                        onClick={() => setStations(deleteStation(st.id))}
                      >
                        {t("Delete")}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="ym-section" aria-label={t("On this device")}>
              <h2>{t("On this device")}</h2>
              {files}
            </section>
            <div className="ym-library-actions">
              <button type="button" className="ym-secondary" onClick={() => setSettingsOpen(true)}>
                <Settings2 size={18} /> {t("Music settings")}
              </button>
              {!youtube.connected && (
                <button type="button" className="ym-secondary" onClick={() => setSignIn(true)}>
                  {t("Connect YouTube Music")}
                </button>
              )}
              {youtube.connected && (
                <button type="button" className="ym-secondary" onClick={disconnectYouTubeWeb}>
                  {t("Sign out of YouTube Music")}
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {signIn && (
        <YouTubeSignIn
          art={signInArt}
          error={youtube.error}
          pairing={pairing.pairing}
          pairError={pairing.error}
          profileName={profileName}
          onSignIn={() => void connectYouTubeWeb(true)}
          onClose={() => setSignIn(false)}
        />
      )}
      {building && (
        <StationBuilder
          initial={building === "new" ? undefined : building}
          onClose={() => setBuilding(null)}
          onSave={(st) => {
            setStations(saveStation(st));
            setBuilding(null);
            playStation(st);
          }}
        />
      )}
      {settingsOpen && <MusicHubSettings onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
