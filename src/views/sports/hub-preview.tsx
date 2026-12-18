import { useState } from "react";
import { useT } from "@/lib/i18n";
import { getLeagueLabel, type SportsGame } from "@/lib/sports/espn";
import { isLeagueFanart } from "@/lib/sports/hub-artwork";
import { hubLeague } from "@/lib/sports/hub-data";
import { useEventDate } from "./hub-cards";
import { HotTeamTitle } from "./hot-events";
import { LeagueLogo } from "./league-logo";
import { useSportsArtwork } from "./use-artwork";

/**
 * What fills the Sports TV while nothing is on it, Netflix-style: the game the remote is on,
 * shown with its team fan art, league and start time. It changes as focus moves, so the page
 * around it never shifts.
 */
export function HubPreview({ game }: { game: SportsGame }) {
  const t = useT();
  const date = useEventDate();
  const art = useSportsArtwork(game);
  const league = hubLeague(game.league);
  const [failed, setFailed] = useState<string[]>([]);
  const backdrop = isLeagueFanart(game, art.backdrop) ? undefined : art.backdrop;
  const image = [backdrop, art.poster, game.artwork, game.poster, art.backdrop].find(
    (url): url is string => !!url && !failed.includes(url),
  );

  return (
    <div className="hub-preview absolute inset-0" aria-live="polite">
      {image && (
        <img
          key={image}
          src={image}
          alt=""
          draggable={false}
          decoding="async"
          onError={() => setFailed((prior) => [...prior, image])}
          className="hub-preview-art absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/45 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 to-transparent" />
      <div className="absolute bottom-0 start-0 flex max-w-[70%] flex-col gap-2 p-6">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-white/80">
          {league && <LeagueLogo league={league} size={22} />}
          {league ? getLeagueLabel(league) : game.league}
          {game.state === "in" && (
            <span className="rounded bg-danger px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white">
              {t("Live")}
            </span>
          )}
        </span>
        <h3 className="text-[clamp(20px,2.4vw,34px)] font-bold leading-tight text-white">
          <HotTeamTitle game={game} />
        </h3>
        <span className="text-[14px] font-medium text-white/80">
          {game.state === "in"
            ? `${game.away.score ?? ""} : ${game.home.score ?? ""} · ${game.detail ?? ""}`
            : date(game.startMs, false, game.dateOnly)}
        </span>
        {game.context?.venue && (
          <span className="text-[12.5px] text-white/60">{game.context.venue}</span>
        )}
      </div>
    </div>
  );
}
