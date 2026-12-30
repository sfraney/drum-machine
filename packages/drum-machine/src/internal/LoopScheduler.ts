import type { SampleName } from "./types.js";
import type { PerformanceLayer } from "./LayerManager.js";
import type { Transport, TransportSnapshot } from "./Transport.js";

export type LoopSchedulerAudio = {
  readonly currentTime: number;
  scheduleSampleAt: (name: SampleName, time: number, layerId: string) => void;
  cancelScheduledSamples: (afterTime: number, layerId?: string) => void;
};

const scheduleAheadSeconds = 0.12;

export class LoopScheduler {
  private layers: PerformanceLayer[] = [];
  private readonly scheduledOccurrences = new Map<string, number>();

  constructor(
    private readonly transport: Transport,
    private readonly audio: LoopSchedulerAudio,
  ) {}

  setLayers(layers: PerformanceLayer[]): void {
    const nextLayers = layers.map((layer) => ({ ...layer, events: layer.events.map((event) => ({ ...event })) }));
    const nextById = new Map(nextLayers.map((layer) => [layer.id, layer]));
    for (const current of this.layers) {
      const next = nextById.get(current.id);
      const eventsChanged = !next || current.events.length !== next.events.length || current.events.some((event, index) => {
        const nextEvent = next.events[index];
        return !nextEvent || event.pad !== nextEvent.pad || event.step !== nextEvent.step || event.positionSeconds !== nextEvent.positionSeconds;
      });
      if (eventsChanged || (!current.muted && next?.muted)) {
        this.audio.cancelScheduledSamples(this.audio.currentTime, current.id);
        for (const key of this.scheduledOccurrences.keys()) {
          if (key.startsWith(`${current.id}:`)) this.scheduledOccurrences.delete(key);
        }
      }
    }
    this.layers = nextLayers;
  }

  update(snapshot: TransportSnapshot): void {
    if ((snapshot.phase !== "count-in" && snapshot.phase !== "playing") || !this.layers.some((layer) => !layer.muted && layer.events.length > 0)) {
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

    this.layers.filter((layer) => !layer.muted).forEach((layer) => {
      layer.events.forEach((event, eventIndex) => {
        const firstScheduledCycle = Math.ceil((now - loopOrigin - event.positionSeconds) / timing.loopSeconds);
        const firstCycle = snapshot.phase === "count-in" ? Math.max(0, firstScheduledCycle) : firstScheduledCycle - 1;
        for (let cycle = firstCycle; ; cycle += 1) {
          const time = loopOrigin + cycle * timing.loopSeconds + event.positionSeconds;
          if (time > horizon) break;
          if (time < now - scheduleAheadSeconds) continue;
          const key = `${layer.id}:${eventIndex}:${cycle}`;
          if (this.scheduledOccurrences.has(key)) continue;
          this.scheduledOccurrences.set(key, time);
          this.audio.scheduleSampleAt(event.pad, time, layer.id);
        }
      });
    });
  }
}
