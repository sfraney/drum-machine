# Drum Machine Library Extraction: Phase 1 Design

> **Implementation status:** Phases 2 and 3 established the workspace package and completed the extraction. Pad Room now lives in `apps/pad-room/`. The root-app paths below describe the repository at the time of the original architecture audit. The implemented API, consumer examples, and behavior contracts are documented in the [library API guide](../packages/drum-machine/README.md).

## Scope and current state

This is an audit and design for extracting the existing Pad Room implementation into `packages/drum-machine`. It does not change application behavior or move source files.

The repository is a root-level Vite 8 / TypeScript 7 / React 19 application. Its `package.json` already defines `dev`, `build`, `preview`, Android sync/open, and Vitest scripts. The root build is `tsc --noEmit && vite build`; the app uses ESM and Vite's `BASE_URL` for sample paths. `android/` is an existing Capacitor Android project and `capacitor.config.ts` points at the root `dist` output. There are no npm workspaces yet. The lockfile is npm's v3 format. The test suite has 57 test cases across audio/domain modules, App integration, and one timeline component.

## Current module and dependency diagram

```mermaid
flowchart TD
  main[src/main.tsx] --> App[src/App.tsx]
  App --> UI[React components]
  App --> AudioEngine
  App --> Transport
  App --> Recorder
  App --> LayerManager
  App --> LoopScheduler
  App --> Project
  App --> ProjectStorage
  App --> ProjectFiles
  App --> WavExport
  App --> Samples
  UI --> LayerManager
  UI --> Quantizer
  UI --> Samples
  AudioEngine --> SampleLoader
  AudioEngine --> LayerManager
  AudioEngine --> Samples
  SampleLoader --> Samples
  LoopScheduler --> Transport
  LoopScheduler --> LayerManager
  Recorder --> Quantizer
  Recorder --> Samples
  LayerManager --> Recorder
  Project --> Transport
  Project --> LayerManager
  Project --> Recorder
  Project --> Quantizer
  Project --> Samples
  ProjectFiles --> Project
  ProjectStorage --> Project
  WavExport --> LayerManager
  WavExport --> SampleLoader
  Vite[Vite + React plugin] --> main
  Capacitor[Capacitor Android wrapper] --> dist[Root dist build]
```

`App` is the composition root: it creates the engine, transport, recorder, layer manager, and scheduler, connects their notifications, coordinates persistence and project import/export, and maps state to UI. The engine uses the Web Audio clock; the transport's interval wakes a short-horizon scheduler, while actual clicks and samples are scheduled at AudioContext times.

## Module inventory and proposed ownership

