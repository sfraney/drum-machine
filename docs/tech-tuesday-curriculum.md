# Tech Tuesday curriculum brief

The course is for students with no prior programming experience. Over four two-hour sessions, students build an interactive web drum machine using `@pad-room/drum-machine`. Native phone packaging is outside the course scope.

## What students build

The library provides sample playback, musical timing, recording, looping, layer and event operations, project validation and serialization, and WAV rendering. Students add pad buttons, connect controls to public library commands, and use layer and hit data from library snapshots. The starter supplies the sample catalog, audio setup, shared UI helpers, and file picker and download code. The [library API guide](../packages/drum-machine/README.md) documents these operations and includes a pad playback example using browser controls.

[Pad Room](../apps/pad-room/src/App.tsx) is the full reference application. The [teaching packet](tech-tuesday/README.md) contains the MacBook setup, the four facilitator plans, and the finished lesson files. The [student starter](../apps/student-template/START-HERE.md) uses one app and one JavaScript file per session.

## Milestones

1. **Pad playback.** Tap a pad and hear its assigned sound.
2. **Single-loop recording.** Record a performance and hear it repeat. Use the first completed nonempty pass, which the library automatically turns into a layer.
3. **Overdubbing.** Record another pass while the first layer plays, then show both layers in the interface. Each completed nonempty pass adds another independent layer.
4. **Layer editing.** Select a layer, inspect its recorded hits, and change an individual event.
5. **Project import and export.** Save and reopen a project as JSON and export the rendered loop as a WAV.

Sessions 1–3 cover the first three milestones. Session 4 combines editing and file exchange. Rehearse all four using the teaching packet and use the [project roadmap’s curriculum evaluation criteria](drum-machine-project-plan.md#phase-10-----evaluate-the-tech-tuesday-project) to check the pacing.
