import { addPad } from "./controls.js";
import { machine } from "./machine.js";

addPad("Kick", () => {
  machine.playPad("kick");
});

addPad("Snare", () => {
  machine.playPad("snare");
});

addPad("Open Hi-Hat", () => {
  machine.playPad("hiHatOpen");
});
