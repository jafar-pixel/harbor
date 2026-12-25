import { useEffect, useRef, useState } from "react";
import { AudioLines } from "lucide-react";
import { useSettings } from "@/lib/settings";
import { identifyNowPlaying, SONG_ID_REQUEST_EVENT } from "@/lib/song-id";
import { Tooltip } from "@/components/player/transport/tooltip";
import { useT } from "@/lib/i18n";

export function IdentifySongButton({
  className,
  tight,
  editing,
  iconUrl,
}: {
  className?: string;
  tight?: boolean;
  editing?: boolean;
  iconUrl?: string;
}) {
  const t = useT();
  const { settings } = useSettings();
  const [pending, setPending] = useState(false);

  // Voice ("who's singing this?") asks the open player's button; the first one mounted answers.
  const run = useRef<() => void>(() => undefined);
  const listening = settings.songIdEnabled && !editing;
  useEffect(() => {
    if (!listening) return;
    const ask = (e: Event) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      run.current();
    };
    window.addEventListener(SONG_ID_REQUEST_EVENT, ask);
    return () => window.removeEventListener(SONG_ID_REQUEST_EVENT, ask);
  }, [listening]);

  if (!settings.songIdEnabled && !editing) return null;

  const onClick = async () => {
    if (pending) return;
    setPending(true);
    try {
      await identifyNowPlaying({
        provider: settings.songIdProvider,
        auddKey: settings.auddKey ?? "",
        aiKey: settings.songIdAiKey ?? "",
        aiModel: settings.songIdAiModel ?? "",
      });
    } finally {
      setPending(false);
    }
  };

  run.current = () => void onClick();

  return (
    <Tooltip label={t("Identify song")}>
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-label={t("Identify song")}
        className={
          className ??
          "pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 disabled:opacity-50"
        }
      >
        {iconUrl ? (
          <img
            src={iconUrl}
            alt=""
            draggable={false}
            className={`h-[22px] w-[22px] select-none object-contain ${pending ? "animate-pulse" : ""}`}
          />
        ) : (
          <AudioLines
            size={tight ? 18 : 22}
            strokeWidth={1.9}
            className={pending ? "animate-pulse" : undefined}
          />
        )}
      </button>
    </Tooltip>
  );
}
