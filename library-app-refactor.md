# Task: Extract the reusable drum-machine library

We are preparing this project for a four-session Tech Tuesday programming curriculum. The goal is to refactor the existing Pad Room application into:

1. A reusable TypeScript library providing the underlying drum-machine functionality.
2. The existing Pad Room application, rebuilt to consume that library.

The existing application is our reference implementation. This is a behavior-preserving refactor, not a rewrite.

## Objectives

Create an npm workspace package at `packages/drum-machine`.

The existing application remains at the repository root for now. Do not move the application, Android project, public assets, or existing build configuration unnecessarily.

The root application should consume the library as a normal workspace dependency.

The library should be usable by another TypeScript/JavaScript application without requiring React.

## Curriculum milestones

The four-session Tech Tuesday curriculum is intended to teach students with no prior programming experience how to build an interactive web application using this library.

Students will progressively implement the following capabilities in their own applications:

1. **Pad playback:** The application plays the correct sound when a user taps the associated pad.
2. **Single-loop recording:** The application lets users record a performance and play it back as a repeating loop.
3. **Multiple layers:** The application supports recording additional independent layers over an existing loop.
4. **Layer editing:** The application lets users inspect and modify recorded layers, including editing individual recorded events.
5. **Import/export:** The application lets users save and load projects and export their compositions.

A sixth potential milestone was considered:

6. **Native phone application:** Package the application for Android/iOS and install it on a phone.

This sixth milestone is explicitly OUT OF SCOPE for the four-session curriculum. It should not influence the student application requirements or library API design.

## Library extraction scope

The library must support all five curriculum milestones, but its scope is NOT limited to those milestones.

The library extraction must preserve and support all reusable functionality currently implemented in the existing Pad Room application, including functionality that students will not implement during the curriculum.

The existing Pad Room application must retain all current capabilities after being refactored to consume the library.

Do not remove, simplify, or leave reusable functionality in the Pad Room application merely because it isn't part of the curriculum.

The distinction is:

- **Library:** Reusable functionality and domain operations needed by Pad Room and future applications.
- **Pad Room:** The existing application's UI, presentation, application-specific behavior, and platform integration.
- **Student curriculum:** A deliberately limited subset of Pad Room functionality that students progressively implement using the library.

During the architecture audit, explicitly identify existing Pad Room functionality beyond the five curriculum milestones and recommend whether each belongs in the library or application layer.

## Architectural requirements

- No React dependency in the library.
- Keep the audio engine and musical state independent of the UI.
- Keep Web Audio scheduling and timing implementation details internal.
- Expose sufficient state and notifications for an application to build its own UI.
- Separate domain operations from their visual presentation.
- Avoid making the library specific to Pad Room's current UI.
- Do not build a general-purpose audio framework.
- Prefer the existing project's dependencies and tooling. Avoid introducing additional build tools without a demonstrated need.

## Phase 1: Audit and design (do not refactor yet)

Inspect the complete existing source tree, tests, dependencies, and build configuration.

Produce an architectural assessment that includes:

1. Current module/dependency diagram.
2. Inventory of existing modules and their responsibilities.
3. Proposed ownership classification for every relevant module:
   - Library.
   - Pad Room application.
   - Shared or boundary requiring further consideration.
4. Identification of dependencies that currently couple otherwise reusable functionality to React, browser storage, or application-specific configuration.
5. Proposed public library API, grounded in existing functionality.
6. Proposed package/build configuration.
7. Testing strategy for the extraction.
8. Identified risks, especially audio scheduling, lifecycle management, and persistence.

Pay particular attention to the six curriculum milestones. The library should expose operations students need to build an application, rather than simply exposing the existing application's internal classes.

Document the findings in `docs/library-extraction-design.md`.

Do not modify application behavior or move source files during this phase.

## Phase 2: Establish the workspace

After the design is reviewed:

- Configure npm workspaces.
- Create `packages/drum-machine`.
- Establish TypeScript build configuration for the library.
- Establish a public package entry point.
- Make the root application consume the package.
- Preserve the existing root development and build commands.

Prefer a conventional ESM package with generated JavaScript and TypeScript declarations if practical.

Do not publish the package. Local workspace consumption is sufficient.

## Phase 3: Extract functionality incrementally

Move functionality into the library in logical groups. Extract functionality in dependency order, but don't let dependency order dictate the public API.

Suggested order:

1. Core types and project data model.
2. Sample loading and audio playback.
3. Transport and scheduling.
4. Recording and quantization.
5. Loop playback and layers.
6. Editing operations.
7. Project serialization, validation, and WAV rendering.

The exact order should follow actual module dependencies.

For each group:

- Move or refactor the existing implementation.
- Preserve behavior.
- Move or add relevant tests.
- Expose only the necessary public API.
- Update the Pad Room application to consume that API.
- Run the relevant tests and build. The application should continue working after every extraction increment.

Avoid maintaining duplicate implementations in the application and library.

## Phase 4: Complete the extraction

Once the functionality has been extracted:

- Remove obsolete implementations from the application.
- Ensure the application uses only the library's public entry point, not internal package paths.
- Check for accidental React or application-specific dependencies in the library.
- Verify that browser-specific adapters are appropriately separated.
- Document the public API and provide a few usage examples.

## Acceptance criteria

The refactor is complete when:

1. The Pad Room application retains all existing functionality.
2. All existing automated tests pass, with additional tests for the extracted public API.
3. The application builds successfully.
4. The Capacitor Android project still synchronizes and builds.
5. The library builds independently.
6. The library can be imported from a separate TypeScript application without importing React.
7. The library supports all existing Pad Room functionality, and an independent consumer can implement all five curriculum milestones using only the documented public API.
8. No functionality is duplicated between the library and Pad Room application.
9. The library's public API is documented.

## Important constraints

- Do not redesign the Pad Room UI.
- Do not change musical behavior or timing semantics.
- Do not replace working implementations merely because a different design seems cleaner.
- Do not introduce new features.
- Do not add the Tech Tuesday student application yet.
- Do not investigate or implement visual programming.
- Do not change the Capacitor packaging approach.
- Preserve the existing test-driven development approach.

Work incrementally. Report findings and proposed changes before beginning each substantial refactoring stage. At each stage, report the files changed, tests run, and any remaining architectural decisions.
