import type { RecordedEvent } from "./Recorder";

export type PerformanceLayer = {
  id: string;
  name: string;
  muted: boolean;
  events: RecordedEvent[];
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
    const index = this.nextId++;
    const layer: PerformanceLayer = {
      id: `layer-${index}`,
      name: `Layer ${index}`,
      muted: false,
      events: events.map((event) => ({ ...event })),
    };
    this.layers = [...this.layers, layer];
    this.selectedId = layer.id;
    this.emit();
    return { ...layer, events: layer.events.map((event) => ({ ...event })) };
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
