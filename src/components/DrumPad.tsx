import type { KeyboardEvent, PointerEvent } from "react";
import type { SampleName } from "../audio/samples";

type DrumPadProps = {
  name: SampleName;
  label: string;
  disabled?: boolean;
  onPlay: (name: SampleName) => void;
};

export function DrumPad({ name, label, disabled = false, onPlay }: DrumPadProps) {
  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onPlay(name);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onPlay(name);
    }
  };

  return (
    <button
      className="drum-pad"
      type="button"
      aria-label={`Play ${label}`}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
    >
      <span className="drum-pad__label">{label}</span>
      <span className="drum-pad__key" aria-hidden="true">{name}</span>
    </button>
  );
}
