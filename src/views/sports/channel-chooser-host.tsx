import { Play, Tv } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { IptvChannel } from "@/lib/iptv/types";
import { closeChannelChooser, useChannelChoice } from "@/lib/sports/channel-chooser";
import { setGameFeeds } from "@/lib/sports/game-feeds";
import { isOtherLanguageFeed } from "@/lib/sports/iptv-match";
import { JlDialog } from "@/views/live/live-home/jl-sports/jl-dialog";

/** The one "Pick a channel" list for a game, opened by chooseChannel from any Watch button. */
export function ChannelChooserHost() {
  const t = useT();
  const choice = useChannelChoice();
  if (!choice) return null;
  // English feeds first; Spanish and other-language feeds after them, under their own heading,
  // so the first channel in the list is never one the viewer can't follow.
  const main = choice.channels.filter((c) => !isOtherLanguageFeed(c.name));
  const other = choice.channels.filter((c) => isOtherLanguageFeed(c.name));
  const row = (c: IptvChannel, otherLanguage: boolean) => (
    <button
      key={c.id}
      type="button"
      onClick={() => {
        closeChannelChooser();
        // The player's "Other feeds for this game" (Down while watching) switches among these.
        setGameFeeds(choice.title, [c, ...[...main, ...other].filter((x) => x.id !== c.id)]);
        choice.play(c);
      }}
      className="flex items-center gap-3 rounded-xl border border-edge-soft bg-canvas/40 px-3.5 py-2.5 text-start transition-colors hover:border-edge focus:border-ink-subtle focus:outline-none"
    >
      {c.logo ? (
        <img
          src={c.logo}
          alt=""
          className="h-7 w-7 shrink-0 rounded object-contain"
          loading="lazy"
        />
      ) : (
        <Tv size={18} className="shrink-0 text-ink-subtle" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[13.5px] font-medium text-ink">{c.name}</span>
        <span className="truncate text-[11.5px] text-ink-subtle">
          {otherLanguage ? t("Spanish or other language") : c.group}
        </span>
      </span>
      <Play size={14} fill="currentColor" strokeWidth={0} className="shrink-0 text-accent" />
    </button>
  );
  const heading = (text: string) => (
    <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
      {text}
    </h3>
  );
  return (
    <JlDialog title={choice.title} onClose={closeChannelChooser}>
      <div data-dialog-body className="flex flex-col gap-1.5">
        {heading(t("Pick a channel"))}
        {choice.channels.length === 0 && (
          <p className="text-[13px] text-ink-subtle">
            {t("None of your channels lists this game yet.")}
          </p>
        )}
        {main.map((c) => row(c, false))}
        {other.length > 0 && (
          <div className="mt-2 flex flex-col gap-1.5">
            {heading(t("Other languages"))}
            {other.map((c) => row(c, true))}
          </div>
        )}
      </div>
    </JlDialog>
  );
}
