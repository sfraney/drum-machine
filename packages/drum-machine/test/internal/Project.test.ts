import { describe, expect, it } from "vitest";
import { LayerManager } from "../../src/internal/LayerManager";
import {
  createProjectDocument,
  getUnavailableSampleNames,
  parseProjectText,
  replaceUnavailableSampleNames,
  toRuntimeProject,
  validateProjectDocument,
} from "../../src/internal/Project";
import { defaultTransportConfig } from "../../src/internal/Transport";
import type { ProjectDocument } from "../../src/index";

function sampleProject(): ProjectDocument {
  const layers = new LayerManager();
  layers.add([{ pad: "kick", step: 2, positionSeconds: 0.25, unquantizedPositionSeconds: 0.23 }]);
  return createProjectDocument({ ...defaultTransportConfig, tempo: 120 }, 4, layers.getSnapshot().layers);
}

describe("project documents", () => {
  it("round trips project state and derives quantized playback time", () => {
    const project = sampleProject();
    const parsed = parseProjectText(JSON.stringify(project));
    const runtime = toRuntimeProject(parsed);

    expect(parsed).toEqual(project);
    expect(runtime.layers[0]?.events[0]).toEqual({
      pad: "kick",
      step: 2,
      unquantizedPositionSeconds: 0.23,
      positionSeconds: 0.25,
    });
  });

  it("rejects malformed data and unsupported versions", () => {
    expect(() => parseProjectText("{")).toThrow("not valid JSON");
    expect(() => validateProjectDocument({ ...sampleProject(), version: 2 })).toThrow("not supported");
    expect(() => validateProjectDocument({ ...sampleProject(), settings: { ...sampleProject().settings, tempo: 300 } })).toThrow("between 40 and 240");
  });

  it("finds unavailable sample names and applies an explicit replacement across layers", () => {
    const project = sampleProject();
    const unknown = validateProjectDocument({
      ...project,
      sampleNames: ["kick", "mystery"],
      layers: [
        ...project.layers,
        { id: "layer-2", name: "Layer 2", muted: false, events: [{ pad: "mystery", step: 3, unquantizedPositionSeconds: 0.37 }] },
      ],
    });

    const availablePads = ["kick", "snare"];
    expect(getUnavailableSampleNames(unknown, availablePads)).toEqual(["mystery"]);
    const mapped = replaceUnavailableSampleNames(unknown, { mystery: "snare" }, availablePads);
    expect(mapped.sampleNames).toEqual(["kick", "snare"]);
    expect(mapped.layers[1]?.events[0]?.pad).toBe("snare");
  });

  it("rejects a replacement that creates two hits on the same pad and step", () => {
    const project = sampleProject();
    const unknown = validateProjectDocument({
      ...project,
      sampleNames: ["kick", "mystery"],
      layers: [{
        ...project.layers[0]!,
        events: [
          ...project.layers[0]!.events,
          { pad: "mystery", step: 2, unquantizedPositionSeconds: 0.24 },
        ],
      }],
    });
    expect(() => replaceUnavailableSampleNames(unknown, { mystery: "kick" }, ["kick", "snare"])).toThrow("duplicate hits");
  });
});
