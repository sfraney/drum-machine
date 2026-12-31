/** Stable project identity for a pad. Consumer-defined string literals are preserved by the factory type. */
export type PadId<Id extends string = string> = Id;

/** A browser sample location supplied by the consuming application. */
export type SampleDefinition = Readonly<{
  url: string;
}>;

/** Consumer-owned pad metadata. Project files store pad IDs. */
export type PadDefinition<Id extends string = string> = Readonly<{
  id: PadId<Id>;
  label: string;
  sample: SampleDefinition;
  /** MIDI percussion note from 0 to 127. MIDI export requires a mapping for every pad. */
  midiNote?: number;
}>;

export type PadIdOf<Pads extends readonly PadDefinition[]> = Pads[number]["id"];

export type AudioStatus = "idle" | "loading" | "ready" | "error";
export type TransportPhase = "stopped" | "count-in" | "playing" | "paused";
export type RecordingPhase = "idle" | "count-in" | "recording" | "cancelled";
export type GridSubdivision = 4 | 8;

export type QuantizedPosition = Readonly<{
  step: number;
  unquantizedPositionSeconds: number;
}>;

export type TransportConfig = Readonly<{
  /** Quarter notes per minute. */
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
    /** Quarter notes per minute. */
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
  subdivisionsPerBeat: GridSubdivision;
}>;

export type TransportSnapshot = DrumMachineSnapshot["transport"];
export type RecordingSnapshot = DrumMachineSnapshot["recording"];
export type LayerSnapshot<Id extends string = string> = Readonly<{
  layers: readonly PerformanceLayer<Id>[];
  selectedId: string | null;
}>;

export type DrumMachineOptions<Pads extends readonly PadDefinition[]> = Readonly<{
  pads: Pads;
  transport?: Partial<TransportConfig>;
  subdivisionsPerBeat?: 4 | 8;
}>;

/** Application-facing facade implemented by the browser audio engine. */
export interface DrumMachine<Id extends string = string> {
  initialize(): Promise<void>;
  playPad(padId: PadId<Id>, options?: Readonly<{ velocity?: number }>): void;
  getSnapshot(): DrumMachineSnapshot<Id>;
  subscribe(listener: (snapshot: DrumMachineSnapshot<Id>) => void): () => void;
  setTransportConfig(update: Partial<TransportConfig>): void;
  setSubdivisionsPerBeat(subdivisionsPerBeat: GridSubdivision): void;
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

export type ProjectMidiOptions<Id extends string = string> = Readonly<{
  project: ProjectDocument<Id>;
  pads: readonly PadDefinition<Id>[];
}>;

import {
  createProjectDocument as createInternalProjectDocument,
  getUnavailableSampleNames as getInternalUnavailableSampleNames,
  parseProjectText as parseInternalProjectText,
  replaceUnavailableSampleNames as replaceInternalUnavailableSampleNames,
  validateProjectDocument as validateInternalProjectDocument,
} from "./internal/Project.js";
import type { PerformanceLayer as RuntimeLayer } from "./internal/LayerManager.js";

export function createProjectDocument<Id extends string>(
  config: TransportConfig,
  subdivisionsPerBeat: GridSubdivision,
  layers: readonly PerformanceLayer<Id>[],
): ProjectDocument<Id> {
  return createInternalProjectDocument(config, subdivisionsPerBeat, layers as readonly RuntimeLayer[]) as ProjectDocument<Id>;
}

export function validateProjectDocument<Id extends string = string>(input: unknown): ProjectDocument<Id> {
  return validateInternalProjectDocument(input) as ProjectDocument<Id>;
}

export function getUnavailableSampleNames<Id extends string>(
  project: ProjectDocument<Id>,
  availablePadIds: readonly Id[],
): string[] {
  return getInternalUnavailableSampleNames(project, availablePadIds);
}

export function replaceUnavailableSampleNames<Id extends string>(
  project: ProjectDocument<Id>,
  replacements: Readonly<Record<string, Id>>,
  availablePadIds: readonly Id[],
): ProjectDocument<Id> {
  return replaceInternalUnavailableSampleNames(project, { ...replacements }, availablePadIds) as ProjectDocument<Id>;
}

export function parseProjectText<Id extends string = string>(text: string): ProjectDocument<Id> {
  return parseInternalProjectText(text) as ProjectDocument<Id>;
}

export function serializeProject<Id extends string>(project: ProjectDocument<Id>): string {
  validateInternalProjectDocument(project);
  return `${JSON.stringify(project, null, 2)}\n`;
}

export { quantizePosition } from "./internal/Quantizer.js";
export { defaultTransportConfig, getDurations } from "./internal/Transport.js";
export { getMidiMappingIssue, renderProjectMidi } from "./internal/MidiExport.js";
export { renderProjectWav } from "./internal/WavExport.js";
export { IndexedDbProjectStorage, MemoryProjectStorage } from "./internal/ProjectStorage.js";
export { createDrumMachine } from "./internal/DrumMachineImpl.js";
export { definePadCatalog } from "./internal/PadCatalog.js";
export { projectFormat, projectVersion } from "./internal/Project.js";
