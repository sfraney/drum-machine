# Drum Machine Project

## Project outline

### Purpose

Build a simple, cross-platform drum-making app inspired by PadLoop. It
is a live performance and looping tool, not primarily a step sequencer.
A user makes music by tapping touchscreen pads, recording performances,
and layering those performances over a repeating loop.

The immediate objective is to understand the system well enough to build it, test it,
and judge what could later become a viable four-session Tech Tuesday
project.

### Core user experience

1.  **Configure a loop.** Choose a tempo and number of bars. Choose
    whether to hear a metronome.
2.  **Play pads.** Tapping a pad triggers its drum sound immediately,
    whether recording is active or not.
3.  **Record a performance.** Record pad hits against the configured
    loop and timing grid. Provide a count-in.
4.  **Loop the performance.** Once recorded, the performance repeats
    continuously in time with the loop.
5.  **Overdub.** Play and record another performance over the existing
    loop. Each performance becomes a separate layer.
6.  **Manage layers.** Select, mute, unmute, and delete individual
    layers.
7.  **Edit if desired.** A secondary timeline view shows the recorded
    hits and permits fine adjustments. The primary way to make music
    remains playing the pads.

A layer represents one recorded performance, not one drum sound. A
single layer can contain kick, snare, hi-hat, and any other available
pads.

### Musical behavior and interaction decisions

-   Tempo and loop length are fixed for a project and explicitly
    selected by the user.
-   The metronome is optional. Timing is quantized to the configured
    grid whether or not the metronome is audible.
-   The grid should initially support a simple choice such as four or
    eight subdivisions per beat.
-   Recording uses a count-in and a defined recording interval based on
    the configured loop length.
-   Playback continues while the user listens and decides what to add.
-   A new layer is created only if the recording interval contains at
    least one hit.
-   Recorded events are MIDI-like events, not audio waveforms. Each
    event identifies a pad and its position in the loop, with velocity
    available if useful.
-   The timeline editor is secondary. Users should not need to
    understand a sequencer or musical notation to create a beat.

### Technical direction

Start with a small TypeScript web application:

-   TypeScript
-   React
-   Vite
-   Web Audio API

This provides a fast development cycle and makes it possible to test on
desktop and mobile browsers. Test audio behavior on actual iOS and
Android devices early. If browser audio latency and behavior are
acceptable, package the finished web app with Capacitor in Phase 8. If
not, reconsider the platform before investing in the full UI.

Keep the audio engine and musical state independent of React. Do not
build a general-purpose framework. The initial architecture can be a
small set of modules:

  Module               | Responsibility
  ---------------------|------------------------------------------------------
  Pad UI               | Display pads and respond to touches
  Sound engine         | Load samples and trigger immediate playback
  Transport            | Tempo, loop length, position, count-in, start/stop
  Recorder             | Capture pad events and their timing
  Quantizer            | Snap events to the configured timing grid
  Loop scheduler       | Schedule recorded events for repeated playback
  Layer manager        | Store, select, mute, unmute, and delete performances
  Editor               | Display and modify recorded events
  Project persistence  | Save and reload project state

Use the Web Audio clock for scheduling. Avoid relying on ordinary
JavaScript timers to trigger musical events, since their timing is not
sufficiently stable.

### First prototype acceptance criteria

The core prototype is working when a user can:

-   Open the app on a phone.
-   Choose a tempo and loop length.
-   Tap pads and hear sounds immediately.
-   Record a performance with the configured count-in and timing.
-   Hear the performance repeat in sync.
-   Record another performance over it.
-   Mute or delete either performance independently.

The timeline editor and project persistence can follow this core
milestone.

### Explicitly out of scope initially

Do not start with collaboration, cloud accounts, elaborate sound
libraries, effects, a sophisticated sequencer, or AI-assisted coding
workflows. Those can be reconsidered after the basic instrument is
playable and the technical risks are understood.

------------------------------------------------------------------------

# Development Phasing Plan

The phases below are ordered to reduce technical risk and keep the
application usable as it grows. Each phase has a concrete exit
condition. Avoid starting the next phase until the current one works
well enough to demonstrate.

