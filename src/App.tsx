import { useEffect, useState } from "react";
import { AudioEngine } from "./audio/AudioEngine";
import type { SampleName } from "./audio/samples";
import { DrumPadGrid } from "./components/DrumPadGrid";

type AudioStatus = "idle" | "loading" | "ready" | "error";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : "Audio could not be initialized.";
}

export default function App() {
  const [engine] = useState(() => new AudioEngine());
  const [status, setStatus] = useState<AudioStatus>("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => () => engine.dispose(), [engine]);

  const enableAudio = async () => {
    setStatus("loading");
    setErrorMessage("");
    try {
      await engine.initialize();
      setStatus("ready");
    } catch (error) {
      setErrorMessage(describeError(error));
      setStatus("error");
    }
  };

  const playSample = (name: SampleName) => engine.playSample(name);

  return (
    <main className="app-shell">
      <header className="app-header">
        <p className="eyebrow">Live drum machine</p>
        <h1>Pad Room</h1>
        <p className="intro">Enable audio, then tap a pad to play the drum kit.</p>
      </header>

      <section className="instrument" aria-labelledby="kit-heading">
        <div className="instrument__heading">
          <div>
            <p className="eyebrow">Electronic kit</p>
            <h2 id="kit-heading">Drum pads</h2>
          </div>
          <span className={`status status--${status}`} role="status">
            {status === "ready" ? "Ready" : status === "loading" ? "Loading samples…" : status === "error" ? "Needs attention" : "Audio off"}
          </span>
        </div>

        <DrumPadGrid disabled={status !== "ready"} onPlay={playSample} />

        <div className="audio-actions">
          <button className="enable-button" type="button" onClick={enableAudio} disabled={status === "loading"}>
            {status === "ready" ? "Audio enabled" : status === "loading" ? "Loading…" : status === "error" ? "Retry audio setup" : "Enable audio"}
          </button>
          <p className="audio-hint">
            {status === "ready" ? "Pads are ready. Hits can overlap and repeat." : "Audio starts after you press the button."}
          </p>
        </div>
        {status === "error" && <p className="error-message" role="alert">{errorMessage}</p>}
      </section>
    </main>
  );
}
