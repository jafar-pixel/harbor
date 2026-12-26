import { chooseChannel } from "@/lib/sports/channel-chooser";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Radio, SlidersHorizontal } from "lucide-react";
import { Row } from "@/components/row";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { IptvChannel } from "@/lib/iptv/types";
import type { GameChannel } from "@/lib/jl/sports/channels";
import { qualityLabel } from "@/lib/jl/sports/channels";
import { chipTvLeague } from "@/lib/jl/sports/chip-tv-league";
import { publishLiveToday } from "@/lib/jl/sports/live-today-store";
import { tvLeagueOf } from "@/lib/jl/sports/tv-leagues";
import { getLeagueLabel, type SportsGame } from "@/lib/sports/espn";
import {
  ESPORTS_CHIP,
  gamesForChip,
  hubChips,
  hubFeedLeagues,
  liveTodayGames,
  nextSevenDays,
  topRankedGames,
  type HubChip,
} from "@/lib/sports/hub-chips";
import { HUB_LEAGUES, hubLeague } from "@/lib/sports/hub-data";
import { gameKey } from "@/lib/sports/hub-cache";
import { reminderId, useSportsReminders } from "@/lib/sports/reminders";
import { useInViewport } from "@/lib/visibility";
import type { LiveSportsChannelsData } from "@/views/live/live-home/jl-sports/live-sports-channels";
import { EventLogo, useEventDate } from "./hub-cards";
import { hubHeroKey, setHubHero, useHubHero, type HubHeroItem } from "./hub-hero-store";
import { HotTeamTitle, hotEventTitle, useHotFeed } from "./hot-events";
import { LeagueLogo } from "./league-logo";
import { SportIcon } from "./sport-icon";
import { useGameArt } from "./sports-prime-hero";

const CHIP_KEY = "jl.sports.hub.chip.v1";

