import { afterEach, describe, expect, it, vi } from "vitest";
import { SampleLoader } from "../../src/internal/SampleLoader";
import { testPads, testSamples } from "./testPads";

function response(overrides: Partial<Response> = {}): Response {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
    ...overrides,
  } as Response;
}

function contextWithDecode(decodeAudioData = vi.fn().mockResolvedValue({} as AudioBuffer)) {
  return { decodeAudioData } as unknown as AudioContext;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SampleLoader", () => {
  it("fetches and decodes each manifest sample", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response());
    vi.stubGlobal("fetch", fetchMock);
    const decodeAudioData = vi.fn().mockResolvedValue({} as AudioBuffer);

    const loaded = await new SampleLoader(testPads).load(contextWithDecode(decodeAudioData));

    expect(Object.keys(loaded).sort()).toEqual(Object.keys(testSamples).sort());
    expect(fetchMock).toHaveBeenCalledTimes(testPads.length);
    expect(fetchMock).toHaveBeenCalledWith(testSamples.kick);
    expect(decodeAudioData).toHaveBeenCalledTimes(testPads.length);
  });

  it("reports an HTTP failure with the sample name", async () => {
    vi.stubGlobal("fetch", vi.fn(async (path: string) =>
      path === testSamples.kick
        ? response({ ok: false, status: 404, statusText: "Not Found" })
        : response(),
    ));

    await expect(new SampleLoader(testPads).load(contextWithDecode()))
      .rejects.toThrow("kick: request failed (404 Not Found)");
  });

  it("reports a network failure with the sample name", async () => {
    vi.stubGlobal("fetch", vi.fn(async (path: string) => {
      if (path === testSamples.kick) throw new Error("offline");
      return response();
    }));

    await expect(new SampleLoader(testPads).load(contextWithDecode()))
      .rejects.toThrow("kick: request failed (offline)");
  });

  it("reports a decode failure with the sample name", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response()));
    const decodeAudioData = vi.fn().mockRejectedValue(new Error("invalid audio data"));

    await expect(new SampleLoader(testPads).load(contextWithDecode(decodeAudioData)))
      .rejects.toThrow("could not decode sample (invalid audio data)");
  });
});
