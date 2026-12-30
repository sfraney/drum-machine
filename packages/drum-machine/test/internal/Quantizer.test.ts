import { describe, expect, it } from "vitest";
import { quantizePosition } from "../../src/internal/Quantizer";

describe("quantizePosition", () => {
  it("quantizes to four or eight subdivisions per beat and keeps the raw position", () => {
    expect(quantizePosition(0.14, 2, 0.5, 4)).toEqual({ step: 1, unquantizedPositionSeconds: 0.14 });
    expect(quantizePosition(0.14, 2, 0.5, 8)).toEqual({ step: 2, unquantizedPositionSeconds: 0.14 });
  });

  it("sends exact halfway ties to the later step", () => {
    expect(quantizePosition(0.0625, 2, 0.5, 4).step).toBe(1);
  });

  it("wraps a rounded loop-end event to step zero", () => {
    expect(quantizePosition(1.98, 2, 0.5, 4).step).toBe(0);
  });

  it("rejects invalid timing and grid values", () => {
    expect(() => quantizePosition(-0.1, 2, 0.5, 4)).toThrow("Position must be a finite non-negative number");
    expect(() => quantizePosition(0, 0, 0.5, 4)).toThrow("Loop duration must be a positive finite number");
    expect(() => quantizePosition(0, 2, 0, 4)).toThrow("Pulse duration must be a positive finite number");
    expect(() => quantizePosition(0, 2, 0.5, 6 as 4)).toThrow("Grid subdivision must be 4 or 8 per beat");
  });
});