function readStored(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

const scoreLine = (g: SportsGame) =>
  g.state === "pre" ? null : `${g.away.score ?? ""} - ${g.home.score ?? ""}`;

/**
 * The Sports Hub landing page, streaming-app style: the hero at the top of the page
 * (sports-prime-hero.tsx) shows whatever the remote is on, and the rows underneath are wide
 * cards: Live now, Today, Next 7 days and your sports channels. OK on a game with a channel
 * watches it; a game without one opens its page.
 */
export function SportsHubHome({
  seed,
  selected,
  active,
  refresh,
  channels,
  channelsFor,
  onWatch,
  onOpen,
  onCalendar,
  onPersonalize,
}: {
  seed: SportsGame[];
  /** League keys from Personalize. */
  selected: string[];
  active: boolean;
  refresh: number;
  channels: LiveSportsChannelsData;
  channelsFor: (game: SportsGame) => GameChannel[];
  onWatch: (channel: IptvChannel) => void;
  onOpen: (game: SportsGame) => void;
  onCalendar: () => void;
  /** Opens Personalize to choose the sports shown here. */
  onPersonalize: () => void;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const chips = useMemo(() => hubChips(selected, HUB_LEAGUES), [selected]);
  const feedKeys = useMemo(() => hubFeedLeagues(chips, HUB_LEAGUES), [chips]);
  const { games, now, loading } = useHotFeed(seed, feedKeys, active, refresh);

  const [chip, setChip] = useState<string>(() => readStored(CHIP_KEY, "all"));
  const current = chips.some((c) => c.key === chip) ? chip : "all";
  const [sportsOpen, setSportsOpen] = useState(false);
  const pickChip = (key: string) => {
    setChip(key);
    store(CHIP_KEY, key);
    setSportsOpen(false);
  };
  const currentChip = chips.find((c) => c.key === current) ?? null;
  const chipLabel = (c: HubChip | null) =>
    !c ? t("All sports") : c.league ? getLeagueLabel(hubLeague(c.league.tag)!) : t("Esports");

  const inChip = useMemo(() => gamesForChip(games, chips, current), [games, chips, current]);
  const chipLeague = currentChip?.league?.key ?? null;
  const today = useMemo(
    () => topRankedGames(liveTodayGames(inChip, now), chipLeague),
    [inChip, now, chipLeague],
  );
  const week = useMemo(() => nextSevenDays(inChip, now), [inChip, now]);
  const liveNow = useMemo(() => today.filter((g) => g.state === "in"), [today]);
  const laterToday = useMemo(() => today.filter((g) => g.state === "pre"), [today]);

  const tvLeague = chipTvLeague(currentChip ?? undefined);
  const entries = useMemo(() => {
    if (current === ESPORTS_CHIP) return [];
    if (current === "all") return channels.entries;
    return channels.entries.filter((e) => {
      const ch = e.channels[0];
      return (
        tvLeague &&
        tvLeagueOf({ group: ch.group, name: ch.name, title: e.title }, e.sport) === tvLeague
      );
    });
  }, [channels.entries, current, tvLeague]);

  // The full player's side panel lists the games on now and today's reminded ones.
  const reminders = useSportsReminders();
  const reminded = useMemo(() => new Set(reminders.map((r) => r.id)), [reminders]);
  useEffect(() => {
    if (!active) return;
    publishLiveToday(
      [...liveNow, ...laterToday.filter((g) => reminded.has(reminderId(g)))].map((g) => ({
        key: gameKey(g),
        title: hotEventTitle(g),
        score: scoreLine(g),
        detail: g.detail,
        live: g.state === "in",
        channel: channelsFor(g)[0]?.channel ?? null,
        reminded: reminded.has(reminderId(g)),
      })),
    );
  }, [active, liveNow, laterToday, channelsFor, reminded]);

  const gameItem = (g: SportsGame): HubHeroItem => ({
    kind: "game",
    game: g,
    channels: channelsFor(g).map((c) => c.channel),
  });
  const preview = (item: HubHeroItem) => setHubHero(item);
  // Until the remote moves, the hero shows the first live game, else the next one coming up.
  const hero = useHubHero();
  const first = liveNow[0] ?? laterToday[0] ?? week[0];
  const firstKey = first ? `game:${first.league}:${first.id}` : "";
  const heroKey = hubHeroKey(hero);
  const touched = useRef(false);
  useEffect(() => {
    if (!active) return;
    if (!touched.current || !heroKey) {
      if (first) setHubHero(gameItem(first));
      else if (entries[0])
        setHubHero({
          kind: "channel",
          key: entries[0].key,
          title: entries[0].title,
          live: entries[0].liveNow,
          channels: entries[0].channels,
        });
    }
  }, [active, firstKey, entries[0]?.key]);

  const watchGame = (g: SportsGame) => {
    const channels = channelsFor(g).map((c) => c.channel);
    if (channels.length > 0 && g.state !== "post")
      chooseChannel({ title: hotEventTitle(g), channels, play: onWatch });
    else onOpen(g);
  };
  const onCard = (item: HubHeroItem) => {
    touched.current = true;
    preview(item);
  };

  const gameRow = (key: string, title: string, list: SportsGame[]) =>
    list.length > 0 && (
      <Row key={key} title={title} shape="landscape" min={280} scrollKey={`sports-hub:${key}`}>
        {list.map((g) => (
          <GameCard
            key={gameKey(g)}
            game={g}
            current={heroKey === `game:${g.league}:${g.id}`}
            hasChannel={channelsFor(g).length > 0}
            onPreview={() => onCard(gameItem(g))}
            onSelect={() => watchGame(g)}
          />
        ))}
      </Row>
    );

  return (
    <section className="sh-prime-rows" aria-label={t("Hub")}>
      <div className="hot-filters">
        <div role="group" aria-label={t("Your sports")}>
          <button
            className="inline-flex items-center gap-2 whitespace-nowrap"
            aria-pressed={sportsOpen}
            aria-expanded={sportsOpen}
            onClick={() => setSportsOpen((v) => !v)}
          >
            {currentChip?.league ? (
              <LeagueLogo league={hubLeague(currentChip.league.tag)!} size={18} />
            ) : (
              <SportIcon name={current === ESPORTS_CHIP ? "esports" : "trophy"} size={16} />
            )}
            {chipLabel(currentChip)}
            <ChevronDown
              size={15}
              className={`transition-transform ${sportsOpen ? "rotate-180" : ""}`}
            />
          </button>
        </div>
        <button
          type="button"
          className="hot-edition"
          onClick={onCalendar}
          aria-label={t("Open the calendar")}
        >
          <CalendarDays size={16} />
          {new Date(now).toLocaleDateString(locale, { month: "long", day: "numeric" })}
        </button>
      </div>

      {sportsOpen && (
        <div
          role="group"
          aria-label={t("Your sports")}
          className="hot-sport-strip harbor-scroll -mt-3 mb-5 flex gap-2 overflow-x-auto pb-1"
        >
          <button
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
            aria-pressed={current === "all"}
            onClick={() => pickChip("all")}
          >
            <SportIcon name="trophy" size={16} /> {t("All sports")}
          </button>
          {chips.map((c) => (
            <button
              key={c.key}
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
              aria-pressed={current === c.key}
              onClick={() => pickChip(c.key)}
            >
              {c.league ? (
                <LeagueLogo league={hubLeague(c.league.tag)!} size={18} />
              ) : (
                <SportIcon name="esports" size={16} />
              )}
              {chipLabel(c)}
            </button>
          ))}
          <button
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
            aria-pressed={false}
            onClick={onPersonalize}
          >
            <SlidersHorizontal size={15} /> {t("Choose sports")}
          </button>
        </div>
      )}

      {gameRow("live", t("Live now"), liveNow)}
      {gameRow("today", t("Later today"), laterToday)}
      {gameRow("week", t("Next 7 days"), week)}
      {entries.length > 0 && (
        <Row
          title={t("Sports channels")}
          shape="landscape"
          min={280}
          scrollKey="sports-hub:channels"
        >
          {entries.map((e) => {
            const item: HubHeroItem = {
              kind: "channel",
              key: e.key,
              title: e.title,
              live: e.liveNow,
              channels: e.channels,
            };
            return (
              <ChannelCard
                key={e.key}
                channel={e.channels[0]}
                title={e.title}
                live={e.liveNow}
                current={heroKey === `ch:${e.key}`}
                onPreview={() => onCard(item)}
                onSelect={() => onWatch(e.channels[0])}
              />
            );
          })}
        </Row>
      )}
      {!liveNow.length && !laterToday.length && !week.length && !entries.length && (
        <p className="sh-prime-empty">{loading ? t("Loading games…") : t("No games scheduled.")}</p>
      )}
    </section>
  );
}

function GameCard({
  game,
  current,
  hasChannel,
  onPreview,
  onSelect,
}: {
  game: SportsGame;
  current: boolean;
  hasChannel: boolean;
  onPreview: () => void;
  onSelect: () => void;
}) {
  const t = useT();
  const date = useEventDate();
  const locale = useUiLanguage();
  const ref = useRef<HTMLButtonElement>(null);
  const visible = useInViewport(ref);
  const images = useGameArt(visible ? game : undefined);
  const [failed, setFailed] = useState<string[]>([]);
  const image = images.find((u) => !failed.includes(u));
  const league = hubLeague(game.league);
  const time =
    game.state === "in"
      ? `${game.away.score ?? ""} – ${game.home.score ?? ""}${game.detail ? ` · ${game.detail}` : ""}`
      : game.state === "pre" && game.startMs - Date.now() < 20 * 3600_000
        ? new Date(game.startMs).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })
        : date(game.startMs, false, game.dateOnly);
  return (
    <button
      ref={ref}
      type="button"
      className="sh-prime-card"
      aria-current={current || undefined}
      aria-label={`${hotEventTitle(game)} · ${time}`}
      onFocus={onPreview}
      onMouseEnter={onPreview}
      onClick={onSelect}
    >
      <span className="sh-prime-card-art">
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setFailed((f) => [...f, image])}
          />
        ) : (
          <span className="sh-prime-card-logos">
            <EventLogo side={game.away} large fallback={league?.logo} sport={league?.group} />
            <EventLogo side={game.home} large fallback={league?.logo} sport={league?.group} />
          </span>
        )}
        {game.state === "in" && <b className="sh-prime-live is-card">{t("Live")}</b>}
        {hasChannel && game.state !== "post" && (
          <span className="sh-prime-card-tv" aria-hidden>
            <Radio size={14} />
          </span>
        )}
      </span>
      <span className="sh-prime-card-copy">
        <strong>
          <HotTeamTitle game={game} />
        </strong>
        <small>
          {league ? getLeagueLabel(league) : game.league} · {time}
        </small>
      </span>
    </button>
  );
}

function ChannelCard({
  channel,
  title,
  live,
  current,
  onPreview,
  onSelect,
}: {
  channel: IptvChannel;
  title: string;
  live: boolean;
  current: boolean;
  onPreview: () => void;
  onSelect: () => void;
}) {
  const t = useT();
  const q = qualityLabel(channel.name);
  return (
    <button
      type="button"
      className="sh-prime-card"
      aria-current={current || undefined}
      aria-label={title}
      onFocus={onPreview}
      onMouseEnter={onPreview}
      onClick={onSelect}
    >
      <span className="sh-prime-card-art is-channel">
        {channel.logo ? (
          <img src={channel.logo} alt="" loading="lazy" draggable={false} />
        ) : (
          <Radio size={34} />
        )}
        {live && <b className="sh-prime-live is-card">{t("Live")}</b>}
      </span>
      <span className="sh-prime-card-copy">
        <strong dir="auto">{title}</strong>
        <small>
          {channel.name}
          {q ? ` · ${q}` : ""}
        </small>
      </span>
    </button>
  );
}
