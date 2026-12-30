import type { LayerSnapshot } from "@pad-room/drum-machine";

type LayerListProps = {
  snapshot: LayerSnapshot;
  disabled?: boolean;
  onSelect: (id: string) => void;
  onToggleMuted: (id: string) => void;
  onDelete: (id: string) => void;
};

export function LayerList({ snapshot, disabled = false, onSelect, onToggleMuted, onDelete }: LayerListProps) {
  return (
    <section className="layers" aria-labelledby="layers-heading">
      <div className="layers__heading">
        <div>
          <p className="eyebrow">Performances</p>
          <h2 id="layers-heading">Layers</h2>
        </div>
        <span className="layers__count">{snapshot.layers.length}</span>
      </div>
      {snapshot.layers.length === 0 ? (
        <p className="layers__empty">Recorded layers will appear here.</p>
      ) : (
        <ul className="layers__list">
          {snapshot.layers.map((layer) => {
            const selected = snapshot.selectedId === layer.id;
            return (
              <li className={`layer-row${selected ? " layer-row--selected" : ""}`} key={layer.id}>
                <button
                  className="layer-row__select"
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(layer.id)}
                  disabled={disabled}
                >
                  <span className="layer-row__name">{layer.name}</span>
                  <span className="layer-row__state">{layer.muted ? "Muted" : "Audible"} · {layer.events.length} {layer.events.length === 1 ? "hit" : "hits"}</span>
                </button>
                <button type="button" onClick={() => onToggleMuted(layer.id)} disabled={disabled} aria-label={`${layer.muted ? "Unmute" : "Mute"} ${layer.name}`}>
                  {layer.muted ? "Unmute" : "Mute"}
                </button>
                <button type="button" onClick={() => onDelete(layer.id)} disabled={disabled} aria-label={`Delete ${layer.name}`}>
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
