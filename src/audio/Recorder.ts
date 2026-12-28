import type { SampleName } from "./samples";
import { quantizePosition, type GridSubdivision } from "./Quantizer";

export type RecordedEvent = {
  pad: SampleName;
  step: number;
  positionSeconds: number;
  unquantizedPositionSeconds: number;
};

export type RecordingPhase = "idle" | "count-in" | "recording" | "complete" | "cancelled";

export type RecordingSnapshot = {
  phase: RecordingPhase;
  events: RecordedEvent[] | null;
};

export class Recorder {
  private phase: RecordingPhase = "idle";
  private startTime = 0;
  private endTime = 0;
  private loopSeconds = 0;
  private pulseSeconds = 0;
  private subdivisionsPerBeat: GridSubdivision = 4;
  private capturedEvents: RecordedEvent[] = [];
  private completedEvents: RecordedEvent[] | null = null;
  private readonly listeners = new Set<(snapshot: RecordingSnapshot) => void>();

  getSnapshot(): RecordingSnapshot {
    return { phase: this.phase, events: this.completedEvents?.map((event) => ({ ...event })) ?? null };
  }

  subscribe(listener: (snapshot: RecordingSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  start(options: {
    loopStart: number;
    loopSeconds: number;
    pulseSeconds: number;
    subdivisionsPerBeat: GridSubdivision;
    currentTime: number;
  }): void {
    if (this.phase === "count-in" || this.phase === "recording") {
      throw new Error("A recording is already active");
    }
    this.startTime = options.loopStart;
    this.loopSeconds = options.loopSeconds;
    this.pulseSeconds = options.pulseSeconds;
    this.subdivisionsPerBeat = options.subdivisionsPerBeat;
    this.endTime = options.loopStart + options.loopSeconds;
    this.capturedEvents = [];
    this.completedEvents = null;
    this.phase = options.currentTime < options.loopStart ? "count-in" : "recording";
    this.emit();
  }

  recordHit(pad: SampleName, audioTime: number): void {
    if (this.phase !== "count-in" && this.phase !== "recording") return;
    if (audioTime < this.startTime || audioTime >= this.endTime) return;
    const positionSeconds = audioTime - this.startTime;
    const quantized = quantizePosition(positionSeconds, this.loopSeconds, this.pulseSeconds, this.subdivisionsPerBeat);
    this.capturedEvents.push({
      pad,
      step: quantized.step,
      positionSeconds: quantized.step * (this.pulseSeconds / this.subdivisionsPerBeat),
      unquantizedPositionSeconds: quantized.unquantizedPositionSeconds,
    });
  }

  advance(audioTime: number): void {
    if (this.phase !== "count-in" && this.phase !== "recording") return;
    if (audioTime >= this.endTime) {
      this.completedEvents = this.capturedEvents.length > 0 ? this.capturedEvents.map((event) => ({ ...event })) : null;
      this.phase = "complete";
      this.emit();
      return;
    }
    const nextPhase = audioTime >= this.startTime ? "recording" : "count-in";
    if (nextPhase !== this.phase) {
      this.phase = nextPhase;
      this.emit();
    }
  }

  cancel(): void {
    if (this.phase !== "count-in" && this.phase !== "recording") return;
    this.phase = "cancelled";
    this.capturedEvents = [];
    this.completedEvents = null;
    this.emit();
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
