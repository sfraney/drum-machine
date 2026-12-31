import {
  createDrumMachine,
  createProjectDocument,
  getMidiMappingIssue,
  parseProjectText,
  renderProjectMidi,
  renderProjectWav,
  serializeProject,
  type PadDefinition,
  type ProjectStorage,
} from "@pad-room/drum-machine";

const pads = [
  { id: "kick", label: "Kick", sample: { url: "/sounds/kick.wav" }, midiNote: 36 },
  { id: "snare", label: "Snare", sample: { url: "/sounds/snare.wav" }, midiNote: 38 },
] as const satisfies readonly PadDefinition[];

const machine = createDrumMachine({ pads });
machine.playPad("kick");
// @ts-expect-error IDs are inferred from this application's catalog.
machine.playPad("tom");

const project = machine.getProject();
const storage: ProjectStorage<"kick" | "snare"> = {
  async loadCurrent() { return project; },
  async saveCurrent(next) { void next; },
};
void storage;
void createProjectDocument;
void parseProjectText(serializeProject(project));
if (getMidiMappingIssue(pads) === null) {
  void renderProjectMidi({ project, pads });
}
void renderProjectWav({ project, pads });
machine.dispose();
