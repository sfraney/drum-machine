import { describe, expect, it } from "vitest";
import { LoopScheduler } from "./LoopScheduler";
import { Transport, type TransportAudio } from "./Transport";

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
    scheduler.setEvents([
      { pad: "kick", step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 },
      { pad: "snare", step: 14, positionSeconds: 1.75, unquantizedPositionSeconds: 1.75 },
    ]);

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
    scheduler.setEvents([
      { pad: "kick", step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 },
      { pad: "kick", step: 1, positionSeconds: 0.0625, unquantizedPositionSeconds: 0.0625 },
      { pad: "snare", step: 2, positionSeconds: 0.125, unquantizedPositionSeconds: 0.125 },
    ]);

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
    scheduler.setEvents([{ pad: "kick", step: 2, positionSeconds: 0.25, unquantizedPositionSeconds: 0.3 }]);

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
});
