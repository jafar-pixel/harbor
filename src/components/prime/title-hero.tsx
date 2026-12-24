import { useEffect, useState, type ReactNode } from "react";
import { Info } from "lucide-react";
import { upsizeTmdb } from "@/components/featured-banner/types";
import { ImdbIcon } from "@/components/icons/imdb-icon";
import { Play } from "@/components/icons/play-filled";
import type { Meta } from "@/lib/cinemeta";
import { useFocusedCard } from "@/lib/focus-preview";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { smartPlayEpisode } from "@/lib/smart-play";
import { useTitleLogo } from "@/lib/title-logo";
import { useView } from "@/lib/view";
import { useBpEnrichFor } from "@/views/big-picture/use-bp-enrich";
import { PrimeHero } from "./prime-hero";
import { useHeroTrailer } from "./use-hero-trailer";
import { useSettled } from "./use-settled";

/**
 * The hero of a page of title rows (Home, Movies, Shows). It shows the title card the remote last
 * focused on this page, and the page's first featured title until then, so moving along the rows
 * changes the picture and copy at the top, never the shape of the page.
 */
export function TitleHero({
  scroller,
  featured,
  eyebrow,
  className,
  rotateMs,
  extraActions,
}: {
  scroller: HTMLElement | null;
  featured: Meta[];
  eyebrow?: string;
  className?: string;
  /** Until the remote reaches the rows, step through the featured titles this often. */
  rotateMs?: number;
  /** More buttons after Play and More info, for the title shown. */
  extraActions?: (meta: Meta) => ReactNode;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { openMeta, openPicker, player } = useView();
  // While anything plays, this page sits under the player: the hero stands still and stays quiet.
  const paused = !!player;
  const focused = useFocusedCard();
  const fromRows =
    !!focused && !!scroller && focused.el.isConnected && scroller.contains(focused.el);
  const [slide, setSlide] = useState(0);
  const rotating = !fromRows && !paused && !!rotateMs && featured.length > 1;
  useEffect(() => {
    if (!rotating) return;
    const id = window.setInterval(() => setSlide((i) => i + 1), rotateMs);
    return () => window.clearInterval(id);
  }, [rotating, rotateMs]);
  const wanted = fromRows
    ? focused.meta
    : (featured[featured.length ? slide % featured.length : 0] ?? null);
  // Follow the remote once it rests on a card, not for every card it passes.
  const meta = useSettled(wanted, 320);
  const enrich = useBpEnrichFor(meta, !!meta);
  // The enrichment trails a render behind the focus: only use it for the title it is for.
  const detail = meta && enrich.id === meta.id ? enrich.detail : null;
  const pinnedLogo = useTitleLogo(meta?.id);
  const trailer = useHeroTrailer(meta, paused);
  if (!meta) return null;

  const rating = meta.imdbRating || detail?.rating;
  const facts = [
    rating && (
      <span className="inline-flex items-center gap-1.5">
        <ImdbIcon className="h-4 w-auto" /> {rating}
      </span>
    ),
    detail?.year || meta.releaseInfo,
    detail?.runtime,
    ...(detail?.genres ?? meta.genres ?? []).slice(0, 3),
  ];
  const kind = meta.type === "series" ? t("Series") : meta.type === "movie" ? t("Movie") : "";
  return (
    <PrimeHero
      itemKey={meta.id}
      label={meta.name}
      className={`${className ?? ""}${paused ? " is-paused" : ""}`}
      trailerSlot={trailer.slot}
      trailerPlaying={trailer.playing}
      image={[upsizeTmdb(detail?.backdrop || meta.background), upsizeTmdb(meta.poster)]}
      logo={pinnedLogo || detail?.logo || meta.logo}
      eyebrow={fromRows ? kind : eyebrow || kind}
      title={meta.name}
      facts={facts}
      overview={detail?.overview || meta.description}
      actions={
        <>
          <button
            type="button"
            className="prime-watch"
            data-tv-initial-focus
            onClick={() =>
              openPicker(meta, smartPlayEpisode(meta), { autoPlay: settings.instantPlay })
            }
          >
            <Play size={18} />
            {t("Play")}
          </button>
          <button type="button" className="prime-secondary" onClick={() => openMeta(meta)}>
            <Info size={18} />
            {t("More info")}
          </button>
          {extraActions?.(meta)}
        </>
      }
    />
  );
}