| Current module | Current responsibility | Proposed owner | Notes / boundary |
| --- | --- | --- | --- |
| `src/audio/samples.ts` | Pad names and sample URLs built from Vite `BASE_URL` | Pad Room application | The catalog, defaults, labels, and URL construction remain app-owned. The library defines reusable pad/sample configuration types and accepts definitions from each consumer. Stable IDs remain part of the project contract. |
| `src/audio/SampleLoader.ts` | Fetches configured URLs and decodes them with an `AudioContext` | Library | Reusable loading behavior consumes caller-provided definitions. Fetch and AudioContext are direct browser dependencies for this browser-focused package; inject configuration and sample source mapping, not wrappers for every global. |
| `src/audio/AudioEngine.ts` | Creates/resumes/closes `AudioContext`, playback, scheduling, cancellation, click generation, and currently delegates WAV rendering | Library | Keep Web Audio scheduling implementation internal. Accept consumer sample definitions. Remove the current WAV-render delegation so offline rendering is independently usable. |
| `src/audio/Transport.ts` | Tempo/meter/loop configuration, count-in, run/pause/reset state, metronome schedule, snapshots and notifications | Library | Domain behavior and clock coordination are core library responsibilities. Scheduling interval implementation remains private. |
| `src/audio/Quantizer.ts` | Grid validation and nearest-step conversion | Library | Pure domain operation; preserve halfway and loop-wrap semantics. |
| `src/audio/Recorder.ts` | Captures pad hits in loop windows, quantizes, handles passes and empty/cancel state | Library | Expose recording state via the facade. On each completed pass, the library creates a layer only when the pass has events. |
| `src/audio/LayerManager.ts` | Layer IDs/names, selection, mute, add/delete, and event editing | Library | Includes pass-to-layer conversion and all existing layer editing behavior, not just curriculum overdubbing. |
| `src/audio/LoopScheduler.ts` | Schedules active layer events against transport timing and cancels changed/muted events | Library | Audio-clock scheduling and occurrence bookkeeping remain an internal implementation detail. |
| `src/audio/Project.ts` | Project schema, validation, conversion, unavailable-sample inspection and replacement | Library | Portable project representation and validation are domain operations. Keep version compatibility explicit. |
| `src/audio/ProjectStorage.ts` | Storage interface plus memory and IndexedDB implementations | Shared boundary | Export `ProjectStorage` separately from `DrumMachine`; optionally export IndexedDB storage as a browser adapter. The application chooses when to restore/save and how to report errors. |
| `src/audio/ProjectFiles.ts` | Reads `File` and initiates browser downloads | Pad Room application / adapter | File input, object URLs, DOM anchors, and download UX are browser/UI integration. The library should provide text/JSON encode/decode operations without requiring a DOM. |
| `src/audio/WavExport.ts` | OfflineAudioContext rendering and WAV encoding, plus browser download | Split | The library operation accepts project data and supplied pad definitions, loads/decodes samples, and renders independently of a live `AudioEngine`. The download link and object URL behavior belong to Pad Room. |
| `src/components/DrumPad.tsx` | Accessible pad button and pointer/keyboard activation | Pad Room application | Presentation and interaction semantics. |
| `src/components/DrumPadGrid.tsx` | Pad grid and current human-readable labels | Pad Room application | Labels/layout are app presentation. Pad names/metadata should come from the library's configured registry. |
| `src/components/LayerList.tsx` | Select/mute/delete controls and layer presentation | Pad Room application | Uses library snapshots and commands. |
| `src/components/LayerTimeline.tsx` | Multi-measure view, add/delete/recharacterize events, context-menu and long-press behavior | Pad Room application | Visualization and gesture handling remain UI. Event edit operations belong in the library. |
| `src/App.tsx` | Composition root; lifecycle, UI state, controls, project workflows, recovery/feedback | Pad Room application | Replace direct internal-class wiring with documented public library calls. Application notices/dialogs and decisions about save/export stay here. |
| `src/main.tsx`, `src/styles.css`, `index.html` | React bootstrap, visuals, document shell | Pad Room application | No library dependency. |
| `src/test/setup.ts`, `*.test.*` | Vitest setup and unit/integration/UI coverage | Shared during extraction | Move domain tests with extracted modules; keep app and UI tests in root. |
| `vite.config.ts`, root `tsconfig.json`, `package.json`, `package-lock.json` | Root app build/test/dependency configuration | Pad Room application / workspace root | Preserve current scripts and Vite/Capacitor setup; add workspaces and library build orchestration in Phase 2. |
| `android/**`, `capacitor.config.ts` | Native wrapper/build config | Pad Room application | Out of extraction scope; keep root web output path and packaging behavior. |
| `public/samples/**` | Existing WAV sample assets | Pad Room application assets, consumed by library | Preserve assets. Pad Room supplies the registry/source mapping; library must not assume these files ship with every consumer. |

## Functionality beyond the five curriculum milestones

The library should preserve these current Pad Room capabilities as reusable operations where they are domain-facing:

| Existing capability | Recommendation |
| --- | --- |
| Configurable tempo, time-signature numerator/denominator, and multi-bar loop length | Library; expose validated transport settings and timing state. |
| Optional metronome, count-in, playback position, pause/resume, stop/reset | Library; preserve current distinctions (Stop pauses at position; Reset returns to start; count-in is canceled cleanly). |
| Mute, select, and delete layers; generated layer names and IDs | Library operations. App decides how to render them. |
| Edit timeline events by adding, deleting, or changing the pad; duplicate same-pad/step events are prevented | Library; UI interaction stays in Pad Room. |
| Preserve pre-quantized event position alongside grid position | Library data model and serialization. |
| Versioned project validation, runtime conversion, and reporting/replacement of unavailable pad names | Library. The app owns the confirmation/replacement UI and transaction. |
| Save/restore current project using an injected storage implementation | Separate library `ProjectStorage` interface/optional IndexedDB adapter; Pad Room owns all save/restore timing and status UI. |
| Import/export project JSON files | Library should expose portable serialization; Pad Room owns file chooser and download UX. |
| Render a loop to WAV and export it | Library accepts project and pad definitions, loads/decodes samples, and renders; saving/downloading is app/platform integration. |
| Retryable audio initialization, overlapping/repeated hits, grouped scheduled-hit cancellation | Library audio functionality; app owns activation controls and user-facing messages. |

