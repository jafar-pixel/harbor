import { VOICE_SEARCH_EVENT } from "@/lib/keyboard-navigation";
import { askWhoSings } from "@/lib/music/player/store";
import { requestIdentifySong } from "@/lib/song-id";

/**
 * Spoken questions the mic answers instead of searching for the words: "who's singing this?",
 * "what song is this?", "what's the name of this song?" and the like.
 */
const WHO_SINGS =
  /\b(who('?s| is| are)\s+(singing|sings|the (singer|artist))|who\s+(sings|sang)\s+(this|that|it)|what('?s| is)\s+(this|that|the)\s+(song|track|tune|music)|what song is (this|that|playing|on)|(name|artist) of (this|that|the) (song|track|music)|identify (this|the) (song|music)|what am i listening to)\b/i;

export function isWhoSingsQuestion(text: string): boolean {
  return WHO_SINGS.test(text.trim());
}

/**
 * Answers with what is playing: the TV app's full-screen player, then the desktop player's
 * Identify song, then the Music player's "Who's singing?". False when nothing plays.
 */
function answerWhoSings(): boolean {
  const tv = (window as unknown as { JLNativePlayer?: { identifySong?: () => boolean } })
    .JLNativePlayer;
  try {
    if (tv?.identifySong?.()) return true;
  } catch {
    /* An older TV app: carry on. */
  }
  return requestIdentifySong() || askWhoSings();
}

let installed = false;

/**
 * Listens ahead of every search box (capture, installed at start-up), so an answered question
 * never reaches them. With nothing playing the words go on to search as before.
 */
export function installVoiceQuestions(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener(
    VOICE_SEARCH_EVENT,
    (e) => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text ?? "";
      if (isWhoSingsQuestion(text) && answerWhoSings()) e.stopImmediatePropagation();
    },
    true,
  );
}
