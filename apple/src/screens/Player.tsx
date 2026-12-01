import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { play, type PlayItem } from "../data";
import { relayUrl } from "../platform/home-relay";
import { Loading, Problem, s } from "../ui";

/**
 * Full-screen playback with Apple's own player (AVPlayer): Siri Remote scrubbing on Apple TV,
 * touch controls and AirPlay on iPad. The device plays the provider's stream itself; if the
 * provider refuses it, one retry goes through the JL playback relay (the web app's /secure).
 */
export function Player({
  item,
  title,
  subtitle,
}: {
  item: PlayItem;
  title: string;
  subtitle?: string;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer(null, (p) => {
    p.staysActiveInBackground = false;
  });
  const live = item.itemType === "channel";
  const attempt = useRef(0);
  const source = useRef<{ url: string; relayed: boolean } | null>(null);

  const load = (url: string, relayed: boolean) => {
    source.current = { url, relayed };
    player.replace({ uri: url, metadata: { title, artist: subtitle } });
    player.play();
    setReady(true);
  };

  const start = async () => {
    const run = ++attempt.current;
    setProblem(null);
    setReady(false);
    try {
      const res = await play(item);
      if (run !== attempt.current) return;
      if (!res.native) {
        setProblem(
          `This ${res.container.toUpperCase()} file can't play on Apple devices. Try another version of it in your provider's library.`,
        );
        return;
      }
      load(res.url, false);
    } catch (e) {
      if (run === attempt.current)
        setProblem(e instanceof Error ? e.message : "This could not be played.");
    }
  };

  useEffect(() => {
    void start();
  }, [item.itemId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sub = player.addListener("statusChange", ({ status, error }) => {
      if (status !== "error") return;
      const current = source.current;
      // Some providers refuse a device they don't know; the relay fetches it from home instead.
      if (current && !current.relayed) {
        const run = attempt.current;
        void relayUrl(current.url).then((relayed) => {
          if (run !== attempt.current) return;
          if (relayed) load(relayed, true);
          else
            setProblem(error?.message ? `Playback stopped: ${error.message}` : "Playback stopped.");
        });
        return;
      }
      setProblem(error?.message ? `Playback stopped: ${error.message}` : "Playback stopped.");
    });
    return () => sub.remove();
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps

  if (problem) return <Problem message={problem} onRetry={() => void start()} />;
  return (
    <View style={[s.screen, { backgroundColor: "#000" }]}>
      {!ready ? <Loading label={`Starting ${title}…`} /> : null}
      <VideoView
        player={player}
        style={{ flex: 1, display: ready ? "flex" : "none" }}
        nativeControls
        contentFit="contain"
        allowsPictureInPicture={!live}
      />
    </View>
  );
}
