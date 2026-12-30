import { definePadCatalog } from "@pad-room/drum-machine";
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

const padCatalog = definePadCatalog((Object.keys(samples) as SampleName[]).map((id) => ({
  id,
  label: padLabels[id],
  sample: { url: samples[id] },
})));

export function DrumPadGrid({ disabled = false, onPlay }: DrumPadGridProps) {
  return (
    <div className="pad-grid" role="group" aria-label="Drum pads">
      {padCatalog.map(({ id, label }) => (
        <DrumPad
          key={id}
          name={id}
          label={label}
          disabled={disabled}
          onPlay={onPlay}
        />
      ))}
    </div>
  );
}