The native Android wrapper is deliberately application/platform packaging, not a sixth curriculum or library capability.

## Current coupling and extraction seams

1. **Vite environment coupling:** `samples.ts` reads `import.meta.env.BASE_URL`. Move this module with the Pad Room app and let it construct the catalog/URLs. The library should export reusable `PadId`, `PadDefinition`, and `SampleDefinition` shapes and receive a consumer-provided catalog. The library must not invent Pad Room defaults.
2. **Browser globals:** `AudioContext`, `OfflineAudioContext`, `fetch`, IndexedDB, `Blob`, and basic file text APIs are available in the intended browser and Capacitor WebView targets. Keep them as direct platform dependencies where used. Inject sample definitions/source mapping and storage policy because those vary by application. Keep DOM file picking/downloading in Pad Room. Do not add wrappers merely to claim support for server runtimes or arbitrary JavaScript hosts.
3. **Application defaults and names:** Pad Room owns its sample set, default pad names/labels, URLs, and current project defaults. The library accepts definitions while preserving stable pad IDs and validating project references against the supplied IDs. A project's serialized pad IDs must not change when labels or URLs change.
4. **App orchestration leak:** `App` must currently manually wire transport updates to recorder advancement and loop scheduling, forward layers, translate editing gestures to event mutation, and call storage/import/export helpers. A facade should expose cohesive operations and snapshots so independent consumers do not need to understand this wiring.
5. **Storage policy:** `ProjectStorage` is a separate exported service contract, not part of the facade. Consumers may use the optional IndexedDB adapter or their own persistence. Restore/save timing and recovery/error notices remain app policy.

## Proposed public library API

The single package entry point should offer an application-level `DrumMachine` facade, domain types, and pure project/serialization helpers. Consumers should not need to instantiate the current internal classes or manually coordinate transport, recorder, scheduler, and layer subscriptions. No React types or imports belong in the package.

### Consumer-provided pad/sample configuration

The library defines the shape and validates uniqueness, but does not own a catalog, labels, default pads, or URLs. Stable `PadId` values are used in events and serialized projects. Display labels and sample locations can change independently without changing IDs:

```ts
type PadId<Id extends string = string> = Id;

type PadDefinition<Id extends string = string> = {
  id: Id;                 // stable serialized/project identifier
  label: string;          // consumer presentation text
  sample: SampleDefinition;
};

type SampleDefinition = {
  url: string;            // resolved by the web platform fetch path
};

type PadIdOf<Pads extends readonly PadDefinition[]> = Pads[number]["id"];
type DrumMachineOptions<Pads extends readonly PadDefinition[]> = {
  pads: Pads;
};
interface DrumMachine<Id extends string> {
  playPad(padId: Id, options?: { velocity?: number }): void;
  getSnapshot(): DrumMachineSnapshot<Id>;
  getProject(): ProjectDocument<Id>;
  replaceProject(project: ProjectDocument<Id>): void;
}
function createDrumMachine<const Pads extends readonly PadDefinition[]>(
  options: DrumMachineOptions<Pads>,
): DrumMachine<PadIdOf<Pads>>;
```

Pad Room keeps its existing catalog, including its ten stable IDs and Vite-based URLs, and passes it into the facade. A different web app can supply a different catalog. The facade and related event/project types retain the literal ID union inferred from the provided definitions, so `machine.playPad("kick")` type-checks without casts and unknown IDs fail at compile time. Project validation receives the configured IDs and reports unavailable IDs; replacement remains explicit and preserves the existing user's review/confirmation flow.

### Facade and snapshots

The proposed public shape is:

```ts
import {
  createDrumMachine,
} from "@pad-room/drum-machine";

const machine = createDrumMachine({
  pads: padDefinitions, // consumer owns labels, stable IDs, and sample URLs
});

try {
  await machine.initialize(); // invoke from a user gesture in browser apps
  machine.playPad("kick", { velocity: 1 });
} catch (error) {
  // Initialization rejects with a contextual Error; snapshot also reports failure.
}

const unsubscribe = machine.subscribe((snapshot) => render(snapshot));
machine.setTempo(120);
machine.start();
machine.startRecording();
machine.setMetronomeEnabled(true);
const layers = machine.getSnapshot().layers;
const project = machine.getProject();
machine.replaceProject(importedProject);
machine.dispose();
```

