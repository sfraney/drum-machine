import { SampleLoader, type LoadedSamples } from "./SampleLoader";
import type { SampleName } from "./samples";

export class AudioEngine {
  private context: AudioContext | null = null;
  private buffers: LoadedSamples | null = null;
  private initialization: Promise<void> | null = null;
  private readonly loader = new SampleLoader();

  initialize(): Promise<void> {
    if (this.buffers && this.context?.state === "running") {
      return Promise.resolve();
    }
    if (this.initialization) {
      return this.initialization;
    }

    this.initialization = this.initializeAudio().finally(() => {
      this.initialization = null;
    });
    return this.initialization;
  }

  playSample(name: SampleName, velocity = 1): void {
    const context = this.context;
    const buffer = this.buffers?.[name];
    if (!context || context.state !== "running" || !buffer) {
      return;
    }

    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = Number.isFinite(velocity) ? Math.min(1, Math.max(0, velocity)) : 1;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(context.destination);
    source.addEventListener("ended", () => {
      source.disconnect();
      gain.disconnect();
    }, { once: true });
    source.start();
  }

  dispose(): void {
    const context = this.context;
    this.context = null;
    this.buffers = null;
    this.initialization = null;
    if (context && context.state !== "closed") {
      void context.close();
    }
  }

  private async initializeAudio(): Promise<void> {
    const context = this.context ?? new AudioContext();
    this.context = context;

    try {
      await context.resume();
      const buffers = this.buffers ?? await this.loader.load(context);
      if (context.state !== "running") {
        await context.resume();
      }
      this.buffers = buffers;
    } catch (error) {
      if (this.context === context) {
        this.buffers = null;
        this.context = null;
      }
      if (context.state !== "closed") {
        await context.close();
      }
      throw error;
    }
  }
}
