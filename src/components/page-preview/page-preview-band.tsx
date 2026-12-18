import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ImdbIcon } from "@/components/icons/imdb-icon";
import { upsizeTmdb } from "@/components/featured-banner/types";
import { useFocusedCard } from "@/lib/focus-preview";
import { useBpEnrichFor } from "@/views/big-picture/use-bp-enrich";
import "./page-preview-band.css";

type Box = { top: number; left: number; width: number; height: number };

const bandHeight = () => Math.round(Math.min(600, Math.max(300, window.innerHeight * 0.5)));

/** The scroller's title card that has keyboard or remote focus right now, if any. */
function useFocusedCardIn(scroller: HTMLElement | null): HTMLElement | null {
  const [card, setCard] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!scroller) return;
    const update = () => {
      const a = document.activeElement;
      const pointer = document.documentElement.getAttribute("data-input-modality") === "pointer";
      setCard(
        !pointer &&
          a instanceof HTMLElement &&
          scroller.contains(a) &&
          a.matches("[data-media-card]")
          ? a
          : null,
      );
    };
    // Focus moving card to card: the focusin that follows decides, so the band never blinks.
    const left = (e: FocusEvent) => {
      if (!e.relatedTarget) update();
    };
    update();
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", left);
    // A mouse move switches the app to pointer mode: the page goes back to its own hero.
    const modality = new MutationObserver(update);
    modality.observe(document.documentElement, { attributeFilter: ["data-input-modality"] });
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", left);
      modality.disconnect();
    };
  }, [scroller]);
  return card;
}

/**
 * Netflix-style preview for a page of rows. While the remote (or keyboard) moves through the
 * title cards, a band pinned to the top of the page shows the title the focus is on: its
 * backdrop, logo, year, rating and synopsis. The rows scroll under it, so moving between cards
 * changes the picture, not the page. Mouse users and the page's own hero are untouched: the band
 * only shows while a card has keyboard focus, and takes no clicks.
 */
export function PagePreviewBand({ scroller }: { scroller: HTMLElement | null }) {
  const card = useFocusedCardIn(scroller);
  const focused = useFocusedCard();
  const meta = card && focused?.el === card ? focused.meta : null;
  const visible = !!meta;
  const enrich = useBpEnrichFor(meta, visible);
  // The enrichment trails a render behind the focus: only use it for the title it is for.
  const detail = meta && enrich.id === meta.id ? enrich.detail : null;
  const [box, setBox] = useState<Box | null>(null);

  useLayoutEffect(() => {
    if (!scroller || !visible) {
      setBox(null);
      return;
    }
    const measure = () => {
      const r = scroller.getBoundingClientRect();
      // Below the small docked player when one is up, so the band never sits under it.
      const dock = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--hd-bottom") || "0",
      );
      const top = Math.max(r.top, Number.isFinite(dock) ? dock : 0);
      const height = bandHeight();
      setBox({ top, left: r.left, width: r.width, height });
      // Focused cards centre in the room left under the band, never behind it.
      scroller.style.scrollPaddingTop = `${top - r.top + height}px`;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(scroller);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      scroller.style.scrollPaddingTop = "";
    };
  }, [scroller, visible]);

  // The band appears as focus reaches the rows: bring the focused card back into the room under
  // it (the move that focused it scrolled before the band was there).
  useEffect(() => {
    if (box && card)
      card.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
  }, [!!box]);

  if (!meta || !box) return null;
  const backdrop = upsizeTmdb(detail?.backdrop || meta.background || meta.poster);
  const logo = detail?.logo || meta.logo;
  const overview = detail?.overview || meta.description;
  const facts = [
    detail?.year || meta.releaseInfo,
    detail?.runtime,
    ...(detail?.genres ?? []).slice(0, 3),
  ].filter((f): f is string => !!f);
  const rating = meta.imdbRating || detail?.rating;

  return createPortal(
    <div
      className="page-preview-band"
      aria-hidden="true"
      style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
    >
      {backdrop && <img key={backdrop} src={backdrop} alt="" draggable={false} decoding="async" />}
      <div className="page-preview-shade" />
      <div className="page-preview-copy">
        {logo ? (
          <img className="page-preview-logo" src={logo} alt="" draggable={false} />
        ) : (
          <h2>{meta.name}</h2>
        )}
        {(facts.length > 0 || rating) && (
          <p className="page-preview-facts">
            {rating && (
              <span className="inline-flex items-center gap-1.5">
                <ImdbIcon className="h-4 w-auto" /> {rating}
              </span>
            )}
            {facts.map((f) => (
              <span key={f}>{f}</span>
            ))}
          </p>
        )}
        {overview && <p className="page-preview-overview">{overview}</p>}
      </div>
    </div>,
    document.body,
  );
}
