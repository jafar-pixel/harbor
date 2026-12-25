import { useEffect } from "react";
import { takeSpotifyReturn } from "@/lib/music/spotify-web/auth";
import {
  takeYouTubeReturn,
  youtubeConnectAsked,
  YOUTUBE_SIGNIN_EVENT,
} from "@/lib/music/youtube-web/auth";
import { MUSIC_DISCOVER_EVENT } from "@/lib/music/discover";
import { useView } from "@/lib/view";

/** Back from Spotify's or Google's (YouTube) sign in on the web app: open the Music Hub. */
export function SpotifyReturn() {
  const { setView } = useView();
  useEffect(() => {
    // Both are read once; call both so neither return is left behind.
    const spotify = takeSpotifyReturn();
    const youtube = takeYouTubeReturn();
    // Opened from the TV's QR: Music opens and its hub shows the sign in.
    if (spotify || youtube || youtubeConnectAsked()) setView("music");
  }, [setView]);
  // A "new artists are hot" notice opens Music on Discover; Like asks Music for a sign in.
  useEffect(() => {
    const open = () => setView("music");
    window.addEventListener(MUSIC_DISCOVER_EVENT, open);
    window.addEventListener(YOUTUBE_SIGNIN_EVENT, open);
    return () => {
      window.removeEventListener(MUSIC_DISCOVER_EVENT, open);
      window.removeEventListener(YOUTUBE_SIGNIN_EVENT, open);
    };
  }, [setView]);
  return null;
}
