import "./01-pads.js";
import "./02-record-a-loop.js";
import "./03-layer-a-beat.js";
import "./04-edit-and-share.js";
import { machine } from "./machine.js";
import { element, onClick, updateStatus } from "./controls.js";

onClick("enable-audio", async () => {
  try {
    await machine.initialize();
  } catch {
    // The audio status below shows the error and offers a retry.
  }
});

machine.subscribe(updateStatus);

if (import.meta.hot) {
  import.meta.hot.dispose(() => machine.dispose());
}
