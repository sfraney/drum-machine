export type GridSubdivision = 4 | 8;

export type QuantizedPosition = {
  step: number;
  unquantizedPositionSeconds: number;
};

export function quantizePosition(
  positionSeconds: number,
  loopSeconds: number,
  pulseSeconds: number,
  subdivisionsPerBeat: GridSubdivision,
): QuantizedPosition {
  if (!Number.isFinite(positionSeconds) || positionSeconds < 0) {
    throw new Error("Position must be a finite non-negative number");
  }
  if (!Number.isFinite(loopSeconds) || loopSeconds <= 0) {
    throw new Error("Loop duration must be a positive finite number");
  }
  if (!Number.isFinite(pulseSeconds) || pulseSeconds <= 0) {
    throw new Error("Pulse duration must be a positive finite number");
  }
  if (subdivisionsPerBeat !== 4 && subdivisionsPerBeat !== 8) {
    throw new Error("Grid subdivision must be 4 or 8 per beat");
  }

  const stepsPerBeat = subdivisionsPerBeat;
  const totalSteps = Math.round((loopSeconds / pulseSeconds) * stepsPerBeat);
  const unquantizedPositionSeconds = positionSeconds % loopSeconds;
  const fractionalStep = (unquantizedPositionSeconds / pulseSeconds) * stepsPerBeat;
  // Math.round sends exact halfway values to the later step.
  const step = Math.round(fractionalStep) % totalSteps;
  return { step, unquantizedPositionSeconds };
}
