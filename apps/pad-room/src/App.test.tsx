import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import * as projectFiles from "./audio/ProjectFiles";
import * as padCatalog from "./audio/samples";
import {
  createProjectDocument,
  defaultTransportConfig,
  MemoryProjectStorage,
  type PerformanceLayer,
  type ProjectDocument,
} from "@pad-room/drum-machine";

type MockSource = {
  buffer: AudioBuffer | null;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
};

class MockAudioContext {
  static instances: MockAudioContext[] = [];
  static resumeGate: Promise<void> | null = null;
  state: AudioContextState = "suspended";
  currentTime = 0;
  destination = {} as AudioDestinationNode;
  sources: MockSource[] = [];
  resume = vi.fn(async () => {
    if (MockAudioContext.resumeGate) await MockAudioContext.resumeGate;
    this.state = "running";
  });
  close = vi.fn(async () => { this.state = "closed"; });
  decodeAudioData = vi.fn(async () => ({} as AudioBuffer));

  constructor() { MockAudioContext.instances.push(this); }
  createBufferSource(): AudioBufferSourceNode {
    const source: MockSource = { buffer: null, start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), addEventListener: vi.fn() };
    this.sources.push(source);
    return source as unknown as AudioBufferSourceNode;
  }
  createGain(): GainNode {
    return { gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() } as unknown as GainNode;
  }
  createOscillator(): OscillatorNode {
    return { type: "sine", frequency: { setValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), addEventListener: vi.fn() } as unknown as OscillatorNode;
  }
}

const renderApp = () => render(<App projectStorage={new MemoryProjectStorage()} />);
const setAudioTime = (time: number) => {
  if (MockAudioContext.instances[0]) MockAudioContext.instances[0].currentTime = time;
};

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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  MockAudioContext.instances = [];
  MockAudioContext.resumeGate = null;
});

beforeEach(() => {
  vi.stubGlobal("AudioContext", MockAudioContext);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, statusText: "OK", arrayBuffer: async () => new ArrayBuffer(8) })));
});

describe("App MIDI export", () => {
  it("exports a saved loop with audio off and shares the pending export state", async () => {
    let finishSave!: (result: projectFiles.ExportResult) => void;
    const exportMidi = vi.spyOn(projectFiles, "exportMidiFile")
      .mockImplementation(() => new Promise((resolve) => { finishSave = resolve; }));
    render(<App projectStorage={new MemoryProjectStorage(savedProject())} />);
    const button = screen.getByRole("button", { name: "Export MIDI" });
    expect(button).toBeDisabled();
    await screen.findByText("Saved project restored");
    expect(button).toBeEnabled();

    fireEvent.click(button);
    expect(exportMidi).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ type: "audio/midi" }), "pad-room-100bpm.mid");
    expect(screen.getByText("Audio off")).toBeInTheDocument();
    expect(button).toBeDisabled();
    expect(screen.getByRole("button", { name: "Export project" })).toBeDisabled();

    await act(async () => finishSave("saved"));
    expect(screen.getByText("MIDI exported")).toBeInTheDocument();
    expect(button).toBeEnabled();
  });

  it("keeps MIDI export disabled for an empty project and a fully muted loop", async () => {
    const emptyApp = renderApp();
    await screen.findByText("Project saved on this device");
    expect(screen.getByRole("button", { name: "Export MIDI" })).toBeDisabled();
    emptyApp.unmount();

    const project = savedProject();
    const layers = project.layers.map((layer) => ({ ...layer, muted: true }));
    render(<App projectStorage={new MemoryProjectStorage({ ...project, layers })} />);
    await screen.findAllByText("Saved groove");
    expect(screen.getByRole("button", { name: "Export MIDI" })).toBeDisabled();
  });

  it("explains why an unmapped pad disables MIDI export even when unused", async () => {
    const pads = padCatalog.padDefinitions.map((pad) => pad.id === "snare" ? { ...pad, midiNote: undefined } : pad);
    vi.spyOn(padCatalog, "padDefinitions", "get").mockReturnValue(pads);
    render(<App projectStorage={new MemoryProjectStorage(savedProject())} />);
    await screen.findAllByText("Saved groove");
    const button = screen.getByRole("button", { name: "Export MIDI" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription("MIDI export requires a valid note mapping for Snare.");
    expect(screen.getByRole("button", { name: "Export project" })).toBeEnabled();
  });
});

