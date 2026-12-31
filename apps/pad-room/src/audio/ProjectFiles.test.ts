import { createProjectDocument, defaultTransportConfig, serializeProject } from "@pad-room/drum-machine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportMidiFile, exportProjectFile, exportWavFile } from "./ProjectFiles";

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

const midiFilename = "pad-room-120bpm.mid";
const midiBytes = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0x00, 0xff]);
const midiBlob = () => new Blob([midiBytes], { type: "audio/midi" });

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

  it.each(["saved", "canceled"] as const)("stages MIDI bytes and returns the Android result %s", async (result) => {
    plugin.save.mockResolvedValue({ result });
    await expect(exportMidiFile(midiBlob(), midiFilename)).resolves.toBe(result);
    expect(atob(plugin.append.mock.calls[0]![0].data)).toBe("MThd\x00\xff");
    expect(plugin.save).toHaveBeenCalledWith({ id: "export-1", filename: midiFilename, mimeType: "audio/midi", size: midiBytes.length });
    expect(plugin.discard).not.toHaveBeenCalled();
  });

  it.each(["append", "save"] as const)("discards an unsuccessful Android export when %s fails", async (operation) => {
    plugin[operation].mockRejectedValue(new Error("Write failed"));
    const project = createProjectDocument(defaultTransportConfig, 4, []);
    await expect(exportProjectFile(project)).rejects.toThrow("Write failed");
    expect(plugin.discard).toHaveBeenCalledWith({ id: "export-1" });
  });

  it("discards staged MIDI if Android cannot save it", async () => {
    plugin.save.mockRejectedValue(new Error("Write failed"));
    await expect(exportMidiFile(midiBlob(), midiFilename)).rejects.toThrow("Write failed");
    expect(plugin.discard).toHaveBeenCalledWith({ id: "export-1" });
  });

  it.each(["project", "MIDI"])("requests a %s browser download and releases the object URL", async (format) => {
    vi.useFakeTimers();
    getPlatform.mockReturnValue("web");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:export"), revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const project = createProjectDocument(defaultTransportConfig, 4, []);
    const exportResult = format === "MIDI" ? exportMidiFile(midiBlob(), midiFilename) : exportProjectFile(project);
    await expect(exportResult).resolves.toBe("download-requested");
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe(format === "MIDI" ? midiFilename : "pad-room-project.json");
    expect(link.href).toBe("blob:export");
    expect(plugin.begin).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:export");
  });
});
