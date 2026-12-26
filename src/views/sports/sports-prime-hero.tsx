import { chooseChannel } from "@/lib/sports/channel-chooser";
import type { ReactNode } from "react";
import { Info, Radio } from "lucide-react";
import { Play } from "@/components/icons/play-filled";
import { PrimeHero } from "@/components/prime/prime-hero";
import { useSettled } from "@/components/prime/use-settled";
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
  // Follow the remote once it rests on a card, not for every card it passes.
  const item = useSettled(useHubHero(), 320);
  const game = item?.kind === "game" ? item.game : undefined;
  const art = useGameArt(game);
  const copy = useHeroCopy(item);
  const channel = item?.channels[0];
  return (
    <PrimeHero
      itemKey={item ? hubHeroKey(item) : "none"}
      label={item ? heroTitle(item) : undefined}
      image={art}
      fallbackLogo={channel?.logo}
      eyebrow={copy?.eyebrow}
      title={copy?.title}
      facts={copy?.facts}
      actions={
        item && (
          <>
            {channel && (
              <button
                type="button"
                className="prime-watch"
                onClick={() =>
                  item.kind === "game"
                    ? chooseChannel({
                        title: heroTitle(item),
                        channels: item.channels,
                        play: onWatch,
                      })
                    : onWatch(channel)
                }
              >
                <Play size={18} />
                {game?.state === "pre" ? t("Watch channel") : t("Watch")}
              </button>
            )}
            {game && (
              <button type="button" className="prime-secondary" onClick={() => onOpen(game)}>
                <Info size={18} />
                {t("Details")}
              </button>
            )}
            {game?.state === "pre" && <SportsReminderButton game={game} />}
          </>
        )
      }
    />
  );
}

function heroTitle(item: NonNullable<ReturnType<typeof useHubHero>>): string {
  return item.kind === "game" ? hotEventTitle(item.game) : item.title;
}

type HeroCopy = { eyebrow: ReactNode; title: ReactNode; facts: ReactNode[] };

function useHeroCopy(item: ReturnType<typeof useHubHero>): HeroCopy | undefined {
  const t = useT();
  const date = useEventDate();
  if (!item) return undefined;
  if (item.kind === "game") return gameCopy(item.game, t, date);
  const ch = item.channels[0];
  return {
    eyebrow: (
      <>
        <Radio size={18} />
        {t("Sports channel")}
        {item.live && <b className="sh-prime-live">{t("Live")}</b>}
      </>
    ),
    title: <span dir="auto">{item.title}</span>,
    facts: ch ? [ch.name, ch.group] : [],
  };
}

function gameCopy(
  game: SportsGame,
  t: ReturnType<typeof useT>,
  date: ReturnType<typeof useEventDate>,
): HeroCopy {
  const league = hubLeague(game.league);
  const when =
    game.state === "in"
      ? `${game.away.score ?? ""} – ${game.home.score ?? ""}${game.detail ? ` · ${game.detail}` : ""}`
      : game.state === "post"
        ? `${t("Final")} · ${game.away.score ?? ""} – ${game.home.score ?? ""}`
        : date(game.startMs, false, game.dateOnly);
  return {
    eyebrow: (
      <>
        {league && <LeagueLogo league={league} size={22} />}
        {league ? getLeagueLabel(league) : game.league}
        {game.state === "in" && <b className="sh-prime-live">{t("Live")}</b>}
      </>
    ),
    title: <HotTeamTitle game={game} />,
    facts: [when, game.context?.name, game.context?.venue],
  };
}