`DrumMachineSnapshot` is one immutable, point-in-time view that groups:

- `audio`: `idle | loading | ready | error` plus an optional safe error message. Initialization failures are observable and may be retried by calling `initialize()` again.
- `pads`: the configured stable IDs and consumer metadata needed to build pad controls.
- `transport`: phase, tempo/meter/loop settings, metronome flag, current bar/pulse, and loop position/progress.
- `recording`: phase, pass number, and latest completed pass information.
- `layers`: layers and selected ID, including each layer's mute state and events.

`subscribe(listener)` immediately calls the listener with the current snapshot, then calls it after observable state changes; it returns an unsubscribe function. Snapshots and nested arrays/objects are copied and readonly by contract. Mutating a received snapshot must never mutate machine state. Consumers call methods to change state. Notifications are synchronous for synchronous state changes; `initialize()` is asynchronous. Storage operations are asynchronous methods on the separate `ProjectStorage` service, not on `DrumMachine`.

The facade's proposed command surface includes:

| Area | Public operations |
| --- | --- |
| Audio/pads | `initialize()`, `playPad(padId, { velocity? })`, `retry` via another `initialize()`, and `dispose()` |
| Transport | `setTransportConfig(update)`, `setMetronomeEnabled(enabled)`, `start()`, `startRecording()`, `stop()`, `reset()`, and `getSnapshot()` |
| Recording/layers | `startRecording()` starts the current count-in workflow; the library automatically adds each completed nonempty pass as a layer; `selectLayer(id)`, `setLayerMuted(id, muted)`, and `deleteLayer(id)`; layers/events are returned through snapshots and `getProject()` |
| Event editing | `addLayerEvent(layerId, event)`, `deleteLayerEvent(layerId, padId, step)`, and `changeLayerEventPad(layerId, oldPadId, newPadId, step)` |
| Projects | `getProject()`, `replaceProject(document)`, plus pure `createProjectDocument`, `validateProjectDocument`, `getUnavailablePadIds`, `replaceUnavailablePadIds`, `parseProjectText`, and `serializeProject` functions |
| Storage (separate service) | Export a `ProjectStorage` interface with asynchronous `loadCurrent()`/`saveCurrent(project)` methods and optionally an `IndexedDbProjectStorage`; neither is part of `DrumMachine` |
| WAV (separate operation) | `renderProjectWav({ project, pads })` loads/decodes the supplied sample definitions and uses `OfflineAudioContext`; it has no live-engine dependency |

The facade should expose enough transport config and timing state to draw a consumer UI. It should not expose scheduler timers, Web Audio nodes, internal recorder state machines, occurrence maps, or private manager instances. It should not force consumers to use a particular persistence or UI framework.

### Recording and layer behavior

Preserve the current pass model. `startRecording()` starts transport with a count-in of one configured bar. Recording becomes active at the following loop start and captures one full loop interval. At each loop boundary, the recorder publishes the just-completed pass and begins capturing the next pass while transport continues. The library automatically creates a new independent layer for every completed nonempty pass; an empty pass is still reported as completed but creates no layer. Existing layers continue playing during overdub. Stop/reset cancels an active partial pass according to current behavior and preserves/rewinds transport as currently specified. When a pass completes, the resulting snapshot includes the updated recording/pass state and layer state. Pad Room observes the unified state and does not convert passes into layers.

### Error, async, project, and lifecycle contracts

