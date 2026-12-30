import { describe, expect, it } from "vitest";
import { LoopScheduler } from "../../src/internal/LoopScheduler";
import { Transport, type TransportAudio } from "../../src/internal/Transport";

describe("LoopScheduler", () => {
  it("schedules a loop-start hit before the boundary and repeats boundary events once", () => {
    let currentTime = 0;
    const scheduled: { pad: string; time: number }[] = [];
    const transportAudio: TransportAudio = {
      get currentTime() { return currentTime; },
      scheduleClick: () => undefined,
      cancelScheduledClicks: () => undefined,
    };
    const transport = new Transport(transportAudio, { tempo: 120, numerator: 4, denominator: 4, loopBars: 1 });
    const scheduler = new LoopScheduler(transport, {
      get currentTime() { return currentTime; },
      scheduleSampleAt: (pad, time) => scheduled.push({ pad, time }),
      cancelScheduledSamples: () => undefined,
    });
    scheduler.setLayers([{ id: "layer-1", name: "Layer 1", muted: false, events: [
      { pad: "kick", step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 },
      { pad: "snare", step: 14, positionSeconds: 1.75, unquantizedPositionSeconds: 1.75 },
    ] }]);

    transport.start();
    currentTime = 1.95;
    scheduler.update(transport.getSnapshot());
    scheduler.update(transport.getSnapshot());
    expect(scheduled).toEqual([{ pad: "kick", time: 2.05 }]);

    currentTime = 3.68;
    scheduler.update(transport.getSnapshot());
    currentTime = 3.95;
    scheduler.update(transport.getSnapshot());
    scheduler.update(transport.getSnapshot());

    expect(scheduled).toEqual([
      { pad: "kick", time: 2.05 },
      { pad: "snare", time: 3.8 },
      { pad: "kick", time: 4.05 },
    ]);
    transport.dispose();
  });

  it("schedules dense and rapid repeated hits within the lookahead without duplicates", () => {
    let currentTime = 0;
    const scheduled: { pad: string; time: number }[] = [];
    const transportAudio: TransportAudio = {
      get currentTime() { return currentTime; },
      scheduleClick: () => undefined,
      cancelScheduledClicks: () => undefined,
    };
    const transport = new Transport(transportAudio, { tempo: 240, numerator: 4, denominator: 4, loopBars: 1 });
    const scheduler = new LoopScheduler(transport, {
      get currentTime() { return currentTime; },
      scheduleSampleAt: (pad, time) => scheduled.push({ pad, time }),
      cancelScheduledSamples: () => undefined,
    });
    scheduler.setLayers([{ id: "layer-1", name: "Layer 1", muted: false, events: [
      { pad: "kick", step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 },
      { pad: "kick", step: 1, positionSeconds: 0.0625, unquantizedPositionSeconds: 0.0625 },
      { pad: "snare", step: 2, positionSeconds: 0.125, unquantizedPositionSeconds: 0.125 },
    ] }]);

    transport.start();
    currentTime = 0.95;
    scheduler.update(transport.getSnapshot());
    currentTime = 1;
    scheduler.update(transport.getSnapshot());
    scheduler.update(transport.getSnapshot());
    currentTime = 1.06;
    scheduler.update(transport.getSnapshot());
    scheduler.update(transport.getSnapshot());
    expect(scheduled).toEqual([
      { pad: "kick", time: 1.05 },
      { pad: "kick", time: 1.1125 },
      { pad: "snare", time: 1.175 },
    ]);
    transport.dispose();
  });

  it("schedules each recorded hit on the audio clock, repeats it, and avoids duplicate scheduling", () => {
    let currentTime = 0;
    const scheduled: { pad: string; time: number }[] = [];
    const cancelled: number[] = [];
    const transportAudio: TransportAudio = {
      get currentTime() { return currentTime; },
      scheduleClick: () => undefined,
      cancelScheduledClicks: () => undefined,
    };
    const transport = new Transport(transportAudio, { tempo: 120, numerator: 4, denominator: 4, loopBars: 1 });
    const scheduler = new LoopScheduler(transport, {
      get currentTime() { return currentTime; },
      scheduleSampleAt: (pad, time) => scheduled.push({ pad, time }),
      cancelScheduledSamples: (afterTime) => cancelled.push(afterTime),
    });
    scheduler.setLayers([{ id: "layer-1", name: "Layer 1", muted: false, events: [
      { pad: "kick", step: 2, positionSeconds: 0.25, unquantizedPositionSeconds: 0.3 },
    ] }]);

    transport.start();
    currentTime = 2.2;
    const playing = transport.getSnapshot();
    scheduler.update(playing);
    expect(scheduled).toEqual([{ pad: "kick", time: 2.3 }]);
    scheduler.update(playing);
    expect(scheduled).toHaveLength(1);

    transport.stop();
    scheduler.update(transport.getSnapshot());
    expect(cancelled.at(-1)).toBe(2.2);
    currentTime = 10;
    transport.start();
    currentTime = 10.12;
    scheduler.update(transport.getSnapshot());
    expect(scheduled.at(-1)).toEqual({ pad: "kick", time: 10.15 });
    transport.dispose();
  });

  it("schedules layers together and cancels only a muted layer", () => {
    let currentTime = 0;
    const scheduled: { pad: string; time: number; layerId: string }[] = [];
    const cancelled: { time: number; layerId?: string }[] = [];
    const transportAudio: TransportAudio = {
      get currentTime() { return currentTime; },
      scheduleClick: () => undefined,
      cancelScheduledClicks: () => undefined,
    };
    const transport = new Transport(transportAudio, { tempo: 120, numerator: 4, denominator: 4, loopBars: 1 });
    const scheduler = new LoopScheduler(transport, {
      get currentTime() { return currentTime; },
      scheduleSampleAt: (pad, time, layerId) => scheduled.push({ pad, time, layerId }),
      cancelScheduledSamples: (time, layerId) => cancelled.push({ time, layerId }),
    });
    const kick = { pad: "kick" as const, step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 };
    const snare = { pad: "snare" as const, step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 };
    scheduler.setLayers([
      { id: "layer-1", name: "Layer 1", muted: false, events: [kick] },
      { id: "layer-2", name: "Layer 2", muted: false, events: [snare] },
    ]);
    transport.start();
    currentTime = 1.94;
    scheduler.update(transport.getSnapshot());
    expect(scheduled.map((event) => event.layerId)).toEqual(["layer-1", "layer-2"]);

    scheduler.setLayers([
      { id: "layer-1", name: "Layer 1", muted: true, events: [kick] },
      { id: "layer-2", name: "Layer 2", muted: false, events: [snare] },
    ]);
    expect(cancelled).toEqual([{ time: 1.94, layerId: "layer-1" }]);
    currentTime = 3.94;
    scheduler.update(transport.getSnapshot());
    expect(scheduled.filter((event) => event.time === 4.05)).toEqual([{ pad: "snare", time: 4.05, layerId: "layer-2" }]);
    transport.dispose();
  });

  it("schedules a new layer's loop-start hit when the boundary callback wakes slightly late", () => {
    let currentTime = 0;
    const scheduled: { pad: string; time: number; layerId: string }[] = [];
    const transportAudio: TransportAudio = {
      get currentTime() { return currentTime; },
      scheduleClick: () => undefined,
      cancelScheduledClicks: () => undefined,
    };
    const transport = new Transport(transportAudio, { tempo: 120, numerator: 4, denominator: 4, loopBars: 1 });
    const scheduler = new LoopScheduler(transport, {
      get currentTime() { return currentTime; },
      scheduleSampleAt: (pad, time, layerId) => scheduled.push({ pad, time, layerId }),
      cancelScheduledSamples: () => undefined,
    });
    transport.start();
    currentTime = 2.06;
    scheduler.setLayers([{ id: "layer-1", name: "Layer 1", muted: false, events: [
      { pad: "kick", step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 },
    ] }]);
    scheduler.update(transport.getSnapshot());
    expect(scheduled).toEqual([{ pad: "kick", time: 2.05, layerId: "layer-1" }]);
    transport.dispose();
  });
});
