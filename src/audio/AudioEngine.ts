import { SampleLoader, type LoadedSamples } from "./SampleLoader";
import type { PerformanceLayer } from "./LayerManager";
import { renderLoopWav } from "./WavExport";
import type { SampleName } from "./samples";

export class AudioEngine {
  private context: AudioContext | null = null;
  private buffers: LoadedSamples | null = null;
  private initialization: Promise<void> | null = null;
  private readonly loader = new SampleLoader();
  private readonly scheduledClicks = new Map<OscillatorNode, number>();
  private readonly scheduledSamples = new Map<AudioBufferSourceNode, { time: number; groupId?: string }>();

  get currentTime(): number {
    return this.context?.currentTime ?? 0;
  }

  async renderLoopWav(layers: PerformanceLayer[], durationSeconds: number): Promise<Blob> {
    if (!this.buffers) throw new Error("Enable audio and wait for samples to load before exporting.");
    return renderLoopWav(layers, this.buffers, durationSeconds);
  }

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
    this.playSampleAt(name, this.currentTime, velocity);
  }

  playSampleAt(name: SampleName, time: number, velocity = 1): void {
    this.startSampleAt(name, time, velocity, false);
  }

  scheduleSampleAt(name: SampleName, time: number, velocity = 1, groupId?: string): void {
    this.startSampleAt(name, time, velocity, true, groupId);
  }

  private startSampleAt(name: SampleName, time: number, velocity: number, scheduled: boolean, groupId?: string): void {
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
      this.scheduledSamples.delete(source);
      source.disconnect();
      gain.disconnect();
    }, { once: true });
    const startTime = Math.max(context.currentTime, time);
    if (scheduled) this.scheduledSamples.set(source, { time: startTime, groupId });
    source.start(startTime);
  }

  scheduleClick(time: number, accent: boolean): void {
    const context = this.context;
    if (!context || context.state !== "running") return;

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startTime = Math.max(context.currentTime, time);
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(accent ? 1320 : 880, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.14, startTime + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.addEventListener("ended", () => {
      this.scheduledClicks.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    }, { once: true });
    this.scheduledClicks.set(oscillator, startTime);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.05);
  }

  cancelScheduledClicks(afterTime: number): void {
    const context = this.context;
    if (!context) return;
    for (const [oscillator, startTime] of this.scheduledClicks) {
      if (startTime < afterTime) continue;
      try {
        oscillator.stop(context.currentTime);
      } catch {
        this.scheduledClicks.delete(oscillator);
      }
    }
  }

  cancelScheduledSamples(afterTime: number, groupId?: string): void {
    const context = this.context;
    if (!context) return;
    for (const [source, scheduled] of this.scheduledSamples) {
      if (scheduled.time < afterTime || (groupId !== undefined && scheduled.groupId !== groupId)) continue;
      try {
        source.stop(context.currentTime);
      } catch {
        this.scheduledSamples.delete(source);
      }
    }
  }

  dispose(): void {
    const context = this.context;
    this.context = null;
    this.buffers = null;
    this.initialization = null;
    this.scheduledClicks.clear();
    this.scheduledSamples.clear();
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
