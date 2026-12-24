import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Lock, Mic, Monitor, Mountain, PanelLeftOpen, Search } from "lucide-react";
import { HarborMark } from "@/components/icons/harbor-mark";
import { ParentalPinModal } from "@/components/parental-pin-modal";
import { ProfileChip } from "@/chrome/sidebar/profile-chip";
import { applyNavCustomization, useAvailableNavItems, type NavItem } from "@/chrome/nav-items";
import { useT } from "@/lib/i18n";
import { setNavReturnTarget, tvFocus, usingPointer } from "@/lib/keyboard-navigation";
import { useParental } from "@/lib/parental";
import { useActiveKid } from "@/lib/profiles";
import { useSearch } from "@/lib/search-context";
import { setSportsSearchOpen } from "@/lib/sports/sports-search-store";
import { MUSIC_SEARCH_EVENT } from "@/lib/music/hub/styles";
import { startTvVoiceSearch, tvVoiceSearchAvailable } from "@/lib/tv-keyboard";
import { useSettings } from "@/lib/settings";
import { usePreviewNavCustomization } from "@/lib/theme-preview";
import { useView, type View } from "@/lib/view";
import { enterBigPicture } from "@/lib/big-picture";
import { SFX } from "@/lib/sfx";
import { shouldOfferBigPicture } from "@/views/big-picture/bp-logic";
import { openEnvironments, useEnvironmentsOffered } from "@/views/environments/environments-panel";
import "./prime-rail.css";

/** What the rail shows; every other tab is one step away under More. */
const RAIL_IDS = new Set(["home", "movies", "shows", "live", "sports", "black-cinema"]);

/**
 * The streaming-app menu: a slim column of icons down the left edge. When the remote moves onto
 * it (or the mouse rests on it) it opens over the page with labels, and closes again when focus
 * goes back to the page, so the page always keeps the full width.
 */
