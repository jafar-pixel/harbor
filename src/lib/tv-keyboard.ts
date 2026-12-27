/**
 * The TV app's `JLKeyboard` (android-tv MainActivity); absent elsewhere. The app now opens
 * Android's keyboard itself on OK in a text box, so current builds only offer voice; show and
 * hide remain for older installs.
 */
type TvKeyboard = { show?(): void; hide?(): void; canVoice?(): boolean; voice?(): void };

function tvKeyboard(): TvKeyboard | null {
  if (typeof window === "undefined") return null;
  const k = (window as unknown as { JLKeyboard?: TvKeyboard }).JLKeyboard;
  return k && typeof k === "object" ? k : null;
}

/** Whether this page runs inside the Shield TV app. */
export function isTvApp(): boolean {
  return tvKeyboard() !== null;
}

/** Opens the TV's keyboard for the field being typed in; a no-op off the TV app. */
export function showTvKeyboard(): void {
  try {
    tvKeyboard()?.show?.();
  } catch {
    /* An app build without the keyboard bridge: typing still works with a hardware keyboard. */
  }
}

export function hideTvKeyboard(): void {
  try {
    tvKeyboard()?.hide?.();
  } catch {
    /* As above. */
  }
}

/** Whether the TV app can listen for a search (its speech prompt); false elsewhere. */
export function tvVoiceSearchAvailable(): boolean {
  try {
    const k = tvKeyboard();
    return !!k && typeof k.voice === "function" && (k.canVoice?.() ?? true);
  } catch {
    return false;
  }
}

/** Opens the TV's speech prompt; what the viewer says arrives as VOICE_SEARCH_EVENT. */
export function startTvVoiceSearch(): void {
  try {
    tvKeyboard()?.voice?.();
  } catch {
    /* An app build without voice: the on-screen keyboard's mic key still types by voice. */
  }
}
