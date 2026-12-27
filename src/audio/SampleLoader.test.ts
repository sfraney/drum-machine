import { afterEach, describe, expect, it, vi } from "vitest";
import { SampleLoader } from "./SampleLoader";
import { samples } from "./samples";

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

    const loaded = await new SampleLoader().load(contextWithDecode(decodeAudioData));

    expect(Object.keys(loaded).sort()).toEqual(Object.keys(samples).sort());
    expect(fetchMock).toHaveBeenCalledTimes(Object.keys(samples).length);
    expect(fetchMock).toHaveBeenCalledWith(samples.kick);
    expect(decodeAudioData).toHaveBeenCalledTimes(Object.keys(samples).length);
  });

  it("reports an HTTP failure with the sample name", async () => {
    vi.stubGlobal("fetch", vi.fn(async (path: string) =>
      path === samples.kick
        ? response({ ok: false, status: 404, statusText: "Not Found" })
        : response(),
    ));

    await expect(new SampleLoader().load(contextWithDecode()))
      .rejects.toThrow("kick: request failed (404 Not Found)");
  });

  it("reports a network failure with the sample name", async () => {
    vi.stubGlobal("fetch", vi.fn(async (path: string) => {
      if (path === samples.kick) throw new Error("offline");
      return response();
    }));

    await expect(new SampleLoader().load(contextWithDecode()))
      .rejects.toThrow("kick: request failed (offline)");
  });

  it("reports a decode failure with the sample name", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response()));
    const decodeAudioData = vi.fn().mockRejectedValue(new Error("invalid audio data"));

    await expect(new SampleLoader().load(contextWithDecode(decodeAudioData)))
      .rejects.toThrow("could not decode sample (invalid audio data)");
  });
});
