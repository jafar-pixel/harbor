import { useEffect, useState } from "react";
import { meta as fetchMeta, narrowMediaType, type Meta } from "@/lib/cinemeta";
import { tmdbTrailerList } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { fetchTrailer, trailerSrc, type TrailerInfo } from "@/lib/trailer";
import { useTrailerVideo } from "@/lib/use-trailer-video";
import { usePageVisible } from "@/lib/visibility";

/** How long the remote rests on a title before its trailer starts, as on streaming apps. */
const DWELL_MS = 2000;
const VIDEO_CLASS = "prime-video";

async function trailerIds(tmdbKey: string, meta: Meta): Promise<string[]> {
  if (meta.id.startsWith("tmdb:")) return tmdbTrailerList(tmdbKey, meta.id);
  const full = await fetchMeta(narrowMediaType(meta.type), meta.id);
  const ids = [
    full?.trailers?.[0]?.source,
    ...(full?.trailerStreams?.map((s) => s.ytId) ?? []),
  ].filter((s): s is string => !!s);
  return Array.from(new Set(ids));
}

/**
 * The muted trailer of the hero's title, once the remote has rested on it for two seconds. The
 * hero draws `slot` behind its copy; `playing` turns true when the video has frames, so the
 * artwork can fade out under it. Off when Settings › Hero trailers is off, the app is hidden, or
 * `paused` (something is playing: the page stays mounted under the player, and a looping trailer
 * there competes with the stream for the network and the TV's video decoder).
 */
export function useHeroTrailer(meta: Meta | null, paused = false) {
  const { settings } = useSettings();
  const visible = usePageVisible();
  const enabled = settings.heroTrailers && !!meta && visible && !paused;
  const [info, setInfo] = useState<{ id: string; trailer: TrailerInfo } | null>(null);

  useEffect(() => {
    setInfo(null);
    if (!enabled || !meta) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      trailerIds(settings.tmdbKey, meta)
        .then(async (ids) => {
          for (const id of ids.slice(0, 2)) {
            const trailer = await fetchTrailer(id, "360p");
            if (cancelled) return;
            if (trailer) {
              setInfo({ id: meta.id, trailer });
              return;
            }
          }
        })
        .catch(() => {});
    }, DWELL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, meta?.id, settings.tmdbKey]);

  const current = info && meta && info.id === meta.id ? info.trailer : null;
  const { slot, video, ready } = useTrailerVideo({
    src: current ? trailerSrc(current) : null,
    active: enabled && !!current,
    className: VIDEO_CLASS,
    loop: true,
  });

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (ready && current) v.play().catch(() => {});
  }, [ready, current, video]);

  return { slot, playing: ready && !!current };
}
