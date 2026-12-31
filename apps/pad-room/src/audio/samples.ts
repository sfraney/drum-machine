import type { PadId } from "@pad-room/drum-machine";
import { definePadCatalog, type PadDefinition } from "@pad-room/drum-machine";

const sampleBasePath = `${import.meta.env.BASE_URL}samples/electronic/`;

export const samples = {
  crash1: `${sampleBasePath}crash1.wav`,
  crash2: `${sampleBasePath}crash2.wav`,
  hiFloorTom: `${sampleBasePath}hi_floor_tom.wav`,
  hiHatOpen: `${sampleBasePath}hi_hat_open.wav`,
  hiRackTom: `${sampleBasePath}hi_rack_tom.wav`,
  kick: `${sampleBasePath}kick.wav`,
  loFloorTom: `${sampleBasePath}lo_floor_tom.wav`,
  loRackTom: `${sampleBasePath}lo_rack_tom.wav`,
  ride: `${sampleBasePath}ride.wav`,
  snare: `${sampleBasePath}snare.wav`,
} as const;

export type SampleName = PadId<keyof typeof samples>;

export const padLabels: Record<SampleName, string> = {
  crash1: "Crash 1",
  crash2: "Crash 2",
  hiFloorTom: "High Floor Tom",
  hiHatOpen: "Open Hi-Hat",
  hiRackTom: "High Rack Tom",
  kick: "Kick",
  loFloorTom: "Low Floor Tom",
  loRackTom: "Low Rack Tom",
  ride: "Ride",
  snare: "Snare",
};

const midiNotes: Partial<Record<SampleName, number>> = {
  crash1: 49,
  crash2: 57,
  hiFloorTom: 43,
  hiHatOpen: 46,
  hiRackTom: 50,
  kick: 36,
  loFloorTom: 41,
  loRackTom: 47,
  ride: 51,
  snare: 38,
};

export const padDefinitions = definePadCatalog(
  (Object.keys(samples) as SampleName[]).map((id): PadDefinition<SampleName> => ({
    id,
    label: padLabels[id],
    sample: { url: samples[id] },
    midiNote: midiNotes[id],
  })),
);
