import { samples, type SampleName } from "./samples";

export type LoadedSamples = Record<SampleName, AudioBuffer>;

export class SampleLoader {
  async load(context: AudioContext): Promise<LoadedSamples> {
    const entries = await Promise.all(
      (Object.entries(samples) as [SampleName, string][]).map(async ([name, path]) => {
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