- `initialize()` is asynchronous because it resumes audio and loads/decodes samples. It is safe to retry after rejection. It rejects with a contextual `Error` on load/resume failure and publishes `audio.status === "error"` with a user-displayable message. A retry returns the status through loading to ready.
- Configuration and editing methods are synchronous. Invalid values or invalid project documents throw `Error` before changing state. Calls that are valid but cannot apply in the current state (for example changing transport while playing or after recordings exist) follow the existing behavior and throw a descriptive error.
- `replaceProject()` validates before mutation and is atomic: on invalid input, no current project state changes. Callers inspect unavailable pad IDs and explicitly create a replacement document before applying it; the library never silently substitutes samples.
- `getProject()` returns a defensive copy in the current versioned project format. `serializeProject()` returns JSON text; `parseProjectText()` parses and validates. The current format identifier/version remain supported. Unsupported versions and malformed documents fail safely with a descriptive error. Any future migration must be explicit and tested; IDs in existing projects remain stable.
- `ProjectStorage` is separate from `DrumMachine`. Its `loadCurrent()` and `saveCurrent(project)` methods are asynchronous and reject on read/write failure. The application decides when to restore/save and presents status. Project file selection and downloads remain app concerns. Project serialization and validation remain library operations.
- `dispose()` is idempotent. It stops transport scheduling, cancels pending scheduled audio, closes the owned AudioContext, and prevents further notifications. The app must unsubscribe its own listeners as part of unmount/teardown. Calls after disposal throw a clear lifecycle error, except repeated `dispose()` which is a no-op.
- `renderProjectWav({ project, pads })` is an independent asynchronous browser operation. It fetches and decodes the supplied pad sample URLs, renders with `OfflineAudioContext`, and rejects if loading/decoding/rendering fails. It consumes project data and pad definitions, not a `DrumMachine` instance. The app owns download/save UI.

The package targets reusable web applications and Capacitor WebViews, not arbitrary JavaScript runtimes. `AudioContext`, `OfflineAudioContext`, `fetch`, and IndexedDB can remain direct browser dependencies. The configurable sample definitions and small project storage contract are genuine consumer-specific seams. Browser file picking/downloading remains outside the package. The root package entry re-exports supported API only; Pad Room must not import package internals.

The facade and service boundaries above were implemented during Phases 2 and 3. Refer to the package README for the current exported names and concrete usage examples; the README is authoritative if a proposed name in this original audit differs from the implemented API.

### Curriculum milestone 1 from an independent application

A separate browser application can implement pad playback without React or Pad Room assets. Its UI owns labels and presentation, supplies stable IDs and its own sample URLs, and calls only the public package API:

```ts
import { createDrumMachine } from "@pad-room/drum-machine";

const pads = [
  { id: "kick", label: "Kick", sample: { url: "/audio/kick.wav" } },
  { id: "snare", label: "Snare", sample: { url: "/audio/snare.wav" } },
] as const;

const machine = createDrumMachine({ pads });
const enableButton = document.querySelector<HTMLButtonElement>("#enable-audio")!;
const padButtons = document.querySelectorAll<HTMLButtonElement>("[data-pad]");

machine.subscribe(({ audio }) => {
  enableButton.disabled = audio.status === "loading";
  enableButton.textContent = audio.status === "ready" ? "Audio ready" : "Enable audio";
});

enableButton.addEventListener("click", async () => {
  try {
    await machine.initialize();
  } catch {
    // The snapshot supplies the error; the app chooses how to present it.
  }
});

for (const button of padButtons) {
  button.addEventListener("pointerdown", () => {
    const padId = button.dataset.pad;
    if (machine.getSnapshot().audio.status === "ready" && isPadId(padId)) {
      machine.playPad(padId); // inferred as "kick" | "snare"; no cast
    }
  });
}

function isPadId(value: string | undefined): value is typeof pads[number]["id"] {
  return pads.some((pad) => pad.id === value);
}

window.addEventListener("pagehide", () => machine.dispose(), { once: true });
```

This consumer needs no React, Pad Room labels, Pad Room URLs, or knowledge of AudioContext. It can show loading/errors from the snapshot, trigger immediate playback, and dispose the machine when its page closes. The package contract test should compile and run a small fixture like this using only the public entry point.

## Proposed package and build configuration

- Add root npm workspace configuration for `packages/*`; keep the app at root.
- Create a private or unpublished package named `@pad-room/drum-machine`, with ESM `exports` pointing at generated `dist/index.js` and `dist/index.d.ts`.
- Use the existing TypeScript compiler to emit JavaScript and declarations from the package. A package-local `tsconfig.json` should use a modern ES target, ESM output, declaration generation, and a dedicated `dist` directory. Do not add a bundler unless package-consumer testing shows TypeScript output is insufficient.
- Make the root app depend on `@pad-room/drum-machine` using a local workspace version range supported by the installed npm version (for example `*` when the package is private and workspace linking is configured).
- Preserve root `dev`, `preview`, `test`, and Capacitor scripts. Root `build` should build the library before TypeScript/Vite app build so Vite resolves generated package output. A library-only `build` script should permit independent package builds.
- Check in the updated package lockfile produced by npm workspace configuration. Keep React, React DOM, Vite, and test tooling out of the library runtime dependency graph.
- Root Vite and Capacitor remain responsible for the application and Android assets. The library build must not bundle sample WAVs or rely on root Vite configuration.

