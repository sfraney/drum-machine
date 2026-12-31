# `@pad-room/drum-machine`

A TypeScript library for browser drum machines. It provides sample playback, a musical transport, recording and looping, layers and event editing, versioned project data, storage contracts, and WAV and MIDI rendering. It has no React dependency and targets web applications, including Capacitor WebViews.

Pad definitions belong to the consuming application. The library does not bundle Pad Room's catalog, labels, sample URLs, or default project. Stable pad IDs are serialized in projects, so keep them stable when changing labels or sample locations.

## Install and import

The package currently ships as a private npm workspace package. Import supported APIs from its package name:

```ts
import {
  createDrumMachine,
  type PadDefinition,
} from "@pad-room/drum-machine";
```

The package exports only `.`. Do not import `src` or `internal` paths.

## Pad playback

Provide each pad's stable ID, UI label, and browser-loadable sample URL. A readonly tuple preserves the literal ID union, so invalid pad IDs are rejected by TypeScript.

```ts
import { createDrumMachine, type PadDefinition } from "@pad-room/drum-machine";

const pads = [
  { id: "kick", label: "Kick", sample: { url: "/audio/kick.wav" } },
  { id: "snare", label: "Snare", sample: { url: "/audio/snare.wav" } },
] as const satisfies readonly PadDefinition[];

const machine = createDrumMachine({ pads });
const unsubscribe = machine.subscribe((snapshot) => {
  // Render your own controls from snapshot.audio and snapshot.pads.
});

enableAudioButton.addEventListener("click", async () => {
  try {
    await machine.initialize();
  } catch {
    // The error is also available as snapshot.audio.error.
  }
});

kickButton.addEventListener("pointerdown", () => machine.playPad("kick"));
machine.playPad("snare", { velocity: 0.7 });

// At application teardown:
unsubscribe();
machine.dispose();
```

Call `initialize()` from a user action when browser audio activation requires it. It loads the configured samples and can be called again after a failure. It rejects with an `Error` and publishes the failure through the snapshot. `dispose()` is idempotent; other machine methods throw after disposal.

## Snapshots and subscriptions

`getSnapshot()` returns the current state. `subscribe(listener)` immediately invokes the listener with that state, then invokes it when observable state changes. It returns an unsubscribe function. Snapshots are readonly, point-in-time copies; changing a snapshot cannot change the machine.

The snapshot groups:

- `audio`: `idle`, `loading`, `ready`, or `error`, plus an error message when initialization fails.
- `pads`: the configured IDs, labels, and sample URLs.
- `transport`: phase, configuration, metronome state, bar/pulse, and loop position.
- `recording`: phase, pass number, and the latest completed pass.
- `layers`: the current layers with mute state and events. `selectedLayerId` and `subdivisionsPerBeat` are also included in the snapshot.

State-changing commands are synchronous except `initialize()`. Subscriptions notify synchronously for synchronous changes. Use the snapshot as the source for rendering; do not mutate it.

## Recording and layers

Tempo counts quarter notes per minute in every time signature. The count-in, metronome, and grid use one pulse per denominator note, so in 6/8 they use eighth-note pulses. At 120 BPM each of those pulses lasts 0.25 seconds.

`startRecording()` starts the existing count-in workflow: one bar of count-in, then capture for one complete loop. Recording continues over loop boundaries as separate passes. Each completed nonempty pass automatically becomes a new layer; an empty pass is still reported in `recording.lastCompletedPass` and does not create a layer. Existing layers continue playing during overdub. The application observes the new layers in snapshots and does not convert passes itself.

```ts
machine.setTransportConfig({ tempo: 100, numerator: 4, denominator: 4, loopBars: 2 });
machine.startRecording();

machine.subscribe(({ recording, layers }) => {
  showPass(recording.passNumber, recording.phase);
  renderLayers(layers);
});

machine.setLayerMuted("layer-1", true);
machine.selectLayer("layer-1");
machine.deleteLayer("layer-1");
```

`stop()` and `reset()` cancel an in-progress partial pass. They retain their existing transport semantics: stop pauses at the current position; reset returns to the start. Transport settings can be changed only while stopped and before layers exist. Grid subdivision can be changed before a recording exists.

## Editing events

Layer events use zero-based grid steps. `addLayerEvent` derives timing from the current tempo and subdivision. Duplicate pad/step events are ignored, matching the existing Pad Room behavior.

```ts
machine.addLayerEvent("layer-1", { pad: "kick", step: 0 });
machine.changeLayerEventPad("layer-1", 0, "kick", "snare");
machine.deleteLayerEvent("layer-1", "snare", 0);
```

