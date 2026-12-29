import { useEffect, useRef, useState, type KeyboardEvent } from "react";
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
import { IndexedDbProjectStorage, type ProjectStorage } from "./audio/ProjectStorage";
import {
  createProjectDocument,
  getUnavailableSampleNames,
  replaceUnavailableSampleNames,
  toRuntimeProject,
  validateProjectDocument,
  type ProjectDocument,
} from "./audio/Project";
import { downloadProjectFile, readProjectFile } from "./audio/ProjectFiles";
import { downloadWav } from "./audio/WavExport";
import { samples } from "./audio/samples";
import { padLabels } from "./components/DrumPadGrid";

type TransportControlIconKind = "play" | "stop" | "reset" | "record";

function TransportControlIcon({ kind }: { kind: TransportControlIconKind }) {
  return (
    <svg className={`transport__icon transport__icon--${kind}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {kind === "play" && <path d="M7 4.8c0-.8.9-1.3 1.6-.9l10.1 7.2a1.1 1.1 0 0 1 0 1.8L8.6 20.1c-.7.5-1.6 0-1.6-.9V4.8Z" />}
      {kind === "stop" && <rect x="5" y="5" width="14" height="14" rx="1" />}
      {kind === "reset" && <path d="M4.8 10A7.5 7.5 0 1 1 5 15.2M4.8 10V4.8M4.8 10H10" />}
      {kind === "record" && <circle cx="12" cy="12" r="7.5" />}
    </svg>
  );
}

type AudioStatus = "idle" | "loading" | "ready" | "error";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : "Audio could not be initialized.";
}

type AppProps = { projectStorage?: ProjectStorage };
type AppTab = "perform" | "layers";

export default function App({ projectStorage }: AppProps = {}) {
  const [storage] = useState(() => projectStorage ?? new IndexedDbProjectStorage());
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
  const [activeTab, setActiveTab] = useState<AppTab>("perform");
  const [subdivisionsPerBeat, setSubdivisionsPerBeat] = useState<GridSubdivision>(4);
  const [tempoDraft, setTempoDraft] = useState(() => String(transport.getSnapshot().config.tempo));
  const [status, setStatus] = useState<AudioStatus>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [projectReady, setProjectReady] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [projectNotice, setProjectNotice] = useState("Loading saved project…");
  const [importDraft, setImportDraft] = useState<ProjectDocument | null>(null);
  const [resolvedImport, setResolvedImport] = useState<ProjectDocument | null>(null);
  const [replacements, setReplacements] = useState<Record<string, SampleName>>({});
  const [importError, setImportError] = useState("");
  const [exportedCurrentProject, setExportedCurrentProject] = useState(false);
  const [wavExporting, setWavExporting] = useState(false);
  const [wavNotice, setWavNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const tabButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const saveSequence = useRef(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    void storage.loadCurrent().then((stored) => {
      if (!active) return;
      if (stored === null) {
        setProjectReady(true);
        setProjectNotice("New project · saving on this device");
        return;
      }
      const project = validateProjectDocument(stored);
      const unavailable = getUnavailableSampleNames(project);
      if (unavailable.length > 0) {
        throw new Error(`Saved project refers to unavailable pads: ${unavailable.join(", ")}.`);
      }
      const runtime = toRuntimeProject(project);
      transport.setConfig(runtime.config);
      setSubdivisionsPerBeat(runtime.subdivisionsPerBeat);
      setTempoDraft(String(runtime.config.tempo));
      layers.replace(runtime.layers);
      setProjectReady(true);
      setProjectNotice("Saved project restored");
    }).catch((error: unknown) => {
      if (!active) return;
      setProjectError(error instanceof Error ? error.message : "The saved project could not be loaded.");
      setProjectNotice("Saved project needs attention");
    });
    return () => { active = false; };
  }, [layers, storage, transport]);

  useEffect(() => {
    if (!projectReady) return;
    const sequence = ++saveSequence.current;
    const config = {
      tempo: transportState.config.tempo,
      numerator: transportState.config.numerator,
      denominator: transportState.config.denominator,
      loopBars: transportState.config.loopBars,
    };
    const project = createProjectDocument(config, subdivisionsPerBeat, layerState.layers);
    setProjectNotice("Saving project…");
    saveQueue.current = saveQueue.current.catch(() => undefined).then(() => storage.saveCurrent(project)).then(() => {
      if (sequence === saveSequence.current) {
        setProjectError("");
        setProjectNotice("Project saved on this device");
      }
    }).catch((error: unknown) => {
      if (sequence === saveSequence.current) {
        setProjectError(error instanceof Error ? error.message : "Project could not be saved on this device.");
        setProjectNotice("Project save failed");
      }
    });
  }, [
    layerState.layers,
    projectReady,
    storage,
    subdivisionsPerBeat,
    transportState.config.tempo,
    transportState.config.numerator,
    transportState.config.denominator,
    transportState.config.loopBars,
  ]);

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
  const canEditTransport = projectReady && status === "ready" && transportState.phase === "stopped" && layerState.layers.length === 0;
  const commitTempo = () => {
    const tempo = Number(tempoDraft);
    if (Number.isInteger(tempo) && tempo >= 40 && tempo <= 240) {
      transport.setConfig({ tempo }, layerState.layers.length > 0);
    } else {
      setTempoDraft(String(transportState.config.tempo));
    }
  };
  const startRecording = () => {
    if (!projectReady || status !== "ready" || (transportState.phase !== "stopped" && transportState.phase !== "paused")) return;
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

  const exportCurrentProject = () => {
    try {
      downloadProjectFile(createProjectDocument(transportState.config, subdivisionsPerBeat, layerState.layers));
      setProjectError("");
      setImportError("");
      setExportedCurrentProject(true);
      return true;
    } catch (error) {
      const message = error instanceof Error ? `Export failed: ${error.message}` : "Project export failed.";
      setProjectError(message);
      setImportError(message);
      setExportedCurrentProject(false);
      return false;
    }
  };

  const exportLoopWav = async () => {
    if (wavExporting || layerState.layers.length === 0) return;
    setWavExporting(true);
    setWavNotice("Rendering WAV…");
    try {
      const { loopSeconds } = getDurations(transportState.config);
      const wav = await engine.renderLoopWav(layerState.layers, loopSeconds);
      downloadWav(wav, `pad-room-${transportState.config.tempo}bpm.wav`);
      setWavNotice("WAV exported");
    } catch (error) {
      setWavNotice(error instanceof Error ? `WAV export failed: ${error.message}` : "WAV export failed.");
    } finally {
      setWavExporting(false);
    }
  };

  const stageProjectFile = async (file: File) => {
    setImportError("");
    setReplacements({});
    setResolvedImport(null);
    setExportedCurrentProject(false);
    try {
      const project = await readProjectFile(file);
      setImportDraft(project);
      if (getUnavailableSampleNames(project).length === 0) setResolvedImport(project);
    } catch (error) {
      setImportDraft(null);
      setImportError(error instanceof Error ? error.message : "Project file could not be read.");
    }
  };

  const reviewSampleReplacements = () => {
    if (!importDraft) return;
    try {
      setResolvedImport(replaceUnavailableSampleNames(importDraft, replacements));
      setImportError("");
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Sample replacements are invalid.");
    }
  };

  const applyImportedProject = async () => {
    if (!resolvedImport) return;
    try {
      // Commit the new document first so a storage failure cannot discard the active project.
      await saveQueue.current.catch(() => undefined);
      await storage.saveCurrent(resolvedImport);
      const runtime = toRuntimeProject(resolvedImport);
      recorder.cancel();
      transport.reset();
      transport.setConfig(runtime.config);
      setSubdivisionsPerBeat(runtime.subdivisionsPerBeat);
      setTempoDraft(String(runtime.config.tempo));
      layers.replace(runtime.layers);
      setProjectError("");
      setProjectNotice("Imported project saved on this device");
      setImportDraft(null);
      setResolvedImport(null);
      setReplacements({});
    } catch (error) {
      setImportError(error instanceof Error ? `Import was not applied: ${error.message}` : "Import was not applied.");
    }
  };

  const cancelImport = () => {
    setImportDraft(null);
    setResolvedImport(null);
    setReplacements({});
    setImportError("");
  };

  const startEmptyProject = async () => {
    const empty = createProjectDocument(transport.getSnapshot().config, subdivisionsPerBeat, []);
    try {
      await storage.saveCurrent(empty);
      setProjectError("");
      setProjectReady(true);
      setProjectNotice("New project · saving on this device");
    } catch (error) {
      setProjectError(error instanceof Error ? error.message : "Could not start a new project.");
    }
  };

  const currentProjectIsNonEmpty = layerState.layers.length > 0;
  const unavailableNames = importDraft ? getUnavailableSampleNames(importDraft) : [];
  const selectedEveryReplacement = unavailableNames.every((name) => replacements[name]);

  const activateTab = (tab: AppTab, focus = false) => {
    setActiveTab(tab);
    if (focus) {
      const index = tab === "perform" ? 0 : 1;
      tabButtons.current[index]?.focus();
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const currentIndex = activeTab === "perform" ? 0 : 1;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % 2;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex + 1) % 2;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = 1;
    if (nextIndex === null) return;

    event.preventDefault();
    activateTab(nextIndex === 0 ? "perform" : "layers", true);
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <p className="eyebrow">Live drum machine</p>
        <h1>Pad Room</h1>
        <p className="intro">Enable audio, then tap a pad to play the drum kit.</p>
        <section className="project-tools" aria-label="Project files">
          <div className="project-tools__actions">
            <button type="button" onClick={exportCurrentProject} disabled={!projectReady}>Export project</button>
            <button type="button" onClick={() => void exportLoopWav()} disabled={!projectReady || status !== "ready" || layerState.layers.length === 0 || wavExporting}>
              {wavExporting ? "Rendering WAV…" : "Export WAV"}
            </button>
            <button type="button" onClick={() => fileInput.current?.click()} disabled={!projectReady}>Import project</button>
            <input
              ref={fileInput}
              className="project-tools__file"
              type="file"
              accept=".json,application/json"
              aria-label="Choose a project file"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void stageProjectFile(file);
              }}
            />
          </div>
          <p className="project-tools__status" role="status" aria-live="polite">{projectNotice}</p>
          {wavNotice && <p className="project-tools__status" role="status" aria-live="polite">{wavNotice}</p>}
          {projectError && (
            <div className="project-tools__error" role="alert">
              <span>{projectError}</span>
              {!projectReady && <button type="button" onClick={() => void startEmptyProject()}>Start an empty project</button>}
            </div>
          )}
          {importError && !importDraft && <p className="project-tools__error" role="alert">{importError}</p>}
        </section>
      </header>

      {(importDraft || resolvedImport) && (
        <div className="project-dialog-backdrop">
        <section className="project-dialog" role="dialog" aria-modal="true" aria-labelledby="project-dialog-title">
          <h2 id="project-dialog-title">Import project</h2>
          {importDraft && unavailableNames.length > 0 && !resolvedImport && (
            <div className="project-dialog__mappings">
              <p>This project uses pads that are unavailable in this version. Choose a replacement for each name.</p>
              {unavailableNames.map((name) => {
                const affectedLayers = importDraft.layers.filter((layer) => layer.events.some((event) => event.pad === name));
                return (
                  <label className="project-dialog__mapping" key={name}>
                    <span><strong>{name}</strong> · used in {affectedLayers.length ? affectedLayers.map((layer) => layer.name).join(", ") : "no layers"}</span>
                    <select aria-label={`Replacement for ${name}`} value={replacements[name] ?? ""} onChange={(event) => {
                      const replacement = event.currentTarget.value as SampleName;
                      setReplacements((current) => ({ ...current, [name]: replacement }));
                    }}>
                      <option value="" disabled>Choose a replacement</option>
                      {(Object.keys(samples) as SampleName[]).map((pad) => <option key={pad} value={pad}>{padLabels[pad]}</option>)}
                    </select>
                  </label>
                );
              })}
              {importError && <p className="project-tools__error" role="alert">{importError}</p>}
              <div className="project-dialog__actions">
                <button type="button" onClick={reviewSampleReplacements} disabled={!selectedEveryReplacement}>Review import</button>
                <button type="button" onClick={cancelImport}>Cancel</button>
              </div>
            </div>
          )}
          {resolvedImport && (
            <>
              <p>{resolvedImport.layers.length} {resolvedImport.layers.length === 1 ? "layer" : "layers"} will replace the current project.</p>
              {currentProjectIsNonEmpty && <p>The current project has {layerState.layers.length} layers. Export it first if you want to keep a separate copy.</p>}
              {importError && <p className="project-tools__error" role="alert">{importError}</p>}
              <div className="project-dialog__actions">
                {currentProjectIsNonEmpty && <button type="button" onClick={() => { exportCurrentProject(); }} disabled={exportedCurrentProject}>
                  {exportedCurrentProject ? "Current project exported" : "Export current project"}
                </button>}
                <button type="button" onClick={() => void applyImportedProject()}>{currentProjectIsNonEmpty ? (exportedCurrentProject ? "Replace project" : "Replace without exporting") : "Import project"}</button>
                <button type="button" onClick={cancelImport}>Cancel</button>
              </div>
            </>
          )}
        </section>
        </div>
      )}

      {transportState.phase === "count-in" && (
        <div className="count-in-overlay" aria-hidden="true">
          <span className="count-in-overlay__number" data-testid="count-in-countdown">
            {transportState.config.numerator - transportState.pulse + 1}
          </span>
        </div>
      )}

      <div className="app-tabs" role="tablist" aria-label="Drum machine views">
        <button
          ref={(element) => { tabButtons.current[0] = element; }}
          id="perform-tab"
          className="app-tabs__tab"
          type="button"
          role="tab"
          aria-selected={activeTab === "perform"}
          aria-controls="perform-panel"
          tabIndex={activeTab === "perform" ? 0 : -1}
          onClick={() => activateTab("perform")}
          onKeyDown={handleTabKeyDown}
        >
          Perform
        </button>
        <button
          ref={(element) => { tabButtons.current[1] = element; }}
          id="layers-tab"
          className="app-tabs__tab"
          type="button"
          role="tab"
          aria-selected={activeTab === "layers"}
          aria-controls="layers-panel"
          tabIndex={activeTab === "layers" ? 0 : -1}
          onClick={() => activateTab("layers")}
          onKeyDown={handleTabKeyDown}
        >
          Layers
        </button>
      </div>

      <section className="transport" aria-label="Transport controls">

        <div className="transport__settings">
          <label className="transport__field">
            <span>Tempo</span>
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
            <span>Time sig.</span>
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
            <span>Loop</span>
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
            <span>Grid / beat</span>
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
          <button
            className="transport__play"
            type="button"
            aria-label={transportState.phase === "playing" ? "Stop" : "Play"}
            title={transportState.phase === "playing" ? "Stop" : "Play"}
            onClick={() => transportState.phase === "playing" ? stopTransport() : transport.start()}
            disabled={transportState.phase === "playing"
              ? false
              : !projectReady || status !== "ready" || transportState.phase === "count-in"}
          >
            <TransportControlIcon kind={transportState.phase === "playing" ? "stop" : "play"} />
          </button>
          <button
            type="button"
            aria-label="Record"
            title="Record"
            onClick={startRecording}
            disabled={!projectReady || status !== "ready" || (transportState.phase !== "stopped" && transportState.phase !== "paused") || recordingState.phase === "count-in" || recordingState.phase === "recording"}
          >
            <TransportControlIcon kind="record" />
          </button>
          <button
            type="button"
            aria-label="Reset"
            title="Reset"
            onClick={resetTransport}
            disabled={transportState.phase === "stopped"}
          >
            <TransportControlIcon kind="reset" />
          </button>
          <span className={`transport__position status status--${transportState.phase}`} role="status" aria-live="polite">
            {transportState.phase === "count-in"
              ? `Count-in · pulse ${transportState.pulse}/${transportState.config.numerator}`
              : transportState.phase === "playing"
                ? `Bar ${transportState.bar} · pulse ${transportState.pulse}`
                : transportState.phase === "paused"
                  ? `Paused · bar ${transportState.bar} · pulse ${transportState.pulse}`
                  : "Stopped · loop start"}
          </span>
          <label className="transport__metronome">
            <input
              type="checkbox"
              checked={transportState.metronomeEnabled}
              disabled={status !== "ready"}
              onChange={(event) => transport.setMetronomeEnabled(event.currentTarget.checked)}
            />
            Metronome
          </label>
        </div>
      </section>

      <div id="perform-panel" className="app-tab-panel" role="tabpanel" aria-labelledby="perform-tab" hidden={activeTab !== "perform"}>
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

      </div>

      <div id="layers-panel" className="app-tab-panel" role="tabpanel" aria-labelledby="layers-tab" hidden={activeTab !== "layers"}>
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
      </div>
    </main>
  );
}
