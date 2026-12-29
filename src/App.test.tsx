import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { MemoryProjectStorage } from "./audio/ProjectStorage";
import { createProjectDocument, type ProjectDocument } from "./audio/Project";
import type { PerformanceLayer } from "./audio/LayerManager";
import { defaultTransportConfig } from "./audio/Transport";

const engineMock = vi.hoisted(() => ({
  initialize: vi.fn<() => Promise<void>>(),
  playSample: vi.fn(),
  playSampleAt: vi.fn(),
  scheduleSampleAt: vi.fn(),
  cancelScheduledSamples: vi.fn(),
  scheduleClick: vi.fn(),
  cancelScheduledClicks: vi.fn(),
  currentTime: 0,
  dispose: vi.fn(),
}));

const renderApp = () => render(<App projectStorage={new MemoryProjectStorage()} />);

function projectFile(project: ProjectDocument): File {
  const file = new File([JSON.stringify(project)], "project.json", { type: "application/json" });
  Object.defineProperty(file, "text", { value: async () => JSON.stringify(project) });
  return file;
}

function savedProject(pad = "kick", name = "Saved groove"): ProjectDocument {
  const layer: PerformanceLayer = {
    id: "layer-1",
    name,
    muted: false,
    events: [{ pad: pad as PerformanceLayer["events"][number]["pad"], step: 1, positionSeconds: 0.125, unquantizedPositionSeconds: 0.14 }],
  };
  return createProjectDocument({ ...defaultTransportConfig, tempo: 100 }, 4, [layer]);
}

