import type { SampleName } from "./types.js";
import type { RecordedEvent } from "./Recorder.js";

export type PerformanceLayer = {
  id: string;
  name: string;
  muted: boolean;
  events: readonly RecordedEvent[];
};

export type LayerSnapshot = {
  layers: PerformanceLayer[];
  selectedId: string | null;
};

export class LayerManager {
  private layers: PerformanceLayer[] = [];
  private selectedId: string | null = null;
  private nextId = 1;
  private readonly listeners = new Set<(snapshot: LayerSnapshot) => void>();

  getSnapshot(): LayerSnapshot {
    return {
      layers: this.layers.map((layer) => ({ ...layer, events: layer.events.map((event) => ({ ...event })) })),
      selectedId: this.selectedId,
    };
  }

  subscribe(listener: (snapshot: LayerSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  add(events: RecordedEvent[]): PerformanceLayer | null {
    if (events.length === 0) return null;
    const uniqueEvents = events.filter((event, index, all) =>
      all.findIndex((candidate) => candidate.pad === event.pad && candidate.step === event.step) === index,
    );
    const index = this.nextId++;
    const layer: PerformanceLayer = {
      id: `layer-${index}`,
      name: `Layer ${index}`,
      muted: false,
      events: uniqueEvents.map((event) => ({ ...event })),
    };
    this.layers = [...this.layers, layer];
    this.selectedId = layer.id;
    this.emit();
    return { ...layer, events: layer.events.map((event) => ({ ...event })) };
  }

  replace(layers: PerformanceLayer[]): void {
    this.layers = layers.map((layer) => ({ ...layer, events: layer.events.map((event) => ({ ...event })) }));
    this.selectedId = this.layers[0]?.id ?? null;
    this.nextId = this.layers.reduce((nextId, layer) => {
      const match = /^layer-(\d+)$/.exec(layer.id);
      return match ? Math.max(nextId, Number(match[1]) + 1) : nextId;
    }, 1);
    this.emit();
  }

  select(id: string): void {
    if (!this.layers.some((layer) => layer.id === id) || this.selectedId === id) return;
    this.selectedId = id;
    this.emit();
  }

  toggleMuted(id: string): void {
    this.layers = this.layers.map((layer) => layer.id === id ? { ...layer, muted: !layer.muted } : layer);
    this.emit();
  }

  addEvent(id: string, event: RecordedEvent): void {
    const layer = this.layers.find((candidate) => candidate.id === id);
    if (!layer || layer.events.some((candidate) => candidate.pad === event.pad && candidate.step === event.step)) return;
    this.layers = this.layers.map((candidate) => candidate.id === id
      ? { ...candidate, events: [...candidate.events, { ...event }].sort((a, b) => a.step - b.step) }
      : candidate);
    this.emit();
  }

  deleteEvent(id: string, step: number, pad: SampleName): void {
    const layer = this.layers.find((candidate) => candidate.id === id);
    if (!layer || !layer.events.some((event) => event.step === step && event.pad === pad)) return;
    this.layers = this.layers.map((candidate) => candidate.id === id
      ? { ...candidate, events: candidate.events.filter((event) => event.step !== step || event.pad !== pad) }
      : candidate);
    this.emit();
  }

  recharacterizeEvent(id: string, step: number, oldPad: SampleName, newPad: SampleName): void {
    const layer = this.layers.find((candidate) => candidate.id === id);
    if (!layer || oldPad === newPad || !layer.events.some((event) => event.step === step && event.pad === oldPad)) return;
    if (layer.events.some((event) => event.step === step && event.pad === newPad)) {
      this.deleteEvent(id, step, oldPad);
      return;
    }
    this.layers = this.layers.map((candidate) => candidate.id === id
      ? { ...candidate, events: candidate.events.map((event) => event.step === step && event.pad === oldPad ? { ...event, pad: newPad } : event) }
      : candidate);
    this.emit();
  }

  delete(id: string): void {
    const index = this.layers.findIndex((layer) => layer.id === id);
    if (index < 0) return;
    this.layers = this.layers.filter((layer) => layer.id !== id);
    if (this.selectedId === id) this.selectedId = this.layers[Math.min(index, this.layers.length - 1)]?.id ?? null;
    this.emit();
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
