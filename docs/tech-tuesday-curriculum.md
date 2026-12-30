# Tech Tuesday curriculum brief

The course is for students with no prior programming experience. Over four two-hour sessions, students build an interactive web drum machine using `@pad-room/drum-machine`. Native phone packaging is outside the course scope.

## What students build

The library provides sample playback, musical timing, recording, looping, layer and event operations, project validation and serialization, and WAV rendering. Students define their pads and sample URLs, build the interface, and connect controls to public library commands. They use library snapshots to update the interface and handle file selection and downloads in the app. The [library API guide](../packages/drum-machine/README.md) documents these operations and includes a pad playback example using browser controls.

[Pad Room](../apps/pad-room/src/App.tsx) is the reference application. The student starter is planned for `apps/student-template/`. Decide which setup and code to provide after trying the exercises with the starter.

## Candidate milestones

1. **Pad playback.** Tap a pad and hear its assigned sound.
2. **Single-loop recording.** Record a performance and hear it repeat. Use the first completed nonempty pass, which the library automatically turns into a layer.
3. **Overdubbing.** Record another pass while the first layer plays, then show both layers in the interface. Each completed nonempty pass adds another independent layer.
4. **Layer editing.** Select a layer, inspect its recorded hits, and change an individual event.
5. **Project import and export.** Save and reopen a project as JSON and export the rendered loop as a WAV.

Try the milestones in the starter before assigning them to sessions. Aim for one demonstrable outcome per session and a playable app even if students skip optional features. Use the [project roadmap's curriculum evaluation criteria](drum-machine-project-plan.md#phase-10-----evaluate-the-tech-tuesday-project) to decide what fits.
