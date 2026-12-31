import { afterEach, describe, expect, it, vi } from "vitest";
import { Transport, getDurations, type TransportAudio } from "../../src/internal/Transport";

function audioClock() {
  let currentTime = 0;
  const scheduled: { time: number; accent: boolean }[] = [];
  const cancelledFrom: number[] = [];
  const audio: TransportAudio = {
    get currentTime() { return currentTime; },
    scheduleClick: (time, accent) => scheduled.push({ time, accent }),
    cancelScheduledClicks: (afterTime) => cancelledFrom.push(afterTime),
  };
  return {
    audio,
    scheduled,
    cancelledFrom,
    advanceTo(time: number) { currentTime = time; },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("transport timing", () => {
  it("calculates pulse, bar, and loop durations for supported denominators", () => {
    expect(getDurations({ tempo: 120, numerator: 4, denominator: 4, loopBars: 4 })).toEqual({
      pulseSeconds: 0.5,
      barSeconds: 2,
      loopSeconds: 8,
    });
    expect(getDurations({ tempo: 120, numerator: 6, denominator: 8, loopBars: 2 })).toEqual({
      pulseSeconds: 0.25,
      barSeconds: 1.5,
      loopSeconds: 3,
    });
    expect(getDurations({ tempo: 120, numerator: 3, denominator: 2, loopBars: 1 })).toEqual({
      pulseSeconds: 1,
      barSeconds: 3,
      loopSeconds: 3,
    });
    expect(getDurations({ tempo: 120, numerator: 7, denominator: 16, loopBars: 2 })).toEqual({
      pulseSeconds: 0.125,
      barSeconds: 0.875,
      loopSeconds: 1.75,
    });
  });

  it("rejects configuration outside supported ranges", () => {
    const clock = audioClock();
    const transport = new Transport(clock.audio);
    expect(() => transport.setConfig({ tempo: 39 })).toThrow("Tempo must be between 40 and 240 BPM");
    expect(() => transport.setConfig({ numerator: 13 })).toThrow("Time signature numerator must be between 1 and 12");
    expect(() => transport.setConfig({ denominator: 3 as 2 | 4 | 8 | 16 })).toThrow("Time signature denominator must be 2, 4, 8, or 16");
    expect(() => transport.setConfig({ loopBars: 5 })).toThrow("Loop length must be between 1 and 4 bars");
    transport.dispose();
  });

  it("starts playback at bar one without a count-in", () => {
    vi.useFakeTimers();
    const clock = audioClock();
    const transport = new Transport(clock.audio);

    transport.start();
    expect(transport.getSnapshot()).toMatchObject({ phase: "playing", bar: 1, pulse: 1 });
    expect(clock.scheduled).toEqual([]);

    clock.advanceTo(0.05);
    vi.advanceTimersByTime(25);
    expect(transport.getSnapshot()).toMatchObject({ phase: "playing", bar: 1, pulse: 1 });
    transport.dispose();
  });

  it("runs a one-bar count-in before recording and schedules clicks on the audio clock", () => {
    vi.useFakeTimers();
    const clock = audioClock();
    const transport = new Transport(clock.audio, { tempo: 120, numerator: 6, denominator: 8, loopBars: 1 });

    const timing = transport.startWithCountIn();
    expect(timing?.loopStart).toBe(1.55);
    expect(transport.getSnapshot().phase).toBe("count-in");
    expect(clock.scheduled.map(({ time }) => time)).toEqual([0.05]);

    for (let pulse = 1; pulse < 6; pulse += 1) {
      clock.advanceTo(0.05 + pulse * 0.25);
      vi.advanceTimersByTime(25);
    }
    expect(clock.scheduled.map(({ time }) => time)).toEqual([0.05, 0.3, 0.55, 0.8, 1.05, 1.3]);

    clock.advanceTo(1.55);
    vi.advanceTimersByTime(25);
    expect(transport.getSnapshot()).toMatchObject({ phase: "playing", bar: 1, pulse: 1 });
    expect(clock.scheduled).toHaveLength(6);
    transport.dispose();
  });

  it("loops position and schedules metronome pulses without drift", () => {
    vi.useFakeTimers();
    const clock = audioClock();
    const transport = new Transport(clock.audio, { tempo: 120, numerator: 4, denominator: 4, loopBars: 1 }, true);
    transport.start();

    clock.advanceTo(4.05);
    vi.advanceTimersByTime(25);
    expect(transport.getSnapshot()).toMatchObject({ phase: "playing", bar: 1, pulse: 1 });
    expect(clock.scheduled.map(({ time }) => time)).toContain(4.05);
    expect(clock.scheduled.find(({ time }) => time === 4.05)?.accent).toBe(true);
    transport.dispose();
  });

  it("allows configuration only while stopped and blocks it for projects with recordings", () => {
    vi.useFakeTimers();
    const transport = new Transport(audioClock().audio);
    transport.setConfig({ tempo: 140 });
    expect(transport.getSnapshot().config.tempo).toBe(140);
    expect(() => transport.setConfig({ tempo: 100 }, true)).toThrow("Transport settings are locked after a recording exists");
    transport.start();
    expect(() => transport.setConfig({ tempo: 100 })).toThrow("Stop the transport before changing its settings");
    transport.stop();
    expect(transport.getSnapshot().phase).toBe("paused");
    transport.reset();
    expect(transport.getSnapshot().phase).toBe("stopped");
    transport.dispose();
  });

  it("preserves the loop position on Stop, resumes there, and wraps at the loop boundary", () => {
    vi.useFakeTimers();
    const clock = audioClock();
    const transport = new Transport(clock.audio, { tempo: 120, numerator: 4, denominator: 4, loopBars: 2 }, true);
    transport.start();

    clock.advanceTo(7.8);
    vi.advanceTimersByTime(25);
    transport.stop();
    expect(transport.getSnapshot()).toMatchObject({
      phase: "paused",
      bar: 2,
      pulse: 4,
      loopPositionSeconds: 3.75,
    });

    clock.advanceTo(10);
    transport.start();
    expect(transport.getSnapshot()).toMatchObject({ phase: "playing", bar: 2, pulse: 4 });
    clock.advanceTo(10.3);
    vi.advanceTimersByTime(25);
    expect(transport.getSnapshot()).toMatchObject({ phase: "playing", bar: 1, pulse: 1 });
    expect(clock.scheduled.some(({ time }) => Math.abs(time - 10.3) < 1e-9)).toBe(true);
    transport.reset();
    expect(transport.getSnapshot()).toMatchObject({ phase: "stopped", bar: 1, pulse: 1, loopPositionSeconds: 0 });
    transport.dispose();
  });

  it("disables the metronome during loop playback without silencing the count-in", () => {
    vi.useFakeTimers();
    const clock = audioClock();
    const transport = new Transport(clock.audio);
    transport.startWithCountIn();
    transport.setMetronomeEnabled(true);
    transport.setMetronomeEnabled(false);
    expect(clock.cancelledFrom.at(-1)).toBe(2.05);
    transport.setMetronomeEnabled(true);
    clock.advanceTo(2.05);
    vi.advanceTimersByTime(25);
    expect(clock.scheduled.map(({ time }) => time)).toContain(2.05);
    transport.setMetronomeEnabled(false);
    clock.advanceTo(2.55);
    vi.advanceTimersByTime(25);
    expect(clock.scheduled.map(({ time }) => time)).not.toContain(2.55);
    transport.dispose();
  });
});