The estimates are for one experienced developer working manually,
excluding substantial device-specific debugging. They are planning
estimates, not commitments.

## Test-driven development

Use the red-green-refactor cycle for new behavior in every phase: add a
focused test that fails for the intended reason, implement the smallest
change that makes it pass, then refactor while keeping the suite green.
At each phase exit, automated tests for behavior added or changed in
that phase must pass alongside the phase's existing acceptance checks.

Use unit tests for deterministic rules and integration tests for module
and UI boundaries. Mock browser APIs such as `AudioContext` and `fetch`
in automated tests. Keep real browser and phone checks for behavior that
depends on actual touch input, audio latency, or browser lifecycle.

Phases 0 and 1 were implemented before this test setup. Add
characterization and regression tests for their existing behavior, then
use test-first development for future changes.

## Phase 0 --- Project skeleton and platform smoke test

**Goal:** Establish the development environment and verify that the
chosen web stack can run on the intended devices.

### Work

-   Create a Vite TypeScript project and add React.
-   Establish a minimal application layout and development workflow.
-   Add a basic mobile-friendly viewport and touch interaction.
-   Create an `AudioContext` in response to an explicit user gesture.
-   Verify that audio can be started, stopped, and resumed after the
    page is backgrounded or the device is locked.
-   Test on at least one Android device and one iOS device if both
    platforms are targets.
-   Keep a short list of observed browser and device limitations.

### Exit criteria

-   The app loads on desktop and mobile.
-   A user gesture reliably unlocks audio.
-   A simple test sound plays on each target platform.
-   The development setup is reproducible.
-   Automated tests for setup behavior pass; any new setup behavior was
    developed test-first.

### Risk to resolve

Mobile browser audio policies and lifecycle behavior can affect the
platform decision. Discover this before building the application around
browser assumptions.

## Phase 1 --- Immediate pad playback

**Goal:** Make the app feel like an instrument before introducing
recording or looping.

### Work

-   Select a small initial set of drum samples: kick, snare, closed
    hi-hat, open hi-hat, and perhaps one or two additional sounds.
-   Decide on a simple sample format and loading strategy.
-   Load and decode samples during application initialization.
-   Build a basic pad layout that works with touch and mouse.
-   Trigger samples immediately on pad activation.
-   Permit overlapping sounds and repeated hits without waiting for a
    previous sample to finish.
-   Add basic loading and audio-initialization feedback.
-   Keep sample playback separate from React rendering.

### Exit criteria

-   Every pad reliably triggers its assigned sound.
-   Rapid repeated hits work.
-   Multiple pads can sound at once.
-   Playback feels responsive on target phones.
-   The app remains usable when samples are still loading or audio
    initialization fails.
-   Automated tests cover sample loading, pad playback wiring, and
    initialization failure and retry behavior.

### Keep out of scope

No recording, tempo, quantization, or visual polish beyond what is
needed to make the pads usable.

## Phase 2 --- Transport and musical clock

**Goal:** Establish one authoritative timeline for the entire
application.

### Work

-   Represent tempo and loop length explicitly.
-   Calculate the duration of a beat, bar, and complete loop.
-   Track playback position using the Web Audio clock.
-   Implement start, stop, resume, and reset behavior. Stop pauses the
    transport at its current loop position; resume continues from that
    position, including across loop iterations. Reset stops playback and
    returns the position to the beginning of the loop. Stop and reset
    cancel scheduled audio events but preserve tempo, loop settings, and
    recorded layers. Stopping during count-in cancels the count-in and
    leaves the position at the loop start.
-   Add a visual indication of the current position in the loop.
-   Implement a metronome using scheduled audio events.
-   Implement a count-in before a recording starts.
-   Disallow changes to tempo or loop length changes after a
    project contains recordings.

### Exit criteria

-   The transport runs at the selected tempo without accumulating timing
    drift.
-   Loop boundaries occur consistently.
-   The metronome remains synchronized with the transport.
-   Count-in ends exactly at the intended recording boundary.
-   The visual position is informative, even if it is not
    sample-accurate.
