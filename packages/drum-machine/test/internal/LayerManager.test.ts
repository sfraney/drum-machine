import { describe, expect, it } from "vitest";
import { LayerManager } from "../../src/internal/LayerManager";

const kick = { pad: "kick" as const, step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 };
const snare = { pad: "snare" as const, step: 4, positionSeconds: 0.5, unquantizedPositionSeconds: 0.52 };

describe("LayerManager", () => {
  it("creates layers only for non-empty takes and selects each new layer", () => {
    const manager = new LayerManager();
    expect(manager.add([])).toBeNull();
    expect(manager.add([kick])?.name).toBe("Layer 1");
    expect(manager.add([snare])?.name).toBe("Layer 2");
    expect(manager.getSnapshot()).toMatchObject({ selectedId: "layer-2", layers: [
      { id: "layer-1", muted: false, events: [kick] },
      { id: "layer-2", muted: false, events: [snare] },
    ] });
  });

  it("mutes, selects, and independently deletes layers", () => {
    const manager = new LayerManager();
    manager.add([kick]);
    manager.add([snare]);
    manager.select("layer-1");
    manager.toggleMuted("layer-2");
    expect(manager.getSnapshot()).toMatchObject({ selectedId: "layer-1", layers: [
      { id: "layer-1", muted: false },
      { id: "layer-2", muted: true },
    ] });
    manager.delete("layer-1");
    expect(manager.getSnapshot()).toMatchObject({ selectedId: "layer-2", layers: [{ id: "layer-2", muted: true }] });
    manager.delete("layer-2");
    expect(manager.getSnapshot()).toEqual({ layers: [], selectedId: null });
  });
});
