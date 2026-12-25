import { useSyncExternalStore } from "react";
import { Mic, MicOff, Minus, Plus } from "lucide-react";
import { useT } from "@/lib/i18n";
import {
  karaokeMicState,
  setKaraokeDevice,
  setKaraokeEcho,
  setKaraokeMuted,
  setKaraokeVolume,
  startKaraokeMic,
  stopKaraokeMic,
  subscribeKaraokeMic,
  type Echo,
} from "@/lib/music/karaoke-mic";
import "./karaoke.css";

export const useKaraokeMic = () => useSyncExternalStore(subscribeKaraokeMic, karaokeMicState);

const ECHOES: { id: Echo; label: string }[] = [
  { id: "off", label: "No echo" },
  { id: "room", label: "Room" },
  { id: "hall", label: "Hall" },
];

function Meter({ level }: { level: number }) {
  return (
    <span className="kk-meter" aria-hidden="true">
      <span style={{ transform: `scaleX(${level})` }} />
    </span>
  );
}

/**
 * The singer's mic: on/off, volume, echo, which mic, and a level meter. `compact` is the
 * full-screen video's version: mute, volume and the meter only.
 */
export function KaraokeMicControls({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const mic = useKaraokeMic();
  const pct = Math.round(mic.volume * 100);

  if (compact) {
    if (!mic.on) return null;
    return (
      <div className="kk-mini" role="group" aria-label={t("Microphone")}>
        <button
          type="button"
          className="wp-icon"
          aria-pressed={mic.muted}
          aria-label={mic.muted ? t("Unmute the mic") : t("Mute the mic")}
          onClick={() => setKaraokeMuted(!mic.muted)}
        >
          {mic.muted ? <MicOff size={20} /> : <Mic size={20} />}
        </button>
        <button
          type="button"
          className="wp-icon"
          aria-label={t("Mic quieter")}
          onClick={() => setKaraokeVolume(mic.volume - 0.1)}
        >
          <Minus size={18} />
        </button>
        <span className="kk-mini-pct">{pct}%</span>
        <button
          type="button"
          className="wp-icon"
          aria-label={t("Mic louder")}
          onClick={() => setKaraokeVolume(mic.volume + 0.1)}
        >
          <Plus size={18} />
        </button>
        <Meter level={mic.muted ? 0 : mic.level} />
      </div>
    );
  }

  return (
    <section className="kk-mic" aria-label={t("Microphone")}>
      <div className="kk-mic-main">
        <button
          type="button"
          className={`kk-mic-power${mic.on ? " is-on" : ""}`}
          aria-pressed={mic.on}
          disabled={mic.starting}
          onClick={() => (mic.on ? stopKaraokeMic() : void startKaraokeMic())}
        >
          {mic.on ? <Mic size={26} /> : <MicOff size={26} />}
          <span>
            {mic.starting ? t("Starting the mic…") : mic.on ? t("Mic is on") : t("Turn on the mic")}
          </span>
        </button>
        <Meter level={mic.on && !mic.muted ? mic.level : 0} />
      </div>
      {mic.error && <p className="kk-error">{mic.error}</p>}
      <div className="kk-mic-row">
        <span className="kk-label">{t("Mic volume")}</span>
        <button
          type="button"
          className="ym-chip"
          aria-label={t("Mic quieter")}
          onClick={() => setKaraokeVolume(mic.volume - 0.1)}
        >
          <Minus size={16} />
        </button>
        <span className="kk-value">{pct}%</span>
        <button
          type="button"
          className="ym-chip"
          aria-label={t("Mic louder")}
          onClick={() => setKaraokeVolume(mic.volume + 0.1)}
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          className="ym-chip"
          aria-pressed={mic.muted}
          onClick={() => setKaraokeMuted(!mic.muted)}
        >
          {mic.muted ? t("Unmute") : t("Mute")}
        </button>
      </div>
      <div className="kk-mic-row" role="group" aria-label={t("Echo")}>
        <span className="kk-label">{t("Echo")}</span>
        {ECHOES.map((e) => (
          <button
            key={e.id}
            type="button"
            className="ym-chip"
            aria-pressed={mic.echo === e.id}
            onClick={() => setKaraokeEcho(e.id)}
          >
            {t(e.label)}
          </button>
        ))}
      </div>
      {mic.devices.length > 1 && (
        <div className="kk-mic-row" role="group" aria-label={t("Which microphone")}>
          <span className="kk-label">{t("Microphone")}</span>
          <button
            type="button"
            className="ym-chip"
            aria-pressed={mic.deviceId === ""}
            onClick={() => void setKaraokeDevice("")}
          >
            {t("Default")}
          </button>
          {mic.devices.map((d) => (
            <button
              key={d.id}
              type="button"
              className="ym-chip"
              aria-pressed={mic.deviceId === d.id}
              onClick={() => void setKaraokeDevice(d.id)}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}
      <p className="kk-hint">
        {t(
          "Your voice plays through the TV's speakers. Some TVs add a short delay; keep the mic away from the speakers to avoid feedback.",
        )}
      </p>
    </section>
  );
}
