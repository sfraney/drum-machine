import { createDrumMachine } from "@pad-room/drum-machine";

const sampleFolder = new URL(`${import.meta.env.BASE_URL}samples/electronic/`, window.location.href);

// Keep the IDs so project files work across copies of the app.
export const pads = [
  { id: "kick", label: "Kick", sample: { url: new URL("kick.wav", sampleFolder).href } },
  { id: "snare", label: "Snare", sample: { url: new URL("snare.wav", sampleFolder).href } },
  { id: "hiHatOpen", label: "Open Hi-Hat", sample: { url: new URL("hi_hat_open.wav", sampleFolder).href } },
];

export const machine = createDrumMachine({
  pads,
  transport: { tempo: 90, loopBars: 1 },
});
