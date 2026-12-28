import { samples, type SampleName } from "../audio/samples";
import { DrumPad } from "./DrumPad";

type DrumPadGridProps = {
  disabled?: boolean;
  onPlay: (name: SampleName) => void;
};

export const padLabels: Record<SampleName, string> = {
  crash1: "Crash 1",
  crash2: "Crash 2",
  hiFloorTom: "High Floor Tom",
  hiHatOpen: "Open Hi-Hat",
  hiRackTom: "High Rack Tom",
  kick: "Kick",
  loFloorTom: "Low Floor Tom",
  loRackTom: "Low Rack Tom",
  ride: "Ride",
  snare: "Snare",
};

export function DrumPadGrid({ disabled = false, onPlay }: DrumPadGridProps) {
  return (
    <div className="pad-grid" role="group" aria-label="Drum pads">
      {(Object.keys(samples) as SampleName[]).map((name) => (
        <DrumPad
          key={name}
          name={name}
          label={padLabels[name]}
          disabled={disabled}
          onPlay={onPlay}
        />
      ))}
    </div>
  );
}
