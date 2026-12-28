import type { PerformanceLayer } from "./LayerManager";
import type { RecordedEvent } from "./Recorder";
import type { GridSubdivision } from "./Quantizer";
import { getDurations, type TransportConfig } from "./Transport";
import { samples, type SampleName } from "./samples";

export const projectFormat = "pad-room-project";
export const projectVersion = 1;

export type ProjectEvent = {
  pad: string;
  step: number;
  unquantizedPositionSeconds: number;
};

export type ProjectLayer = {
  id: string;
  name: string;
  muted: boolean;
  events: ProjectEvent[];
};

export type ProjectDocument = {
  format: typeof projectFormat;
  version: typeof projectVersion;
  settings: {
    tempo: number;
    timeSignature: { numerator: number; denominator: TransportConfig["denominator"] };
    loopBars: number;
    subdivisionsPerBeat: GridSubdivision;
  };
  sampleNames: string[];
  layers: ProjectLayer[];
};

export type RuntimeProject = {
  config: TransportConfig;
  subdivisionsPerBeat: GridSubdivision;
  layers: PerformanceLayer[];
};

const availableSampleNames = Object.keys(samples) as SampleName[];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function createProjectDocument(
  config: TransportConfig,
  subdivisionsPerBeat: GridSubdivision,
  layers: PerformanceLayer[],
): ProjectDocument {
  const sampleNames = [...new Set(layers.flatMap((layer) => layer.events.map((event) => event.pad)))].sort();
  return {
    format: projectFormat,
    version: projectVersion,
    settings: {
      tempo: config.tempo,
      timeSignature: { numerator: config.numerator, denominator: config.denominator },
      loopBars: config.loopBars,
      subdivisionsPerBeat,
    },
    sampleNames,
    layers: layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      muted: layer.muted,
      events: layer.events.map(({ pad, step, unquantizedPositionSeconds }) => ({ pad, step, unquantizedPositionSeconds })),
    })),
  };
}

