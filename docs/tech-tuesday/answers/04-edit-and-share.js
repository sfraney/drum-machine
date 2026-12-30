import { onClick, showSection } from "./controls.js";
import { showHits } from "./layer-views.js";
import { machine } from "./machine.js";
import { exportAudio, loadPracticeBeat, openProject, saveProject } from "./project-files.js";

showSection("editor");
showSection("project-files");

onClick("practice", loadPracticeBeat);

showHits((layer, hit) => {
  machine.deleteLayerEvent(layer.id, hit.pad, hit.step);
});

onClick("save-project", saveProject);
onClick("open-project", openProject);
onClick("export-audio", exportAudio);