-   Automated tests cover transport timing calculations, state changes,
    and scheduled-event behavior.

### Design note

Use an audio scheduling strategy that periodically schedules a short
horizon of future events against `AudioContext.currentTime`. Do not use
`setInterval` as the musical clock. A JavaScript timer may wake the
scheduler, but the audio events themselves should be scheduled against
the audio clock.

## Phase 3 --- Event recording and quantization

**Goal:** Capture pad performances as timed events.

### Work

-   Define a minimal event representation: pad identity, event time or
    grid position, and optional velocity.
-   Define a recording session independently of the eventual layer.
-   Start recording at a loop boundary after the count-in.
-   Cancel an active recording when the transport is stopped or reset.
-   Capture pad hits during the configured recording interval.
-   Quantize each hit to the selected subdivision.
-   Handle hits close to the loop boundary correctly, including
    wraparound.
-   Decide and implement a consistent rounding policy for hits between
    grid positions.
-   Ignore empty recording sessions rather than creating empty layers.
-   Add a simple visual indication that recording is active.

### Exit criteria

-   A user can play pads during the recording interval.
-   The recorded event sequence reflects the performance.
-   Events are quantized consistently.
-   Events at the end of the loop are handled correctly.
-   A recording with no hits produces no layer.
-   Automated tests cover event capture, quantization, loop-boundary
    handling, and empty recordings.

### Design note

Keep the original timestamp available during development, even if
playback initially uses only the quantized position. This makes it
easier to inspect quantization behavior and adjust the policy later.

## Phase 4 --- Playback of a recorded loop

**Goal:** Turn one recorded performance into a reliable repeating loop.

### Work

-   Schedule recorded events against the transport's audio clock.
-   Trigger the appropriate sample for each event.
-   Repeat events at each loop boundary.
-   Ensure the first and last events in a loop are handled correctly.
-   Stop or reset playback without leaving scheduled events playing
    unexpectedly; Stop preserves the loop position for resume, while
    Reset returns to the loop start.
-   Keep live pad playback available while the loop plays.
-   Test dense patterns and rapid repeated hits.

### Exit criteria

-   A recorded performance repeats continuously at the selected tempo.
-   Repetition does not drift relative to the metronome.
-   Live pad hits can be played over the loop.
-   Starting, stopping, and restarting playback behave predictably.
-   Automated tests cover event scheduling, loop repetition, and
    cancellation across start, stop, and reset.

### Risk to resolve

Scheduling and cancellation at loop boundaries can produce duplicated or
missing hits if the scheduler does not distinguish events already
scheduled from events belonging to a later loop iteration.

## Phase 5 --- Overdubbing and layer management

**Goal:** Support the central creative workflow: build a beat by adding
independent performances.

### Work

-   Introduce a layer model in which each layer contains a collection of
    pad events.
-   Record a new layer while existing layers continue playing.
-   Start each overdub at a defined loop boundary after the count-in.
-   Keep each overdub separate rather than merging its events into
    existing layers.
-   Add layer selection and a readable layer list.
-   Add mute and unmute controls.
-   Add independent deletion of any layer, not just the most recently
    recorded one.
-   Ensure muting and deleting a layer do not disturb the timing of
    other layers.
-   Make it clear which layer is currently selected and which layers are
    audible.

### Exit criteria

-   Multiple layers play in synchronization.
-   A layer can contain any combination of drum sounds.
-   A user can mute, unmute, and delete any layer independently.
-   Recording an empty interval does not create a layer.
-   Playback continues while the user listens and plans the next
    overdub.
-   Automated tests cover layer isolation, mute/delete behavior, and
    synchronized playback during overdub.

### Interaction decision

Treat recording as a deliberate operation over the configured interval.
Do not create a new layer simply because the transport completes another
loop cycle. The user should be able to listen for as long as they want
before recording another layer.

## Phase 6 --- Timeline inspection and editing

**Goal:** Add the secondary editing interface without making it
necessary for ordinary use.

### Work

