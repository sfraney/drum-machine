import { useEffect, useState } from "react";
import { AudioEngine } from "./audio/AudioEngine";
import { LoopScheduler } from "./audio/LoopScheduler";
import { Recorder, type RecordingSnapshot } from "./audio/Recorder";
import { Transport, getDurations, type TransportSnapshot } from "./audio/Transport";
import type { GridSubdivision } from "./audio/Quantizer";
import type { SampleName } from "./audio/samples";
import { DrumPadGrid } from "./components/DrumPadGrid";

type AudioStatus = "idle" | "loading" | "ready" | "error";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : "Audio could not be initialized.";
}

export default function App() {
  const [engine] = useState(() => new AudioEngine());
  const [transport] = useState(() => new Transport(engine));
  const [recorder] = useState(() => new Recorder());
  const [loopScheduler] = useState(() => new LoopScheduler(transport, engine));
  const [transportState, setTransportState] = useState<TransportSnapshot>(() => transport.getSnapshot());
  const [recordingState, setRecordingState] = useState<RecordingSnapshot>(() => recorder.getSnapshot());
  const [subdivisionsPerBeat, setSubdivisionsPerBeat] = useState<GridSubdivision>(4);
  const [tempoDraft, setTempoDraft] = useState(() => String(transport.getSnapshot().config.tempo));
  const [status, setStatus] = useState<AudioStatus>("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const unsubscribeRecording = recorder.subscribe((snapshot) => {
      setRecordingState(snapshot);
      if (snapshot.phase === "complete") loopScheduler.setEvents(snapshot.events);
    });
    const unsubscribeTransport = transport.subscribe((snapshot) => {
      setTransportState(snapshot);
      recorder.advance(engine.currentTime);
      loopScheduler.update(snapshot);
    });
    return () => {
      unsubscribeRecording();
      unsubscribeTransport();
      transport.dispose();
      engine.dispose();
    };
  }, [engine, loopScheduler, recorder, transport]);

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

  const playSample = (name: SampleName) => {
    const hitTime = engine.currentTime;
    engine.playSampleAt(name, hitTime);
    recorder.recordHit(name, hitTime);
  };
  const canEditTransport = status === "ready" && transportState.phase === "stopped";
  const commitTempo = () => {
    const tempo = Number(tempoDraft);
    if (Number.isInteger(tempo) && tempo >= 40 && tempo <= 240) {
      transport.setConfig({ tempo });
    } else {
      setTempoDraft(String(transportState.config.tempo));
    }
  };
  const startRecording = () => {
    if (status !== "ready" || transportState.phase !== "stopped") return;
    const timing = transport.start();
    if (!timing) return;
    loopScheduler.setEvents(null);
    const durations = getDurations(transportState.config);
    recorder.start({
      loopStart: timing.loopStart,
      loopSeconds: timing.loopSeconds,
      pulseSeconds: durations.pulseSeconds,
      subdivisionsPerBeat,
      currentTime: engine.currentTime,
    });
  };
  const stopTransport = () => {
    recorder.cancel();
    transport.stop();
  };
  const resetTransport = () => {
    recorder.cancel();
    transport.reset();
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <p className="eyebrow">Live drum machine</p>
        <h1>Pad Room</h1>
        <p className="intro">Enable audio, then tap a pad to play the drum kit.</p>
      </header>

      {transportState.phase === "count-in" && (
        <div className="count-in-overlay" aria-hidden="true">
          <span className="count-in-overlay__number" data-testid="count-in-countdown">
            {transportState.config.numerator - transportState.pulse + 1}
          </span>
        </div>
      )}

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

      <section className="transport" aria-labelledby="transport-heading">
        <div className="transport__heading">
          <div>
            <p className="eyebrow">Musical clock</p>
            <h2 id="transport-heading">Transport</h2>
          </div>
          <span className={`status status--${transportState.phase}`} role="status" aria-live="polite">
            {transportState.phase === "count-in"
              ? `Count-in · pulse ${transportState.pulse}/${transportState.config.numerator}`
              : transportState.phase === "playing"
                ? `Bar ${transportState.bar} · pulse ${transportState.pulse}`
                : transportState.phase === "paused"
                  ? `Paused · bar ${transportState.bar} · pulse ${transportState.pulse}`
                  : "Stopped · loop start"}
          </span>
        </div>

        <div className="transport__settings">
          <label className="transport__field">
            <span>Tempo (BPM)</span>
            <input
              aria-label="Tempo (BPM)"
              type="number"
              min="40"
              max="240"
              step="1"
              value={tempoDraft}
              disabled={!canEditTransport}
              onChange={(event) => setTempoDraft(event.currentTarget.value)}
              onBlur={commitTempo}
            />
          </label>
          <label className="transport__field">
            <span>Time signature</span>
            <span className="transport__signature">
              <select
                aria-label="Time signature numerator"
                value={transportState.config.numerator}
                disabled={!canEditTransport}
                onChange={(event) => transport.setConfig({ numerator: Number(event.currentTarget.value) })}
              >
                {Array.from({ length: 12 }, (_, index) => index + 1).map((numerator) => (
                  <option key={numerator} value={numerator}>{numerator}</option>
                ))}
              </select>
              <span aria-hidden="true">/</span>
              <select
                aria-label="Time signature denominator"
                value={transportState.config.denominator}
                disabled={!canEditTransport}
                onChange={(event) => transport.setConfig({ denominator: Number(event.currentTarget.value) as 2 | 4 | 8 | 16 })}
              >
                {[2, 4, 8, 16].map((denominator) => (
                  <option key={denominator} value={denominator}>{denominator}</option>
                ))}
              </select>
            </span>
          </label>
          <label className="transport__field">
            <span>Loop length</span>
            <select
              aria-label="Loop length in bars"
              value={transportState.config.loopBars}
              disabled={!canEditTransport}
              onChange={(event) => transport.setConfig({ loopBars: Number(event.currentTarget.value) })}
            >
              {[1, 2, 3, 4].map((bars) => <option key={bars} value={bars}>{bars} {bars === 1 ? "bar" : "bars"}</option>)}
            </select>
          </label>
          <label className="transport__field">
            <span>Grid subdivisions per beat</span>
            <select
              aria-label="Grid subdivisions per beat"
              value={subdivisionsPerBeat}
              disabled={recordingState.phase === "count-in" || recordingState.phase === "recording"}
              onChange={(event) => setSubdivisionsPerBeat(Number(event.currentTarget.value) as GridSubdivision)}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
            </select>
          </label>
        </div>

        <div className="transport__actions">
          <button className="transport__play" type="button" onClick={() => transport.start()} disabled={status !== "ready" || transportState.phase === "playing" || transportState.phase === "count-in"}>
            {transportState.phase === "paused" ? "Resume" : "Play with count-in"}
          </button>
          <button type="button" onClick={startRecording} disabled={status !== "ready" || transportState.phase !== "stopped" || recordingState.phase === "count-in" || recordingState.phase === "recording"}>
            Record one loop
          </button>
          <button type="button" onClick={stopTransport} disabled={transportState.phase === "stopped"}>
            Stop
          </button>
          <button type="button" onClick={resetTransport} disabled={transportState.phase === "stopped"}>
            Reset
          </button>
          <label className="transport__metronome">
            <input
              type="checkbox"
              checked={transportState.metronomeEnabled}
              disabled={status !== "ready"}
              onChange={(event) => transport.setMetronomeEnabled(event.currentTarget.checked)}
            />
            Metronome during loop
          </label>
        </div>
        <p className="transport__recording-status" role="status" aria-live="polite">
          {recordingState.phase === "count-in" ? "Recording starts after count-in" :
            recordingState.phase === "recording" ? "Recording · play the pads" :
              recordingState.phase === "complete" ? recordingState.events ? `Recording complete · ${recordingState.events.length} hits captured` : "Recording complete · no hits captured" :
                recordingState.phase === "cancelled" ? "Recording cancelled" : "Ready to record one loop"}
        </p>
        <p className="transport__hint">BPM counts the time-signature denominator pulse. Count-in always clicks.</p>
      </section>
    </main>
  );
}