## Testing strategy for extraction

Keep characterization tests for current behavior and move tests with their domain code in small groups. Add public-entry-point tests that import only `@pad-room/drum-machine` and exercise representative application flows, rather than validating private classes alone.

1. Keep deterministic unit coverage for quantization, timing calculations, transport state transitions, recorder window/boundary behavior, layer editing, project validation/replacement, and serialization round trips.
2. Retain mocked Web Audio tests for sample decode/load failure, resume/retry, overlapping playback, scheduling/cancellation, count-in/metronome timing, loop boundaries, and disposal. Verify audio events are scheduled using audio-clock timestamps, not timer callbacks.
3. Keep app integration/UI tests in the root for pad activation, loading/error feedback, import replacement confirmation, autosave status, layer controls, and timeline gestures.
4. Add package contract checks: build declarations/ESM output, import the root public entry from a small non-React TypeScript consumer fixture, and check the library runtime/declaration graph has no React or Vite `import.meta.env` dependency.
5. Preserve a separate Android sync/build verification for the root app after workspace changes. Manual device checks remain necessary for mobile audio activation and lifecycle behavior.

The repository currently defines `npm test`, `npm run build`, and `npm run android:sync`; no commands were run for this Phase 1 design-only task.

## Risks and decisions to carry into implementation

- **Audio scheduling:** Current timing relies on `AudioContext.currentTime` and a 25 ms wake-up interval that schedules 120 ms ahead. Moving code or changing event ownership can introduce drift, duplicate boundary events, or missed cancellation. Preserve the algorithm and characterize boundary behavior before changing its structure.
- **Lifecycle:** `AudioEngine.initialize()` resumes a context from user activation and supports retry; App disposes the transport and engine on unmount. Make ownership and disposal explicit in the facade. Background/suspend handling is currently limited; extraction must not imply stronger platform guarantees.
- **Recording cadence:** Recorder creates a completed pass at every loop interval after count-in. The library must turn each completed nonempty pass into a layer; empty passes do not create layers. Preserve this loop-boundary cadence and cancellation behavior rather than replacing it with a one-shot abstraction.
- **Sample configuration:** Project pad IDs and loaded buffers must agree. Keep Pad Room's ten sample assets and identifiers app-owned, and ensure label/URL edits do not change serialized IDs or break the unavailable-pad import workflow.
- **Browser target:** IndexedDB, Web Audio, OfflineAudioContext, and fetch vary across browsers and native WebViews. Verify against the existing Capacitor path; do not introduce host abstractions for unsupported runtimes.
- **Independent WAV rendering:** Ensure rendering loads/decodes the supplied project sample definitions and renders via OfflineAudioContext without constructing or requiring the live AudioEngine.
- **Package resolution:** Root app builds need library output available before Vite resolves the workspace package. TypeScript's root no-emit config currently includes only `src`, so package compilation should be explicit and independently configurable.
- **Scope:** The public API must cover all current reusable operations, including project validation/import replacement and WAV rendering, even though some are beyond the five curriculum sessions. Avoid turning this into a generic plugin/audio framework.

## Phase 1 recommendation

### Remaining decisions for implementation

- The final concise method names and whether a facade operation returns a result or reports it only through a snapshot should be settled while writing the public-entry tests. The contracts above are fixed: initialization is retryable, edits are synchronous, snapshots are immutable, and project replacement is atomic.
- `renderProjectWav({ project, pads })` owns fetch/decode as specified. A documented lower-level helper for reusing already decoded buffers could be considered later if a concrete consumer needs it; the primary API must remain independent of the live engine.
- Decide how much of the current IndexedDB adapter to export at the root entry versus a browser-specific subpath. The storage interface and Pad Room's persistence behavior must remain available, but no generic storage framework is needed.
- The project format is currently `pad-room-project` version 1. Keep this ID/version and existing stable pad IDs compatible. Whether future projects should carry a catalog identifier or only pad IDs is unresolved; do not add one unless a concrete compatibility need appears.

Proceed to Phase 2 after this revised design is reviewed. Keep the Pad Room UI, root build configuration, Android project, and existing sample files in place.
