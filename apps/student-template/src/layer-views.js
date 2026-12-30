import { button, element } from "./controls.js";
import { machine, pads } from "./machine.js";

function watchLayerChanges(render) {
  let previous;
  machine.subscribe(({ layers }) => {
    // The musical clock also publishes snapshots between edits.
    const current = JSON.stringify(layers);
    if (current === previous) return;
    previous = current;
    render(layers);
  });
}

function replaceRows(list, rows) {
  const focusedId = list.contains(document.activeElement) ? document.activeElement.dataset.row : undefined;
  list.replaceChildren(...rows);
  if (focusedId !== undefined) {
    const controls = Array.from(list.querySelectorAll("button"));
    (controls.find((control) => control.dataset.row === focusedId) ?? controls[0])?.focus();
  }
}

export function showLayers(labelForLayer, toggleMute) {
  watchLayerChanges((layers) => {
    element("empty-layers").hidden = layers.length > 0;
    const rows = layers.map((layer) => {
      const row = document.createElement("li");
      const mute = button(layer.muted ? "Unmute" : "Mute", () => toggleMute(layer));
      mute.dataset.row = layer.id;
      mute.setAttribute("aria-label", `${mute.textContent} ${layer.name}`);
      row.append(labelForLayer(layer), " ", mute);
      return row;
    });
    replaceRows(element("layer-list"), rows);
  });
}

export function showHits(deleteHit) {
  const select = element("edit-layer");
  const list = element("hit-list");

  function renderHits(layers) {
    const layer = layers.find(({ id }) => id === select.value);
    const hits = layer?.events ?? [];
    element("empty-hits").hidden = hits.length > 0;
    const rows = hits.map((hit) => {
      const row = document.createElement("li");
      const name = pads.find(({ id }) => id === hit.pad).label;
      const label = `${name} · step ${hit.step + 1}`;
      const remove = button("Delete hit", () => deleteHit(layer, hit));
      remove.dataset.row = `${layer.id}:${hit.pad}:${hit.step}`;
      remove.setAttribute("aria-label", `Delete ${label}`);
      row.append(label, " ", remove);
      return row;
    });
    const hadFocus = list.contains(document.activeElement);
    replaceRows(list, rows);
    if (hadFocus && rows.length === 0 && !select.disabled) select.focus();
  }

  select.addEventListener("change", () => renderHits(machine.getSnapshot().layers));
  watchLayerChanges((layers) => {
    const selectedId = select.value;
    select.replaceChildren(...layers.map((layer) => new Option(layer.name, layer.id)));
    select.disabled = layers.length === 0;
    if (layers.some(({ id }) => id === selectedId)) select.value = selectedId;
    renderHits(layers);
  });
}
