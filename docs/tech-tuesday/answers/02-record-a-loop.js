import { onClick, showSection } from "./controls.js";
import { machine } from "./machine.js";

showSection("transport");

onClick("record", () => {
  machine.startRecording();
});

onClick("stop", () => {
  machine.stop();
});

onClick("play", () => {
  machine.start();
});
