import { createProjectDocument, defaultTransportConfig, serializeProject } from "@pad-room/drum-machine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportProjectFile, exportWavFile } from "./ProjectFiles";

const { plugin, getPlatform } = vi.hoisted(() => ({
  getPlatform: vi.fn<() => string>(),
  plugin: {
    begin: vi.fn(),
    append: vi.fn(),
    save: vi.fn(),
    discard: vi.fn(),
  },
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform },
  registerPlugin: () => plugin,
}));

beforeEach(() => {
  vi.resetAllMocks();
  getPlatform.mockReturnValue("android");
  plugin.begin.mockResolvedValue({ id: "export-1" });
  plugin.save.mockResolvedValue({ result: "saved" });
  plugin.discard.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("file exports", () => {
  it("stages the serialized project and supplies the picker filename and MIME type", async () => {
    const project = createProjectDocument(defaultTransportConfig, 4, []);
    await expect(exportProjectFile(project)).resolves.toBe("saved");
    expect(plugin.append).toHaveBeenCalledTimes(1);
    expect(atob(plugin.append.mock.calls[0]![0].data)).toBe(serializeProject(project));
    expect(plugin.save).toHaveBeenCalledWith({ id: "export-1", filename: "pad-room-project.json", mimeType: "application/json", size: serializeProject(project).length });
  });

  it("preserves WAV bytes across chunks and returns the picker cancellation", async () => {
    const samples = new Uint8Array(256 * 1024 + 2).fill(255);
    samples.set([0, 128], samples.length - 2);
    plugin.save.mockResolvedValue({ result: "canceled" });
    await expect(exportWavFile(new Blob([samples], { type: "audio/wav" }), "pad-room-120bpm.wav")).resolves.toBe("canceled");
    expect(plugin.append.mock.calls.map(([chunk]) => atob(chunk.data))).toEqual(["\xff".repeat(256 * 1024), "\x00\x80"]);
    expect(plugin.save).toHaveBeenCalledWith({ id: "export-1", filename: "pad-room-120bpm.wav", mimeType: "audio/wav", size: samples.length });
    expect(plugin.discard).not.toHaveBeenCalled();
  });

  it.each(["append", "save"] as const)("discards an unsuccessful Android export when %s fails", async (operation) => {
    plugin[operation].mockRejectedValue(new Error("Write failed"));
    const project = createProjectDocument(defaultTransportConfig, 4, []);
    await expect(exportProjectFile(project)).rejects.toThrow("Write failed");
    expect(plugin.discard).toHaveBeenCalledWith({ id: "export-1" });
  });

  it("requests a browser download and releases the object URL", async () => {
    vi.useFakeTimers();
    getPlatform.mockReturnValue("web");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:export"), revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const project = createProjectDocument(defaultTransportConfig, 4, []);
    await expect(exportProjectFile(project)).resolves.toBe("download-requested");
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe("pad-room-project.json");
    expect(link.href).toBe("blob:export");
    expect(plugin.begin).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:export");
  });
});
