import { useEffect, useState } from "react";
import {
  refreshMusicLinks,
  startYouTubePairing,
  youtubePairingStatus,
} from "@/lib/music/account-link";
import { youtubeConnectUrl, youtubeSignInSharesAccount } from "@/lib/music/youtube-web/auth";

/** A pairing lasts 15 minutes on the server; a fresh QR replaces it a little before that. */
const RENEW_MS = 14 * 60_000;
const POLL_MS = 3_000;

export type YouTubePairing = { url: string } | null;

/**
 * While the sign in is open, a QR for this profile: whoever scans it signs in to Google with
 * their own account on their phone, and this profile connects when they finish.
 */
export function useYouTubePairing(open: boolean, profile: string, label: string) {
  const [pairing, setPairing] = useState<YouTubePairing>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const shares = youtubeSignInSharesAccount();

  useEffect(() => {
    setPairing(null);
    setError(null);
    if (!open || !shares) return;
    let live = true;
    let timer = 0;
    const renew = window.setTimeout(() => setRound((r) => r + 1), RENEW_MS);
    void startYouTubePairing(label)
      .then(({ pair }) => {
        if (!live) return;
        setPairing({ url: `${youtubeConnectUrl()}?pair=${encodeURIComponent(pair)}` });
        const poll = async () => {
          if (!live) return;
          try {
            const status = await youtubePairingStatus(pair);
            if (!live) return;
            if (status.done) {
              await refreshMusicLinks();
              return;
            }
            setError(
              status.error === "relink"
                ? "Google didn't keep the sign in. Remove JL Media Vision at myaccount.google.com/permissions, then scan again."
                : status.error,
            );
          } catch {
            // A missed check is retried on the next one.
          }
          timer = window.setTimeout(poll, POLL_MS);
        };
        timer = window.setTimeout(poll, POLL_MS);
      })
      .catch(() => live && setPairing(null));
    return () => {
      live = false;
      window.clearTimeout(timer);
      window.clearTimeout(renew);
    };
  }, [open, shares, profile, label, round]);

  return { pairing, error };
}
