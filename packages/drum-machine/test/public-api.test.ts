import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDrumMachine,
  createProjectDocument,
  definePadCatalog,
  MemoryProjectStorage,
  parseProjectText,
  renderProjectWav,
  serializeProject,
} from "@pad-room/drum-machine";

const pads = definePadCatalog([
  { id: "kick", label: "Kick", sample: { url: "/audio/kick.wav" } },
  { id: "snare", label: "Snare", sample: { url: "/audio/snare.wav" } },
] as const);

type Source = {
  buffer: AudioBuffer | null;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
};

class TestAudioContext {
  static instances: TestAudioContext[] = [];
  state: AudioContextState = "suspended";
  currentTime = 0;
  destination = {} as AudioDestinationNode;
  sources: Source[] = [];
  resume = vi.fn(async () => { this.state = "running"; });
  close = vi.fn(async () => { this.state = "closed"; });
  decodeAudioData = vi.fn(async () => ({} as AudioBuffer));

  constructor() { new.target.instances.push(this); }
  createBufferSource(): AudioBufferSourceNode {
    const source: Source = { buffer: null, start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), addEventListener: vi.fn() };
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

const machines: Array<ReturnType<typeof createDrumMachine<typeof pads>>> = [];
const audio = () => TestAudioContext.instances[0]!;
const createMachine = (loopBars = 1) => {
  const machine = createDrumMachine({ pads, transport: { loopBars } });
  machines.push(machine);
  return machine;
};

beforeEach(() => {
  TestAudioContext.instances = [];
  vi.stubGlobal("AudioContext", TestAudioContext);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, statusText: "OK", arrayBuffer: async () => new ArrayBuffer(8) })));
});

