import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { PerformanceLayer } from "../audio/LayerManager";
import type { GridSubdivision } from "../audio/Quantizer";
import { samples, type SampleName } from "../audio/samples";
import { padLabels } from "./DrumPadGrid";

type LayerTimelineProps = {
  layer: PerformanceLayer | null;
  numerator: number;
  loopBars: number;
  subdivisionsPerBeat: GridSubdivision;
  onAdd: (pad: SampleName, step: number) => void;
  onDelete: (pad: SampleName, step: number) => void;
  onRecharacterize: (oldPad: SampleName, newPad: SampleName, step: number) => void;
};

type SelectedHit = { pad: SampleName; step: number } | null;

export function LayerTimeline({
  layer,
  numerator,
  loopBars,
  subdivisionsPerBeat,
  onAdd,
  onDelete,
  onRecharacterize,
}: LayerTimelineProps) {
  const [selected, setSelected] = useState<SelectedHit>(null);
  const [emptyLayerPad, setEmptyLayerPad] = useState<SampleName>("kick");
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => setSelected(null), [layer?.id]);
  const stepCount = numerator * loopBars * subdivisionsPerBeat;
  const stepsPerBar = numerator * subdivisionsPerBeat;
  const measureIndices = Array.from({ length: loopBars }, (_, measureIndex) => measureIndex);
  const padNames = (Object.keys(samples) as SampleName[]).filter((pad) => layer?.events.some((event) => event.pad === pad));
  const visiblePads = padNames.length > 0 ? padNames : [emptyLayerPad];
  const selectedExists = selected !== null && Boolean(layer?.events.some((event) => event.pad === selected.pad && event.step === selected.step));
  const selectedEvent = selectedExists ? selected : null;

  const clearPress = () => {
    if (pressTimer.current !== null) clearTimeout(pressTimer.current);
    pressTimer.current = null;
    pressOrigin.current = null;
  };

  const beginLongPress = (event: PointerEvent<HTMLButtonElement>, hit: SelectedHit) => {
    if (event.pointerType !== "touch" || !hit) return;
    clearPress();
    pressOrigin.current = { x: event.clientX, y: event.clientY };
    pressTimer.current = setTimeout(() => {
      suppressClick.current = true;
      setSelected(hit);
      pressTimer.current = null;
    }, 500);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!pressOrigin.current) return;
    if (Math.hypot(event.clientX - pressOrigin.current.x, event.clientY - pressOrigin.current.y) > 8) {
      suppressClick.current = true;
      clearPress();
    }
  };

  const cancelPointer = () => {
    clearPress();
    suppressClick.current = false;
  };

  return (
    <section className="timeline" aria-labelledby="timeline-heading">
      <div className="timeline__heading">
        <div>
          <p className="eyebrow">Selected performance</p>
          <h2 id="timeline-heading">Timeline</h2>
        </div>
        {layer && <span className="timeline__layer-name">{layer.name}</span>}
      </div>
      {!layer ? (
        <p className="timeline__empty">Select a layer to inspect and edit its hits.</p>
      ) : (
        <>
          <p className="timeline__hint">Tap an empty position to add a hit. Click a hit to delete it; right-click or long-press to change its pad.</p>
          {padNames.length === 0 && (
            <label className="timeline__empty-pad-picker">
              <span>Start with</span>
              <select aria-label="Pad for first hit" value={emptyLayerPad} onChange={(event) => setEmptyLayerPad(event.currentTarget.value as SampleName)}>
                {(Object.keys(samples) as SampleName[]).map((pad) => <option key={pad} value={pad}>{padLabels[pad]}</option>)}
              </select>
            </label>
          )}
          <div className="timeline__scroll" role="region" aria-label={`${layer.name} event timeline`} tabIndex={0}>
            <div className="timeline__board">
              {measureIndices.map((measureIndex) => {
                const firstStep = measureIndex * stepsPerBar;
                return (
                  <section className="timeline__measure" key={measureIndex} style={{ "--steps-per-bar": stepsPerBar, "--measure-min-track-width": `${stepsPerBar * 16}px` } as CSSProperties} aria-labelledby={`timeline-measure-${measureIndex + 1}`}>
                    <h3 className="timeline__measure-heading" id={`timeline-measure-${measureIndex + 1}`}>Measure {measureIndex + 1}</h3>
                    <div className="timeline__ruler" aria-hidden="true">
                      <span className="timeline__pad-label">Pad</span>
                      <div className="timeline__cells">
                        {Array.from({ length: stepsPerBar }, (_, barStep) => (
                          <span className={`timeline__ruler-cell${barStep % subdivisionsPerBeat === 0 ? " timeline__ruler-cell--beat" : ""}${barStep === 0 ? " timeline__ruler-cell--bar" : ""}`} key={barStep}>
                            {barStep % subdivisionsPerBeat === 0 ? Math.floor(barStep / subdivisionsPerBeat) + 1 : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                    {visiblePads.map((pad) => (
                      <div className="timeline__row" key={pad}>
                        <span className="timeline__pad-label">{padNames.length === 0 ? "First hit" : padLabels[pad]}</span>
                        <div className="timeline__cells">
                          {Array.from({ length: stepsPerBar }, (_, barStep) => {
                            const step = firstStep + barStep;
                            const hasHit = layer.events.some((event) => event.pad === pad && event.step === step);
                            const isSelected = selectedEvent?.pad === pad && selectedEvent.step === step;
                            const hit = hasHit ? { pad, step } : null;
                            return (
                              <button
                                className={`timeline__cell${barStep === 0 ? " timeline__cell--bar" : ""}${barStep % subdivisionsPerBeat === 0 ? " timeline__cell--beat" : ""}${hasHit ? " timeline__cell--hit" : ""}${isSelected ? " timeline__cell--selected" : ""}`}
                                type="button"
                                key={step}
                                aria-label={hasHit ? `${padLabels[pad]}, hit at step ${step + 1}` : `Add ${padLabels[pad]} hit at step ${step + 1}`}
                                aria-pressed={hasHit ? isSelected : undefined}
                                onClick={() => {
                                  if (suppressClick.current) {
                                    suppressClick.current = false;
                                    return;
                                  }
                                  if (hit) {
                                    onDelete(hit.pad, hit.step);
                                    setSelected(null);
                                  }
                                  else onAdd(pad, step);
                                }}
                                onContextMenu={(event) => {
                                  if (!hit) return;
                                  event.preventDefault();
                                  setSelected(hit);
                                }}
                                onKeyDown={(event) => {
                                  if (hit && (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) {
                                    event.preventDefault();
                                    setSelected(hit);
                                  }
                                }}
                                onPointerDown={(event) => beginLongPress(event, hit)}
                                onPointerMove={handlePointerMove}
                                onPointerUp={clearPress}
                                onPointerCancel={cancelPointer}
                              >
                                {hasHit && <span className="timeline__hit-dot" aria-hidden="true" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          </div>
          {selectedEvent && (
            <div className="timeline__editor" role="group" aria-label={`Edit ${padLabels[selectedEvent.pad]} hit at step ${selectedEvent.step + 1}`}>
              <label className="timeline__pad-picker">
                <span>Pad</span>
                <select
                  value={selectedEvent.pad}
                  onChange={(event) => {
                    const nextPad = event.currentTarget.value as SampleName;
                    const collision = layer.events.some((item) => item.step === selectedEvent.step && item.pad === nextPad);
                    onRecharacterize(selectedEvent.pad, nextPad, selectedEvent.step);
                    setSelected(collision ? { pad: nextPad, step: selectedEvent.step } : { ...selectedEvent, pad: nextPad });
                  }}
                >
                  {(Object.keys(samples) as SampleName[]).map((pad) => <option key={pad} value={pad}>{padLabels[pad]}</option>)}
                </select>
              </label>
            </div>
          )}
          <p className="timeline__footer">{layer.events.length} {layer.events.length === 1 ? "hit" : "hits"} · {stepCount} grid positions</p>
        </>
      )}
    </section>
  );
}
