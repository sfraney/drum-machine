import { padDefinitions, padLabels, type SampleName } from "../audio/samples";
import { DrumPad } from "./DrumPad";

type DrumPadGridProps = {
  disabled?: boolean;
  onPlay: (name: SampleName) => void;
};

export { padLabels };

export function DrumPadGrid({ disabled = false, onPlay }: DrumPadGridProps) {
  return (
    <div className="pad-grid" role="group" aria-label="Drum pads">
      {padDefinitions.map(({ id, label }) => (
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