Use `snapshot.layers` and `snapshot.selectedLayerId` to build a custom layer list or timeline. The library provides operations and state; layout and gestures are application concerns.

## Projects and persistence

Projects use the versioned `pad-room-project` format, currently version 1. Serialization and validation are library responsibilities. File pickers, downloads, and decisions about when to save or restore belong to the application.

```ts
import {
  getUnavailableSampleNames,
  parseProjectText,
  replaceUnavailableSampleNames,
  serializeProject,
  validateProjectDocument,
  type ProjectDocument,
} from "@pad-room/drum-machine";

const current = machine.getProject();
const json = serializeProject(current);
const imported = parseProjectText<"kick" | "snare">(json);

const missing = getUnavailableSampleNames(imported, pads.map(({ id }) => id));
if (missing.length === 0) {
  machine.replaceProject(imported);
}

// For an application with an explicit user confirmation flow:
const replacements = { oldKick: "kick" } as const;
const resolved = replaceUnavailableSampleNames(
  imported,
  replacements,
  pads.map(({ id }) => id),
);
machine.replaceProject(validateProjectDocument<"kick" | "snare">(resolved));

const typedProject: ProjectDocument<"kick" | "snare"> = machine.getProject();
void typedProject;
```

`replaceProject()` validates the document and checks for unavailable pad IDs before changing the current project. Malformed documents, unsupported versions, and references to unavailable pads throw descriptive errors. Validate or resolve unavailable IDs before applying an imported project. The serialized project stores stable pad IDs, not labels or sample URLs.

Storage is a separate service from the `DrumMachine` facade. The application decides when to load and save and handles storage errors:

```ts
import {
  IndexedDbProjectStorage,
  type ProjectStorage,
} from "@pad-room/drum-machine";

const storage: ProjectStorage = new IndexedDbProjectStorage(undefined, "my-app-projects");
const saved: unknown | null = await storage.loadCurrent();
if (saved !== null) {
  machine.replaceProject(validateProjectDocument<"kick" | "snare">(saved));
}

await storage.saveCurrent(machine.getProject());
```

`MemoryProjectStorage` is also exported for nonpersistent use and tests. The IndexedDB adapter uses the browser's IndexedDB API and rejects its promises on storage failures. The application owns save timing, restore policy, and user-facing error messages.

## WAV rendering

WAV rendering is an independent operation. It accepts a project and the matching consumer-owned pad definitions, loads and decodes those samples, then renders with `OfflineAudioContext`. It does not require a live machine or initialized playback context.

```ts
import { renderProjectWav } from "@pad-room/drum-machine";

const wavBlob = await renderProjectWav({
  project: machine.getProject(),
  pads,
});
// The application chooses how to present or download wavBlob.
```

The promise rejects if sample loading, decoding, or rendering fails. The library returns a WAV `Blob`; saving or downloading it remains application UI.

## MIDI rendering

Set `midiNote` on each pad definition to an integer from 0 to 127. Use `getMidiMappingIssue` to decide whether to offer MIDI export. It returns `null` when every pad has a valid mapping, or a message naming the affected pads. `renderProjectMidi` checks the entire supplied catalog again and throws if any mapping is missing or invalid.

```ts
import { getMidiMappingIssue, renderProjectMidi } from "@pad-room/drum-machine";

if (getMidiMappingIssue(pads) === null) {
  const midiBlob = renderProjectMidi({ project: machine.getProject(), pads });
  // Use the application's save or download flow for midiBlob.
}
```

The returned `Blob` contains one MIDI percussion track with the project tempo, time signature, and hits from unmuted layers.

## Public API overview

- `createDrumMachine`, `DrumMachine`, `DrumMachineOptions`, `DrumMachineSnapshot`
- Pad and event types: `PadId`, `PadDefinition`, `SampleDefinition`, `RecordedEvent`, `PerformanceLayer`
- Project types and helpers: `ProjectDocument`, `createProjectDocument`, `validateProjectDocument`, `parseProjectText`, `serializeProject`, `getUnavailableSampleNames`, `replaceUnavailableSampleNames`
- Separate storage contract and adapters: `ProjectStorage`, `IndexedDbProjectStorage`, `MemoryProjectStorage`
- `renderProjectWav`, `getMidiMappingIssue`, and `renderProjectMidi` for audio and MIDI export
- Pure helpers: `definePadCatalog`, `quantizePosition`, `defaultTransportConfig`, `getDurations`, `projectFormat`, `projectVersion`

The library directly uses browser Web Audio, `fetch`, `OfflineAudioContext`, `Blob`, and (in the optional adapter) IndexedDB. It is intended for reusable web applications and Capacitor WebViews, not arbitrary server-side JavaScript runtimes.
