import { useEffect, useRef, useState, type ReactNode } from "react";
import "./prime-hero.css";

/**
 * The streaming-app hero every main tab opens on: one full-width picture on the right that fades
 * into the page, and the title, facts, synopsis and buttons on the left. The page decides what it
 * shows (the title or game the remote is on); this only draws it. With the remote or keyboard it
 * stays at the top while the rows scroll under it, and focused rows centre below it.
 */
export function PrimeHero({
  itemKey,
  image,
  logo,
  fallbackLogo,
  eyebrow,
  title,
  facts,
  overview,
  actions,
  label,
  className = "",
}: {
  /** Changes when the item changes, so the picture and copy fade in again. */
  itemKey: string;
  /** Pictures to try in order; one that fails to load moves to the next. */
  image: (string | undefined | null)[];
  /** The title's logo, drawn instead of the title text when there is one. */
  logo?: string;
  /** A channel or league logo shown small on the right when there is no picture at all. */
  fallbackLogo?: string | null;
  eyebrow?: ReactNode;
  title: ReactNode;
  facts?: ReactNode[];
  overview?: string;
  actions?: ReactNode;
  label?: string;
  /** Extra classes, e.g. margins that let the hero reach the page edges past its padding. */
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useStickyRoom(ref);
  const images = image.filter((u): u is string => !!u);
  const [failed, setFailed] = useState<string[]>([]);
  const picture = images.find((u) => !failed.includes(u));
  const [logoFailed, setLogoFailed] = useState("");
  const shownFacts = (facts ?? []).filter(Boolean);

  return (
    <section ref={ref} className={`prime-hero is-sticky ${className}`} aria-label={label}>
      {picture ? (
        <img
          key={`${itemKey}|${picture}`}
          className="prime-art"
          src={picture}
          alt=""
          draggable={false}
          decoding="async"
          onError={() => setFailed((f) => [...f, picture])}
        />
      ) : fallbackLogo ? (
        <img key={itemKey} className="prime-art is-logo" src={fallbackLogo} alt="" />
      ) : null}
      <div className="prime-shade" />
      <div className="prime-copy" key={itemKey}>
        {eyebrow && <span className="prime-eyebrow">{eyebrow}</span>}
        {logo && logo !== logoFailed ? (
          <img
            className="prime-logo"
            src={logo}
            alt={typeof title === "string" ? title : ""}
            draggable={false}
            onError={() => setLogoFailed(logo)}
          />
        ) : (
          <h2>{title}</h2>
        )}
        {shownFacts.length > 0 && (
          <p className="prime-facts">
            {shownFacts.map((f, i) => (
              <span key={i}>{f}</span>
            ))}
          </p>
        )}
        {overview && <p className="prime-overview">{overview}</p>}
        {actions && <div className="prime-actions">{actions}</div>}
      </div>
    </section>
  );
}

/** While the hero is pinned, the page's scroller leaves its height free at the top for focus. */
function useStickyRoom(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let scroller: HTMLElement | null = el.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY))
      scroller = scroller.parentElement;
    if (!scroller) return;
    const target = scroller;
    const before = target.style.scrollPaddingTop;
    const apply = () => {
      const pinned =
        document.documentElement.getAttribute("data-input-modality") !== "pointer" &&
        getComputedStyle(el).position === "sticky";
      target.style.scrollPaddingTop = pinned ? `${el.offsetHeight}px` : before;
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    const mo = new MutationObserver(apply);
    mo.observe(document.documentElement, { attributeFilter: ["data-input-modality", "style"] });
    return () => {
      ro.disconnect();
      mo.disconnect();
      target.style.scrollPaddingTop = before;
    };
  }, [ref]);
}