afterEach(() => {
  machines.splice(0).forEach((machine) => machine.dispose());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("public DrumMachine API", () => {
  it("loads consumer samples and plays overlapping pad hits from the public entry", async () => {
    const machine = createMachine();
    const states: string[] = [];
    machine.subscribe((snapshot) => states.push(snapshot.audio.status));

    await machine.initialize();
    machine.playPad("kick");
    machine.playPad("snare", { velocity: 0.7 });

    expect(states).toContain("loading");
    expect(states.at(-1)).toBe("ready");
    expect(audio().sources.map((source) => source.start.mock.calls[0]?.[0])).toEqual([0, 0]);
    expect(machine.getSnapshot().pads.map(({ id }) => id)).toEqual(["kick", "snare"]);
  });

  it("publishes a retryable audio initialization failure", async () => {
    let fail = true;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (fail && url.endsWith("kick.wav")) throw new Error("offline");
      return { ok: true, status: 200, statusText: "OK", arrayBuffer: async () => new ArrayBuffer(8) };
    }));
    const machine = createMachine();
    await expect(machine.initialize()).rejects.toThrow("kick: request failed (offline)");
    expect(machine.getSnapshot().audio).toMatchObject({ status: "error", error: "kick: request failed (offline)" });
    fail = false;
    await machine.initialize();
    expect(machine.getSnapshot().audio).toMatchObject({ status: "ready", error: null });
  });

  it("creates a layer for each nonempty completed pass and skips empty passes", async () => {
    vi.useFakeTimers();
    const machine = createMachine();
    await machine.initialize();
    machine.startRecording();
    expect(machine.getSnapshot().transport.phase).toBe("count-in");

    audio().currentTime = 2.1;
    vi.advanceTimersByTime(25);
    audio().currentTime = 2.3;
    machine.playPad("kick");
    audio().currentTime = 4.1;
    vi.advanceTimersByTime(25);

    expect(machine.getSnapshot().layers).toHaveLength(1);
    expect(machine.getSnapshot().layers[0]?.events[0]).toMatchObject({ pad: "kick", step: 2 });
    expect(machine.getSnapshot().recording.lastCompletedPass?.index).toBe(1);

    audio().currentTime = 6.1;
    vi.advanceTimersByTime(25);
    expect(machine.getSnapshot().layers).toHaveLength(1);
    expect(machine.getSnapshot().recording.lastCompletedPass?.events).toEqual([]);
  });

  it("supports project retrieval, replacement, event editing, and versioned JSON", async () => {
    const machine = createMachine();
    await machine.initialize();
    const project = createProjectDocument({ tempo: 120, numerator: 4, denominator: 4, loopBars: 1 }, 4, [{
      id: "layer-1",
      name: "Layer 1",
      muted: false,
      events: [{ pad: "kick", step: 0, positionSeconds: 0, unquantizedPositionSeconds: 0 }],
    }]);
    machine.replaceProject(project);
    machine.addLayerEvent("layer-1", { pad: "snare", step: 4 });
    machine.changeLayerEventPad("layer-1", 4, "snare", "kick");
    expect(machine.getSnapshot().layers[0]?.events.map(({ pad, step }) => [pad, step])).toEqual([["kick", 0], ["kick", 4]]);
    machine.deleteLayerEvent("layer-1", "kick", 4);

    const saved = machine.getProject();
    expect(parseProjectText(serializeProject(saved))).toEqual(saved);
    machine.setLayerMuted("layer-1", true);
    expect(machine.getSnapshot().layers[0]?.muted).toBe(true);
    machine.deleteLayer("layer-1");
    expect(machine.getSnapshot().layers).toEqual([]);
  });

  it("uses the same 6/8 grid timing for recording, editing, project reload, and playback", async () => {
    vi.useFakeTimers();
    const machine = createMachine();
    machine.setTransportConfig({ tempo: 120, numerator: 6, denominator: 8 });
    await machine.initialize();
    machine.startRecording();

    audio().currentTime = 1.8;
    vi.advanceTimersByTime(25);
    machine.playPad("kick");
    audio().currentTime = 3.06;
    vi.advanceTimersByTime(25);

    const [layer] = machine.getSnapshot().layers;
    expect(layer?.events).toMatchObject([{ pad: "kick", step: 4, positionSeconds: 0.25 }]);
    machine.reset();
    machine.addLayerEvent(layer!.id, { pad: "snare", step: 4 });
    expect(machine.getSnapshot().layers[0]?.events.map(({ positionSeconds }) => positionSeconds)).toEqual([0.25, 0.25]);

    const saved = machine.getProject();
    const loaded = parseProjectText<"kick" | "snare">(serializeProject(saved));
    expect(loaded).toEqual(saved);
    expect(loaded).toMatchObject({ version: 1, settings: { tempo: 120 } });
    machine.replaceProject(loaded);
    expect(machine.getSnapshot().layers[0]?.events.map(({ positionSeconds }) => positionSeconds)).toEqual([0.25, 0.25]);

    audio().currentTime = 5;
    const firstPlaybackSource = audio().sources.length;
    machine.start();
    audio().currentTime = 5.25;
    vi.advanceTimersByTime(25);
    audio().currentTime = 6.75;
    vi.advanceTimersByTime(25);
    const startTimes = audio().sources.slice(firstPlaybackSource).map(({ start }) => start.mock.calls[0]?.[0]);
    expect(startTimes).toEqual([5.3, 5.3, 6.8, 6.8]);
  });

  it("keeps ProjectStorage separate and renders WAV without a live machine", async () => {
    const project = createProjectDocument({ tempo: 120, numerator: 6, denominator: 8, loopBars: 1 }, 4, [{
      id: "layer-1",
      name: "Layer 1",
      muted: false,
      events: [{ pad: "kick", step: 4, positionSeconds: 0.25, unquantizedPositionSeconds: 0.25 }],
    }]);
    const storage = new MemoryProjectStorage();
    await storage.saveCurrent(project);
    expect(await storage.loadCurrent()).toEqual(project);

    class OfflineContext extends TestAudioContext {
      static instances: OfflineContext[] = [];
      constructor(readonly numberOfChannels: number, readonly length: number, readonly sampleRate: number) {
        super();
      }
      startRendering = vi.fn(async () => ({
        numberOfChannels: 2,
        length: 8,
        sampleRate: 8000,
        getChannelData: () => new Float32Array(this.length),
      } as unknown as AudioBuffer));
    }
    vi.stubGlobal("OfflineAudioContext", OfflineContext);
    const wav = await renderProjectWav({ project, pads, sampleRate: 8000 });

    expect(TestAudioContext.instances).toHaveLength(0);
    expect(OfflineContext.instances).toHaveLength(1);
    expect(OfflineContext.instances[0]).toMatchObject({ length: 12000, sampleRate: 8000 });
    expect(OfflineContext.instances[0]?.sources[0]?.start).toHaveBeenCalledWith(0.25);
    expect(wav.type).toBe("audio/wav");
    expect(await wav.slice(0, 4).text()).toBe("RIFF");
  });

  it("rejects duplicate consumer IDs and unknown pad playback", async () => {
    expect(() => definePadCatalog([
      { id: "kick", label: "Kick", sample: { url: "/kick.wav" } },
      { id: "kick", label: "Duplicate", sample: { url: "/other.wav" } },
    ])).toThrow("unique");
    const machine = createMachine();
    await machine.initialize();
    expect(() => machine.playPad("tom" as "kick" | "snare")).toThrow("Unknown pad: tom");
  });
});
