import { describe, expect, expectTypeOf, it } from "vitest";
import { createDrumMachine, definePadCatalog } from "@pad-room/drum-machine";
import type {
  CreateDrumMachine,
  DrumMachine,
  PadDefinition,
  PadIdOf,
  ProjectDocument,
  ProjectStorage,
  RenderProjectWav,
} from "@pad-room/drum-machine";

const pads = [
  { id: "kick", label: "Kick", sample: { url: "/samples/kick.wav" } },
  { id: "snare", label: "Snare", sample: { url: "/samples/snare.wav" } },
] as const satisfies readonly PadDefinition[];

type ConsumerPadId = PadIdOf<typeof pads>;

function verifyConsumerContract(createDrumMachine: CreateDrumMachine, renderProjectWav: RenderProjectWav) {
  const machine = createDrumMachine({ pads });
  const layerId = machine.getSnapshot().selectedLayerId ?? "layer-1";

  machine.playPad("kick");
  machine.playPad("snare", { velocity: 0.7 });
  // @ts-expect-error pad IDs are restricted to IDs declared by this consumer
  machine.playPad("tom");

  machine.addLayerEvent(layerId, { pad: "kick", step: 0 });
  machine.deleteLayerEvent(layerId, "kick", 0);
  machine.changeLayerEventPad(layerId, 0, "kick", "snare");
  machine.setTransportConfig({ tempo: 132 });
  machine.startRecording();
  machine.replaceProject(machine.getProject());
  machine.subscribe((snapshot) => {
    expectTypeOf(snapshot.pads[0]?.id).toEqualTypeOf<ConsumerPadId>();
    const eventPad: ConsumerPadId | undefined = snapshot.layers[0]?.events[0]?.pad;
    expectTypeOf(eventPad).toMatchTypeOf<ConsumerPadId | undefined>();
  });

  const project: ProjectDocument<ConsumerPadId> = machine.getProject();
  const storage: ProjectStorage<ConsumerPadId> = {
    async loadCurrent() { return project; },
    async saveCurrent(next) { expectTypeOf(next).toEqualTypeOf<ProjectDocument<ConsumerPadId>>(); },
  };
  void storage;
  void renderProjectWav({ project, pads });
  machine.dispose();
}

describe("drum-machine public API types", () => {
  it("preserves consumer pad IDs through the built package catalog helper", () => {
    const catalog = definePadCatalog(pads);
    expectTypeOf<typeof catalog[number]["id"]>().toEqualTypeOf<ConsumerPadId>();
    expect(catalog.map((pad) => pad.id)).toEqual(["kick", "snare"]);
    const machine = createDrumMachine({ pads: catalog });
    expectTypeOf<Parameters<typeof machine.playPad>[0]>().toEqualTypeOf<ConsumerPadId>();
    machine.dispose();
  });

  it("rejects duplicate IDs and incomplete definitions", () => {
    expect(() => definePadCatalog([
      { id: "kick", label: "Kick", sample: { url: "/kick.wav" } },
      { id: "kick", label: "Second Kick", sample: { url: "/other.wav" } },
    ])).toThrow("Pad IDs must be non-empty and unique: kick");
    expect(() => definePadCatalog([
      { id: "kick", label: " ", sample: { url: "/kick.wav" } },
    ])).toThrow("Pad kick must have a non-empty label.");
  });

  it("retains the documented runtime API type contracts", () => {
    expectTypeOf<ConsumerPadId>().toEqualTypeOf<"kick" | "snare">();
    expectTypeOf<DrumMachine<ConsumerPadId>["playPad"]>().parameter(0).toEqualTypeOf<ConsumerPadId>();
    expect(true).toBe(true);
  });
});

void verifyConsumerContract;
