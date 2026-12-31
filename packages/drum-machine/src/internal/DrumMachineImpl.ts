import type {
  DrumMachine,
  DrumMachineOptions,
  DrumMachineSnapshot,
  PadDefinition,
  PadIdOf,
  ProjectDocument,
  RecordedEvent as PublicRecordedEvent,
} from "../index.js";
import { AudioEngine } from "./AudioEngine.js";
import { LayerManager } from "./LayerManager.js";
import { LoopScheduler } from "./LoopScheduler.js";
import {
  createProjectDocument,
  getUnavailableSampleNames,
  toRuntimeProject,
  validateProjectDocument,
} from "./Project.js";
import { Recorder } from "./Recorder.js";
import { getDurations, Transport, type TransportConfig } from "./Transport.js";
import type { SampleName } from "./types.js";
import { definePadCatalog } from "./PadCatalog.js";

export function createDrumMachine<const Pads extends readonly PadDefinition[]>(
  options: DrumMachineOptions<Pads>,
): DrumMachine<PadIdOf<Pads>> {
  return new DrumMachineImpl({ ...options, pads: definePadCatalog(options.pads) }) as DrumMachine<PadIdOf<Pads>>;
}

class DrumMachineImpl implements DrumMachine<string> {
  private readonly engine: AudioEngine;
  private readonly transport: Transport;
  private readonly recorder = new Recorder();
  private readonly layers = new LayerManager();
  private readonly loopScheduler: LoopScheduler;
  private readonly listeners = new Set<(snapshot: DrumMachineSnapshot<string>) => void>();
  private readonly unsubscribeInternal: Array<() => void> = [];
  private readonly pads: readonly PadDefinition[];
  private readonly availablePadIds: string[];
  private subdivision: 4 | 8;
  private audioStatus: DrumMachineSnapshot["audio"]["status"] = "idle";
  private audioError: string | null = null;
  private disposed = false;
  private suppressNotifications = false;
  private lastCompletedPass = 0;

  constructor(options: DrumMachineOptions<readonly PadDefinition[]>) {
    this.pads = options.pads;
    this.availablePadIds = options.pads.map(({ id }) => id);
    this.subdivision = options.subdivisionsPerBeat ?? 4;
    this.engine = new AudioEngine(this.pads);
    const config: TransportConfig = {
      tempo: options.transport?.tempo ?? 120,
      numerator: options.transport?.numerator ?? 4,
      denominator: options.transport?.denominator ?? 4,
      loopBars: options.transport?.loopBars ?? 4,
    };
    this.transport = new Transport(this.engine, config);
    this.loopScheduler = new LoopScheduler(this.transport, {
      get currentTime() { return thisMachine.engine.currentTime; },
      scheduleSampleAt: (name, time, layerId) => this.engine.scheduleSampleAt(name, time, 1, layerId),
      cancelScheduledSamples: (afterTime, layerId) => this.engine.cancelScheduledSamples(afterTime, layerId),
    });
    const thisMachine = this;

    this.unsubscribeInternal.push(this.recorder.subscribe((snapshot) => {
      const completed = snapshot.completedPass;
      if (completed && completed.index !== this.lastCompletedPass) {
        this.lastCompletedPass = completed.index;
        this.layers.add(completed.events);
      } else if (!completed) {
        this.lastCompletedPass = 0;
      }
      this.emit();
    }));
    this.unsubscribeInternal.push(this.layers.subscribe((snapshot) => {
      this.loopScheduler.setLayers(snapshot.layers);
      this.emit();
    }));
    this.unsubscribeInternal.push(this.transport.subscribe((snapshot) => {
      this.recorder.advance(this.engine.currentTime);
      this.loopScheduler.update(snapshot);
      this.emit();
    }));
  }

  async initialize(): Promise<void> {
    this.assertActive();
    this.audioStatus = "loading";
    this.audioError = null;
    this.emit();
    try {
      await this.engine.initialize();
      this.audioStatus = "ready";
      this.audioError = null;
      this.emit();
    } catch (error) {
      this.audioStatus = "error";
      this.audioError = error instanceof Error ? error.message : "Audio could not be initialized.";
      this.emit();
      throw error;
    }
  }

  playPad(padId: string, options: { velocity?: number } = {}): void {
    this.assertActive();
    if (!this.availablePadIds.includes(padId)) throw new Error(`Unknown pad: ${padId}`);
    const hitTime = this.engine.currentTime;
    this.engine.playSampleAt(padId, hitTime, options.velocity ?? 1);
    this.recorder.recordHit(padId, hitTime);
  }

  getSnapshot(): DrumMachineSnapshot<string> {
    this.assertActive();
    const transport = this.transport.getSnapshot();
    const recording = this.recorder.getSnapshot();
    const layerSnapshot = this.layers.getSnapshot();
    return {
      audio: { status: this.audioStatus, error: this.audioError },
      pads: this.pads.map((pad) => ({ ...pad, sample: { ...pad.sample } })),
      transport,
      recording: {
        phase: recording.phase,
        passNumber: recording.passNumber,
        lastCompletedPass: recording.completedPass,
      },
      layers: layerSnapshot.layers,
      selectedLayerId: layerSnapshot.selectedId,
      subdivisionsPerBeat: this.subdivision,
    };
  }

