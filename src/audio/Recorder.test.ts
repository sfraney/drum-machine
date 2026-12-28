import { describe, expect, it } from "vitest";
import { Recorder } from "./Recorder";

function start(recorder: Recorder, overrides: Partial<Parameters<Recorder["start"]>[0]> = {}) {
  recorder.start({
    loopStart: 2,
    loopSeconds: 2,
    pulseSeconds: 0.5,
    subdivisionsPerBeat: 4,
    currentTime: 0,
    ...overrides,
  });
}

describe("Recorder", () => {
  it("captures mixed-pad hits during one loop with quantized and raw positions", () => {
    const recorder = new Recorder();
    start(recorder);
    recorder.recordHit("kick", 2.14);
    recorder.recordHit("snare", 3.98);
    recorder.advance(2);
    expect(recorder.getSnapshot().phase).toBe("recording");
    recorder.advance(4);
    expect(recorder.getSnapshot()).toEqual({
      phase: "complete",
      events: [
        { pad: "kick", step: 1, positionSeconds: 0.125, unquantizedPositionSeconds: 0.14000000000000012 },
        { pad: "snare", step: 0, positionSeconds: 0, unquantizedPositionSeconds: 1.98 },
      ],
    });
  });

  it("ignores hits before the loop and at its exclusive end", () => {
    const recorder = new Recorder();
    start(recorder);
    recorder.recordHit("kick", 1.99);
    recorder.recordHit("snare", 4);
    recorder.advance(4);
    expect(recorder.getSnapshot()).toEqual({ phase: "complete", events: null });
  });

  it("cancels count-in without returning events", () => {
    const recorder = new Recorder();
    start(recorder);
    recorder.recordHit("kick", 2.1);
    recorder.cancel();
    recorder.advance(4);
    expect(recorder.getSnapshot()).toEqual({ phase: "cancelled", events: null });
  });

  it("cancels an active capture without returning its partial events", () => {
    const recorder = new Recorder();
    start(recorder);
    recorder.advance(2.1);
    recorder.recordHit("kick", 2.2);
    recorder.cancel();
    expect(recorder.getSnapshot()).toEqual({ phase: "cancelled", events: null });
  });

  it("rejects starting a second session while one is active", () => {
    const recorder = new Recorder();
    start(recorder);
    expect(() => start(recorder)).toThrow("A recording is already active");
  });
});
