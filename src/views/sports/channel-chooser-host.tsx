import { Play, Tv } from "lucide-react";
import { useT } from "@/lib/i18n";
import { closeChannelChooser, useChannelChoice } from "@/lib/sports/channel-chooser";
import { JlDialog } from "@/views/live/live-home/jl-sports/jl-dialog";

/** The one "Pick a channel" list for a game, opened by chooseChannel from any Watch button. */
export function ChannelChooserHost() {
  const t = useT();
  const choice = useChannelChoice();
  if (!choice) return null;
  return (
    <JlDialog title={choice.title} onClose={closeChannelChooser}>
      <div data-dialog-body className="flex flex-col gap-1.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
          {t("Pick a channel")}
        </h3>
        {choice.channels.length === 0 && (
          <p className="text-[13px] text-ink-subtle">
            {t("None of your channels lists this game yet.")}
          </p>
        )}
        {choice.channels.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              closeChannelChooser();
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
              {c.group && <span className="truncate text-[11.5px] text-ink-subtle">{c.group}</span>}
            </span>
            <Play size={14} fill="currentColor" strokeWidth={0} className="shrink-0 text-accent" />
          </button>
        ))}
      </div>
    </JlDialog>
  );
}
