import { useEffect, useState } from "react";
import { finishPairSignIn, pairInfo, startPairSignIn } from "@/lib/music/youtube-web/pair";
import { YOUTUBE_WEB_CALLBACK_PATH } from "@/lib/music/youtube-web/auth";
import "./youtube-pair-app.css";

type Step =
  | { kind: "loading" }
  | { kind: "ready"; pair: string; label: string }
  | { kind: "working" }
  | { kind: "done"; label: string }
  | { kind: "failed"; message: string };

/** A phone connecting YouTube Music to a TV profile from the TV's QR (see lib/music/youtube-web/pair). */
export function YouTubePairApp() {
  const [step, setStep] = useState<Step>({ kind: "loading" });

  useEffect(() => {
    const fail = (e: unknown) =>
      setStep({ kind: "failed", message: e instanceof Error ? e.message : String(e) });
    if (window.location.pathname.replace(/\/+$/, "") === YOUTUBE_WEB_CALLBACK_PATH) {
      setStep({ kind: "working" });
      finishPairSignIn()
        .then(({ label }) => setStep({ kind: "done", label }))
        .catch(fail);
      return;
    }
    const pair = new URLSearchParams(window.location.search).get("pair") ?? "";
    pairInfo(pair)
      .then(({ label }) => setStep({ kind: "ready", pair, label }))
      .catch(fail);
  }, []);

  return (
    <main className="ypair">
      <div className="ypair-card">
        <p className="ypair-kicker">JL Media Vision · YouTube Music</p>
        {step.kind === "loading" && <h1>One moment…</h1>}
        {step.kind === "ready" && (
          <>
            <h1>{step.label ? `Connect ${step.label}'s music` : "Connect your music"}</h1>
            <p>
              Sign in with your own Google account. Your playlists, liked songs and artists show on
              the TV{step.label ? ` in ${step.label}'s profile` : ""}. Nothing is kept on this
              phone.
            </p>
            <button type="button" onClick={() => startPairSignIn(step.pair)}>
              Continue with Google
            </button>
          </>
        )}
        {step.kind === "working" && <h1>Connecting…</h1>}
        {step.kind === "done" && (
          <>
            <h1>You're connected</h1>
            <p>
              {step.label ? `${step.label}'s` : "Your"} YouTube Music is on the TV now. You can put
              your phone away.
            </p>
          </>
        )}
        {step.kind === "failed" && (
          <>
            <h1>That didn't work</h1>
            <p>{step.message}</p>
          </>
        )}
      </div>
    </main>
  );
}
