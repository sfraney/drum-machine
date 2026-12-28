import { describe, expect, it } from "vitest";
import { LoopScheduler } from "./LoopScheduler";
import { Transport, type TransportAudio } from "./Transport";

describe("LoopScheduler", () => {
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
