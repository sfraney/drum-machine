import { getMidiMappingIssue, renderProjectMidi, type ProjectDocument } from "@pad-room/drum-machine";
import { describe, expect, it } from "vitest";
import { padDefinitions, type SampleName } from "./samples";

type Project = ProjectDocument<SampleName>;

function projectWith(
  layers: Project["layers"],
  settings: Partial<Project["settings"]> = {},
): Project {
  return {
    format: "pad-room-project",
    version: 1,
    settings: {
      tempo: 120,
      timeSignature: { numerator: 4, denominator: 4 },
      loopBars: 1,
      subdivisionsPerBeat: 4,
      ...settings,
    },
    sampleNames: [...new Set(layers.flatMap((layer) => layer.events.map((event) => event.pad)))],
    layers,
  };
}

function hit(pad: SampleName, step: number) {
  return { pad, step, unquantizedPositionSeconds: 0 };
}

type MidiEvent = { tick: number; status: number; data: number[]; type?: number };

async function decodeTrack(blob: Blob): Promise<MidiEvent[]> {
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
  const view = new DataView(buffer);
  expect(new TextDecoder().decode(buffer.slice(0, 4))).toBe("MThd");
  expect(view.getUint32(4)).toBe(6);
  expect(view.getUint16(8)).toBe(0);
  expect(view.getUint16(10)).toBe(1);
  expect(view.getUint16(12)).toBe(480);
  expect(new TextDecoder().decode(buffer.slice(14, 18))).toBe("MTrk");
  expect(view.getUint32(18)).toBe(buffer.byteLength - 22);

  let offset = 22;
  let tick = 0;
  function readVariableLength() {
    let value = 0;
    let byte: number;
    do {
      byte = view.getUint8(offset++);
      value = value * 128 + (byte & 0x7f);
    } while (byte >= 128);
    return value;
  }

  const events: MidiEvent[] = [];
  while (offset < buffer.byteLength) {
    tick += readVariableLength();
    const status = view.getUint8(offset++);
    if (status === 0xff) {
      const type = view.getUint8(offset++);
      const length = readVariableLength();
      events.push({ tick, status, type, data: Array.from(new Uint8Array(buffer, offset, length)) });
      offset += length;
    } else {
      expect([0x89, 0x99]).toContain(status);
      events.push({ tick, status, data: [view.getUint8(offset++), view.getUint8(offset++)] });
    }
  }
  return events;
}

describe("MIDI export", () => {
  it.each([
    [2, 4, 240], [2, 8, 120], [4, 4, 120], [4, 8, 60],
    [8, 4, 60], [8, 8, 30], [16, 4, 30], [16, 8, 15],
  ] as const)("preserves timing in 6/%i with %i subdivisions", async (denominator, subdivisionsPerBeat, stepTicks) => {
    const project = projectWith([{ id: "one", name: "First layer", muted: false, events: [hit("kick", 3)] }], {
      timeSignature: { numerator: 6, denominator },
      subdivisionsPerBeat,
      loopBars: 2,
    });
    const midi = renderProjectMidi({ project, pads: padDefinitions });
    expect(midi.type).toBe("audio/midi");
    expect(await decodeTrack(midi)).toEqual([
      { tick: 0, status: 0xff, type: 0x51, data: [0x07, 0xa1, 0x20] },
      { tick: 0, status: 0xff, type: 0x58, data: [6, Math.log2(denominator), 96 / denominator, 8] },
      { tick: 3 * stepTicks, status: 0x99, data: [36, 100] },
      { tick: 4 * stepTicks, status: 0x89, data: [36, 0] },
      { tick: 12 * subdivisionsPerBeat * stepTicks, status: 0xff, type: 0x2f, data: [] },
    ]);
  });

  it("reads the configured notes for all ten pads", async () => {
    const project = projectWith([{
      id: "one", name: "Kit", muted: false,
      events: padDefinitions.map(({ id }, step) => hit(id, step)),
    }]);
    const notes = (await decodeTrack(renderProjectMidi({ project, pads: padDefinitions })))
      .filter(({ status }) => status === 0x99)
      .map(({ data }) => data[0]);
    expect(notes).toEqual([49, 57, 43, 46, 50, 36, 41, 47, 51, 38]);

    const remapped = padDefinitions.map((pad) => pad.id === "kick" ? { ...pad, midiNote: 0 } : pad);
    const newNotes = (await decodeTrack(renderProjectMidi({ project, pads: remapped })))
      .filter(({ status }) => status === 0x99)
      .map(({ data }) => data[0]);
    expect(newNotes[5]).toBe(0);
  });

  it("merges duplicates, keeps simultaneous hits, and releases notes before retriggering", async () => {
    const project = projectWith([
      { id: "one", name: "First layer", muted: false, events: [hit("kick", 1), hit("kick", 0)] },
      { id: "two", name: "Second layer", muted: false, events: [hit("kick", 0), hit("snare", 0), hit("ride", 15)] },
      { id: "three", name: "Muted layer", muted: true, events: [hit("crash1", 0)] },
    ], { tempo: 123 });
    const events = await decodeTrack(renderProjectMidi({ project, pads: padDefinitions }));
    expect(events[0]).toMatchObject({ type: 0x51, data: [0x07, 0x71, 0x7d] });
    expect(events.slice(2)).toEqual([
      { tick: 0, status: 0x99, data: [36, 100] },
      { tick: 0, status: 0x99, data: [38, 100] },
      { tick: 120, status: 0x89, data: [36, 0] },
      { tick: 120, status: 0x89, data: [38, 0] },
      { tick: 120, status: 0x99, data: [36, 100] },
      { tick: 240, status: 0x89, data: [36, 0] },
      { tick: 1800, status: 0x99, data: [51, 100] },
      { tick: 1920, status: 0x89, data: [51, 0] },
      { tick: 1920, status: 0xff, type: 0x2f, data: [] },
    ]);
  });

  it.each([undefined, -1, 128, 38.5, NaN])("rejects an unused pad with mapping %s", (midiNote) => {
    const project = projectWith([{ id: "one", name: "First layer", muted: false, events: [hit("kick", 0)] }]);
    const pads = padDefinitions.map((pad) => pad.id === "snare" ? { ...pad, midiNote } : pad);
    expect(getMidiMappingIssue(pads)).toBe("MIDI export requires a valid note mapping for Snare.");
    expect(() => renderProjectMidi({ project, pads })).toThrow("MIDI export requires a valid note mapping for Snare.");
  });

  it("rejects an out-of-bounds hit before writing a MIDI file", () => {
    const project = projectWith([{ id: "one", name: "First layer", muted: false, events: [hit("kick", 16)] }]);
    expect(() => renderProjectMidi({ project, pads: padDefinitions })).toThrow("outside the project loop");
  });

  it("rejects a hit whose pad is absent from the supplied catalog", () => {
    const project = projectWith([{ id: "one", name: "First layer", muted: false, events: [hit("kick", 0)] }]);
    const pads = padDefinitions.filter(({ id }) => id !== "kick");
    expect(() => renderProjectMidi({ project, pads })).toThrow("MIDI export requires a note mapping for pad kick.");
  });
});