export function validateProjectDocument(input: unknown): ProjectDocument {
  if (!isRecord(input)) throw new Error("Project file must contain a JSON object.");
  if (input.format !== projectFormat) throw new Error("This file is not a Pad Room project.");
  if (input.version !== projectVersion) throw new Error(`Project version ${String(input.version)} is not supported.`);
  const settings = input.settings;
  if (!isRecord(settings) || !isRecord(settings.timeSignature)) throw new Error("Project settings are missing or invalid.");

  const { tempo, loopBars, subdivisionsPerBeat } = settings;
  const { numerator, denominator } = settings.timeSignature;
  if (!Number.isInteger(tempo) || (tempo as number) < 40 || (tempo as number) > 240) throw new Error("Project tempo must be between 40 and 240 BPM.");
  if (!Number.isInteger(numerator) || (numerator as number) < 1 || (numerator as number) > 12) throw new Error("Project time signature numerator must be between 1 and 12.");
  if (![2, 4, 8, 16].includes(denominator as number)) throw new Error("Project time signature denominator must be 2, 4, 8, or 16.");
  if (!Number.isInteger(loopBars) || (loopBars as number) < 1 || (loopBars as number) > 4) throw new Error("Project loop length must be between 1 and 4 bars.");
  if (subdivisionsPerBeat !== 4 && subdivisionsPerBeat !== 8) throw new Error("Project grid subdivision must be 4 or 8 per beat.");
  if (!Array.isArray(input.sampleNames) || !input.sampleNames.every((name) => typeof name === "string" && name.length > 0)) {
    throw new Error("Project sample references are missing or invalid.");
  }
  if (!Array.isArray(input.layers)) throw new Error("Project layers must be an array.");

  const config: TransportConfig = {
    tempo: tempo as number,
    numerator: numerator as number,
    denominator: denominator as TransportConfig["denominator"],
    loopBars: loopBars as number,
  };
  const totalSteps = config.numerator * config.loopBars * (subdivisionsPerBeat as GridSubdivision);
  const loopSeconds = getDurations(config).loopSeconds;
  const ids = new Set<string>();
  const referencedNames = new Set<string>();

  const layers = input.layers.map((layer, layerIndex): ProjectLayer => {
    if (!isRecord(layer) || typeof layer.id !== "string" || !layer.id || typeof layer.name !== "string" || typeof layer.muted !== "boolean" || !Array.isArray(layer.events)) {
      throw new Error(`Project layer ${layerIndex + 1} is invalid.`);
    }
    if (ids.has(layer.id)) throw new Error(`Project contains duplicate layer ID “${layer.id}”.`);
    ids.add(layer.id);
    const eventKeys = new Set<string>();
    const events = layer.events.map((event, eventIndex): ProjectEvent => {
      if (!isRecord(event) || typeof event.pad !== "string" || !event.pad || !Number.isInteger(event.step) || typeof event.unquantizedPositionSeconds !== "number" || !Number.isFinite(event.unquantizedPositionSeconds)) {
        throw new Error(`Hit ${eventIndex + 1} in ${layer.name} is invalid.`);
      }
      if ((event.step as number) < 0 || (event.step as number) >= totalSteps) throw new Error(`A hit in ${layer.name} is outside the project loop.`);
      if ((event.unquantizedPositionSeconds as number) < 0 || (event.unquantizedPositionSeconds as number) >= loopSeconds) {
        throw new Error(`A hit in ${layer.name} has a time outside the project loop.`);
      }
      const key = `${event.pad}\u0000${event.step}`;
      if (eventKeys.has(key)) throw new Error(`Layer ${layer.name} contains duplicate hits on the same pad and step.`);
      eventKeys.add(key);
      referencedNames.add(event.pad);
      return { pad: event.pad, step: event.step as number, unquantizedPositionSeconds: event.unquantizedPositionSeconds as number };
    });
    return { id: layer.id, name: layer.name, muted: layer.muted, events };
  });

  const sampleNames = input.sampleNames as string[];
  if (new Set(sampleNames).size !== sampleNames.length) throw new Error("Project contains duplicate sample references.");
  if (sampleNames.some((name) => !referencedNames.has(name)) || [...referencedNames].some((name) => !sampleNames.includes(name))) {
    throw new Error("Project sample references do not match the samples used by its hits.");
  }

  return {
    format: projectFormat,
    version: projectVersion,
    settings: {
      tempo: config.tempo,
      timeSignature: { numerator: config.numerator, denominator: config.denominator },
      loopBars: config.loopBars,
      subdivisionsPerBeat: subdivisionsPerBeat as GridSubdivision,
    },
    sampleNames: [...sampleNames],
    layers,
  };
}

export function getUnavailableSampleNames(project: ProjectDocument): string[] {
  return project.sampleNames.filter((name) => !availableSampleNames.includes(name as SampleName));
}

export function replaceUnavailableSampleNames(project: ProjectDocument, replacements: Record<string, SampleName>): ProjectDocument {
  const unavailable = getUnavailableSampleNames(project);
  if (unavailable.some((name) => !availableSampleNames.includes(replacements[name]))) {
    throw new Error("Choose an available replacement for every unavailable sample.");
  }
  const replace = (name: string) => replacements[name] ?? name;
  return validateProjectDocument({
    ...project,
    sampleNames: [...new Set(project.sampleNames.map(replace))].sort(),
    layers: project.layers.map((layer) => ({
      ...layer,
      events: layer.events.map((event) => ({ ...event, pad: replace(event.pad) })),
    })),
  });
}

export function toRuntimeProject(project: ProjectDocument): RuntimeProject {
  const config: TransportConfig = {
    tempo: project.settings.tempo,
    numerator: project.settings.timeSignature.numerator,
    denominator: project.settings.timeSignature.denominator,
    loopBars: project.settings.loopBars,
  };
  const secondsPerStep = (60 / config.tempo) / project.settings.subdivisionsPerBeat;
  return {
    config,
    subdivisionsPerBeat: project.settings.subdivisionsPerBeat,
    layers: project.layers.map((layer) => ({
      ...layer,
      events: layer.events.map((event): RecordedEvent => ({
        ...event,
        pad: event.pad as SampleName,
        positionSeconds: event.step * secondsPerStep,
      })),
    })),
  };
}

export function parseProjectText(text: string): ProjectDocument {
  let input: unknown;
  try {
    input = JSON.parse(text) as unknown;
  } catch {
    throw new Error("Project file is not valid JSON.");
  }
  return validateProjectDocument(input);
}

