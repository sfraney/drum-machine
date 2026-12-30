import type { PadDefinition } from "../index.js";
import type { SampleName } from "./types.js";

export type LoadedSamples = Record<SampleName, AudioBuffer>;

export class SampleLoader {
  constructor(private readonly pads: readonly PadDefinition[]) {}

  async load(context: Pick<BaseAudioContext, "decodeAudioData">): Promise<LoadedSamples> {
    const entries = await Promise.all(
      this.pads.map(async ({ id: name, sample: { url: path } }) => {
        let response: Response;
        try {
          response = await fetch(path);
        } catch (error) {
          const detail = error instanceof Error ? error.message : "network error";
          throw new Error(`${name}: request failed (${detail})`);
        }
        if (!response.ok) {
          throw new Error(`${name}: request failed (${response.status} ${response.statusText})`);
        }

        try {
          const buffer = await context.decodeAudioData(await response.arrayBuffer());
          return [name, buffer] as const;
        } catch (error) {
          const detail = error instanceof Error ? error.message : "unknown decode error";
          throw new Error(`${name}: could not decode sample (${detail})`);
        }
      }),
    );

    return Object.fromEntries(entries) as LoadedSamples;
  }
}
