import { showSection } from "./controls.js";
import { showLayers } from "./layer-views.js";
import { machine } from "./machine.js";

showSection("layers");

function layerLabel(layer) {
  return layer.name + " · hits: " + layer.events.length;
}

function toggleMute(layer) {
  machine.setLayerMuted(layer.id, !layer.muted);
}

showLayers(layerLabel, toggleMute);
