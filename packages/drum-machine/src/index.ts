/** Stable project identity for a pad. Consumer-defined string literals are preserved by the factory type. */
export type PadId<Id extends string = string> = Id;

/** A browser sample location supplied by the consuming application. */
export type SampleDefinition = Readonly<{
  url: string;
}>;

/** Consumer-owned pad metadata. IDs are serialized; labels and URLs are not. */
export type PadDefinition<Id extends string = string> = Readonly<{
  id: PadId<Id>;
  label: string;
  sample: SampleDefinition;
}>;

export type PadIdOf<Pads extends readonly PadDefinition[]> = Pads[number]["id"];

/** Validate and freeze consumer-provided pad definitions without changing their literal ID types. */
export function definePadCatalog<const Pads extends readonly PadDefinition[]>(pads: Pads): Pads {
  const ids = new Set<string>();
  const copy = pads.map((pad) => {
    if (pad.id.length === 0 || ids.has(pad.id)) {
      throw new Error(`Pad IDs must be non-empty and unique: ${pad.id}`);
    }
    if (pad.label.trim().length === 0) {
      throw new Error(`Pad ${pad.id} must have a non-empty label.`);
    }
    if (pad.sample.url.trim().length === 0) {
      throw new Error(`Pad ${pad.id} must have a sample URL.`);
    }
    ids.add(pad.id);
    return Object.freeze({ ...pad, sample: Object.freeze({ ...pad.sample }) });
  });
  return Object.freeze(copy) as unknown as Pads;
}

export type AudioStatus = "idle" | "loading" | "ready" | "error";
export type TransportPhase = "stopped" | "count-in" | "playing" | "paused";
export type RecordingPhase = "idle" | "count-in" | "recording" | "cancelled";

export type TransportConfig = Readonly<{
  tempo: number;
  numerator: number;
  denominator: 2 | 4 | 8 | 16;
  loopBars: number;
}>;

export type RecordedEvent<Id extends string = string> = Readonly<{
  pad: PadId<Id>;
  step: number;
  positionSeconds: number;
  unquantizedPositionSeconds: number;
}>;

export type PerformanceLayer<Id extends string = string> = Readonly<{
  id: string;
  name: string;
  muted: boolean;
  events: readonly RecordedEvent<Id>[];
}>;

export type ProjectEvent<Id extends string = string> = Readonly<{
  pad: PadId<Id>;
  step: number;
  unquantizedPositionSeconds: number;
}>;

export type ProjectLayer<Id extends string = string> = Readonly<{
  id: string;
  name: string;
  muted: boolean;
  events: readonly ProjectEvent<Id>[];
}>;

export type ProjectDocument<Id extends string = string> = Readonly<{
  format: "pad-room-project";
  version: 1;
  settings: Readonly<{
    tempo: number;
    timeSignature: Readonly<{ numerator: number; denominator: TransportConfig["denominator"] }>;
    loopBars: number;
    subdivisionsPerBeat: 4 | 8;
  }>;
  sampleNames: readonly PadId<Id>[];
  layers: readonly ProjectLayer<Id>[];
}>;

export type DrumMachineSnapshot<Id extends string = string> = Readonly<{
  audio: Readonly<{ status: AudioStatus; error: string | null }>;
  pads: readonly PadDefinition<Id>[];
  transport: Readonly<{
    phase: TransportPhase;
    config: TransportConfig;
    metronomeEnabled: boolean;
    bar: number;
    pulse: number;
    loopProgress: number;
    loopPositionSeconds: number;
  }>;
  recording: Readonly<{
    phase: RecordingPhase;
    passNumber: number;
    lastCompletedPass: Readonly<{ index: number; events: readonly RecordedEvent<Id>[] }> | null;
  }>;
  layers: readonly PerformanceLayer<Id>[];
  selectedLayerId: string | null;
}>;

export type DrumMachineOptions<Pads extends readonly PadDefinition[]> = Readonly<{
  pads: Pads;
  transport?: Partial<TransportConfig>;
  subdivisionsPerBeat?: 4 | 8;
}>;

/** Browser-independent contract implemented by the public DrumMachine facade. */
export interface DrumMachine<Id extends string = string> {
  initialize(): Promise<void>;
  playPad(padId: PadId<Id>, options?: Readonly<{ velocity?: number }>): void;
  getSnapshot(): DrumMachineSnapshot<Id>;
  subscribe(listener: (snapshot: DrumMachineSnapshot<Id>) => void): () => void;
  setTransportConfig(update: Partial<TransportConfig>): void;
  setMetronomeEnabled(enabled: boolean): void;
  start(): void;
  startRecording(): void;
  stop(): void;
  reset(): void;
  selectLayer(id: string): void;
  setLayerMuted(id: string, muted: boolean): void;
  deleteLayer(id: string): void;
  addLayerEvent(layerId: string, event: Omit<RecordedEvent<Id>, "positionSeconds" | "unquantizedPositionSeconds">): void;
  deleteLayerEvent(layerId: string, padId: PadId<Id>, step: number): void;
  changeLayerEventPad(layerId: string, step: number, oldPadId: PadId<Id>, newPadId: PadId<Id>): void;
  getProject(): ProjectDocument<Id>;
  replaceProject(project: ProjectDocument<Id>): void;
  dispose(): void;
}

/** Generic callable factory shape keeps literal IDs from the consumer's pad tuple. */
export interface CreateDrumMachine {
  <const Pads extends readonly PadDefinition[]>(options: DrumMachineOptions<Pads>): DrumMachine<PadIdOf<Pads>>;
}

export interface ProjectStorage<Id extends string = string> {
  loadCurrent(): Promise<unknown | null>;
  saveCurrent(project: ProjectDocument<Id>): Promise<void>;
}

export type ProjectWavOptions<Id extends string = string> = Readonly<{
  project: ProjectDocument<Id>;
  pads: readonly PadDefinition<Id>[];
  sampleRate?: number;
}>;

export interface RenderProjectWav {
  <Id extends string>(options: ProjectWavOptions<Id>): Promise<Blob>;
}
