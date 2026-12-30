import { parseProjectText, renderProjectWav, serializeProject } from "@pad-room/drum-machine";
import practiceBeat from "../example/practice-beat.json";
import { element } from "./controls.js";
import { machine, pads } from "./machine.js";

const picker = element("project-picker");
let exporting = false;

function showMessage(message) {
  element("file-status").textContent = message;
}

function canReplaceProject() {
  return machine.getSnapshot().layers.length === 0
    || window.confirm("Replace this beat? Save a project file first if you want to keep it.");
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function saveProject() {
  const json = serializeProject(machine.getProject());
  download(new Blob([json], { type: "application/json" }), "my-drum-project.json");
  showMessage("Project downloaded.");
}

export function openProject() {
  picker.click();
}

picker.addEventListener("change", async () => {
  const file = picker.files[0];
  picker.value = "";
  if (!file) return;

  try {
    const project = parseProjectText(await file.text());
    if (!canReplaceProject()) return;
    machine.replaceProject(project);
    showMessage(`Opened ${file.name}. Press Play to hear it.`);
  } catch (error) {
    showMessage(`Could not open project. ${error.message}`);
  }
});

export function loadPracticeBeat() {
  if (!canReplaceProject()) return;
  machine.replaceProject(practiceBeat);
  showMessage("Practice beat loaded. Press Play to hear it.");
}

function updateExportButton() {
  element("export-audio").disabled = exporting || machine.getSnapshot().layers.length === 0;
}

machine.subscribe(updateExportButton);

export async function exportAudio() {
  exporting = true;
  updateExportButton();
  showMessage("Rendering WAV…");
  try {
    const wav = await renderProjectWav({ project: machine.getProject(), pads });
    download(wav, "my-drum-loop.wav");
    showMessage("WAV downloaded.");
  } catch (error) {
    showMessage(`Could not export audio. ${error.message}`);
  } finally {
    exporting = false;
    updateExportButton();
  }
}
