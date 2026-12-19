import { useState } from "react";
import { Info, Radio } from "lucide-react";
import { Play } from "@/components/icons/play-filled";
import { useT } from "@/lib/i18n";
import type { IptvChannel } from "@/lib/iptv/types";
import { getLeagueLabel, type SportsGame } from "@/lib/sports/espn";
import { isLeagueFanart } from "@/lib/sports/hub-artwork";
import { hubLeague } from "@/lib/sports/hub-data";
import { useEventDate } from "./hub-cards";
import { hubHeroKey, useHubHero } from "./hub-hero-store";
import { HotTeamTitle, hotEventTitle } from "./hot-events";
import { LeagueLogo } from "./league-logo";
import { SportsReminderButton } from "./reminder-button";
import { useSportsArtwork } from "./use-artwork";

/** The best picture for a game: team fan art first, never one league picture for every game. */
export function useGameArt(game: SportsGame | undefined): string[] {
  const art = useSportsArtwork(game);
  if (!game) return [];
  const backdrop = isLeagueFanart(game, art.backdrop) ? undefined : art.backdrop;
  return [backdrop, art.poster, game.artwork, game.poster, art.backdrop].filter(
    (url): url is string => !!url,
  );
}

/**
 * The top of the Sports Hub, streaming-app style: one full-width picture of the game the remote
 * is on, with its league, teams, time and Watch. It follows the rows below as focus moves, so the
 * page never changes shape. While a game plays in the small player, that video is the top of the
 * page instead (hub.css hides this then).
 */
export function SportsPrimeHero({
  onWatch,
  onOpen,
}: {
  onWatch: (channel: IptvChannel) => void;
  onOpen: (game: SportsGame) => void;
}) {
  const t = useT();
  const item = useHubHero();
  const game = item?.kind === "game" ? item.game : undefined;
  return (
    <section className="sh-prime-hero" aria-label={item ? heroTitle(item) : undefined}>
      {item && <HeroArt key={hubHeroKey(item)} game={game} logo={item.channels[0]?.logo} />}
      <div className="sh-prime-shade" />
      {item && (
        <div className="sh-prime-copy" key={hubHeroKey(item)}>
          {item.kind === "game" ? <GameCopy game={item.game} /> : <ChannelCopy item={item} />}
          <div className="sh-prime-actions">
            {item.channels[0] && (
              <button
                type="button"
                className="sh-prime-watch"
                onClick={() => onWatch(item.channels[0]!)}
              >
                <Play size={18} />
                {game?.state === "pre" ? t("Watch channel") : t("Watch")}
              </button>
            )}
            {game && (
              <button type="button" className="sh-prime-secondary" onClick={() => onOpen(game)}>
                <Info size={18} />
                {t("Details")}
              </button>
            )}
            {game?.state === "pre" && <SportsReminderButton game={game} />}
          </div>
        </div>
      )}
    </section>
  );
}

function heroTitle(item: NonNullable<ReturnType<typeof useHubHero>>): string {
  return item.kind === "game" ? hotEventTitle(item.game) : item.title;
}

function HeroArt({ game, logo }: { game?: SportsGame; logo?: string | null }) {
  const images = useGameArt(game);
  const [failed, setFailed] = useState<string[]>([]);
  const image = images.find((u) => !failed.includes(u));
  if (image)
    return (
      <img
        className="sh-prime-art"
        src={image}
        alt=""
        draggable={false}
        decoding="async"
        onError={() => setFailed((f) => [...f, image])}
      />
    );
  if (logo) return <img className="sh-prime-art is-logo" src={logo} alt="" draggable={false} />;
  return null;
}

function GameCopy({ game }: { game: SportsGame }) {
  const t = useT();
  const date = useEventDate();
  const league = hubLeague(game.league);
  const when =
    game.state === "in"
      ? `${game.away.score ?? ""} – ${game.home.score ?? ""}${game.detail ? ` · ${game.detail}` : ""}`
      : game.state === "post"
        ? `${t("Final")} · ${game.away.score ?? ""} – ${game.home.score ?? ""}`
        : date(game.startMs, false, game.dateOnly);
  return (
    <>
      <span className="sh-prime-eyebrow">
        {league && <LeagueLogo league={league} size={22} />}
        {league ? getLeagueLabel(league) : game.league}
        {game.state === "in" && <b className="sh-prime-live">{t("Live")}</b>}
      </span>
      <h2>
        <HotTeamTitle game={game} />
      </h2>
      <p className="sh-prime-facts">
        <span>{when}</span>
        {game.context?.name && <span>{game.context.name}</span>}
        {game.context?.venue && <span>{game.context.venue}</span>}
      </p>
    </>
  );
}

function ChannelCopy({
  item,
}: {
  item: { title: string; live: boolean; channels: IptvChannel[] };
}) {
  const t = useT();
  const ch = item.channels[0];
  return (
    <>
      <span className="sh-prime-eyebrow">
        <Radio size={18} />
        {t("Sports channel")}
        {item.live && <b className="sh-prime-live">{t("Live")}</b>}
      </span>
      <h2 dir="auto">{item.title}</h2>
      {ch && (
        <p className="sh-prime-facts">
          <span>{ch.name}</span>
          {ch.group && <span>{ch.group}</span>}
        </p>
      )}
    </>
  );
}
