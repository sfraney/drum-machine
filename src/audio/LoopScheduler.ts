import type { RecordedEvent } from "./Recorder";
import type { SampleName } from "./samples";
import type { Transport, TransportSnapshot } from "./Transport";

export type LoopSchedulerAudio = {
  readonly currentTime: number;
  scheduleSampleAt: (name: SampleName, time: number) => void;
  cancelScheduledSamples: (afterTime: number) => void;
};

const scheduleAheadSeconds = 0.12;

export class LoopScheduler {
  private events: RecordedEvent[] = [];
  private readonly scheduledOccurrences = new Map<string, number>();

  constructor(
    private readonly transport: Transport,
    private readonly audio: LoopSchedulerAudio,
  ) {}

  setEvents(events: RecordedEvent[] | null): void {
    this.audio.cancelScheduledSamples(this.audio.currentTime);
    this.scheduledOccurrences.clear();
    this.events = events?.map((event) => ({ ...event })) ?? [];
  }

  update(snapshot: TransportSnapshot): void {
    if ((snapshot.phase !== "count-in" && snapshot.phase !== "playing") || this.events.length === 0) {
      this.audio.cancelScheduledSamples(this.audio.currentTime);
      this.scheduledOccurrences.clear();
      return;
    }

    const timing = this.transport.getPlaybackTiming();
    if (!timing) return;
    const now = this.audio.currentTime;
    const horizon = now + scheduleAheadSeconds;
    const loopOrigin = timing.loopStart - timing.positionAtStart;

    for (const [key, time] of this.scheduledOccurrences) {
      if (time < now - timing.loopSeconds) this.scheduledOccurrences.delete(key);
    }

    this.events.forEach((event, eventIndex) => {
      const firstScheduledCycle = Math.ceil((now - loopOrigin - event.positionSeconds) / timing.loopSeconds);
      const firstCycle = snapshot.phase === "count-in" ? Math.max(0, firstScheduledCycle) : firstScheduledCycle;
      for (let cycle = firstCycle; ; cycle += 1) {
        const time = loopOrigin + cycle * timing.loopSeconds + event.positionSeconds;
        if (time > horizon) break;
        if (time < now) continue;
        const key = `${eventIndex}:${cycle}`;
        if (this.scheduledOccurrences.has(key)) continue;
        this.scheduledOccurrences.set(key, time);
        this.audio.scheduleSampleAt(event.pad, time);
      }
    });
  }
}
