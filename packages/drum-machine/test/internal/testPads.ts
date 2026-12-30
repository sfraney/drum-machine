import type { PadDefinition } from "../../src/index";

export const testPads: readonly PadDefinition[] = [
  "crash1", "crash2", "hiFloorTom", "hiHatOpen", "hiRackTom", "kick", "loFloorTom", "loRackTom", "ride", "snare",
].map((id) => ({ id, label: id, sample: { url: `/samples/${id}.wav` } }));

export const testSamples = Object.fromEntries(testPads.map(({ id, sample }) => [id, sample.url])) as Record<string, string>;
