import { useEffect, useState } from "react";
import { AudioEngine } from "./audio/AudioEngine";
import { LoopScheduler } from "./audio/LoopScheduler";
import { Recorder, type RecordingSnapshot } from "./audio/Recorder";
import { LayerManager } from "./audio/LayerManager";
import { Transport, getDurations, type TransportSnapshot } from "./audio/Transport";
import type { GridSubdivision } from "./audio/Quantizer";
import type { SampleName } from "./audio/samples";
import { DrumPadGrid } from "./components/DrumPadGrid";
import { LayerList } from "./components/LayerList";
import { LayerTimeline } from "./components/LayerTimeline";

type AudioStatus = "idle" | "loading" | "ready" | "error";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : "Audio could not be initialized.";
}

export default function App() {
  const [engine] = useState(() => new AudioEngine());
  const [transport] = useState(() => new Transport(engine));
  const [recorder] = useState(() => new Recorder());
  const [layers] = useState(() => new LayerManager());
  const [loopScheduler] = useState(() => new LoopScheduler(transport, {
    get currentTime() { return engine.currentTime; },
    scheduleSampleAt: (name, time, layerId) => engine.scheduleSampleAt(name, time, 1, layerId),
    cancelScheduledSamples: (afterTime, layerId) => engine.cancelScheduledSamples(afterTime, layerId),
  }));
  const [transportState, setTransportState] = useState<TransportSnapshot>(() => transport.getSnapshot());
  const [recordingState, setRecordingState] = useState<RecordingSnapshot>(() => recorder.getSnapshot());
  const [layerState, setLayerState] = useState(() => layers.getSnapshot());
  const [subdivisionsPerBeat, setSubdivisionsPerBeat] = useState<GridSubdivision>(4);
  const [tempoDraft, setTempoDraft] = useState(() => String(transport.getSnapshot().config.tempo));
  const [status, setStatus] = useState<AudioStatus>("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const unsubscribeRecording = recorder.subscribe((snapshot) => {
      setRecordingState(snapshot);
    });
    const unsubscribeLayers = layers.subscribe((snapshot) => {
      setLayerState(snapshot);
      loopScheduler.setLayers(snapshot.layers);
    });
    let lastCompletedPass = 0;
    const unsubscribeRecorderLayers = recorder.subscribe((snapshot) => {
      const completedPass = snapshot.completedPass;
      if (completedPass && completedPass.index !== lastCompletedPass) {
        lastCompletedPass = completedPass.index;
        layers.add(completedPass.events);
      } else if (!completedPass) lastCompletedPass = 0;
    });
    const unsubscribeTransport = transport.subscribe((snapshot) => {
      setTransportState(snapshot);
      recorder.advance(engine.currentTime);
      loopScheduler.update(snapshot);
    });
    return () => {
      unsubscribeRecording();
      unsubscribeLayers();
      unsubscribeRecorderLayers();
      unsubscribeTransport();
      transport.dispose();
      engine.dispose();
    };
  }, [engine, layers, loopScheduler, recorder, transport]);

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
  const canEditTransport = status === "ready" && transportState.phase === "stopped" && layerState.layers.length === 0;
  const commitTempo = () => {
    const tempo = Number(tempoDraft);
    if (Number.isInteger(tempo) && tempo >= 40 && tempo <= 240) {
      transport.setConfig({ tempo }, layerState.layers.length > 0);
    } else {
      setTempoDraft(String(transportState.config.tempo));
    }
  };
  const startRecording = () => {
    if (status !== "ready" || (transportState.phase !== "stopped" && transportState.phase !== "paused")) return;
    if (transportState.phase === "paused") transport.reset();
    const timing = transport.startWithCountIn();
    if (!timing) return;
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
                onChange={(event) => transport.setConfig({ numerator: Number(event.currentTarget.value) }, layerState.layers.length > 0)}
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
                onChange={(event) => transport.setConfig({ denominator: Number(event.currentTarget.value) as 2 | 4 | 8 | 16 }, layerState.layers.length > 0)}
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
              onChange={(event) => transport.setConfig({ loopBars: Number(event.currentTarget.value) }, layerState.layers.length > 0)}
            >
              {[1, 2, 3, 4].map((bars) => <option key={bars} value={bars}>{bars} {bars === 1 ? "bar" : "bars"}</option>)}
            </select>
          </label>
          <label className="transport__field">
            <span>Grid subdivisions per beat</span>
            <select
              aria-label="Grid subdivisions per beat"
              value={subdivisionsPerBeat}
              disabled={layerState.layers.length > 0 || recordingState.phase === "count-in" || recordingState.phase === "recording"}
              onChange={(event) => setSubdivisionsPerBeat(Number(event.currentTarget.value) as GridSubdivision)}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
            </select>
          </label>
        </div>

        <div className="transport__actions">
          <button className="transport__play" type="button" onClick={() => transport.start()} disabled={status !== "ready" || transportState.phase === "playing" || transportState.phase === "count-in"}>
            Play
          </button>
          <button type="button" onClick={startRecording} disabled={status !== "ready" || (transportState.phase !== "stopped" && transportState.phase !== "paused") || recordingState.phase === "count-in" || recordingState.phase === "recording"}>
            Record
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
            recordingState.phase === "recording" ? `Recording · loop pass ${recordingState.passNumber}` :
                recordingState.phase === "cancelled" ? "Recording cancelled" : "Ready to record"}
        </p>
        <p className="transport__hint">BPM counts the time-signature denominator pulse. Record count-in always clicks.</p>
      </section>

      <LayerList
        snapshot={layerState}
        onSelect={(id) => layers.select(id)}
        onToggleMuted={(id) => layers.toggleMuted(id)}
        onDelete={(id) => layers.delete(id)}
      />
      <LayerTimeline
        layer={layerState.layers.find((layer) => layer.id === layerState.selectedId) ?? null}
        numerator={transportState.config.numerator}
        loopBars={transportState.config.loopBars}
        subdivisionsPerBeat={subdivisionsPerBeat}
        onAdd={(pad, step) => {
          if (!layerState.selectedId) return;
          const stepSeconds = getDurations(transportState.config).pulseSeconds / subdivisionsPerBeat;
          const baseTime = step * stepSeconds;
          layers.addEvent(layerState.selectedId, {
            pad,
            step,
            positionSeconds: baseTime,
            unquantizedPositionSeconds: baseTime,
          });
        }}
        onDelete={(pad, step) => {
          if (layerState.selectedId) layers.deleteEvent(layerState.selectedId, step, pad);
        }}
        onRecharacterize={(oldPad, newPad, step) => {
          if (layerState.selectedId) layers.recharacterizeEvent(layerState.selectedId, step, oldPad, newPad);
        }}
      />
    </main>
  );
}