-   Display the selected layer's events against a timeline.
-   Show the loop boundaries and quantization grid.
-   Distinguish different pad identities visually.
-   Support selecting and deleting individual events.
-   Support moving an event to another grid position.
-   Consider changing the pad identity of an event.
-   Reflect edits immediately in playback.
-   Keep layer-level mute and delete controls accessible from this view.

### Exit criteria

-   Users can inspect what the app recorded.
-   Users can make small corrections without re-recording an entire
    layer.
-   Editing one layer does not alter other layers.
-   The pad-playing workflow remains the primary interaction.
-   Automated tests cover event selection, edits, and their effect on
    playback.

### Scope control

Do not build a full DAW piano roll. The first editor only needs to make
the recorded loop understandable and support a few useful corrections.

## Phase 7 --- Project persistence

**Goal:** Allow users to save work and return to it later.

### Work

-   Define the project file as a versioned JSON document. Give it a
    format identifier and schema version, then store project settings
    (tempo, time signature, loop length, and subdivisions per beat) and
    stable sample or pad names at the top level.
-   Store layers as an array. Each layer has an ID, name, mute state,
    and its recorded events. Each event stores its pad name, quantized
    step, and loop-relative time before quantization. Do not require a
    separate event ID; the layer ID plus pad and step identify an event
    under the current one-hit-per-pad-per-step rule.
-   Derive quantized event time from the step and project settings
    rather than storing a second copy that could disagree.
-   Store event data separately from sample assets where practical.
-   Implement save and load.
-   Save projects on the device so users can return to their work
    without manually managing a file. Use browser-managed storage in the
    web version, behind a small persistence boundary that can use the
    platform's app storage if the app is later packaged.
-   Let users export and import versioned project files for backup and
    transfer between supported devices.
-   When an imported project refers to an unavailable pad or sample,
    ask the user to choose an available replacement for that reference.
    Show the unavailable name and every affected layer before applying
    the choice. Apply one chosen replacement to all events that use
    that unavailable reference; do not silently substitute a pad or
    build a general-purpose bulk editor. Allow the user to cancel the
    import without changing the project.
-   Reject unsupported project format versions and invalid project data
    safely, with a clear explanation.
-   Validate loaded project data before passing it to the audio engine.
-   Test projects with multiple layers and dense event sequences.

### Exit criteria

-   A project can be saved and reloaded without changing its timing or
    layer structure.
-   A project remains available when the user returns to the app on the
    same device, and can be exported and imported as a project file.
-   Invalid or incompatible project data fails safely.
-   A project file can be moved between supported devices and imported
    without changing its timing or layer structure.
-   Automated tests cover valid round trips and rejection of invalid or
    incompatible project data.

## Phase 8 --- Package the app with Capacitor

**Goal:** Turn the completed web app into an installable Android and iOS
app that runs locally without requiring users to set up or connect to a
web server. Android packaging and verification can proceed now. The phase
remains open until the iOS app can also be built and verified on a Mac.

### Work

-   Add Capacitor to the existing Vite application and configure the
    Android native project. Configure the iOS native project when a Mac
    with Xcode is available.
-   Configure production builds so the web app and its sample assets are
    bundled with the native app and load locally.
-   Keep the existing IndexedDB-backed `ProjectStorage` for the saved
    current project in the packaged app. Confirm that the saved project
    survives closing and reopening the app. Do not add a native project
    storage adapter unless device checks show IndexedDB is insufficient.
-   Preserve project JSON import and export in the packaged app. Use
    native file selection and saving or sharing as needed so users can
    move compatible project files between supported devices. Do not add
    a cloud transfer service.
-   Handle native app startup and audio activation in the existing audio
    workflow. Attempt to preserve playback through backgrounding and
    lock, but if the platform suspends audio, stop playback cleanly and
    leave the app in a clear state when it resumes.
-   Document reproducible commands for building and opening each native
    project, including the platform tooling required.
-   Document Android debug-build installation; app store publishing is
    out of scope.
-   Build and install an Android debug build on the available Pixel 8 Pro
    and Pixel 9 Pro devices. Build and install the iOS app on a
    representative iOS device when Mac and Xcode access are available.
