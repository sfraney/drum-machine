import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioEngine } from "./AudioEngine";
import { samples } from "./samples";

type MockSource = {
  buffer: AudioBuffer | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
};

class MockAudioContext {
  static instances: MockAudioContext[] = [];
  state: AudioContextState = "suspended";
  destination = {} as AudioDestinationNode;
  sources: MockSource[] = [];
  gains: { gain: { value: number }; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
  decodeAudioData = vi.fn().mockResolvedValue({} as AudioBuffer);
  resume = vi.fn(async () => { this.state = "running"; });
  close = vi.fn(async () => { this.state = "closed"; });

  constructor() {
    MockAudioContext.instances.push(this);
  }

  createBufferSource(): AudioBufferSourceNode {
    const source: MockSource = {
      buffer: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      addEventListener: vi.fn(),
    };
    this.sources.push(source);
    return source as unknown as AudioBufferSourceNode;
  }

  createGain(): GainNode {
    const gain = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
    this.gains.push(gain);
    return gain as unknown as GainNode;
  }
}

function okResponse(): Response {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
  MockAudioContext.instances = [];
});

describe("AudioEngine", () => {
  it("initializes once and reuses its decoded sample cache", async () => {
    const fetchMock = vi.fn().mockResolvedValue(okResponse());
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("AudioContext", MockAudioContext);
    const engine = new AudioEngine();

    await engine.initialize();
    await engine.initialize();

    expect(fetchMock).toHaveBeenCalledTimes(Object.keys(samples).length);
    expect(MockAudioContext.instances).toHaveLength(1);
    await engine.dispose();
  });

  it("creates a fresh source for each overlapping hit and clamps velocity", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okResponse()));
    vi.stubGlobal("AudioContext", MockAudioContext);
    const engine = new AudioEngine();
    await engine.initialize();

    engine.playSample("kick", 1.5);
    engine.playSample("snare", -1);

    const context = MockAudioContext.instances[0];
    expect(context.sources).toHaveLength(2);
    expect(context.sources[0].start).toHaveBeenCalledOnce();
    expect(context.sources[1].start).toHaveBeenCalledOnce();
    expect(context.gains.map(({ gain }) => gain.value)).toEqual([1, 0]);
    await engine.dispose();
  });

  it("closes a failed context and can initialize again on retry", async () => {
    let shouldFail = true;
    vi.stubGlobal("fetch", vi.fn(async (path: string) => {
      if (shouldFail && path === samples.kick) throw new Error("offline");
      return okResponse();
    }));
    vi.stubGlobal("AudioContext", MockAudioContext);
    const engine = new AudioEngine();

    await expect(engine.initialize()).rejects.toThrow("kick: request failed (offline)");
    expect(MockAudioContext.instances[0].close).toHaveBeenCalledOnce();
    shouldFail = false;
    await engine.initialize();

    expect(MockAudioContext.instances).toHaveLength(2);
    expect(MockAudioContext.instances[1].state).toBe("running");
    await engine.dispose();
  });
});
