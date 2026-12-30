import type { PadId } from "@pad-room/drum-machine";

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