-   Resolve packaging and platform integration problems that block the
    core pad, recording, playback, or project workflows.

### Exit criteria

-   Android and iOS builds launch without a separately running web
    server. Android criteria can be completed independently; Phase 8 as
    a whole remains open until the iOS criteria are also verified.
-   The app's UI and sample assets are available locally after
    installation.
-   Users can play pads, record and loop layers, and save and reopen a
    project in the installed app.
-   Project import and export work in the packaged app.
-   The native build and install process is documented and repeatable.
    For Android, this means a debug build can be installed and run on the
    Pixel 8 Pro and Pixel 9 Pro. App store publishing is not required.
-   Automated tests for changed behavior pass; installation and audio
    checks on devices remain manual.

### Platform requirements

Building Android apps requires the Android toolchain. Building and
signing iOS apps requires macOS and Xcode; iOS packaging and verification
are deferred until those are available. Android verification uses an
installable debug build. App store publishing is out of scope; sharing
an Android build with future learners can be considered separately from
this packaging phase.

## Phase 9 --- Mobile hardening and usability

**Goal:** Make the prototype reliable enough for other people to use
without developer supervision.

### Work

-   Test on representative iOS and Android devices.
-   Check touch responsiveness, simultaneous touches, orientation
    changes, and screen sizes.
-   Test audio behavior after backgrounding and returning to the app.
-   Improve feedback for loading, recording, playback, and errors.
-   Check that controls are large and clear enough for quick use.
-   Test with people who have not seen the implementation.
-   Fix problems that interrupt the core create-and-layer workflow.
-   Check the installed Capacitor app on representative iOS and Android
    devices, in addition to checking any supported browser delivery.

### Exit criteria

-   A new user can create and layer a simple beat without explanation.
-   The core workflow works reliably on the intended devices.
-   Audio interruptions and recovery behavior are understandable and
    predictable.
-   Automated tests for recoverable UI and state behavior pass; device
    lifecycle and usability checks remain manual.

## Phase 10 --- Evaluate the Tech Tuesday project

**Goal:** Use the working prototype to determine what participants can
realistically accomplish in four two-hour sessions.

The [Tech Tuesday curriculum brief](tech-tuesday-curriculum.md) records the
intended audience, starter scope, and candidate milestones.

This phase is deliberately after the prototype. Do not design the
curriculum around assumptions about what will be easy until you have
built and used the app yourself.

### Work

-   Identify which parts of the system are stable infrastructure and
    should be provided.
-   Identify bounded changes participants can make without needing to
    understand the entire audio engine.
-   Estimate each participant activity based on your own experience
    implementing it.
-   Prepare a working starter project, development environment, and
    concise instructions.
-   Define one tangible deliverable per session.
-   Decide which tasks can be done independently and which need
    collaboration.
-   Include an introduction to using an AI coding tool only if it
    supports the project rather than becoming a prerequisite for making
    progress.

### Possible participant contribution areas

-   Designing pad layouts and visual themes.
-   Choosing, recording, or organizing drum sounds.
-   Adding or customizing a pad and its sample.
-   Improving the layer list or timeline display.
-   Adding a small, well-defined interaction.
-   Testing the app and reporting reproducible bugs.

These are candidates, not a curriculum. The right choices depend on how
the prototype is structured and how much code participants would need to
understand.

### Exit criteria

-   You can demonstrate the complete app workflow.
-   You know which parts participants can safely change.
-   Each of four sessions has a realistic, demonstrable outcome.
-   The final project is useful even if participants do not finish every
    optional feature.

------------------------------------------------------------------------

## Suggested working order

The critical path is:

1.  Platform smoke test.
2.  Immediate pad playback.
3.  Transport and clock.
4.  Event recording and quantization.
5.  Loop playback.
6.  Overdubbing and layer management.

At the end of Phase 5, you should have the essential instrument. Phases
6--9 make it more useful and robust. Phase 10 turns the result into a
possible youth project.

Do not let the editor, persistence, or visual polish delay the first
complete playable loop. The most important early technical question is
whether the audio engine can deliver responsive live pad playback and
stable scheduled playback on the devices you intend to support.
