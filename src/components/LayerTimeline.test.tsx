import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PerformanceLayer } from "@pad-room/drum-machine";
import { LayerTimeline } from "./LayerTimeline";

const layer: PerformanceLayer = {
  id: "layer-1",
  name: "Layer 1",
  muted: false,
  events: [{ pad: "kick", step: 1, positionSeconds: 0.125, unquantizedPositionSeconds: 0.14 }],
};

function renderTimeline(testLayer = layer, loopBars = 1) {
  const onAdd = vi.fn();
  const onDelete = vi.fn();
  const onRecharacterize = vi.fn();
  render(
    <LayerTimeline
      layer={testLayer}
      numerator={4}
      loopBars={loopBars}
      subdivisionsPerBeat={4}
      onAdd={onAdd}
      onDelete={onDelete}
      onRecharacterize={onRecharacterize}
    />,
  );
  return { onAdd, onDelete, onRecharacterize };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("LayerTimeline hit editing", () => {
  it("stacks measures vertically and keeps edits on loop-wide step indices", () => {
    const multiMeasureLayer: PerformanceLayer = {
      ...layer,
      events: [{ pad: "kick", step: 17, positionSeconds: 2.125, unquantizedPositionSeconds: 2.14 }],
    };
    const { onAdd, onDelete } = renderTimeline(multiMeasureLayer, 2);

    expect(screen.getByRole("heading", { name: "Measure 1" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Measure 2" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Kick, hit at step 18" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Kick hit at step 19" }));

    expect(onDelete).toHaveBeenCalledWith("kick", 17);
    expect(onAdd).toHaveBeenCalledWith("kick", 18);
  });

  it("deletes a hit on click and adds a hit when an empty cell is clicked", () => {
    const { onAdd, onDelete } = renderTimeline();

    fireEvent.click(screen.getByRole("button", { name: "Kick, hit at step 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Kick hit at step 3" }));

    expect(onDelete).toHaveBeenCalledWith("kick", 1);
    expect(onAdd).toHaveBeenCalledWith("kick", 2);
  });

  it.each(["right-click", "keyboard context menu"])("opens only the pad picker using %s", (method) => {
    const { onDelete, onRecharacterize } = renderTimeline();
    const hit = screen.getByRole("button", { name: "Kick, hit at step 2" });

    if (method === "right-click") fireEvent.contextMenu(hit);
    else fireEvent.keyDown(hit, { key: "ContextMenu" });

    expect(screen.getByRole("group", { name: "Edit Kick hit at step 2" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Pad" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete hit" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Pad" }), { target: { value: "snare" } });
    expect(onRecharacterize).toHaveBeenCalledWith("kick", "snare", 1);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("opens the pad picker on touch long-press and suppresses the following click", () => {
    vi.useFakeTimers();
    const { onDelete } = renderTimeline();
    const hit = screen.getByRole("button", { name: "Kick, hit at step 2" });

    fireEvent.pointerDown(hit, { pointerType: "touch", clientX: 10, clientY: 10 });
    act(() => vi.advanceTimersByTime(500));
    fireEvent.pointerUp(hit);
    fireEvent.click(hit);

    expect(screen.getByRole("combobox", { name: "Pad" })).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("suppresses the click after touch movement cancels long-press", () => {
    vi.useFakeTimers();
    const { onDelete } = renderTimeline();
    const hit = screen.getByRole("button", { name: "Kick, hit at step 2" });

    fireEvent.pointerDown(hit, { pointerType: "touch", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(hit, { pointerType: "touch", clientX: 20, clientY: 10 });
    fireEvent.pointerUp(hit);
    fireEvent.click(hit);

    expect(screen.queryByRole("combobox", { name: "Pad" })).not.toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
  });
});