describe("App audio setup and pads", () => {
  it("keeps pads disabled while loading, then enables them", async () => {
    let finishInitialization!: () => void;
    MockAudioContext.resumeGate = new Promise<void>((resolve) => {
      finishInitialization = resolve;
    });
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
    let failedOnce = false;
    vi.stubGlobal("fetch", vi.fn(async (path: string) => {
      if (!failedOnce && path.endsWith("/kick.wav")) {
        failedOnce = true;
        throw new Error("offline");
      }
      return { ok: true, status: 200, statusText: "OK", arrayBuffer: async () => new ArrayBuffer(8) };
    }));
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("kick: request failed (offline)");
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Retry audio setup" }));
    expect(await screen.findByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeEnabled();
    expect(MockAudioContext.instances).toHaveLength(2);
  });

  it("keeps the machine usable through React StrictMode effect replay", async () => {
    render(<StrictMode><App projectStorage={new MemoryProjectStorage()} /></StrictMode>);
    fireEvent.click(screen.getByRole("button", { name: "Enable audio" }));
    expect(await screen.findByText("Ready")).toBeInTheDocument();
  });

  it("sends a pad hit to the engine", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    await user.click(await screen.findByRole("button", { name: "Play Kick" }));

    expect(MockAudioContext.instances[0]?.sources[0]?.start).toHaveBeenCalledWith(0);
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
    setAudioTime(0.55);
    act(() => vi.advanceTimersByTime(25));
    expect(screen.getByTestId("count-in-countdown")).toHaveTextContent("5");

    setAudioTime(3.05);
    act(() => vi.advanceTimersByTime(25));
    expect(screen.queryByTestId("count-in-countdown")).not.toBeInTheDocument();
  });

  it("records continuous loop passes after count-in and keeps immediate pad playback", async () => {
    setAudioTime(0);
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Enable audio" }));
    await screen.findByText("Ready");
    vi.useFakeTimers();
    fireEvent.change(screen.getByRole("combobox", { name: "Loop length in bars" }), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Record" }));

    expect(screen.getByText("Count-in · pulse 1/4")).toBeInTheDocument();
    setAudioTime(2.1);
    act(() => vi.advanceTimersByTime(25));
    expect(screen.getByText("Bar 1 · pulse 1")).toBeInTheDocument();

    setAudioTime(2.3);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Play Kick" }));
    expect(MockAudioContext.instances[0]?.sources.some((source) => source.start.mock.calls.some(([time]) => time === 2.3))).toBe(true);

    setAudioTime(4.1);
    act(() => vi.advanceTimersByTime(25));
    expect(screen.getByText("Bar 1 · pulse 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Layers" }));
    expect(screen.getByRole("tab", { name: "Layers" })).toBeInTheDocument();
    expect(screen.getAllByText("Layer 1").length).toBeGreaterThan(0);
    expect(screen.getByText(/Bar 1 · pulse 1/)).toBeInTheDocument();
    setAudioTime(4.25);
    act(() => vi.advanceTimersByTime(25));
    expect(MockAudioContext.instances[0]?.sources.some((source) => source.start.mock.calls.some(([time]) => time === 4.3))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Mute Layer 1" }));
    expect(screen.getByRole("button", { name: "Unmute Layer 1" })).toBeInTheDocument();
    expect(MockAudioContext.instances[0]?.sources.some((source) => source.stop.mock.calls.length > 0)).toBe(true);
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

  it("waits for the export before confirming that the current project can be replaced", async () => {
    let finishSave!: (result: projectFiles.ExportResult) => void;
    const exportProject = vi.spyOn(projectFiles, "exportProjectFile")
      .mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve; }))
      .mockRejectedValueOnce(new Error("Could not write the selected file."))
      .mockResolvedValueOnce("saved");
    const storage = new MemoryProjectStorage(savedProject());
    render(<App projectStorage={storage} />);
    await screen.findAllByText("Saved groove");
    const file = projectFile(savedProject("snare", "Incoming groove"));
    fireEvent.change(screen.getByLabelText("Choose a project file"), { target: { files: [file] } });
    const exportButton = await screen.findByRole("button", { name: "Export current project" });
    const replaceButton = screen.getByRole("button", { name: "Replace without exporting" });

    fireEvent.click(exportButton);
    expect(exportButton).toBeDisabled();
    expect(replaceButton).toBeDisabled();
    fireEvent.click(exportButton);
    fireEvent.click(replaceButton);
    expect(exportProject).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Current project exported")).not.toBeInTheDocument();

    await act(async () => finishSave("canceled"));
    expect(screen.getByText("Export canceled.")).toBeInTheDocument();
    expect(replaceButton).toBeEnabled();
    fireEvent.click(exportButton);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not write the selected file.");
    expect(replaceButton).toBeEnabled();
    await expect(storage.loadCurrent()).resolves.toEqual(savedProject());

    fireEvent.click(exportButton);
    expect(await screen.findByRole("button", { name: "Current project exported" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Replace project" }));
    expect((await screen.findAllByText("Incoming groove")).length).toBeGreaterThan(0);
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