vi.mock("./audio/AudioEngine", () => ({
  AudioEngine: class {
    initialize = engineMock.initialize;
    playSample = engineMock.playSample;
    playSampleAt = engineMock.playSampleAt;
    scheduleSampleAt = engineMock.scheduleSampleAt;
    cancelScheduledSamples = engineMock.cancelScheduledSamples;
    scheduleClick = engineMock.scheduleClick;
    cancelScheduledClicks = engineMock.cancelScheduledClicks;
    get currentTime() { return engineMock.currentTime; }
    dispose = engineMock.dispose;
  },
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

beforeEach(() => {
  engineMock.initialize.mockReset().mockResolvedValue();
  engineMock.playSample.mockReset();
  engineMock.playSampleAt.mockReset();
  engineMock.scheduleSampleAt.mockReset();
  engineMock.cancelScheduledSamples.mockReset();
  engineMock.scheduleClick.mockReset();
  engineMock.cancelScheduledClicks.mockReset();
  engineMock.dispose.mockReset();
});

describe("App audio setup and pads", () => {
  it("keeps pads disabled while loading, then enables them", async () => {
    let finishInitialization!: () => void;
    engineMock.initialize.mockReturnValueOnce(new Promise<void>((resolve) => {
      finishInitialization = resolve;
    }));
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    expect(screen.getByText("Loading samples…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeDisabled();

    finishInitialization();
    expect(await screen.findByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeEnabled();
  });

  it("shows an initialization error and retries successfully", async () => {
    engineMock.initialize
      .mockRejectedValueOnce(new Error("kick: request failed (offline)"))
      .mockResolvedValueOnce();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("kick: request failed (offline)");
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Retry audio setup" }));
    expect(await screen.findByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeEnabled();
    expect(engineMock.initialize).toHaveBeenCalledTimes(2);
  });

  it("sends a pad hit to the engine", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    await user.click(await screen.findByRole("button", { name: "Play Kick" }));

    expect(engineMock.playSampleAt).toHaveBeenCalledWith("kick", 0);
  });

  it("configures time signature and loop length", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("button", { name: "Enable audio" }));

    await user.selectOptions(screen.getByRole("combobox", { name: "Time signature numerator" }), "6");
    await user.selectOptions(screen.getByRole("combobox", { name: "Time signature denominator" }), "8");
    await user.selectOptions(screen.getByRole("combobox", { name: "Loop length in bars" }), "2");

    expect(screen.getByRole("combobox", { name: "Time signature numerator" })).toHaveValue("6");
    expect(screen.getByRole("combobox", { name: "Time signature denominator" })).toHaveValue("8");
    expect(screen.getByRole("combobox", { name: "Loop length in bars" })).toHaveValue("2");
  });

  it("keeps one shared transport above both tab panels", async () => {
    renderApp();
    expect(screen.getAllByRole("region", { name: "Transport controls" })).toHaveLength(1);
    expect(screen.getByRole("spinbutton", { name: "Tempo (BPM)" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Layers" }));
    expect(screen.getAllByRole("region", { name: "Transport controls" })).toHaveLength(1);
    expect(screen.getByRole("spinbutton", { name: "Tempo (BPM)" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Metronome" })).toBeInTheDocument();
  });

  it("commits a typed tempo when the field loses focus", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    const tempo = screen.getByRole("spinbutton", { name: "Tempo (BPM)" });
    await user.clear(tempo);
    await user.type(tempo, "138");
    await user.tab();
    expect(tempo).toHaveValue(138);
  });

  it("locks configuration while the transport is running and allows stopping", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    await user.click(screen.getByRole("button", { name: "Play" }));

    expect(screen.getByText("Bar 1 · pulse 1")).toBeInTheDocument();
    expect(screen.queryByTestId("count-in-countdown")).not.toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Tempo (BPM)" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Stop$/ })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: /^Stop$/ }));
    expect(screen.getByText("Paused · bar 1 · pulse 1")).toBeInTheDocument();
    expect(screen.queryByTestId("count-in-countdown")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("Stopped · loop start")).toBeInTheDocument();
  });

  it("shows a beat countdown from the time-signature numerator and hides it at the loop boundary", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    await screen.findByText("Ready");
    vi.useFakeTimers();
    fireEvent.change(screen.getByRole("combobox", { name: "Time signature numerator" }), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Record" }));

    expect(screen.getByTestId("count-in-countdown")).toHaveTextContent("6");
    engineMock.currentTime = 0.55;
    act(() => vi.advanceTimersByTime(25));
    expect(screen.getByTestId("count-in-countdown")).toHaveTextContent("5");

    engineMock.currentTime = 3.05;
    act(() => vi.advanceTimersByTime(25));
    expect(screen.queryByTestId("count-in-countdown")).not.toBeInTheDocument();
  });

  it("records continuous loop passes after count-in and keeps immediate pad playback", async () => {
    engineMock.currentTime = 0;
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Enable audio" }));
    await screen.findByText("Ready");
    vi.useFakeTimers();
    fireEvent.change(screen.getByRole("combobox", { name: "Loop length in bars" }), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Record" }));

    expect(screen.getByText("Count-in · pulse 1/4")).toBeInTheDocument();
    engineMock.currentTime = 2.1;
    act(() => vi.advanceTimersByTime(25));
    expect(screen.getByText("Bar 1 · pulse 1")).toBeInTheDocument();

    engineMock.currentTime = 2.3;
    fireEvent.pointerDown(screen.getByRole("button", { name: "Play Kick" }));
    expect(engineMock.playSampleAt).toHaveBeenCalledWith("kick", 2.3);

    engineMock.currentTime = 4.1;
    act(() => vi.advanceTimersByTime(25));
    expect(screen.getByText("Bar 1 · pulse 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Layers" }));
    expect(screen.getByRole("tab", { name: "Layers" })).toBeInTheDocument();
    expect(screen.getAllByText("Layer 1").length).toBeGreaterThan(0);
    expect(screen.getByText(/Bar 1 · pulse 1/)).toBeInTheDocument();
    engineMock.currentTime = 4.25;
    act(() => vi.advanceTimersByTime(25));
    expect(engineMock.scheduleSampleAt).toHaveBeenCalledWith("kick", 4.3, 1, "layer-1");
    fireEvent.click(screen.getByRole("button", { name: "Mute Layer 1" }));
    expect(screen.getByRole("button", { name: "Unmute Layer 1" })).toBeInTheDocument();
    expect(engineMock.cancelScheduledSamples).toHaveBeenCalledWith(4.25, "layer-1");
    fireEvent.click(screen.getByRole("button", { name: "Delete Layer 1" }));
    expect(screen.queryByText("Layer 1")).not.toBeInTheDocument();
  });

  it("starts Play without a count-in and keeps the Play label when paused", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Enable audio" }));
    await screen.findByText("Ready");

    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByText("Bar 1 · pulse 1")).toBeInTheDocument();
    expect(screen.queryByTestId("count-in-countdown")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Stop$/ }));
    expect(screen.getByRole("button", { name: "Play" })).toBeEnabled();
  });

  it("shows Stop only during playback and keeps Reset available during count-in", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Enable audio" }));
    await screen.findByText("Ready");
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("Stopped · loop start")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    expect(screen.getByText("Count-in · pulse 1/4")).toBeInTheDocument();
    expect(screen.getByTestId("count-in-countdown")).toBeInTheDocument();
  });

  it("cancels an in-progress pass on Reset and lets the user record again", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Enable audio" }));
    await screen.findByText("Ready");
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("Stopped · loop start")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    expect(screen.getByText("Count-in · pulse 1/4")).toBeInTheDocument();
  });

  it("restores a saved project and keeps it intact when an import is canceled", async () => {
    const storage = new MemoryProjectStorage(savedProject());
    render(<App projectStorage={storage} />);
    expect((await screen.findAllByText("Saved groove")).length).toBeGreaterThan(0);
    expect(screen.getByRole("spinbutton", { name: "Tempo (BPM)" })).toHaveValue(100);

    const file = projectFile(savedProject("snare", "Incoming groove"));
    fireEvent.change(screen.getByLabelText("Choose a project file"), { target: { files: [file] } });
    expect(await screen.findByRole("dialog", { name: "Import project" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export current project" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getAllByText("Saved groove").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("Incoming groove")).toHaveLength(0);
  });

  it("maps unavailable imported pads with layer context before replacing the current project", async () => {
    const storage = new MemoryProjectStorage(savedProject());
    render(<App projectStorage={storage} />);
    expect((await screen.findAllByText("Saved groove")).length).toBeGreaterThan(0);
    const incoming: ProjectDocument = {
      ...savedProject("kick", "Incoming groove"),
      sampleNames: ["mystery"],
      layers: [{
        id: "incoming-1",
        name: "Imported layer",
        muted: false,
        events: [{ pad: "mystery", step: 3, unquantizedPositionSeconds: 0.36 }],
      }],
    };
    fireEvent.change(screen.getByLabelText("Choose a project file"), { target: { files: [projectFile(incoming)] } });

    const replacement = await screen.findByRole("combobox", { name: "Replacement for mystery" });
    expect(screen.getByText(/used in Imported layer/)).toBeInTheDocument();
    fireEvent.change(replacement, { target: { value: "snare" } });
    fireEvent.click(screen.getByRole("button", { name: "Review import" }));
    expect(screen.getByRole("button", { name: "Export current project" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Replace without exporting" }));

    expect((await screen.findAllByText("Imported layer")).length).toBeGreaterThan(0);
    expect(screen.queryAllByText("Saved groove")).toHaveLength(0);
    expect(screen.getByRole("spinbutton", { name: "Tempo (BPM)" })).toHaveValue(100);
  });

  it("preserves invalid local data until the user explicitly starts an empty project", async () => {
    const invalid = { format: "old-pad-room", version: 9 };
    const storage = new MemoryProjectStorage(invalid);
    render(<App projectStorage={storage} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("not a Pad Room project");
    await expect(storage.loadCurrent()).resolves.toEqual(invalid);

    fireEvent.click(screen.getByRole("button", { name: "Start an empty project" }));
    expect(await screen.findByText("Project saved on this device")).toBeInTheDocument();
    await expect(storage.loadCurrent()).resolves.toMatchObject({ format: "pad-room-project", version: 1, layers: [] });
  });
});
