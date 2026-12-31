import type { PadDefinition, ProjectMidiOptions } from "../index.js";
import { validateProjectDocument } from "./Project.js";

const ticksPerQuarter = 480;
const noteOn = 0x99; // Percussion channel 10 (zero-based channel 9).
const noteOff = 0x89;
const velocity = 100;

/** Return a message naming pads whose MIDI mappings need to be configured. */
export function getMidiMappingIssue(pads: readonly PadDefinition[]): string | null {
  const invalidPads = pads.filter(({ midiNote }) =>
    midiNote === undefined || !Number.isInteger(midiNote) || midiNote < 0 || midiNote > 127,
  );
  if (invalidPads.length === 0) return null;
  return `MIDI export requires a valid note mapping for ${invalidPads.map(({ label }) => label).join(", ")}.`;
}

export function renderProjectMidi<Id extends string>({ project: inputProject, pads }: ProjectMidiOptions<Id>): Blob {
  const mappingIssue = getMidiMappingIssue(pads);
  if (mappingIssue) throw new Error(mappingIssue);

  const project = validateProjectDocument(inputProject);
  const { tempo, timeSignature: { numerator, denominator }, subdivisionsPerBeat, loopBars } = project.settings;
  const ticksPerPulse = ticksPerQuarter * 4 / denominator;
  const ticksPerStep = ticksPerPulse / subdivisionsPerBeat;
  const endTick = loopBars * numerator * ticksPerPulse;
  const microsecondsPerQuarter = Math.round(60_000_000 / tempo);
  const notesByPad = new Map<string, number | undefined>(pads.map(({ id, midiNote }) => [id, midiNote]));
  const notesByTick = new Map<number, Set<number>>();

  for (const layer of project.layers) {
    if (layer.muted) continue;
    for (const event of layer.events) {
      const note = notesByPad.get(event.pad);
      if (note === undefined) throw new Error(`MIDI export requires a note mapping for pad ${event.pad}.`);
      const tick = event.step * ticksPerStep;
      const notes = notesByTick.get(tick);
      if (notes) notes.add(note);
      else notesByTick.set(tick, new Set([note]));
    }
  }

  const messages: { tick: number; status: number; note: number; velocity: number }[] = [];
  for (const [tick, notes] of notesByTick) {
    for (const note of notes) {
      messages.push({ tick, status: noteOn, note, velocity });
      messages.push({ tick: tick + ticksPerStep, status: noteOff, note, velocity: 0 });
    }
  }
  // Note-off sorts before note-on, so adjacent hits on the same note retrigger.
  messages.sort((a, b) => a.tick - b.tick || a.status - b.status || a.note - b.note);

  const track = [
    0, 0xff, 0x51, 3, microsecondsPerQuarter >>> 16, (microsecondsPerQuarter >>> 8) & 0xff, microsecondsPerQuarter & 0xff,
    0, 0xff, 0x58, 4, numerator, Math.log2(denominator), 96 / denominator, 8,
  ];
  let previousTick = 0;
  for (const message of messages) {
    track.push(...variableLength(message.tick - previousTick), message.status, message.note, message.velocity);
    previousTick = message.tick;
  }
  track.push(...variableLength(endTick - previousTick), 0xff, 0x2f, 0);

  const header = new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, // MThd, six-byte header
    0, 0, 0, 1, ticksPerQuarter >>> 8, ticksPerQuarter & 0xff, // Format 0, one track, PPQ
    0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 0, // MTrk, length written below
  ]);
  new DataView(header.buffer).setUint32(18, track.length);
  return new Blob([header, Uint8Array.from(track)], { type: "audio/midi" });
}

function variableLength(value: number): number[] {
  const bytes = [value & 0x7f];
  while (value >= 128) {
    value >>>= 7;
    bytes.unshift(0x80 | (value & 0x7f));
  }
  return bytes;
}