  subscribe(listener: (snapshot: DrumMachineSnapshot<string>) => void): () => void {
    this.assertActive();
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  setTransportConfig(update: Partial<TransportConfig>): void {
    this.assertActive();
    this.transport.setConfig(update, this.layers.getSnapshot().layers.length > 0);
  }

  setSubdivisionsPerBeat(subdivisionsPerBeat: 4 | 8): void {
    this.assertActive();
    if (subdivisionsPerBeat !== 4 && subdivisionsPerBeat !== 8) throw new Error("Grid subdivision must be 4 or 8 per beat");
    if (this.layers.getSnapshot().layers.length > 0) throw new Error("Grid settings are locked after a recording exists");
    this.subdivision = subdivisionsPerBeat;
    this.emit();
  }

  setMetronomeEnabled(enabled: boolean): void {
    this.assertActive();
    this.transport.setMetronomeEnabled(enabled);
  }

  start(): void {
    this.assertActive();
    this.transport.start();
  }

  startRecording(): void {
    this.assertActive();
    const phase = this.transport.getSnapshot().phase;
    if (this.audioStatus !== "ready" || (phase !== "stopped" && phase !== "paused")) return;
    if (phase === "paused") this.transport.reset();
    const timing = this.transport.startWithCountIn();
    if (!timing) return;
    const { pulseSeconds } = getDurations(this.transport.getSnapshot().config);
    this.recorder.start({
      loopStart: timing.loopStart,
      loopSeconds: timing.loopSeconds,
      pulseSeconds,
      subdivisionsPerBeat: this.subdivision,
      currentTime: this.engine.currentTime,
    });
  }

  stop(): void {
    this.assertActive();
    this.recorder.cancel();
    this.transport.stop();
  }

  reset(): void {
    this.assertActive();
    this.recorder.cancel();
    this.transport.reset();
  }

  selectLayer(id: string): void {
    this.assertActive();
    this.layers.select(id);
  }

  setLayerMuted(id: string, muted: boolean): void {
    this.assertActive();
    const layer = this.layers.getSnapshot().layers.find((item) => item.id === id);
    if (!layer || layer.muted === muted) return;
    this.layers.toggleMuted(id);
  }

  deleteLayer(id: string): void {
    this.assertActive();
    this.layers.delete(id);
  }

  addLayerEvent(layerId: string, event: Omit<PublicRecordedEvent<string>, "positionSeconds" | "unquantizedPositionSeconds">): void {
    this.assertActive();
    if (!this.availablePadIds.includes(event.pad)) throw new Error(`Unknown pad: ${event.pad}`);
    const { pulseSeconds } = getDurations(this.transport.getSnapshot().config);
    const positionSeconds = event.step * (pulseSeconds / this.subdivision);
    this.layers.addEvent(layerId, { ...event, positionSeconds, unquantizedPositionSeconds: positionSeconds });
  }

  deleteLayerEvent(layerId: string, padId: string, step: number): void {
    this.assertActive();
    this.layers.deleteEvent(layerId, step, padId);
  }

  changeLayerEventPad(layerId: string, step: number, oldPadId: string, newPadId: string): void {
    this.assertActive();
    if (!this.availablePadIds.includes(newPadId)) throw new Error(`Unknown pad: ${newPadId}`);
    this.layers.recharacterizeEvent(layerId, step, oldPadId, newPadId);
  }

  getProject(): ProjectDocument<string> {
    this.assertActive();
    return createProjectDocument(this.transport.getSnapshot().config, this.subdivision, this.layers.getSnapshot().layers) as ProjectDocument<string>;
  }

  replaceProject(input: ProjectDocument<string>): void {
    this.assertActive();
    const project = validateProjectDocument(input) as ProjectDocument;
    const unavailable = getUnavailableSampleNames(project, this.availablePadIds);
    if (unavailable.length > 0) throw new Error(`Project refers to unavailable pads: ${unavailable.join(", ")}.`);
    const runtime = toRuntimeProject(project);
    this.suppressNotifications = true;
    try {
      this.recorder.cancel();
      this.transport.reset();
      this.layers.replace([]);
      this.transport.setConfig(runtime.config);
      this.subdivision = runtime.subdivisionsPerBeat;
      this.layers.replace(runtime.layers);
    } finally {
      this.suppressNotifications = false;
    }
    this.emit();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribeInternal.forEach((unsubscribe) => unsubscribe());
    this.transport.dispose();
    this.engine.dispose();
    this.listeners.clear();
  }

  private assertActive(): void {
    if (this.disposed) throw new Error("DrumMachine has been disposed.");
  }

  private emit(): void {
    if (this.disposed || this.suppressNotifications) return;
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
