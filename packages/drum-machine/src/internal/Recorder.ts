import type { SampleName } from "./types.js";
import { quantizePosition, type GridSubdivision } from "./Quantizer.js";

export type RecordedEvent = {
  pad: SampleName;
  step: number;
  positionSeconds: number;
  unquantizedPositionSeconds: number;
};

export type RecordingPhase = "idle" | "count-in" | "recording" | "cancelled";

export type CompletedRecordingPass = {
  index: number;
  events: RecordedEvent[];
};

export type RecordingSnapshot = {
  phase: RecordingPhase;
  completedPass: CompletedRecordingPass | null;
  passNumber: number;
};

export class Recorder {
  private phase: RecordingPhase = "idle";
  private startTime = 0;
  private endTime = 0;
  private loopSeconds = 0;
  private pulseSeconds = 0;
  private subdivisionsPerBeat: GridSubdivision = 4;
  private capturedEvents: RecordedEvent[] = [];
  private completedPass: CompletedRecordingPass | null = null;
  private passNumber = 1;
  private readonly listeners = new Set<(snapshot: RecordingSnapshot) => void>();

  getSnapshot(): RecordingSnapshot {
    return {
      phase: this.phase,
      completedPass: this.completedPass ? {
        index: this.completedPass.index,
        events: this.completedPass.events.map((event) => ({ ...event })),
      } : null,
      passNumber: this.passNumber,
    };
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
    this.completedPass = null;
    this.passNumber = 1;
    this.phase = options.currentTime < options.loopStart ? "count-in" : "recording";
    this.emit();
  }

  recordHit(pad: SampleName, audioTime: number): void {
    if (this.phase !== "count-in" && this.phase !== "recording") return;
    if (audioTime < this.startTime || audioTime >= this.endTime) return;
    const positionSeconds = audioTime - this.startTime;
    const quantized = quantizePosition(positionSeconds, this.loopSeconds, this.pulseSeconds, this.subdivisionsPerBeat);
    if (this.capturedEvents.some((event) => event.pad === pad && event.step === quantized.step)) return;
    this.capturedEvents.push({
      pad,
      step: quantized.step,
      positionSeconds: quantized.step * (this.pulseSeconds / this.subdivisionsPerBeat),
      unquantizedPositionSeconds: quantized.unquantizedPositionSeconds,
    });
  }

  advance(audioTime: number): void {
    if (this.phase !== "count-in" && this.phase !== "recording") return;
    while (audioTime >= this.endTime) {
      this.completedPass = {
        index: this.passNumber,
        events: this.capturedEvents.map((event) => ({ ...event })),
      };
      this.startTime = this.endTime;
      this.endTime += this.loopSeconds;
      this.passNumber += 1;
      this.capturedEvents = [];
      this.phase = "recording";
      this.emit();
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
    this.completedPass = null;
    this.emit();
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