export function PrimeRail() {
  const t = useT();
  const { view, setView, chromeHidden } = useView();
  const { settings, update } = useSettings();
  const { locked, unlock, hiddenTabs } = useParental();
  const kid = useActiveKid();
  const { setOpen: setSearchOpen } = useSearch();
  const [voice] = useState(tvVoiceSearchAvailable);
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [pinFor, setPinFor] = useState<View | null>(null);
  const environments = useEnvironmentsOffered();
  const panelRef = useRef<HTMLElement>(null);
  // A mouse that moves off the menu closes it, wherever focus was left.
  useEffect(() => {
    if (!open) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !panelRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setMore(false);
      }
    };
    document.addEventListener("pointermove", onMove);
    return () => document.removeEventListener("pointermove", onMove);
  }, [open]);
  const bigPicture = shouldOfferBigPicture({
    kidProfileActive: kid !== null,
    buttonEnabled: settings.bigPictureButton,
    suppressedByChrome: false,
  });

  const items = applyNavCustomization(
    useAvailableNavItems(),
    usePreviewNavCustomization(settings.navCustomization),
  ).filter((item) => {
    if (kid) return item.view === "kids";
    if (item.view === "kids") return false;
    if (item.view === "vod" && !settings.showPlaylistsTab) return false;
    if (item.hideKey && settings.hideContent[item.hideKey]) return false;
    if (locked && item.parentalKey && hiddenTabs[item.parentalKey]) return false;
    return true;
  });
  const main = kid ? items : items.filter((i) => RAIL_IDS.has(i.id));
  const rest = kid ? [] : items.filter((i) => !RAIL_IDS.has(i.id));
  // The tab in use is always on the rail, even when it lives under More.
  const current = rest.find((i) => i.view === view);

  const go = (item: NavItem) => {
    if (item.pinGated && locked) setPinFor(item.view);
    else setView(item.view);
  };

  return (
    <>
      <aside
        data-harbor-sidebar
        data-collapsed="true"
        aria-hidden={chromeHidden}
        className={`prime-rail ${chromeHidden ? "is-hidden" : ""}`}
      >
        <nav
          ref={panelRef}
          className={`prime-rail-panel ${open ? "is-open" : ""}`}
          aria-label={t("Menu")}
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => {
            if (usingPointer() || !document.activeElement?.closest(".prime-rail")) {
              setOpen(false);
              setMore(false);
            }
          }}
          // A mouse click leaves focus on the button; only the remote and keyboard open on focus.
          onFocus={(e) => {
            if (usingPointer()) return;
            setOpen(true);
            const from = e.relatedTarget as HTMLElement | null;
            if (from && !e.currentTarget.contains(from)) {
              // Coming in from the page: land on the tab in use, as streaming apps do, and let
              // Right go back to where the remote was.
              setNavReturnTarget(from);
              const here = e.currentTarget.querySelector<HTMLElement>(".prime-rail-item.is-active");
              if (here && here !== e.target) tvFocus(here);
            }
          }}
          onBlur={(e) => {
            if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
            setOpen(false);
            setMore(false);
          }}
        >
          <div className="prime-rail-brand" data-tauri-drag-region>
            <HarborMark className="h-9 w-9 shrink-0" />
          </div>
          <div className="prime-rail-list">
            <RailButton
              icon={<Search size={24} strokeWidth={2.1} />}
              label={t("Search")}
              // In Sports and Music the search is the hub's own.
              onClick={() =>
                view === "sports"
                  ? setSportsSearchOpen(true)
                  : view === "music"
                    ? window.dispatchEvent(new Event(MUSIC_SEARCH_EVENT))
                    : setSearchOpen(true)
              }
            />
            {voice && (
              <RailButton
                icon={<Mic size={24} strokeWidth={2.1} />}
                label={t("Voice search")}
                // Says what to look for; the words open this page's search (Sports: its own).
                onClick={startTvVoiceSearch}
              />
            )}
            {main.map((item) => (
              <RailItem key={item.id} item={item} active={view === item.view} onGo={go} />
            ))}
            {current && <RailItem item={current} active onGo={go} />}
            {rest.length > 0 && (
              <RailButton
                icon={
                  <ChevronDown
                    size={24}
                    strokeWidth={2.1}
                    className={`transition-transform ${more ? "rotate-180" : ""}`}
                  />
                }
                label={t("More")}
                expanded={more}
                onClick={() => setMore((m) => !m)}
              />
            )}
            {more && (
              <div className="prime-rail-more">
                {rest
                  .filter((i) => i !== current)
                  .map((item) => (
                    <RailItem
                      key={item.id}
                      item={item}
                      active={false}
                      gated={!!item.pinGated && locked}
                      onGo={go}
                    />
                  ))}
                {bigPicture && (
                  <RailButton
                    icon={<Monitor size={22} strokeWidth={2} />}
                    label={t("Big Picture")}
                    onClick={() => {
                      SFX.open();
                      enterBigPicture();
                    }}
                  />
                )}
                {environments && (
                  <RailButton
                    icon={<Mountain size={22} strokeWidth={2} />}
                    label={t("Environments")}
                    onClick={openEnvironments}
                  />
                )}
                <RailButton
                  icon={<PanelLeftOpen size={22} strokeWidth={2} className="dir-icon" />}
                  label={t("Expand sidebar")}
                  onClick={() => update({ sidebarCollapsed: false })}
                />
              </div>
            )}
          </div>
          <div className="prime-rail-foot">
            <ProfileChip collapsed={!open} />
          </div>
        </nav>
      </aside>
      {open && <div className="prime-rail-scrim" aria-hidden />}
      {pinFor && (
        <ParentalPinModal
          mode={{
            kind: "unlock",
            onUnlock: () => {
              const v = pinFor;
              setPinFor(null);
              if (v) setView(v);
            },
            onCancel: () => setPinFor(null),
          }}
          verify={unlock}
        />
      )}
    </>
  );
}

function RailItem({
  item,
  active,
  gated = false,
  onGo,
}: {
  item: NavItem;
  active: boolean;
  gated?: boolean;
  onGo: (item: NavItem) => void;
}) {
  const t = useT();
  const [hovered, setHovered] = useState(false);
  return (
    <RailButton
      icon={
        <span className="relative inline-flex">
          {item.render(active || hovered, hovered)}
          {gated && (
            <span className="absolute -bottom-1 -end-1 flex h-4 w-4 items-center justify-center rounded-full bg-canvas ring-1 ring-edge">
              <Lock size={9} strokeWidth={2.4} />
            </span>
          )}
        </span>
      }
      label={t(item.label)}
      active={active}
      view={item.view}
      onHover={setHovered}
      onClick={() => onGo(item)}
    />
  );
}

function RailButton({
  icon,
  label,
  active = false,
  expanded,
  view,
  onHover,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
  expanded?: boolean;
  view?: View;
  onHover?: (on: boolean) => void;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`prime-rail-item ${active ? "is-active" : ""}`}
      data-harbor-nav={view}
      data-active={active ? "" : undefined}
      aria-current={active ? "page" : undefined}
      aria-expanded={expanded}
      aria-label={label}
      title={label}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      onClick={onClick}
    >
      <span className="prime-rail-icon">{icon}</span>
      <span className="prime-rail-label">{label}</span>
    </button>
  );
}
